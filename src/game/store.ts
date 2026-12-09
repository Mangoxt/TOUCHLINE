import { create } from "zustand";
import type { Career, Fixture, MatchResult, Tactics, World } from "../types";
import { newCareer, padSquads } from "./newCareer";
import { advanceToNextMatch, finishMatch, resolveIncoming, startNewSeason, submitBid, acceptCounter } from "./season";
import { simulateMatch } from "./match";
import { clearCareer, loadCareer, saveCareer } from "./storage";
import { autoLineup } from "./core";

export type Screen =
  | "inbox"
  | "squad"
  | "tactics"
  | "transfers"
  | "fixtures"
  | "table"
  | "club"
  | "match"
  | "start"
  | "season";

interface GameState {
  world: World | null;
  career: Career | null;
  loading: boolean;
  screen: Screen;
  live: MatchResult | null;
  liveFixture: Fixture | null;
  toast: string | null;
  init: () => Promise<void>;
  startCareer: (clubId: string, manager: string) => void;
  go: (s: Screen) => void;
  setCareer: (c: Career) => void;
  continueGame: () => void;
  playMatch: () => void;
  endMatch: () => void;
  setTactics: (t: Tactics) => void;
  bid: (playerId: string, fee: number, wage: number, years: number) => void;
  acceptCounterOffer: (id: string) => void;
  answerOffer: (id: string, accept: boolean) => void;
  markRead: (id: string) => void;
  setLineup: (clubId: string, formation: string) => void;
  newSeason: () => void;
  reset: () => Promise<void>;
  clearToast: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persist(career: Career) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveCareer(career), 400);
}

export const useGame = create<GameState>((set, get) => ({
  world: null,
  career: null,
  loading: true,
  screen: "start",
  live: null,
  liveFixture: null,
  toast: null,

  init: async () => {
    try {
      const world = await fetch("./data/world.json").then((r) => {
        if (!r.ok) throw new Error(`world.json ${r.status}`);
        return r.json() as Promise<World>;
      });
      let saved: Career | null = null;
      try {
        saved = await loadCareer();
      } catch {
        saved = null;
      }
      set({ world, career: saved, loading: false, screen: saved ? "inbox" : "start" });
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
    set({ career, screen: "inbox", live: null, liveFixture: null });
    persist(career);
  },

  go: (screen) => set({ screen }),

  setCareer: (career) => {
    set({ career });
    persist(career);
  },

  continueGame: () => {
    const career = get().career;
    if (!career) return;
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
    const { career, live } = get();
    if (!career) return;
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
    const next = structuredClone(career);
    finishMatch(next, live);
    set({ career: next, live: null, liveFixture: null, screen: "inbox" });
    persist(next);
  },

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

  reset: async () => {
    await clearCareer();
    set({ career: null, screen: "start", live: null, liveFixture: null });
  },

  clearToast: () => set({ toast: null }),
}));
