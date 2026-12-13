import type { Career, GPlayer } from "../types";
import { askingPrice } from "./season";
import { hashSeed, makeRng } from "./rng";

/**
 * Not every footballer is for sale. A club keeps its best players, its thin
 * positions and its young talents. This module decides who a manager may
 * really sign, and what happens when a club is asked for a player it wants
 * to keep.
 */
export type Availability = {
  /** The club will talk. */
  open: boolean;
  /** 0 = wants to keep him at any price, 100 = on the list. */
  score: number;
  /** Short label for the market list. */
  label: string;
  /** Extra factor on top of the asking price when the club says no. */
  premium: number;
};

const STAR = 1.55;
const KEEP = 1.25;

function squadPlayers(career: Career, clubId: string): GPlayer[] {
  const ids = career.squads[clubId] ?? [];
  return ids.map((id) => career.players[id]).filter(Boolean);
}

/** How important a player is to his club, 0-1. */
function importance(career: Career, p: GPlayer): number {
  const squad = squadPlayers(career, p.clubId ?? "");
  if (!squad.length) return 0.5;
  const sorted = [...squad].sort((a, b) => b.ca - a.ca);
  const rank = sorted.findIndex((x) => x.id === p.id);
  const rankScore = 1 - Math.max(0, rank) / Math.max(1, sorted.length - 1); // 1 = best
  return rankScore;
}

/** A club will not sell when this line of the squad is short. */
function lineIsThin(career: Career, p: GPlayer): boolean {
  const squad = squadPlayers(career, p.clubId ?? "");
  const same = squad.filter((x) => x.line === p.line && x.injury === 0);
  return same.length <= 3;
}

export function availability(career: Career, p: GPlayer): Availability {
  const rng = makeRng(hashSeed(`${p.id}:${career.season}:pazar`));
  if (!p.clubId) return { open: true, score: 100, label: "Boşta", premium: 1 };
  const club = career.clubs[p.clubId];
  const imp = importance(career, p);
  let score = 0;

  // A club lists squad players, not its stars.
  if (p.listed && imp < 0.75) score += 60;
  else if (p.listed) score += 15;
  if (p.morale < 45) score += 18;
  if (p.age >= 31) score += 16;
  if (p.age >= 34) score += 14;
  if (p.contract <= career.season) score += 22; // last year of the deal
  if (p.morale < 35 && imp < 0.45) score += 12;
  // A club with a strong squad can lose a squad player.
  if (imp < 0.35) score += 14;
  if (imp > 0.8) score -= 45;
  if (imp > 0.92 && p.age < 27) score -= 15;
  if (lineIsThin(career, p)) score -= 30;
  // Big clubs hold their players, small clubs need the money.
  if (club.reputation >= 85) score -= 12;
  if (club.reputation < 65) score += 8;
  // A little club-to-club noise, fixed for the season.
  score += (rng() - 0.5) * 24;
  score = Math.max(0, Math.min(100, score));

  if (score >= 55) return { open: true, score, label: p.listed ? "Satılık" : "İlgileniyor", premium: 1 };
  if (score >= 30) return { open: true, score, label: "Zor ikna", premium: 1.12 };
  if (imp > 0.8) return { open: false, score, label: "Vazgeçilmez", premium: STAR };
  if (lineIsThin(career, p)) return { open: false, score, label: "Kadro kısa", premium: STAR };
  return { open: false, score, label: "Satmıyor", premium: KEEP };
}

/** Asking price with the club's mood. */
export function realPrice(career: Career, p: GPlayer): number {
  const a = availability(career, p);
  return Math.round(askingPrice(p) * a.premium);
}

/** Is this player a realistic target for the manager's club? */
export function isRealistic(career: Career, p: GPlayer): boolean {
  const a = availability(career, p);
  if (!a.open) return false;
  const mine = career.clubs[career.clubId];
  const his = p.clubId ? career.clubs[p.clubId] : undefined;
  // A small club does not shop at a giant's first team.
  if (his && his.reputation - mine.reputation > 18 && importance(career, p) > 0.75) return false;
  return true;
}
