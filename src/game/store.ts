import { create } from "zustand";
import type { Career, Fixture, MatchDecision, MatchResult, MatchShout, Tactics, World } from "../types";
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
import { applyLiveDecision, playSecondHalf, simulateMatch } from "./match";
import { clearCareer, loadCareer, saveCareer } from "./storage";
import { autoLineup } from "./core";
import { ensureSpecialPlayer } from "./specialPlayers";
import { resolveIncident, talkAboutRival } from "./incidents";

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

export type HalfPlanInput = {
  outId?: string | null;
  inId?: string | null;
  shout?: MatchShout | null;
  mentality?: number;
  pressing?: number;
  tempo?: number;
};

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
  mpHalfHost: HalfPlanInput | null;
  mpHalfGuest: HalfPlanInput | null;
  mpDecisions: MatchDecision[];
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
  setMpHalfHost: (d: HalfPlanInput | null) => void;
  setMpHalfGuest: (d: HalfPlanInput | null) => void;
  decideIncident: (incidentId: string, optionId: string) => void;
  talkRival: (rivalId: string) => void;
  /** Half-time decisions. The second half replays cleanly from live.seed with the new plan. */
  secondHalf: (o: HalfPlanInput) => void;
  /** Live in-match tactical or substitution decision. */
  applyMatchDecision: (decision: MatchDecision) => void;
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

/** The match brings its own trouble. The decisions wait in the match screen. */
function addIncidents(career: Career, res: MatchResult) {
  if (!res.incidents?.length) return;
  career.incidents = [...(career.incidents ?? []), ...res.incidents];
}

function cloneCareerShallow(c: Career): Career {
  return {
    ...c,
    tactics: { ...c.tactics },
    finances: { ...c.finances },
    inbox: [...c.inbox],
    news: c.news ? [...c.news] : undefined,
    offers: [...c.offers],
    shortlist: [...(c.shortlist ?? [])],
    incidents: c.incidents ? [...c.incidents] : undefined,
  };
}

