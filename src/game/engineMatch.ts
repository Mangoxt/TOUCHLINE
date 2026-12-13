import RealTimeEngine from "../engine/RealTimeEngine";
import type { MatchSnapshot, RealTimeMatchEvent, TacticalStyle, Tactics as EngineTactics } from "../engine/RealTimeEngine";
import Player from "../engine/Player";
import Team from "../engine/Team";
import { Position } from "../engine/enums/Position";
import type { Career, Fixture, GPlayer, MatchEvent, MatchResult, PendingIncident, PitchReplay, TeamMatchStats } from "../types";
import { formationById, type Slot } from "./formations";
import { hashSeed } from "./rng";
import { rollMatchIncidents } from "./incidents";
import type { SimOptions } from "./match";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const a20 = (v: number) => clamp(Math.round((v ?? 50) / 5), 1, 20);

/** Engine position for one formation slot. */
function slotPosition(slot: Slot): Position {
  const y = slot.y;
  switch (slot.role) {
    case "GK":
      return Position.GK;
    case "RB":
      return Position.RB;
    case "LB":
      return Position.LB;
    case "CB":
      return y < 42 ? Position.LCB : y > 58 ? Position.RCB : Position.CB;
    case "DM":
      return y < 42 ? Position.LDM : y > 58 ? Position.RDM : Position.DM;
    case "CM":
      return y < 38 ? Position.LCM : y > 62 ? Position.RCM : Position.CM;
    case "CAM":
      return y < 45 ? Position.LCOM : y > 55 ? Position.RCOM : Position.COM;
    case "RM":
      return Position.RM;
    case "LM":
      return Position.LM;
    case "RW":
      return Position.RW;
    case "LW":
      return Position.LW;
    case "FW":
    case "ST":
      return Position.ST;
    default:
      return Position.CM;
  }
}

/** A career player as an engine player, on the 1-20 attribute scale. */
function enginePlayer(p: GPlayer, slot: Slot, number: number): Player {
  const a = p.a ?? [];
  const g = (i: number, d = 50) => a20(a[i] ?? d);
  const fit = 0.9 + clamp(p.fitness ?? 90, 40, 100) / 1000;
  const at = (i: number, d = 50) => clamp(Math.round(g(i, d) * fit), 1, 20);
  const pace = at(0);
  const shooting = at(1);
  const passing = at(2);
  const dribbling = at(3);
  const defending = at(4);
  const physical = at(5);
  const finishing = at(6);
  const vision = at(8);
  const tackling = at(9);
  const reactions = at(10);
  const composure = at(11);
  const stamina = at(12);
  const strength = at(13);
  const acceleration = at(14);
  const agility = at(20);
  const longShots = at(21);
  const crossing = at(22);
  const control = at(23);
  const gkReflex = at(15);
  const gkHandle = at(16);
  const gkDive = at(17);
  const gkPos = at(18);
  const gkKick = at(19);

  const attributes = {
    aggression: Math.max(1, Math.round(tackling * 0.7)),
    anticipation: reactions,
    bravery: Math.max(1, Math.round(strength * 0.8)),
    composure,
    concentration: Math.max(1, Math.round((composure + reactions) / 2)),
    decisions: Math.max(1, Math.round((composure + vision) / 2)),
    determination: Math.max(1, Math.round((stamina + composure) / 2)),
    flair: dribbling,
    leadership: Math.max(1, Math.round((composure + vision) / 2) - 2),
    offTheBall: Math.max(1, Math.round((vision + pace) / 2)),
    positioning: Math.max(1, Math.round((defending + reactions) / 2)),
    teamwork: Math.max(1, Math.round((stamina + passing) / 2)),
    vision,
    workRate: stamina,
    acceleration,
    agility,
    balance: Math.max(1, Math.round((agility + strength) / 2)),
    jumpingReach: Math.max(1, Math.round(strength * 0.9)),
    naturalFitness: stamina,
    pace,
    stamina,
    strength,
    corners: Math.max(1, Math.round(crossing * 0.8)),
    crossing,
    dribbling,
    finishing,
    firstTouch: control,
    freeKickTaking: longShots,
    heading: Math.max(1, Math.round((strength + finishing) / 2)),
    longShots,
    longThrows: physical,
    marking: defending,
    passing,
    penaltyTaking: composure,
    tackling,
    technique: Math.max(1, Math.round((control + dribbling) / 2)),
    aerialReach: strength,
    commandOfArea: Math.max(1, Math.round((gkPos + strength) / 2)),
    communication: Math.max(1, Math.round((gkPos + composure) / 2)),
    eccentricity: 8,
    handling: gkHandle,
    oneOnOnes: gkPos,
    reflexes: gkReflex,
    rushingOut: gkDive,
    tendencyToPunch: 9,
    throwing: gkKick,
  };

  void shooting;
  return new Player({ name: p.name, number }, { height: 178 + (p.age % 7), weight: 74 }, attributes, slotPosition(slot));
}

