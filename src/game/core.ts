import type { Career, Fixture, GPlayer, TableRow, Tactics } from "../types";
import { A, formationById } from "./formations";

export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function fmtDate(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtShort(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
}

export const money = (n: number) => {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}€${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
  if (abs >= 1_000) return `${sign}€${(abs / 1_000).toFixed(0)}K`;
  return `${sign}€${abs}`;
};

export const moneyShort = (n: number) => money(n);

/** Market value from rating and age (same curve as the data build). */
export function marketValue(ca: number, age: number) {
  const base = 7.2 * Math.pow(Math.max(2, ca - 45), 4.32);
  const ageFactor = age <= 20 ? 1.55 : age <= 22 ? 1.42 : age <= 24 ? 1.22 : age <= 27 ? 1 : age <= 30 ? 0.62 : age <= 33 ? 0.42 : age <= 35 ? 0.24 : 0.1;
  return Math.max(50_000, Math.round((base * ageFactor) / 50_000) * 50_000);
}

export const wageFor = (ca: number, age: number) =>
  Math.round((marketValue(ca, age) * 0.15 + 250_000) / 10_000) * 10_000;

/** CA colour band, FM style. */
export function caColor(ca: number) {
  if (ca >= 85) return "#ffffff";
  if (ca >= 80) return "#ececec";
  if (ca >= 74) return "#d2d2d2";
  if (ca >= 68) return "#b4b4b4";
  if (ca >= 60) return "#969696";
  return "#787878";
}

export function moraleLabel(m: number) {
  if (m >= 85) return { label: "Mükemmel", color: "#ffffff" };
  if (m >= 70) return { label: "İyi", color: "#e2e2e2" };
  if (m >= 55) return { label: "Orta", color: "#b8b8b8" };
  if (m >= 40) return { label: "Düşük", color: "#949494" };
  return { label: "Çok kötü", color: "#787878" };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Role rating 0-100 for a player in a slot role. */
export function roleRating(p: GPlayer, role: string): number {
  const a = p.a;
  const r = (i: number) => a[i] ?? 60;
  if (role === "GK") {
    if (p.line !== "GK") return Math.max(20, p.ca * 0.45);
    return 0.4 * r(A.gkReflex) + 0.2 * r(A.gkHandle) + 0.2 * r(A.gkDive) + 0.2 * r(A.gkPos);
  }
  if (p.line === "GK") return Math.max(15, p.ca * 0.35);
  if (["CB"].includes(role)) {
    return 0.3 * r(A.defending) + 0.22 * r(A.tackling) + 0.18 * r(A.strength) + 0.15 * r(A.reactions) + 0.15 * r(A.pace);
  }
  if (["RB", "LB", "RWB", "LWB"].includes(role)) {
    return 0.26 * r(A.tackling) + 0.22 * r(A.pace) + 0.18 * r(A.stamina) + 0.18 * r(A.crossing) + 0.16 * r(A.defending);
  }
  if (role === "DM") {
    return 0.3 * r(A.tackling) + 0.25 * r(A.shortPass) + 0.2 * r(A.reactions) + 0.15 * r(A.strength) + 0.1 * r(A.composure);
  }
  if (["CM", "RM", "LM"].includes(role)) {
    return 0.26 * r(A.shortPass) + 0.2 * r(A.vision) + 0.18 * r(A.stamina) + 0.16 * r(A.control) + 0.1 * r(A.tackling) + 0.1 * r(A.composure);
  }
  if (["AM", "CAM"].includes(role)) {
    return 0.28 * r(A.vision) + 0.24 * r(A.shortPass) + 0.22 * r(A.control) + 0.14 * r(A.dribbling) + 0.12 * r(A.finishing);
  }
  if (["RW", "LW"].includes(role)) {
    return 0.28 * r(A.dribbling) + 0.22 * r(A.pace) + 0.18 * r(A.control) + 0.18 * r(A.crossing) + 0.14 * r(A.finishing);
  }
  // ST, CF
  return 0.38 * r(A.finishing) + 0.2 * r(A.reactions) + 0.16 * r(A.pace) + 0.14 * r(A.strength) + 0.12 * r(A.composure);
}

/** How well a player fits a slot (1 = natural, 0.8 = similar line). */
export function fitFactor(p: GPlayer, role: string, line: string): number {
  const isAm = (x: string) => x === "AM" || x === "CAM";
  if (p.pos === role || (isAm(p.pos) && isAm(role))) return 1;
  if (p.alt.includes(role) || (isAm(role) && p.alt.some(isAm))) return 0.97;
  if (p.line === line) return 0.92;
  if (p.line === "GK" || line === "GK") return 0.5;
  if ((p.line === "MID" && line === "ATT") || (p.line === "ATT" && line === "MID")) return 0.82;
  if ((p.line === "MID" && line === "DEF") || (p.line === "DEF" && line === "MID")) return 0.78;
  return 0.6;
}

export function condition(p: GPlayer) {
  if (p.injury > 0) return 0;
  const fit = 0.72 + (p.fitness / 100) * 0.28;
  const mor = 0.92 + (p.morale / 100) * 0.1;
  const form = 0.94 + (p.form / 100) * 0.08;
  return fit * mor * form;
}

export interface Strength {
  att: number;
  mid: number;
  def: number;
  gk: number;
  overall: number;
}

export function teamStrength(career: Career, _clubId: string, t: Tactics): Strength {
  const f = formationById(t.formation);
  const attR: number[] = [];
  const midR: number[] = [];
  const defR: number[] = [];
  let gk = 50;
  f.slots.forEach((s, i) => {
    const p = career.players[t.lineup[i] ?? ""];
    if (!p) return;
    const rr = roleRating(p, s.role) * fitFactor(p, s.role, s.line) * condition(p);
    if (s.line === "GK") gk = rr;
    else if (s.line === "DEF") defR.push(rr);
    else if (s.line === "MID") midR.push(rr);
    else attR.push(rr);
  });
  const attBase = avg(attR) + 0.3 * (avg(midR) - avg(attR));
  const midBase = avg(midR);
  const defBase = avg(defR) + 0.25 * (gk - avg(defR));
  const ment = [0.9, 0.95, 1, 1.05, 1.1][t.mentality] ?? 1;
  return {
    att: attBase * (0.94 + ment * 0.06),
    mid: midBase,
    def: defBase * (1.08 - (ment - 1) * 0.06),
    gk,
    overall: (0.38 * (attBase + midBase)) / 2 + 0.42 * defBase + 0.2 * gk,
  };
}

export function autoLineup(career: Career, clubId: string, formationId: string): { lineup: string[]; bench: string[] } {
  const allClub = (career.squads[clubId] ?? [])
    .map((id) => career.players[id])
    .filter((p): p is GPlayer => !!p && p.clubId === clubId);
  const healthy = allClub.filter((p) => p.injury === 0 && p.ban === 0);
  const pool = healthy.length >= 11 ? healthy : allClub;
  const f = formationById(formationId);
  const used = new Set<string>();
  const lineup: string[] = [];
  for (const slot of f.slots) {
    let best: GPlayer | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (p.injury > 0 || p.ban > 0) {
        if (healthy.length > used.size) continue;
      }
      const score = roleRating(p, slot.role) * fitFactor(p, slot.role, slot.line) * (0.85 + (p.fitness / 100) * 0.15);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      used.add(best.id);
      lineup.push(best.id);
    }
  }
  const rest = healthy
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.ca - a.ca);
  const keepers = rest.filter((p) => p.line === "GK").slice(0, 1);
  const outfield = rest.filter((p) => p.line !== "GK").slice(0, 7);
  const benchList = [...keepers, ...outfield];
  for (const p of rest) {
    if (benchList.length >= 8) break;
    if (!benchList.includes(p)) benchList.push(p);
  }
  return { lineup, bench: benchList.slice(0, 8).map((p) => p.id) };
}