function persist(career: Career) {
  const { multiplayer, mpTemp } = useGame.getState();
  if (multiplayer || mpTemp) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveCareer(career), 650);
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
  mpDecisions: [],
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
      console.error("Oyun yüklenemedi", err);
      set({ loading: false, world: null });
    }
  },

  startCareer: (clubId, manager) => {
    const world = get().world;
    if (!world) return;
    const career = newCareer(world, clubId, manager.trim() || "Yeni Menajer");
    padSquads(career);
    for (const club of Object.values(career.clubs)) {
      const t = career.tactics[club.id];
      if (t) {
        const { lineup, bench } = autoLineup(career, club.id, t.formation);
        t.lineup = lineup;
        t.bench = bench;
      }
    }
    set({ career, screen: "home", live: null, liveFixture: null, mpDecisions: [], mpTemp: false });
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
      mpDecisions: [],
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
      mpDecisions: [],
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
    const next: Career = { ...career, training: { focus, intensity } };
    set({ career: next });
    persist(next);
  },

  renew: (playerId, wage, years) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const res = renewContract(next, playerId, wage, years);
    set({ career: next, toast: res.message });
    persist(next);
  },

  talk: (kind) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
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
    const next = cloneCareerShallow(career);
    const res = talkToPlayer(next, playerId, kind);
    set({ career: next, toast: res.message });
    persist(next);
    return res;
  },

  pressAnswer: (questionIndex, answerIndex) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const quote = answerPress(next, questionIndex, answerIndex);
    set({ career: next, toast: quote ? `Basına: "${quote}"` : null });
    persist(next);
  },

  teamMoraleTalk: (kind) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    teamTalk(next, kind);
    set({ career: next, toast: kind === "motivate" ? "Takım konuşması: moral yükseldi." : kind === "demand" ? "Takım konuşması: baskı kuruldu." : "Takım konuşması: sakin bir ton." });
    persist(next);
  },

  toggleShortlist: (id) => {
    const career = get().career;
    if (!career) return;
    const list = career.shortlist ?? [];
    const next: Career = {
      ...career,
      shortlist: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    };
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
    const next = cloneCareerShallow(career);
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
    const next = cloneCareerShallow(career);
    const fx = advanceToNextMatch(next);
    if (next.seasonOver) {
      set({ career: next, screen: "season" });
      persist(next);
      return;
    }
    if (fx) {
      const res = simulateMatch(next, fx, { detailed: true });
      addIncidents(next, res);
      set({ career: next, live: res, liveFixture: fx, mpDecisions: [], screen: "match" });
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
    const next = cloneCareerShallow(career);
    const res = simulateMatch(next, fx, { detailed: true });
    addIncidents(next, res);
    set({ career: next, live: res, liveFixture: fx, mpDecisions: [], screen: "match" });
    persist(next);
  },

  endMatch: () => {
    const { career, live, multiplayer } = get();
    if (!career || !live) return;
    if (multiplayer) {
      set({ live: null, liveFixture: null, screen: "multi" });
      return;
    }
    try {
      const next = cloneCareerShallow(career);
      finishMatch(next, live);
      set({ career: next, live: null, liveFixture: null, mpDecisions: [], screen: "home" });
      persist(next);
    } catch (err) {
      console.error("endMatch failed", err);
      set({ toast: "Maç tamamlanamadı: " + String(err) });
    }
  },

  secondHalf: ({ outId, inId, shout, mentality, pressing, tempo }) => {
    const { career, live, liveFixture } = get();
    if (!career || !live || !liveFixture) return;
    const merged = playSecondHalf(
      career,
      live,
      liveFixture,
      { outId, inId, shout, mentality, pressing, tempo },
      career.clubId,
    );
    set({
      live: merged,
      mpDecisions: merged.decisions ?? get().mpDecisions,
      mpHalfGuest: { outId, inId, shout: shout ?? null, mentality, pressing, tempo },
    });
  },

  applyMatchDecision: (decision) => {
    const { career, live, liveFixture } = get();
    if (!career || !live || !liveFixture) return;
    const updated = applyLiveDecision(career, live, liveFixture, decision);
    set({
      live: updated,
      mpDecisions: updated.decisions ?? [...get().mpDecisions, decision],
    });
  },

  setMultiplayer: (on, host) => set({ multiplayer: on, isHost: host }),
  setMpSend: (fn) => set({ mpSend: fn }),
  setMpHalfHost: (d) => set({ mpHalfHost: d }),
  setMpHalfGuest: (d) => set({ mpHalfGuest: d }),

  talkRival: (rivalId) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const line = talkAboutRival(next, rivalId);
    set({ career: next, toast: line ? `Basına: "${line}"` : null });
    persist(next);
  },

  decideIncident: (incidentId, optionId) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const line = resolveIncident(next, incidentId, optionId);
    set({ career: next, toast: line || null });
    persist(next);
  },

  setTactics: (t) => {
    const career = get().career;
    if (!career) return;
    const next: Career = {
      ...career,
      tactics: { ...career.tactics, [career.clubId]: t },
    };
    set({ career: next });
    persist(next);
  },

  bid: (playerId, fee, wage, years) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const res = submitBid(next, playerId, fee, wage, years);
    set({ career: next, toast: res.message, screen: res.completed ? "transfers" : get().screen });
    persist(next);
  },

  acceptCounterOffer: (id) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    const res = acceptCounter(next, id);
    set({ career: next, toast: res.message });
    persist(next);
  },

  answerOffer: (id, accept) => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    resolveIncoming(next, id, accept);
    set({ career: next, toast: accept ? "Teklif kabul edildi." : "Teklif reddedildi." });
    persist(next);
  },

  markRead: (id) => {
    const career = get().career;
    if (!career) return;
    const next: Career = {
      ...career,
      inbox: career.inbox.map((x) => (x.id === id ? { ...x, read: true } : x)),
    };
    set({ career: next });
    persist(next);
  },

  setLineup: (clubId, formation) => {
    const career = get().career;
    if (!career) return;
    const t = career.tactics[clubId];
    if (!t) return;
    const next = cloneCareerShallow(career);
    const nt = { ...t, formation };
    next.tactics[clubId] = nt;
    const { lineup, bench } = autoLineup(next, clubId, formation);
    nt.lineup = lineup;
    nt.bench = bench;
    set({ career: next });
    persist(next);
  },

  newSeason: () => {
    const career = get().career;
    if (!career) return;
    const next = cloneCareerShallow(career);
    startNewSeason(next);
    set({ career: next, screen: "inbox" });
    persist(next);
  },

  retire: () => {
    const career = get().career;
    if (!career) return;
    const next: Career = { ...career, retired: true };
    set({ career: next, screen: "retired", live: null, liveFixture: null });
    persist(next);
  },

  unretire: () => {
    const career = get().career;
    if (!career) return;
    const next: Career = { ...career, retired: false };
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