/** Our tactics as the engine wants them. */
function engineTactics(t: Career["tactics"][string] | undefined): Partial<EngineTactics> {
  if (!t) return {};
  const style: TacticalStyle =
    t.pressing >= 70 ? "high_press" : t.mentality <= 1 ? "low_block" : t.tempo >= 66 ? "direct" : t.pressing >= 55 ? "possession" : "balanced";
  return {
    formation: t.formation,
    style,
    press: t.pressing,
    width: t.width,
    tempo: t.tempo,
    mentality: t.mentality <= 1 ? "defensive" : t.mentality >= 3 ? "attacking" : "balanced",
    defensiveLine: t.line,
    compactness: clamp(105 - t.width, 20, 90),
    focus: t.width >= 62 ? "wide" : "balanced",
  };
}

function buildTeam(career: Career, clubId: string, home: boolean): { team: Team; ids: string[] } {
  const t = career.tactics[clubId];
  const slots = formationById(t?.formation ?? "").slots;
  const lineup = (t?.lineup ?? []).slice(0, 11);
  const players: Player[] = [];
  const ids: string[] = [];
  while (ids.length < 11) {
    const i = ids.length;
    const gp = career.players[lineup[i]];
    const id = gp ? gp.id : `-${i}`;
    const p: GPlayer =
      gp ??
      ({
        id,
        clubId,
        name: "Oyuncu",
        pos: slots[i]?.role ?? "CM",
        line: slots[i]?.line ?? "MID",
        alt: [],
        nat: "TR",
        age: 25,
        foot: "R",
        ca: 50,
        pa: 50,
        a: [],
        value: 0,
        wage: 0,
        contract: 0,
        fitness: 90,
        morale: 70,
        form: 0,
        injury: 0,
        ban: 0,
        stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
        traits: [],
        listed: false,
      } as GPlayer);
    ids.push(id);
    players.push(enginePlayer(p, slots[i] ?? slots[0], i + 1));
  }
  const team = new Team(home, career.clubs[clubId]?.name ?? "Takım", players);
  return { team, ids };
}