export function defaultTactics(career: Career, clubId: string, formationId = "4-3-3"): Tactics {
  const { lineup, bench } = autoLineup(career, clubId, formationId);
  return { formation: formationId, mentality: 2, pressing: 55, tempo: 55, width: 50, line: 50, lineup, bench };
}

export function emptyRow(clubId: string): TableRow {
  return { clubId, pl: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
}

export function sortTable(rows: TableRow[]): TableRow[] {
  return [...rows].sort(
    (a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.clubId.localeCompare(b.clubId),
  );
}

export function applyResult(career: Career, fx: Fixture, hg: number, ag: number) {
  const table = career.tables[fx.leagueId];
  if (!table) return;
  const h = table[fx.home];
  const a = table[fx.away];
  if (!h || !a) return;
  h.pl++; a.pl++;
  h.gf += hg; h.ga += ag;
  a.gf += ag; a.ga += hg;
  if (hg > ag) {
    h.w++; a.l++; h.pts += 3;
    h.form.push("W"); a.form.push("L");
  } else if (hg < ag) {
    a.w++; h.l++; a.pts += 3;
    h.form.push("L"); a.form.push("W");
  } else {
    h.d++; a.d++; h.pts++; a.pts++;
    h.form.push("D"); a.form.push("D");
  }
  h.form = h.form.slice(-6);
  a.form = a.form.slice(-6);
}

export const shortName = (name: string) => {
  const words = name.split(/\s+/);
  if (words.length === 1) return name.slice(0, 3).toUpperCase();
  return words.map((w) => w[0]).join("").slice(0, 3).toUpperCase();
};

export function clubOf(career: Career, id: string) {
  return career.clubs[id];
}

export function squadOf(career: Career, clubId: string): GPlayer[] {
  return (career.squads[clubId] ?? [])
    .map((id) => career.players[id])
    .filter((p): p is GPlayer => !!p);
}
