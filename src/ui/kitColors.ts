import type { GClub } from "../types";

export interface KitSpec {
  fill: string;
  trim: string;
  text: string;
}

export interface MatchKits {
  home: KitSpec;
  away: KitSpec;
  homeGk: KitSpec;
  awayGk: KitSpec;
}

const DEFAULT_HOME: [string, string] = ["#dc2626", "#ffffff"];
const DEFAULT_AWAY: [string, string] = ["#2563eb", "#ffffff"];

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isFinite(r) ? [r, g, b] : [128, 128, 128];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isFinite(r) ? [r, g, b] : [128, 128, 128];
  }
  return [128, 128, 128];
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Pick dark or light ink so text stays readable on any kit color. */
export function readable(hex: string): string {
  return luminance(hex) > 0.44 ? "#111827" : "#ffffff";
}

export function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

const GK_PALETTE: { fill: string; trim: string }[] = [
  { fill: "#eab308", trim: "#1f2937" },
  { fill: "#10b981", trim: "#064e3b" },
  { fill: "#f97316", trim: "#1f2937" },
  { fill: "#38bdf8", trim: "#0c4a6e" },
  { fill: "#a855f7", trim: "#ffffff" },
  { fill: "#f43f5e", trim: "#ffffff" },
];

function pickDistinctGk(avoid: string[]): KitSpec {
  let best = GK_PALETTE[0];
  let bestMinDist = -1;
  for (const cand of GK_PALETTE) {
    let minD = Infinity;
    for (const ref of avoid) {
      const d = colorDistance(cand.fill, ref);
      if (d < minD) minD = d;
    }
    if (minD > bestMinDist) {
      bestMinDist = minD;
      best = cand;
    }
  }
  return { fill: best.fill, trim: best.trim, text: readable(best.fill) };
}

/** Resolve home, away, and GK kits so outfield teams and goalkeepers never clash on pitch. */
export function resolveMatchKits(homeClub?: Pick<GClub, "colors"> | null, awayClub?: Pick<GClub, "colors"> | null): MatchKits {
  const hc = homeClub?.colors ?? DEFAULT_HOME;
  const ac = awayClub?.colors ?? DEFAULT_AWAY;

  const homePrimary = hc[0] || DEFAULT_HOME[0];
  const homeTrim = hc[1] || readable(homePrimary);
  const home: KitSpec = { fill: homePrimary, trim: homeTrim, text: readable(homePrimary) };

  const awayCandidates: [string, string][] = [
    [ac[0] || DEFAULT_AWAY[0], ac[1] || "#ffffff"],
    [ac[1] || "#f8fafc", ac[0] || "#1e293b"],
    ["#f8fafc", "#1e293b"],
    ["#0f172a", "#f8fafc"],
    ["#2563eb", "#ffffff"],
    ["#facc15", "#111827"],
  ];

  let awayPick = awayCandidates[0];
  if (colorDistance(homePrimary, awayPick[0]) < 155) {
    let bestD = -1;
    for (const cand of awayCandidates.slice(1)) {
      const d = colorDistance(homePrimary, cand[0]);
      if (d > bestD) {
        bestD = d;
        awayPick = cand;
      }
      if (d >= 230) break;
    }
  }

  const away: KitSpec = {
    fill: awayPick[0],
    trim: awayPick[1],
    text: readable(awayPick[0]),
  };

  const homeGk = pickDistinctGk([home.fill, away.fill]);
  const awayGk = pickDistinctGk([home.fill, away.fill, homeGk.fill]);

  return { home, away, homeGk, awayGk };
}
