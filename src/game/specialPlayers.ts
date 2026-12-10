import type { Career, GPlayer } from "../types";

/**
 * A joke player the user asked for: terrible ratings, huge price tag,
 * always first in the transfer list, always 100 morale and only curses at you.
 */
export const SPECIAL_ID = "p-ugur-bdhm";

export const isSpecialPlayer = (id: string) => id === SPECIAL_ID;

/** Every talk with him ends the same way. No morale change. */
export const SPECIAL_TALK_LINES = [
  "Siktir lan, ne konuşuyon benimle?",
  "Sen kimsin lan? Siktir git işine.",
  "Kes lan sesini, siktir başımdan.",
  "Hoca mısın, şaklaban mısın? Siktir oradan.",
  "Moral mi? Moralin batsın lan. Siktir.",
  "Bana bulaşma lan, siktir git.",
  "Anladık işte, kes lan. Siktir.",
  "Bu ne biçim konuşma lan? Siktir git.",
];

/** Keep him happy forever, whatever happens around him. */
export function keepSpecialMorale(p: GPlayer | undefined) {
  if (p && isSpecialPlayer(p.id)) p.morale = 100;
}

/** Very low attributes, huge value and wage. */
export function makeSpecialPlayer(clubId: string, season: number): GPlayer {
  return {
    id: SPECIAL_ID,
    clubId,
    name: "Uğur Bdhm",
    pos: "ST",
    line: "ATT",
    alt: [],
    nat: "Türkiye",
    age: 27,
    foot: "R",
    ca: 18,
    pa: 24,
    a: Array.from({ length: 24 }, (_, i) => 6 + ((i * 7) % 13)),
    value: 120_000_000,
    wage: 1_450_000,
    contract: season + 3,
    fitness: 52,
    morale: 100,
    form: 8,
    injury: 0,
    ban: 0,
    stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
    traits: [],
    listed: true,
  };
}

/** Put him in a weak club that is not yours, if he is not in the save yet. */
export function ensureSpecialPlayer(career: Career) {
  const existing = career.players[SPECIAL_ID];
  if (existing) {
    existing.morale = 100;
    return;
  }
  const others = Object.values(career.clubs).filter((c) => c.id !== career.clubId);
  if (others.length === 0) return;
  const turkish = others.filter((c) => c.leagueId === "tur1");
  const pool = turkish.length > 0 ? turkish : others;
  const host = [...pool].sort((a, b) => a.reputation - b.reputation)[0];
  career.players[SPECIAL_ID] = makeSpecialPlayer(host.id, career.season);
  (career.squads[host.id] ??= []).push(SPECIAL_ID);
}
