import { create } from "zustand";
import type { Career, Fixture, MatchResult, Tactics, TeamMatchStats, World } from "../types";
import { newCareer, padSquads } from "./newCareer";
import {
  advanceToNextMatch,
  finishMatch,
  resolveIncoming,
  startNewSeason,
  submitBid,
  acceptCounter,
  renewContract,
  teamTalk,
} from "./season";
import type { TrainingFocus } from "../types";
import { answerPress, talkToPlayer, type TalkKind, type TalkResult } from "./morale";
import { simulateMatch } from "./match";
import { clearCareer, loadCareer, saveCareer } from "./storage";
import { autoLineup } from "./core";
import { hashSeed } from "./rng";
import { ensureSpecialPlayer } from "./specialPlayers";

export type Screen =
  | "home"
  | "inbox"
  | "news"
  | "squad"
  | "tactics"
  | "training"
  | "morale"
  | "transfers"
  | "fixtures"
  | "table"
  | "club"
  | "match"
  | "multi"
  | "start"
  | "season"
  | "retired";

interface GameState {
  world: World | null;
  /** clubId -> real crest URL, loaded once from data/logos.json. */
  logos: Record<string, string>;
  career: Career | null;
  loading: boolean;
  screen: Screen;
  live: MatchResult | null;
  liveFixture: Fixture | null;
  /** Multiplayer state. */
  multiplayer: boolean;
  isHost: boolean;
  mpSend: ((msg: unknown) => void) | null;
  mpHalfHost: { outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null } | null;
  mpHalfGuest: { outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null } | null;
  /** True when the career was opened only to play multiplayer; it is not saved. */
  mpTemp: boolean;
  /** The career that was open before the lobby, restored on exit. */
  mpReturn: Career | null;
  toast: string | null;
  paletteOpen: boolean;
  playerId: string | null;
  togglePalette: () => void;
  viewPlayer: (id: string) => void;
  closePlayer: () => void;
  toggleShortlist: (id: string) => void;
  setTraining: (focus: TrainingFocus, intensity: 0 | 1 | 2) => void;
  renew: (playerId: string, wage: number, years: number) => void;
  talk: (kind: "motivate" | "calm" | "demand") => void;
  talkTo: (playerId: string, kind: TalkKind) => TalkResult | null;
  pressAnswer: (questionIndex: number, answerIndex: number) => void;
  teamMoraleTalk: (kind: "motivate" | "calm" | "demand") => void;
  init: () => Promise<void>;
  startCareer: (clubId: string, manager: string) => void;
  /** Open the multiplayer lobby from the start screen. The career is temporary. */
  startMultiplayer: (clubId: string, manager: string) => void;
  /** Leave the multiplayer lobby and go back to the start screen. */
  exitMultiplayer: () => void;
  /** Change the temporary multiplayer career. It is never saved. */
  updateMpCareer: (fn: (c: Career) => void) => void;
  go: (s: Screen) => void;
  setCareer: (c: Career) => void;
  continueGame: () => void;
  playMatch: () => void;
  endMatch: () => void;
  setMultiplayer: (on: boolean, host: boolean) => void;
  setMpSend: (fn: ((msg: unknown) => void) | null) => void;
  setMpHalfHost: (d: { outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null } | null) => void;
  setMpHalfGuest: (d: { outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null } | null) => void;
  /** Half-time decisions. The second half is played again with the new plan. */
  secondHalf: (o: { outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null }) => void;
  setTactics: (t: Tactics) => void;
  bid: (playerId: string, fee: number, wage: number, years: number) => void;
  acceptCounterOffer: (id: string) => void;
  answerOffer: (id: string, accept: boolean) => void;
  markRead: (id: string) => void;
  setLineup: (clubId: string, formation: string) => void;
  newSeason: () => void;
  retire: () => void;
  unretire: () => void;
  reset: () => Promise<void>;
  clearToast: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persist(career: Career) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveCareer(career), 400);
}

