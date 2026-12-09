/**
 * Builds data/world.json from the EA FC player CSV snapshot.
 *
 * Source: EA FC 27 career-mode player database (public CSV snapshot).
 * Run: bun run data
 */
import { mkdir } from "node:fs/promises";

const SRC = "data-raw/players.csv";
const OUT = "public/data/world.json";

type Row = Record<string, string>;

function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1) rows.push(row);
      row = [];
    } else if (c !== "\r") field += c;
  }
  if (field || row.length) {
    row.push(field);
    if (row.length > 1) rows.push(row);
  }
  const header = rows.shift()!;
  return rows.map((r) => {
    const o: Row = {};
    header.forEach((h, i) => (o[h] = (r[i] ?? "").trim()));
    return o;
  });
}

/** Leagues we ship, in menu order. name = name in the source data. */
const LEAGUES: {
  id: string;
  name: string;
  country: string;
  tier: number;
  source: string;
  clubs: number;
  rep: number;
}[] = [
  { id: "eng1", name: "Premier League", country: "England", tier: 1, source: "Premier League", clubs: 20, rep: 90 },
  { id: "eng2", name: "EFL Championship", country: "England", tier: 2, source: "EFL Championship", clubs: 24, rep: 70 },
  { id: "esp1", name: "LaLiga", country: "Spain", tier: 1, source: "LALIGA EA SPORTS", clubs: 20, rep: 86 },
  { id: "esp2", name: "LaLiga Hypermotion", country: "Spain", tier: 2, source: "LALIGA HYPERMOTION", clubs: 22, rep: 65 },
  { id: "ita1", name: "Serie A", country: "Italy", tier: 1, source: "Serie A Enilive", clubs: 20, rep: 85 },
  { id: "ita2", name: "Serie B", country: "Italy", tier: 2, source: "Serie BKT", clubs: 20, rep: 64 },
  { id: "ger1", name: "Bundesliga", country: "Germany", tier: 1, source: "Bundesliga", clubs: 18, rep: 85 },
  { id: "ger2", name: "2. Bundesliga", country: "Germany", tier: 2, source: "Bundesliga 2", clubs: 18, rep: 65 },
  { id: "fra1", name: "Ligue 1", country: "France", tier: 1, source: "Ligue 1 McDonald's", clubs: 18, rep: 82 },
  { id: "fra2", name: "Ligue 2", country: "France", tier: 2, source: "Ligue 2 BKT", clubs: 18, rep: 62 },
  { id: "ned1", name: "Eredivisie", country: "Netherlands", tier: 1, source: "Eredivisie", clubs: 18, rep: 76 },
  { id: "por1", name: "Liga Portugal", country: "Portugal", tier: 1, source: "Liga Portugal", clubs: 18, rep: 76 },
  { id: "tur1", name: "Süper Lig", country: "Türkiye", tier: 1, source: "Trendyol Süper Lig", clubs: 18, rep: 75 },
  { id: "bel1", name: "Pro League", country: "Belgium", tier: 1, source: "1A Pro League", clubs: 16, rep: 72 },
];

const POS_LINE: Record<string, "GK" | "DEF" | "MID" | "ATT"> = {
  GK: "GK",
  CB: "DEF", LB: "DEF", RB: "DEF", LWB: "DEF", RWB: "DEF",
  CDM: "MID", CM: "MID", CAM: "MID", LM: "MID", RM: "MID",
  LW: "ATT", RW: "ATT", CF: "ATT", ST: "ATT",
};

function num(v: string | undefined, fallback = 60) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

function ageOf(birthdate: string) {
  const m = /(\d{2})-(\d{2})-(\d{4})/.exec(birthdate) || /(\d{4})-(\d{2})-(\d{2})/.exec(birthdate);
  if (!m) return 24;
  const year = m[3].length === 4 ? Number(m[3]) : Number(m[1]);
  return Math.max(16, Math.min(42, 2026 - year));
}

/** Market value in EUR from rating and age. Same curve the game uses later. */
function valueOf(ovr: number, age: number) {
  const base = 7.2 * Math.pow(Math.max(2, ovr - 45), 4.32);
  const ageFactor = age <= 20 ? 1.55 : age <= 22 ? 1.42 : age <= 24 ? 1.22 : age <= 27 ? 1 : age <= 30 ? 0.62 : age <= 33 ? 0.42 : age <= 35 ? 0.24 : 0.1;
  return Math.max(50_000, Math.round((base * ageFactor) / 50_000) * 50_000);
}

const wageOf = (value: number) => Math.round((value * 0.15 + 250_000) / 10_000) * 10_000;