/** Seedable random for the engine, so a match is the same in every browser. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pick = <T>(list: T[]) => T;

const GOAL_TEXT = [
  "GOL! {p} topu ağlara gönderdi!",
  "GOL! {p} köşeyi buldu!",
  "GOL! {p} ceza sahasında soğukkanlı bitirdi!",
  "GOL! {p} savunmanın arasından sıyrıldı ve attı!",
  "GOL! {p} kafayla fileleri havalandırdı!",
  "GOL! {p} kaleciyle karşı karşıya kaldı ve boş bırakmadı!",
];
const SAVE_TEXT = [
  "Kaleci {p}'nin şutunu çıkardı!",
  "{p} vurdu, kaleci büyük kurtarış yaptı!",
  "Kaleci {p}'nin şutunu direk dibinden tokatladı!",
  "{p} köşeyi zorladı, kaleci son anda çeldi!",
  "Muhteşem kurtarış! {p}'nin vuruşu filelere gitmedi.",
];
const MISS_TEXT = [
  "{p} şutu dışarı attı.",
  "{p} az farkla auta vurdu.",
  "{p} boş pozisyonda topu kaçırdı.",
  "{p} yandan vurdu, top auta gitti.",
  "{p} kaleyi tutturamadı.",
  "{p} acele etti, top tribünlere gitti.",
];
const CORNER_TEXT = ["{t} korner kazandı.", "Korner! {t} ceza sahasını dolduracak.", "{p} korneri kullanacak.", "Korner {t}."];
const OFFSIDE_TEXT = ["{p} ofsaytta kaldı.", "Ofsayt! {p} erken çıktı.", "{t} atağı ofsaytla kesildi."];
const YELLOW_TEXT = ["{p} sarı kart gördü.", "Hakem {p}'ye sarı kartı gösterdi.", "{p} sert müdahaleden sarı kartla cezalandırıldı."];
const RED_TEXT = ["{p} kırmızı kart gördü!", "Direkt kırmızı! {p} oyun dışı."];
const INJURY_TEXT = ["{p} yerde kaldı, sağlık ekibi geldi.", "{p} sakatlandı, devam edemiyor."];
const SUB_TEXT = ["{p} oyuna girdi, {q} çıktı.", "Değişiklik: {p} — {q}.", "{t} oyuncu değiştiriyor: {p} geliyor, {q} gidiyor."];
const PENALTY_TEXT = ["Penaltı! {p} topun başında.", "Hakem penaltı noktasını gösterdi!", "{t} penaltı kazandı."];
const AMBIENT_TEXT = [
  "{t} topu çeviriyor, sabırlı oynuyor.",
  "{p} pasıyla atağı sürüyor.",
  "{t} kanattan gelmeyi deniyor.",
  "{p} topu kazanmak için baskı yaptı.",
  "Oyun orta sahada sıkıştı.",
  "{t} hücuma çıkıyor.",
];

const fillText = (tpl: string, name: string, other: string, team: string) =>
  tpl.replace(/\{p\}/g, name).replace(/\{q\}/g, other).replace(/\{t\}/g, team);

const EVENT_TYPES = new Set<string>([
  "goal",
  "save",
  "miss",
  "blocked_shot",
  "corner",
  "offside",
  "foul",
  "yellow_card",
  "red_card",
  "injury",
  "substitution",
  "penalty",
  "shot",
  "half_time",
  "full_time",
]);

function isSide(side: string | undefined): side is "home" | "away" {
  return side === "home" || side === "away";
}

/** Simulate one half with the football engine and shape the output for the game.
 * The pitch view plays the recorded positions, so every move you see is real. */
