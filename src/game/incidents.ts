import type { Career, PendingIncident } from "../types";
import { squadOf } from "./core";
import { defById, MATCH_INCIDENTS, CLUB_INCIDENTS, type IncidentOption } from "./incidentText";
import { addNews } from "./news";
import { hashSeed, makeRng, type Rng } from "./rng";

const pick = <T,>(rng: Rng, list: T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A player of the user's club, with a bias to the worse performers. */
function targetPlayer(career: Career, rng: Rng) {
  const squad = squadOf(career, career.clubId);
  if (!squad.length) return undefined;
  const weak = squad.filter((p) => p.morale < 55);
  const pool = weak.length && rng() < 0.6 ? weak : squad;
  return pick(rng, pool).id;
}

function rivalClub(career: Career, rng: Rng) {
  const league = career.leagues[career.leagueId];
  const others = (league?.clubIds ?? []).filter((id) => id !== career.clubId);
  return others.length ? pick(rng, others) : undefined;
}

function make(career: Career, rng: Rng, defId: string, where: "match" | "club", min?: number): PendingIncident {
  const def = defById(defId);
  const needsPlayer = !!def?.text.includes("{player}") || !!def?.options.some((o) => o.outcome.includes("{player}"));
  return {
    id: `${career.date}-${defId}-${Math.floor(rng() * 1e6)}`,
    where,
    defId,
    date: career.date,
    target: needsPlayer ? targetPlayer(career, rng) : undefined,
    rival: def?.text.includes("{rival}") ? rivalClub(career, rng) : undefined,
    min,
  };
}

/** Bad football brings trouble: bottles, scuffles, a referee call. */
export function rollMatchIncidents(career: Career, rng: Rng, weak: boolean): PendingIncident[] {
  const out: PendingIncident[] = [];
  const chance = weak ? 0.6 : 0.3;
  if (rng() > chance) return out;
  const count = rng() < (weak ? 0.35 : 0.1) ? 2 : 1;
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const def = pick(rng, MATCH_INCIDENTS);
    if (used.has(def.id)) continue;
    used.add(def.id);
    out.push(make(career, rng, def.id, "match", 8 + Math.floor(rng() * 74)));
  }
  return out;
}

/** One club story per week at most, and not every week. */
export function maybeClubIncident(career: Career, rng: Rng): PendingIncident | null {
  career.incidents = career.incidents ?? [];
  if (career.incidents.some((i) => i.where === "club")) return null;
  if (rng() > 0.34) return null;
  const def = pick(rng, CLUB_INCIDENTS);
  const incident = make(career, rng, def.id, "club");
  career.incidents.push(incident);
  addNews(career, {
    date: career.date,
    kind: "kulup",
    title: def.title,
    body: `${career.clubs[career.clubId].name} içinde gerginlik: ${def.title.toLowerCase()}. Karar menajerde.`,
  });
  return incident;
}

/** Text with the real names filled in. */
export function fillIncident(career: Career, inc: PendingIncident, text: string) {
  const player = inc.target ? career.players[inc.target]?.name ?? "Bir oyuncu" : "Bir oyuncu";
  const rival = inc.rival ? career.clubs[inc.rival]?.name ?? "Rakip" : "Rakip";
  return text.replace(/\{player\}/g, player).replace(/\{rival\}/g, rival).replace(/\{club\}/g, career.clubs[career.clubId].name);
}

/** Apply the manager's choice. Returns the outcome line. */
export function resolveIncident(career: Career, incidentId: string, optionId: string): string {
  career.incidents = career.incidents ?? [];
  const at = career.incidents.findIndex((i) => i.id === incidentId);
  if (at < 0) return "";
  const inc = career.incidents[at];
  const def = defById(inc.defId);
  const opt = def?.options.find((o) => o.id === optionId);
  if (!def || !opt) return "";
  career.incidents.splice(at, 1);
  applyOption(career, inc, opt);

  const line = fillIncident(career, inc, opt.outcome);
  career.incidentLog = [
    ...(career.incidentLog ?? []),
    { date: career.date, title: fillIncident(career, inc, def.title), choice: fillIncident(career, inc, opt.label) },
  ].slice(-40);
  addNews(career, {
    date: career.date,
    kind: "kulup",
    title: fillIncident(career, inc, def.title),
    body: line + (opt.news ? ` ${opt.news}` : ""),
  });
  return line;
}

function applyOption(career: Career, inc: PendingIncident, opt: IncidentOption) {
  const squad = squadOf(career, career.clubId);
  if (opt.teamMorale) for (const p of squad) p.morale = clamp(p.morale + opt.teamMorale, 1, 100);
  if (opt.morale && inc.target && career.players[inc.target]) {
    const p = career.players[inc.target];
    p.morale = clamp(p.morale + opt.morale, 1, 100);
  }
  if (opt.fitness) for (const p of squad) p.fitness = clamp(p.fitness + opt.fitness, 10, 100);
  if (opt.injury && inc.target && career.players[inc.target]) {
    career.players[inc.target].injury = Math.max(career.players[inc.target].injury, opt.injury);
  }
  if (opt.fans) career.fans = clamp((career.fans ?? 55) + opt.fans, 0, 100);
  if (opt.board) career.boardConfidence = clamp(career.boardConfidence + opt.board, 0, 100);
}

/** Trash talk about a rival club. The press writes it, the dressing room reacts. */
export function talkAboutRival(career: Career, rivalId: string): string {
  const rival = career.clubs[rivalId];
  if (!rival) return "";
  const rng = makeRng(hashSeed(`${career.date}:${rivalId}:${(career.incidentLog?.length ?? 0)}`));
  const lines = [
    `${rival.name} büyük konuşmayı sever, sahada göreceğiz.`,
    `${rival.name} bu ligde kimseyi korkutmuyor, biz hazır olacağız.`,
    `${rival.name} transferde para harcıyor, sahada puan kazanılıyor.`,
    `${rival.name} taraftarı kendi takımını bile inandıramıyor.`,
  ];
  const line = lines[Math.floor(rng() * lines.length)];
  career.fans = clamp((career.fans ?? 55) + 7, 0, 100);
  career.boardConfidence = clamp(career.boardConfidence - 3, 0, 100);
  for (const p of squadOf(career, career.clubId)) p.morale = clamp(p.morale + 2, 1, 100);
  career.incidentLog = [
    ...(career.incidentLog ?? []),
    { date: career.date, title: `${rival.name} hakkında konuşma`, choice: "Basına konuştu" },
  ].slice(-40);
  addNews(career, {
    date: career.date,
    kind: "lig",
    title: `Menajer ${rival.name} hakkında konuştu`,
    body: `${career.clubs[career.clubId].name} menajeri: "${line}" ${rival.name} cephesi cevap bekliyor.`,
  });
  return line;
}

/** The incident list for the club screens, newest first. */
export function clubIncidents(career: Career): PendingIncident[] {
  return (career.incidents ?? []).filter((i) => i.where === "club");
}