const text = await Bun.file(SRC).text();
const rows = parseCsv(text).filter((r) => r.gender === "Men's Football");
console.log(`rows: ${rows.length}`);

const leagues = [] as any[];
const clubs = [] as any[];
const players = [] as any[];

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Real kit colours for well known clubs. Unknown clubs get a stable palette colour. */
const CLUB_COLORS: Record<string, [string, string]> = {
  Arsenal: ["#EF0107", "#FFFFFF"],
  "Aston Villa": ["#670E36", "#95BFE5"],
  "AFC Bournemouth": ["#DA291C", "#000000"],
  Brentford: ["#E30613", "#FFFFFF"],
  Brighton: ["#0057B8", "#FFFFFF"],
  Chelsea: ["#034694", "#FFFFFF"],
  "Coventry City": ["#78D0F3", "#0B0B0B"],
  "Crystal Palace": ["#1B458F", "#C4122E"],
  Everton: ["#003399", "#FFFFFF"],
  Fulham: ["#FFFFFF", "#000000"],
  "Hull City": ["#F5A12D", "#000000"],
  Ipswich: ["#3A64A3", "#FFFFFF"],
  "Leeds United": ["#FFFFFF", "#1D428A"],
  Liverpool: ["#C8102E", "#00B2A9"],
  "Man City": ["#6CABDD", "#1C2C5B"],
  "Man Utd": ["#DA291C", "#FBE122"],
  "Newcastle Utd": ["#241F20", "#FFFFFF"],
  "Nott'm Forest": ["#DD0000", "#FFFFFF"],
  Sunderland: ["#EB172B", "#FFFFFF"],
  Spurs: ["#FFFFFF", "#132257"],
  "Real Madrid": ["#FFFFFF", "#FEBE10"],
  Barcelona: ["#A50044", "#004D98"],
  "Atlético Madrid": ["#CB3524", "#272E61"],
  "Athletic Club": ["#EE2523", "#FFFFFF"],
  "Real Sociedad": ["#0067B1", "#FFFFFF"],
  Sevilla: ["#D50000", "#FFFFFF"],
  "Real Betis": ["#00954C", "#FFFFFF"],
  Valencia: ["#FFFFFF", "#F7A600"],
  Villarreal: ["#FFE667", "#005187"],
  Juventus: ["#000000", "#FFFFFF"],
  Inter: ["#0068A8", "#000000"],
  "AC Milan": ["#FB090B", "#000000"],
  Napoli: ["#12A0D7", "#FFFFFF"],
  Roma: ["#8E1F2F", "#F0BC42"],
  Lazio: ["#87D8F7", "#FFFFFF"],
  Atalanta: ["#1E71B8", "#000000"],
  Fiorentina: ["#4B2A85", "#FFFFFF"],
  "FC Bayern München": ["#DC052D", "#0066B2"],
  "Borussia Dortmund": ["#FDE100", "#000000"],
  "Bayer 04 Leverkusen": ["#E32221", "#000000"],
  "RB Leipzig": ["#DD0741", "#001F47"],
  "Eintracht Frankfurt": ["#E1000F", "#000000"],
  "VfB Stuttgart": ["#FFFFFF", "#E32219"],
  "Paris Saint-Germain": ["#004170", "#DA291C"],
  "Olympique de Marseille": ["#2FAEE0", "#FFFFFF"],
  "AS Monaco": ["#E63312", "#FFFFFF"],
  "Olympique Lyonnais": ["#FFFFFF", "#DA001A"],
  "LOSC Lille": ["#E01E13", "#FFFFFF"],
  Ajax: ["#D2122E", "#FFFFFF"],
  PSV: ["#EE2223", "#FFFFFF"],
  Feyenoord: ["#FFFFFF", "#CC0000"],
  "SL Benfica": ["#E30613", "#FFFFFF"],
  "FC Porto": ["#00428C", "#FFFFFF"],
  "Sporting CP": ["#008057", "#FFFFFF"],
  Galatasaray: ["#A90432", "#FDB912"],
  Fenerbahçe: ["#FFED00", "#00285E"],
  Beşiktaş: ["#000000", "#FFFFFF"],
  "Club Brugge": ["#1B3D6D", "#000000"],
  Anderlecht: ["#5C2E91", "#FFFFFF"],
};

const usedClubIds = new Set<string>();