export function engineMatch(career: Career, fx: Fixture, opts: SimOptions = {}): MatchResult {
  const second = (opts.from ?? 1) > 45;
  const seed = opts.seed ?? hashSeed(`${fx.id}:${career.season}:${second ? "h2" : "h1"}:${opts.shout ?? opts.shoutHome ?? "-"}`);
  const rng = seeded(seed ^ 0x9e3779b9);
  const pick: Pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  const teamName = (side: 0 | 1) => career.clubs[side === 0 ? fx.home : fx.away]?.name ?? "";

  const home = buildTeam(career, fx.home, true);
  const away = buildTeam(career, fx.away, false);
  const engine = new RealTimeEngine(home.team, away.team, {
    random: seeded(seed),
    tickSeconds: 0.25,
    matchLengthSeconds: second ? 2700 : 5400,
    homeTactics: engineTactics(career.tactics[fx.home]),
    awayTactics: engineTactics(career.tactics[fx.away]),
  });
  const snapshots = engine.simulate();

  const start = second ? 2700 : 0;
  const carry: [number, number] = opts.startScore ? [opts.startScore[0], opts.startScore[1]] : [0, 0];
  let hg = carry[0];
  let ag = carry[1];
  const events: MatchEvent[] = [];
  const scorers: MatchResult["scorers"] = [];
  const stats: [TeamMatchStats, TeamMatchStats] = [
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
  ];
  const cornerKeys = new Set<string>();
  const shooterOf = (e: RealTimeMatchEvent): string | undefined => e.player?.info.name;

  const push = (min: number, type: MatchEvent["type"], side: 0 | 1, text: string, playerId?: string, red?: boolean) => {
    // The score is filled in later, in match order, so no event runs ahead of the clock.
    events.push({ min, type, side, text, playerId, red, score: [0, 0] });
  };

  if (!second) push(0, "kickoff", 0, `${teamName(0)} maçı başlattı.`);

  for (const e of engine.events) {
    if (!EVENT_TYPES.has(e.type)) {
      continue;
    }
    const sec = start + Math.min(second ? 2700 : 5400, e.time);
    const min = clamp(Math.ceil(sec / 60), second ? 46 : 1, 90);

    if (e.type === "pass") continue;

    if (e.type === "shot") {
      if (!isSide(e.teamSide)) continue;
      const side = e.teamSide === "home" ? 0 : 1;
      stats[side].shots++;
      stats[side].chances++;
      // The engine's chance quality is not an xG value; scale it down to one.
      stats[side].xg += (e.chanceQuality ?? 0.2) * 0.22;
      continue;
    }

    if (e.type === "goal") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const name = shooterOf(e) ?? "Oyuncu";
      if (side === 0) hg++;
      else ag++;
      stats[side].onTarget++;
      const pid = side === 0 ? home.ids[Number(e.player?.info.number ?? 1) - 1] : away.ids[Number(e.player?.info.number ?? 1) - 1];
      if (pid) scorers.push({ playerId: pid, side, min });
      push(min, "goal", side, fillText(pick(GOAL_TEXT), name, "", teamName(side)), pid);
      continue;
    }

    if (e.type === "save") {
      const keeperSide: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const side: 0 | 1 = keeperSide === 0 ? 1 : 0;
      stats[side].onTarget++;
      const name = e.secondaryPlayer?.info.name ?? "Forvet";
      push(min, "save", side, fillText(pick(SAVE_TEXT), name, "", teamName(side)));
      continue;
    }

    if (e.type === "miss" || e.type === "blocked_shot") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const name = shooterOf(e) ?? "Forvet";
      push(min, "miss", side, fillText(pick(MISS_TEXT), name, "", teamName(side)));
      continue;
    }

    if (e.type === "corner") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const key = `${side}:${Math.floor(e.time / 6)}`;
      if (cornerKeys.has(key)) continue;
      cornerKeys.add(key);
      stats[side].corners++;
      const name = shooterOf(e) ?? "Oyuncu";
      push(min, "corner", side, fillText(pick(CORNER_TEXT), name, "", teamName(side)));
      continue;
    }

    if (e.type === "offside") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      stats[side].offsides = (stats[side].offsides ?? 0) + 1;
      const name = shooterOf(e) ?? "Oyuncu";
      push(min, "offside", side, fillText(pick(OFFSIDE_TEXT), name, "", teamName(side)));
      continue;
    }

    if (e.type === "foul") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      stats[side].fouls++;
      continue;
    }

    if (e.type === "yellow_card" || e.type === "red_card") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      stats[side].cards++;
      const name = shooterOf(e) ?? "Oyuncu";
      const red = e.type === "red_card";
      push(min, "card", side, fillText(pick(red ? RED_TEXT : YELLOW_TEXT), name, "", teamName(side)), undefined, red);
      continue;
    }

    if (e.type === "injury") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const name = shooterOf(e) ?? "Oyuncu";
      push(min, "injury", side, fillText(pick(INJURY_TEXT), name, "", teamName(side)));
      continue;
    }

    if (e.type === "substitution") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const name = shooterOf(e) ?? "Oyuncu";
      const other = e.secondaryPlayer?.info.name ?? "Oyuncu";
      push(min, "sub", side, fillText(pick(SUB_TEXT), name, other, teamName(side)));
      continue;
    }

    if (e.type === "penalty") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const name = shooterOf(e) ?? "Oyuncu";
      push(min, "penalty", side, fillText(pick(PENALTY_TEXT), name, "", teamName(side)));
      continue;
    }
  }

  // A little life between the big moments.
  const passesAll = engine.events.filter((e) => e.type === "pass");
  for (const e of passesAll) {
    if (rng() > 0.0035) continue;
    const sec = start + e.time;
    const min = clamp(Math.ceil(sec / 60), second ? 46 : 1, 90);
    const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
    push(min, "info", side, fillText(pick(AMBIENT_TEXT), e.player?.info.name ?? "Oyuncu", "", teamName(side)));
  }

  if (!second) push(45, "half", 0, `İlk yarı: ${hg}-${ag}.`);
  const addedTime = 2 + Math.floor(rng() * 4);
  push(90, "full", 0, `Maç sonu: ${teamName(0)} ${hg}-${ag} ${teamName(1)} (90+${addedTime}).`);

  // Possession is the share of match time each side had the ball.
  let posHome = 0;
  let posAway = 0;
  for (const s of snapshots) {
    const t = s.possession?.teamSide;
    if (t === "home") posHome++;
    else if (t === "away") posAway++;
  }
  const totalPoss = posHome + posAway;
  const poss = totalPoss > 0 ? Math.round((posHome / totalPoss) * 100) : 50;
  stats[0].possession = clamp(poss, 25, 75);
  stats[1].possession = 100 - stats[0].possession;
  stats[0].xg = Math.round(stats[0].xg * 10) / 10;
  stats[1].xg = Math.round(stats[1].xg * 10) / 10;

  const ratingsFor = (ids: string[], side: 0 | 1): Record<string, number> => {
    const conceded = side === 0 ? ag : hg;
    const won = side === 0 ? hg > ag : ag > hg;
    const drew = hg === ag;
    const goalsBy = new Map<string, number>();
    for (const s of scorers) if (s.side === side) goalsBy.set(s.playerId, (goalsBy.get(s.playerId) ?? 0) + 1);
    const out: Record<string, number> = {};
    for (const id of ids) {
      const p = career.players[id];
      if (!p) continue;
      let r = 6.25 + rng() * 0.85;
      r += (goalsBy.get(id) ?? 0) * 0.85;
      if (won) r += 0.28;
      else if (drew) r += 0.05;
      else r -= 0.18;
      if (conceded === 0) r += p.line === "GK" ? 0.45 : p.line === "DEF" ? 0.28 : 0.1;
      out[id] = Math.round(clamp(r, 5.0, 9.7) * 10) / 10;
    }
    return out;
  };

  const ratings = { home: ratingsFor(home.ids, 0), away: ratingsFor(away.ids, 1) };
  const pool = [
    ...Object.entries(ratings.home).map(([id, v]) => ({ id, v })),
    ...Object.entries(ratings.away).map(([id, v]) => ({ id, v })),
  ].sort((a, b) => b.v - a.v);

  const attendance = Math.round((career.clubs[fx.home]?.reputation ?? 70) ** 2 / 12) * 100;

  events.sort((a, b) => a.min - b.min);
  // Give every event the score at its own minute.
  let runH = carry[0];
  let runA = carry[1];
  for (const e of events) {
    if (e.type === "goal") {
      if (e.side === 0) runH++;
      else runA++;
    }
    e.score = [runH, runA];
  }

  const userSide = fx.home === career.clubId ? 0 : fx.away === career.clubId ? 1 : -1;
  let incidents: PendingIncident[] = [];
  if (opts.detailed && userSide >= 0) {
    const us = userSide === 0 ? hg : ag;
    const them = userSide === 0 ? ag : hg;
    incidents = rollMatchIncidents(career, rng as never, us < them);
  }

  return {
    fixtureId: fx.id,
    home: fx.home,
    away: fx.away,
    hg,
    ag,
    events,
    stats,
    scorers,
    ratings,
    motm: pool[0]?.id ?? null,
    attendance,
    addedTime,
    incidents,
    replay: packReplay(snapshots, [...home.ids, ...away.ids], start, second ? 2700 : 5400),
  };
}

/** Player and ball positions, packed for fast playback on the pitch. */
function packReplay(snaps: MatchSnapshot[], ids: string[], start: number, limit: number): PitchReplay {
  const step = 0.5;
  const stride = 2; // 2 ticks of 0.25 s
  const usable = snaps.filter((s) => s.time <= limit + 0.001);
  const frames = Math.max(1, Math.floor(usable.length / stride));
  const data = new Float32Array(frames * 47);
  const order = usable[0]?.players.map((p) => `${p.teamSide}:${p.id}`) ?? [];
  for (let f = 0; f < frames; f++) {
    const s = usable[f * stride] ?? usable[usable.length - 1];
    const off = f * 47;
    for (let i = 0; i < 22; i++) {
      const sp = s.players[i];
      data[off + i * 2] = sp?.x ?? 0;
      data[off + i * 2 + 1] = sp?.y ?? 0;
    }
    data[off + 44] = s.ball.x;
    data[off + 45] = s.ball.y;
    data[off + 46] = Math.hypot(s.ball.velocity.x, s.ball.velocity.y);
  }
  void order;
  void ids;
  return { start, step, frames, data };
}