const createGameStore = () =>
  create<GameState>((set, get) => ({
  world: null,
  logos: {},
  career: null,
  loading: true,
  screen: "start",
  live: null,
  liveFixture: null,
  multiplayer: false,
  isHost: false,
  mpSend: null,
  mpHalfHost: null,
  mpHalfGuest: null,
  mpTemp: false,
  mpReturn: null,
  toast: null,
  paletteOpen: false,
  playerId: null,

  init: async () => {
    try {
      // The offline single-file build puts the world data on the window.
      const injected = (window as unknown as { __WORLD__?: World }).__WORLD__;
      const world =
        injected ??
        (await fetch("./data/world.json").then((r) => {
          if (!r.ok) throw new Error(`world.json ${r.status}`);
          return r.json() as Promise<World>;
        }));
      let saved: Career | null = null;
      try {
        saved = await loadCareer();
      } catch {
        saved = null;
      }
      if (saved) ensureSpecialPlayer(saved);
      set({ world, career: saved, loading: false, screen: saved ? "home" : "start" });
      // Club logos are optional: the game works without them.
      const injectedLogos = (window as unknown as { __LOGOS__?: Record<string, string> }).__LOGOS__;
      if (injectedLogos) set({ logos: injectedLogos });
      else
        void fetch("./data/logos.json")
          .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
          .then((logos) => set({ logos }))
          .catch(() => undefined);
    } catch (err) {
      console.error("Could not load the game", err);
      set({ loading: false, world: null });
    }
  },

  startCareer: (clubId, manager) => {
    const world = get().world;
    if (!world) return;
    const career = newCareer(world, clubId, manager.trim() || "New Manager");
    padSquads(career);
    for (const club of Object.values(career.clubs)) {
      const t = career.tactics[club.id];
      if (t) {
        const { lineup, bench } = autoLineup(career, club.id, t.formation);
        t.lineup = lineup;
        t.bench = bench;
      }
    }
    set({ career, screen: "home", live: null, liveFixture: null, mpTemp: false });
    persist(career);
  },

  startMultiplayer: (clubId, manager) => {
    const world = get().world;
    if (!world) return;
    const career = newCareer(world, clubId, manager.trim() || "Menajer");
    padSquads(career);
    for (const club of Object.values(career.clubs)) {
      const t = career.tactics[club.id];
      if (t) {
        const { lineup, bench } = autoLineup(career, club.id, t.formation);
        t.lineup = lineup;
        t.bench = bench;
      }
    }
    // No persist: the multiplayer career must not touch the saved game.
    set({
      career,
      screen: "multi",
      live: null,
      liveFixture: null,
      mpTemp: true,
      mpReturn: get().career,
      // Cheats are off from the moment the lobby opens.
      multiplayer: true,
      isHost: false,
      mpSend: null,
    });
  },

  exitMultiplayer: () => {
    const { mpTemp, mpReturn } = get();
    const back = mpTemp ? (mpReturn ? { career: mpReturn, screen: "home" as Screen } : { career: null, screen: "start" as Screen }) : {};
    set({
      multiplayer: false,
      isHost: false,
      mpSend: null,
      mpHalfHost: null,
      mpHalfGuest: null,
      mpTemp: false,
      mpReturn: null,
      ...back,
    });
  },

  go: (screen) => set({ screen, playerId: null, paletteOpen: false }),

  togglePalette: () => set((s) => ({ paletteOpen: !s.paletteOpen })),

  viewPlayer: (id) => set({ playerId: id }),

  closePlayer: () => set({ playerId: null }),

  setTraining: (focus, intensity) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    next.training = { focus, intensity };
    set({ career: next });
    persist(next);
  },

  renew: (playerId, wage, years) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const res = renewContract(next, playerId, wage, years);
    set({ career: next, toast: res.message });
    persist(next);
  },

  talk: (kind) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    teamTalk(next, kind);
    // Multiplayer never advances the week from here and never touches the save.
    if (get().multiplayer) {
      set({ career: next, toast: "Takım konuşması yapıldı. Maçı multiplayer hafta kartından oynarsın." });
      return;
    }
    set({ career: next });
    persist(next);
    get().continueGame();
  },

  talkTo: (playerId, kind) => {
    const career = get().career;
    if (!career) return null;
    const next = structuredClone(career);
    const res = talkToPlayer(next, playerId, kind);
    set({ career: next, toast: res.message });
    persist(next);
    return res;
  },

  pressAnswer: (questionIndex, answerIndex) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const quote = answerPress(next, questionIndex, answerIndex);
    set({ career: next, toast: quote ? `Basına: "${quote}"` : null });
    persist(next);
  },

  teamMoraleTalk: (kind) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    teamTalk(next, kind);
    set({ career: next, toast: kind === "motivate" ? "Takım konuşması: moral yükseldi." : kind === "demand" ? "Takım konuşması: baskı kuruldu." : "Takım konuşması: sakin bir ton." });
    persist(next);
  },

  toggleShortlist: (id) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const list = next.shortlist ?? [];
    next.shortlist = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    set({ career: next });
    persist(next);
  },

  setCareer: (career) => {
    set({ career });
    persist(career);
  },

  updateMpCareer: (fn) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    fn(next);
    set({ career: next });
  },

  continueGame: () => {
    const state = get();
    if (state.multiplayer) {
      set({ toast: "Multiplayer liginde haftaları hafta kartından oynatırsın." });
      return;
    }
    const career = get().career;
    if (!career) return;
    if (get().live) {
      set({ screen: "match" });
      return;
    }
    const next = structuredClone(career);
    const fx = advanceToNextMatch(next);
    if (next.seasonOver) {
      set({ career: next, screen: "season" });
      persist(next);
      return;
    }
    if (fx) {
      const res = simulateMatch(next, fx);
      set({ career: next, live: res, liveFixture: fx, screen: "match" });
      persist(next);
      return;
    }
    // No more fixtures for the club: end the season.
    next.seasonOver = true;
    set({ career: next, screen: "season" });
    persist(next);
  },

  playMatch: () => {
    const { career, live, multiplayer } = get();
    if (!career) return;
    if (multiplayer) {
      set({ toast: "Multiplayer maçını hafta kartındaki \u201cMaçı oyna\u201d düğmesiyle oynarsın." });
      return;
    }
    if (live) {
      set({ screen: "match" });
      return;
    }
    const fx = career.fixtures.find(
      (f) => f.date === career.date && !f.played && (f.home === career.clubId || f.away === career.clubId),
    );
    if (!fx) {
      get().continueGame();
      return;
    }
    const res = simulateMatch(career, fx);
    set({ live: res, liveFixture: fx, screen: "match" });
  },

  endMatch: () => {
    const { career, live } = get();
    if (!career || !live) return;
    try {
      const next = structuredClone(career);
      finishMatch(next, live);
      set({ career: next, live: null, liveFixture: null, screen: "home" });
      // The multiplayer career is temporary: never write it to the save.
      if (!get().multiplayer) persist(next);
    } catch (err) {
      console.error("endMatch failed", err);
      set({ toast: "Could not finish the match: " + String(err) });
    }
  },

  secondHalf: ({ outId, inId, shout }) => {
    const { career, live, liveFixture } = get();
    if (!career || !live || !liveFixture) return;
    const next = structuredClone(career);
    const t = next.tactics[next.clubId];
    if (t && outId && inId) {
      const at = t.lineup.indexOf(outId);
      const benchAt = t.bench.indexOf(inId);
      if (at >= 0 && benchAt >= 0) {
        t.lineup[at] = inId;
        t.bench[benchAt] = outId;
      }
    }
    if (t && shout === "push") t.mentality = Math.min(4, t.mentality + 1);
    if (t && shout === "hold") t.mentality = Math.max(0, t.mentality - 1);

    // The break score comes from the first-half events, not from live.hg: that
    // one is the full-time score, so the second half started from the finished
    // result and added its goals a second time.
    let halfScore: [number, number] = [0, 0];
    for (const e of live.events) if (e.min <= 45) halfScore = [e.score[0], e.score[1]];
    const firstHalfShare = 45 / 90;
    const carry = (s: TeamMatchStats): TeamMatchStats => ({
      possession: s.possession,
      shots: Math.round(s.shots * firstHalfShare),
      onTarget: Math.round(s.onTarget * firstHalfShare),
      chances: Math.round(s.chances * firstHalfShare),
      xg: Math.round(s.xg * firstHalfShare * 10) / 10,
      corners: Math.round(s.corners * firstHalfShare),
      fouls: Math.round(s.fouls * firstHalfShare),
      cards: Math.round(s.cards * firstHalfShare),
      offsides: Math.round((s.offsides ?? 0) * firstHalfShare),
    });

    const rest = simulateMatch(next, liveFixture, {
      detailed: true,
      from: 46,
      startScore: halfScore,
      startStats: [carry(live.stats[0]), carry(live.stats[1])],
      shout: shout ?? null,
      seed: hashSeed(`${liveFixture.id}:${career.season}:ikinci-yari:${shout ?? "yok"}`),
    });

    const before = live.events.filter((e) => e.min <= 45 && e.type !== "full");
    const after = rest.events.filter((e) => e.min > 45 && e.type !== "full" && e.type !== "half");
    const full = rest.events.find((e) => e.type === "full");
    const merged = {
      ...rest,
      events: [...before, ...after, ...(full ? [full] : [])],
      scorers: [...live.scorers.filter((s) => s.min <= 45), ...rest.scorers],
    };
    set({ career: next, live: merged });
    if (!get().multiplayer) persist(next);
  },

  setMultiplayer: (on, host) => set({ multiplayer: on, isHost: host }),
  setMpSend: (fn) => set({ mpSend: fn }),
  setMpHalfHost: (d) => set({ mpHalfHost: d }),
  setMpHalfGuest: (d) => set({ mpHalfGuest: d }),

  setTactics: (t) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    next.tactics[career.clubId] = t;
    set({ career: next });
    persist(next);
  },

  bid: (playerId, fee, wage, years) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const res = submitBid(next, playerId, fee, wage, years);
    set({ career: next, toast: res.message, screen: res.completed ? "transfers" : get().screen });
    persist(next);
  },

  acceptCounterOffer: (id) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const res = acceptCounter(next, id);
    set({ career: next, toast: res.message });
    persist(next);
  },

  answerOffer: (id, accept) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    resolveIncoming(next, id, accept);
    set({ career: next, toast: accept ? "Offer accepted." : "Offer rejected." });
    persist(next);
  },

  markRead: (id) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const m = next.inbox.find((x) => x.id === id);
    if (m) m.read = true;
    set({ career: next });
    persist(next);
  },

  setLineup: (clubId, formation) => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    const t = next.tactics[clubId];
    if (!t) return;
    t.formation = formation;
    const { lineup, bench } = autoLineup(next, clubId, formation);
    t.lineup = lineup;
    t.bench = bench;
    set({ career: next });
    persist(next);
  },

  newSeason: () => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    startNewSeason(next);
    set({ career: next, screen: "inbox" });
    persist(next);
  },

  retire: () => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    next.retired = true;
    set({ career: next, screen: "retired", live: null, liveFixture: null });
    persist(next);
  },

  unretire: () => {
    const career = get().career;
    if (!career) return;
    const next = structuredClone(career);
    next.retired = false;
    set({ career: next, screen: "home" });
    persist(next);
  },

  reset: async () => {
    await clearCareer();
    set({ career: null, screen: "start", live: null, liveFixture: null });
  },

  clearToast: () => set({ toast: null }),
}));

/** Keep one store across Vite hot updates in development. */
const holder = globalThis as unknown as { __touchlineStore?: ReturnType<typeof createGameStore> };
export const useGame = (holder.__touchlineStore ??= createGameStore());