for (const lg of LEAGUES) {
  const pool = rows.filter((r) => r.league === lg.source);
  const byClub = new Map<string, Row[]>();
  for (const r of pool) {
    if (!r.club) continue;
    const arr = byClub.get(r.club) ?? [];
    arr.push(r);
    byClub.set(r.club, arr);
  }
  const ranked = [...byClub.entries()]
    .map(([name, list]) => {
      const ovrs = list.map((p) => num(p.overall_rating)).sort((a, b) => b - a);
      const top11 = ovrs.slice(0, 11);
      const avg = top11.reduce((a, b) => a + b, 0) / Math.max(1, top11.length);
      return { name, list, avg, size: list.length };
    })
    .filter((c) => c.size >= 14)
    .sort((a, b) => b.avg - a.avg)
    .slice(0, lg.clubs);

  const leagueClubs: string[] = [];
  for (const c of ranked) {
    let id = `c-${slug(c.name)}`;
    while (usedClubIds.has(id)) id = `${id}-x`;
    usedClubIds.add(id);
    leagueClubs.push(id);
    clubs.push({
      id,
      name: c.name,
      leagueId: lg.id,
      reputation: Math.round(Math.max(45, Math.min(95, c.avg - 12))),
      stadium: "",
      colors: [pickColor(c.name, 0), pickColor(c.name, 1)],
    });

    const squad = c.list
      .sort((a, b) => num(b.overall_rating) - num(a.overall_rating))
      .slice(0, 28);
    for (const p of squad) {
      const pos = (p.position || "CM").toUpperCase();
      const ovr = num(p.overall_rating);
      const age = ageOf(p.birthdate);
      players.push({
        id: `p-${p.player_id}`,
        name: p.common_name || `${p.first_name} ${p.last_name}`.trim(),
        clubId: id,
        pos,
        line: POS_LINE[pos] ?? "MID",
        alt: (p.alternate_positions || "")
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => POS_LINE[s])
          .slice(0, 3),
        nat: p.nationality,
        age,
        foot: p.preferred_foot === "Left" ? "L" : "R",
        ovr,
        pa: potentialOf(ovr, age),
        value: valueOf(ovr, age),
        wage: wageOf(valueOf(ovr, age)),
        num: num(p.height_cm) ? 0 : 0,
        a: [
          num(p.pace), num(p.shooting), num(p.passing), num(p.dribbling), num(p.defending), num(p.physicality),
          num(p.attacking_finishing), num(p.attacking_short_passing), num(p.mentality_vision),
          num(p.defending_standing_tackle), num(p.movement_reactions), num(p.mentality_composure),
          num(p.power_stamina), num(p.power_strength), num(p.movement_acceleration),
          num(p.goalkeeping_reflexes), num(p.goalkeeping_handling), num(p.goalkeeping_diving),
          num(p.goalkeeping_positioning), num(p.goalkeeping_kicking),
          num(p.movement_agility), num(p.power_long_shots), num(p.attacking_crossing), num(p.skill_ball_control),
        ],
        traits: (p.playstyles || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3),
      });
    }
  }
  leagues.push({
    id: lg.id,
    name: lg.name,
    country: lg.country,
    tier: lg.tier,
    reputation: lg.rep,
    clubIds: leagueClubs,
  });
}

function potentialOf(ovr: number, age: number) {
  const room = age <= 18 ? 12 : age <= 20 ? 9 : age <= 22 ? 6 : age <= 24 ? 3 : age <= 26 ? 1 : 0;
  return Math.min(99, ovr + room);
}

function pickColor(seed: string, which: number) {
  const real = CLUB_COLORS[seed];
  if (real) return real[which];
  const palette = [
    ["#d8192f", "#ffffff"], ["#0b57c4", "#ffffff"], ["#57a8e0", "#16305e"], ["#e0301e", "#f6c93e"],
    ["#2a3f8f", "#ffffff"], ["#ef3038", "#1b3f94"], ["#7b2436", "#39b8e8"], ["#12a05c", "#ffffff"],
    ["#f0b429", "#143c8c"], ["#b3123c", "#ffffff"], ["#4a4f57", "#e33342"], ["#1a76c9", "#ffffff"],
    ["#d81e2c", "#1a1a1a"], ["#c9a227", "#1b2740"], ["#6d3fa8", "#ffffff"], ["#0f8f7d", "#f3d250"],
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const pair = palette[h % palette.length];
  return pair[which];
}

await mkdir("public/data", { recursive: true });
const world = { generatedAt: new Date().toISOString().slice(0, 10), leagues, clubs, players };
await Bun.write(OUT, JSON.stringify(world));
console.log(`leagues ${leagues.length} clubs ${clubs.length} players ${players.length}`);
console.log(`size ${(JSON.stringify(world).length / 1024 / 1024).toFixed(2)} MB`);
