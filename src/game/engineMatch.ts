import RealTimeEngine from "../engine/RealTimeEngine";
import type {
  EngineShout,
  ScheduledDecision,
  TacticalStyle,
  Tactics as EngineTactics,
} from "../engine/RealTimeEngine";
import Player from "../engine/Player";
import Team from "../engine/Team";
import { Position } from "../engine/enums/Position";
import type {
  Career,
  Fixture,
  GPlayer,
  MatchDecision,
  MatchEvent,
  MatchResult,
  MatchShot,
  MatchSub,
  PendingIncident,
  PitchReplay,
  TeamMatchStats,
} from "../types";
import { fitFactor, roleRating } from "./core";
import { A, formationById, type Slot } from "./formations";
import { hashSeed } from "./rng";
import { rollMatchIncidents } from "./incidents";
import type { SimOptions } from "./match";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const a20 = (v: number) => clamp(Math.round(((v ?? 50) - 24) / 3.45), 1, 20);

/** Engine position for one formation slot. */
function slotPosition(slot: Slot): Position {
  const y = slot.y;
  switch (slot.role) {
    case "GK":
      return Position.GK;
    case "RB":
      return Position.RB;
    case "RWB":
      return Position.RWB;
    case "LB":
      return Position.LB;
    case "LWB":
      return Position.LWB;
    case "CB":
      return y < 42 ? Position.LCB : y > 58 ? Position.RCB : Position.CB;
    case "DM":
      return y < 42 ? Position.LDM : y > 58 ? Position.RDM : Position.DM;
    case "CM":
      return y < 38 ? Position.LCM : y > 62 ? Position.RCM : Position.CM;
    case "AM":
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
    case "CF":
    case "FW":
    case "ST":
      return Position.ST;
    default:
      return Position.CM;
  }
}

function slotForRole(role: string): Slot {
  switch (role) {
    case "GK":
      return { role: "GK", line: "GK", x: 5, y: 50 };
    case "LB":
    case "LWB":
      return { role, line: "DEF", x: 24, y: 16 };
    case "RB":
    case "RWB":
      return { role, line: "DEF", x: 24, y: 84 };
    case "CB":
      return { role: "CB", line: "DEF", x: 18, y: 50 };
    case "DM":
      return { role: "DM", line: "MID", x: 34, y: 50 };
    case "LM":
      return { role: "LM", line: "MID", x: 48, y: 16 };
    case "RM":
      return { role: "RM", line: "MID", x: 48, y: 84 };
    case "AM":
    case "CAM":
      return { role: "CAM", line: "MID", x: 64, y: 50 };
    case "LW":
      return { role: "LW", line: "ATT", x: 72, y: 18 };
    case "RW":
      return { role: "RW", line: "ATT", x: 72, y: 82 };
    case "CF":
    case "FW":
    case "ST":
      return { role: "ST", line: "ATT", x: 80, y: 50 };
    default:
      return { role: "CM", line: "MID", x: 46, y: 50 };
  }
}

/** Convert a career player into an engine player on the 1-20 scale, incorporating fit, fitness, morale, and form. */
function enginePlayer(p: GPlayer, slot: Slot, number: number): Player {
  const a = p.a ?? [];
  const fitRole = slot ? fitFactor(p, slot.role, slot.line) : 1;
  const fitnessMul = 0.88 + (clamp(p.fitness ?? 90, 35, 100) / 100) * 0.14;
  const moraleMul = 0.94 + (clamp(p.morale ?? 70, 20, 100) / 100) * 0.08;
  const formMul = 0.96 + (clamp(p.form ?? 50, 0, 100) / 100) * 0.08;
  const overallMul = clamp(fitRole * fitnessMul * moraleMul * formMul, 0.55, 1.15);

  const g = (i: number, d = 50) => a20(a[i] ?? d);
  const at = (i: number, d = 50) => clamp(Math.round(g(i, d) * overallMul), 1, 20);

  const pace = at(A.pace);
  const shooting = at(A.shooting);
  const passingBase = at(A.passing);
  const shortPass = at(A.shortPass);
  const dribbling = at(A.dribbling);
  const defending = at(A.defending);
  const physical = at(A.physical);
  const finishingBase = at(A.finishing);
  const longShotsBase = at(A.longShots);
  const vision = at(A.vision);
  const tackling = at(A.tackling);
  const reactions = at(A.reactions);
  const composure = at(A.composure);
  const stamina = at(A.stamina);
  const strength = at(A.strength);
  const acceleration = at(A.acceleration);
  const agility = at(A.agility);
  const crossing = at(A.crossing);
  const control = at(A.control);

  const gkReflex = at(A.gkReflex);
  const gkHandle = at(A.gkHandle);
  const gkDive = at(A.gkDive);
  const gkPos = at(A.gkPos);
  const gkKick = at(A.gkKick);

  const passing = clamp(Math.round((passingBase + shortPass) / 2), 1, 20);
  const finishing = clamp(Math.round(finishingBase * 0.7 + shooting * 0.3), 1, 20);
  const longShots = clamp(Math.round(longShotsBase * 0.65 + shooting * 0.35), 1, 20);

  const attributes = {
    aggression: Math.max(1, Math.round(tackling * 0.72)),
    anticipation: reactions,
    bravery: Math.max(1, Math.round(strength * 0.8)),
    composure,
    concentration: Math.max(1, Math.round((composure + reactions) / 2)),
    decisions: Math.max(1, Math.round((composure + vision) / 2)),
    determination: Math.max(1, Math.round((stamina + composure) / 2)),
    flair: dribbling,
    leadership: Math.max(1, Math.round((composure + vision) / 2) - 2),
    offTheBall: Math.max(1, Math.round((vision + pace) / 2)),
    positioning: slot.line === "GK" ? gkPos : Math.max(1, Math.round((defending + reactions) / 2)),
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
    penaltyTaking: clamp(Math.round((composure + finishing) / 2), 1, 20),
    tackling,
    technique: Math.max(1, Math.round((control + dribbling) / 2)),
    aerialReach: Math.max(1, Math.round((strength + gkPos) / 2)),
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

  return new Player({ name: p.name, number }, { height: 178 + (p.age % 7), weight: 74 }, attributes, slotPosition(slot));
}

function engineTactics(
  t: Career["tactics"][string] | undefined,
  shout?: EngineShout | null,
): Partial<EngineTactics> {
  if (!t) return shout !== undefined ? { shout } : {};
  const style: TacticalStyle =
    t.pressing >= 70
      ? "high_press"
      : t.mentality <= 1
        ? "low_block"
        : t.tempo >= 66
          ? "direct"
          : t.pressing >= 55
            ? "possession"
            : "balanced";
  return {
    formation: t.formation,
    style,
    press: t.pressing,
    width: t.width,
    tempo: t.tempo,
    mentality: t.mentality <= 1 ? "defensive" : t.mentality >= 3 ? "attacking" : "balanced",
    mentalityLevel: clamp(t.mentality, 0, 4),
    shout: shout ?? null,
    defensiveLine: t.line,
    compactness: clamp(105 - t.width, 20, 90),
    focus: t.width >= 62 ? "wide" : "balanced",
  };
}

interface BuiltTeam {
  team: Team;
  starterIds: string[];
  benchIds: string[];
  idByNum: Map<number, string>;
  numById: Map<string, number>;
  initialStamina: Record<string, number>;
}

function buildTeam(career: Career, clubId: string, home: boolean): BuiltTeam {
  const sideKey = home ? "home" : "away";
  const t = career.tactics[clubId];
  const slots = formationById(t?.formation ?? "").slots;
  const squadAll = (career.squads[clubId] ?? [])
    .map((id) => career.players[id])
    .filter((p): p is GPlayer => !!p && p.clubId === clubId);
  const healthy = squadAll.filter((p) => p.injury === 0 && p.ban === 0);

  const used = new Set<string>();
  const starters: (GPlayer | null)[] = new Array(11).fill(null);
  const rawLineup = (t?.lineup ?? []).slice(0, 11);

  for (let i = 0; i < 11; i++) {
    const gp = career.players[rawLineup[i] ?? ""];
    if (gp && gp.clubId === clubId && gp.injury === 0 && gp.ban === 0 && !used.has(gp.id)) {
      starters[i] = gp;
      used.add(gp.id);
    }
  }

  // Fill any missing/injured/banned starter slot with best available healthy player (AI & emergency human guard).
  const candidatePool = healthy.length >= 11 ? healthy : squadAll;
  const rawBenchFirst = (t?.bench ?? [])
    .map((id) => career.players[id])
    .filter((p): p is GPlayer => !!p && p.clubId === clubId && p.injury === 0 && p.ban === 0);

  for (let i = 0; i < 11; i++) {
    if (starters[i]) continue;
    const slot = slots[i] ?? slots[0];
    let best: GPlayer | null = null;
    let bestScore = -1;
    // Prefer bench options first, then full healthy squad.
    const pool = [...rawBenchFirst, ...candidatePool];
    for (const p of pool) {
      if (used.has(p.id)) continue;
      if (p.injury > 0 || p.ban > 0) {
        if (healthy.length >= 11) continue;
      }
      const score = roleRating(p, slot.role) * fitFactor(p, slot.role, slot.line);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      starters[i] = best;
      used.add(best.id);
    }
  }

  // Build real bench up to 8 healthy eligible players (never fake "Bench").
  const benchPlayers: GPlayer[] = [];
  for (const bp of rawBenchFirst) {
    if (benchPlayers.length >= 8) break;
    if (used.has(bp.id)) continue;
    used.add(bp.id);
    benchPlayers.push(bp);
  }
  if (benchPlayers.length < 8) {
    const rest = healthy.filter((p) => !used.has(p.id)).sort((a, b) => b.ca - a.ca);
    const hasGk = benchPlayers.some((p) => p.line === "GK");
    if (!hasGk) {
      const gk = rest.find((p) => p.line === "GK");
      if (gk) {
        used.add(gk.id);
        benchPlayers.push(gk);
      }
    }
    for (const p of rest) {
      if (benchPlayers.length >= 8) break;
      if (used.has(p.id)) continue;
      used.add(p.id);
      benchPlayers.push(p);
    }
  }

  const starterIds: string[] = [];
  const benchIds: string[] = [];
  const enginePlayers: Player[] = [];
  const idByNum = new Map<number, string>();
  const numById = new Map<string, number>();
  const initialStamina: Record<string, number> = {};

  for (let i = 0; i < 11; i++) {
    const num = i + 1;
    const slot = slots[i] ?? slots[0];
    const gp = starters[i];
    if (gp) {
      starterIds.push(gp.id);
      idByNum.set(num, gp.id);
      numById.set(gp.id, num);
      initialStamina[`${sideKey}:${num}`] = clamp(Math.round(55 + clamp(gp.fitness ?? 90, 30, 100) * 0.45), 65, 100);
      enginePlayers.push(enginePlayer(gp, slot, num));
    } else {
      const fallbackId = `-${clubId}-${i}`;
      const dummy = {
        id: fallbackId,
        clubId,
        name: "Genç Oyuncu",
        pos: slot.role,
        line: slot.line,
        alt: [],
        nat: "TR",
        age: 19,
        foot: "R",
        ca: 52,
        pa: 58,
        a: [],
        value: 50000,
        wage: 5000,
        contract: 2028,
        fitness: 90,
        morale: 70,
        form: 50,
        injury: 0,
        ban: 0,
        stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
        traits: [],
        listed: false,
      } as GPlayer;
      starterIds.push(fallbackId);
      idByNum.set(num, fallbackId);
      numById.set(fallbackId, num);
      initialStamina[`${sideKey}:${num}`] = 95;
      enginePlayers.push(enginePlayer(dummy, slot, num));
    }
  }

  benchPlayers.forEach((gp, idx) => {
    const num = 12 + idx;
    benchIds.push(gp.id);
    idByNum.set(num, gp.id);
    numById.set(gp.id, num);
    initialStamina[`${sideKey}:${num}`] = clamp(Math.round(55 + clamp(gp.fitness ?? 90, 30, 100) * 0.45), 65, 100);
    enginePlayers.push(enginePlayer(gp, slotForRole(gp.pos), num));
  });

  const team = new Team(home, career.clubs[clubId]?.name ?? "Takım", enginePlayers);
  return { team, starterIds, benchIds, idByNum, numById, initialStamina };
}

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
const GOAL_ASSIST_TEXT = [
  "GOL! {q} ara pasıyla buluşturdu, {p} affetmedi!",
  "GOL! {q} asist yaptı, {p} topu köşeye yolladı!",
  "GOL! {q} nefis çevirdi, {p} ağları sarstı!",
];
const SAVE_TEXT = [
  "Kaleci {q}, {p}'nin şutunu çıkardı!",
  "{p} vurdu, kaleci {q} harika kurtarış yaptı!",
  "Kaleci {q}, {p}'nin vuruşunu direk dibinden tokatladı!",
  "{p} köşeyi zorladı, {q} son anda çeldi!",
];
const MISS_TEXT = [
  "{p} şutunda çerçeveyi bulamadı.",
  "{p} az farkla auta vurdu.",
  "{p} boş pozisyonda topu dışarı gönderdi.",
  "{p} yandan vurdu, top auta gitti.",
  "{p} kale önünde iyi vuramadı.",
];
const BLOCKED_TEXT = [
  "{p} vuruşu savunmadan döndü ({q} engelledi).",
  "{q} kritik anda araya girdi, {p}'nin şutunu bloke etti!",
];
const WOODWORK_TEXT = [
  "Direkten döndü! {p} şanssız, top direkten oyun alanına döndü!",
  "Çatalı sarstı! {p}'nin sert şutu direkten sekip çıktı!",
];
const CORNER_TEXT = [
  "{t} korner kazandı.",
  "Korner! {t} ceza sahasını dolduruyor.",
  "{p} köşe vuruşunu kullanacak.",
];
const OFFSIDE_TEXT = [
  "{p} ofsaytta kaldı.",
  "Ofsayt! {p} savunmanın arkasına erken sarktı.",
  "{t} atağı ofsayt bayrağıyla kesildi.",
];
const YELLOW_TEXT = [
  "{p} sarı kart gördü.",
  "Hakem {p}'ye sarı kartı gösterdi.",
  "{p} sert müdahale sonrası sarı kartla cezalandırıldı.",
];
const SECOND_YELLOW_TEXT = [
  "İkinci sarıdan kırmızı kart! {p} oyun dışı kaldı!",
];
const RED_TEXT = [
  "Direkt kırmızı kart! {p} takımını 10 kişi bıraktı!",
];
const INJURY_KNOCK_TEXT = [
  "{p} hafif bir darbe aldı ancak oyuna devam ediyor.",
  "{p} sekerek ayağa kalktı.",
];
const INJURY_FORCED_TEXT = [
  "{p} sakatlandı, oyuna devam edemeyecek!",
  "Sağlık ekibi sahada: {p} sakatlık nedeniyle kenara geliyor.",
];
const SUB_TEXT = [
  "{p} oyuna girdi, {q} kenara geldi.",
  "Değişiklik ({t}): {p} — {q}.",
];
const AMBIENT_TEXT = [
  "{t} paslarla oyunu kontrol ediyor.",
  "{p} boş alan arayışında pasını verdi.",
  "{t} kanatlardan hücum genişliği arıyor.",
  "{p} rakibine önde baskı uyguladı.",
];

const fillText = (tpl: string, name: string, other: string, team: string) =>
  tpl.replace(/\{p\}/g, name).replace(/\{q\}/g, other).replace(/\{t\}/g, team);

function isSide(side: string | undefined): side is "home" | "away" {
  return side === "home" || side === "away";
}

/** Run the unified full-match football simulation engine and shape all events, shots, stats, and replay data. */
export function engineMatch(career: Career, fx: Fixture, opts: SimOptions = {}): MatchResult {
  const seed = opts.seed ?? hashSeed(`${fx.id}:${career.season}:${fx.home}:${fx.away}`);
  const rng = seeded(seed ^ 0x9e3779b9);
  const pick: Pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  const teamName = (side: 0 | 1) => career.clubs[side === 0 ? fx.home : fx.away]?.name ?? "";

  const home = buildTeam(career, fx.home, true);
  const away = buildTeam(career, fx.away, false);
  const decisions: MatchDecision[] = [...(opts.decisions ?? [])].sort((a, b) => a.atSec - b.atSec);

  const initShoutHome: EngineShout | null =
    opts.shoutHome ?? (fx.home === career.clubId ? opts.shout ?? null : null);
  const initShoutAway: EngineShout | null =
    opts.shoutAway ?? (fx.away === career.clubId ? opts.shout ?? null : null);

  const scheduledDecisions: ScheduledDecision[] = decisions.map((d) => {
    const inferredSide: 0 | 1 = d.side ?? (career.clubId === fx.away ? 1 : 0);
    const sideStr: "home" | "away" = inferredSide === 0 ? "home" : "away";
    const numMap = inferredSide === 0 ? home.numById : away.numById;
    return {
      atSec: d.atSec,
      atHalfTime: d.atHalfTime,
      side: sideStr,
      outNumber: d.outId ? numMap.get(d.outId) : undefined,
      inNumber: d.inId ? numMap.get(d.inId) : undefined,
      shout: d.shout,
      mentalityLevel: d.mentality,
      press: d.pressing,
      tempo: d.tempo,
    };
  });

  const homeSlots = formationById(career.tactics[fx.home]?.formation ?? "4-4-2").slots;
  const awaySlots = formationById(career.tactics[fx.away]?.formation ?? "4-4-2").slots;

  const engine = new RealTimeEngine(home.team, away.team, {
    random: seeded(seed),
    homeShape: homeSlots.map((s) => ({ x: s.x, y: s.y })),
    awayShape: awaySlots.map((s) => ({ x: s.x, y: s.y })),
    tickSeconds: 0.25,
    matchLengthSeconds: 5400,
    homeTactics: engineTactics(career.tactics[fx.home], initShoutHome),
    awayTactics: engineTactics(career.tactics[fx.away], initShoutAway),
    autoSubHome: opts.autoSubHome ?? fx.home !== career.clubId,
    autoSubAway: opts.autoSubAway ?? fx.away !== career.clubId,
    recordSnapshots: false,
    replayStepSeconds: 0.25,
    homeAdvantage: 0.035,
    initialStamina: { ...home.initialStamina, ...away.initialStamina },
    scheduledDecisions,
  });

  engine.simulate();
  const compactReplay = engine.getCompactReplay();
  const possSummary = engine.getPossessionSummary();
  const engineStamina = engine.getFinalStamina();

  const rawHalfEvent = engine.events.find((e) => e.type === "half_time");
  const rawFullEvent = engine.events.find((e) => e.type === "full_time");
  const halfEndSec = Math.round(rawHalfEvent?.time ?? compactReplay.halfSec ?? 2760);
  const fullEndSec = Math.round(rawFullEvent?.time ?? compactReplay.fullSec ?? 5580);
  const halfAddedTime = clamp(Math.round((halfEndSec - 2700) / 60), 1, 6);
  const addedTime = clamp(Math.round((fullEndSec - halfEndSec - 2700) / 60), 1, 8);

  const idOf = (side: 0 | 1, number?: number): string | undefined => {
    if (!number) return undefined;
    return (side === 0 ? home.idByNum : away.idByNum).get(Number(number));
  };

  const toClock = (t: number, period2: boolean): { min: number; sec: number; added?: number } => {
    const sec = Math.round(t);
    if (!period2) {
      if (t <= 2700) return { min: clamp(Math.ceil(t / 60), 1, 45), sec };
      return { min: 45, sec, added: clamp(Math.ceil((t - 2700) / 60), 1, 6) };
    }
    const sec2 = Math.max(halfEndSec + 1, sec);
    const p2 = Math.max(0, t - halfEndSec);
    if (p2 <= 2700) return { min: clamp(45 + Math.ceil(p2 / 60), 46, 90), sec: sec2 };
    return { min: 90, sec: sec2, added: clamp(Math.ceil((p2 - 2700) / 60), 1, 8) };
  };

  let hg = 0;
  let ag = 0;
  const events: MatchEvent[] = [];
  const scorers: MatchResult["scorers"] = [];
  const shots: MatchShot[] = [];
  const subs: MatchSub[] = [];
  const stats: [TeamMatchStats, TeamMatchStats] = [
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
  ];

  const goalsBy = new Map<string, number>();
  const assistsBy = new Map<string, number>();
  const savesBy = new Map<string, number>();
  const sotBy = new Map<string, number>();
  const woodworkBy = new Map<string, number>();
  const yellowBy = new Map<string, number>();
  const redBy = new Map<string, number>();
  const participated = new Set<string>([...home.starterIds, ...away.starterIds]);

  const cornerKeys = new Set<string>();
  const pendingShot: [MatchShot | null, MatchShot | null] = [null, null];
  let inPeriod2 = false;

  const push = (
    item: Omit<MatchEvent, "score">,
  ) => {
    events.push({ ...item, score: [0, 0] });
  };

  push({ min: 0, sec: 0, type: "kickoff", side: 0, text: `${teamName(0)} — ${teamName(1)} karşılaşması başladı.` });

  for (const e of engine.events) {
    if (e.type === "half_time") {
      inPeriod2 = true;
      push({
        min: 45,
        sec: halfEndSec,
        added: halfAddedTime,
        type: "half",
        side: 0,
        text: `İlk yarı sona erdi: ${teamName(0)} ${e.score.home}-${e.score.away} ${teamName(1)}.`,
      });
      continue;
    }

    if (e.type === "full_time") {
      continue;
    }

    const { min, sec, added } = toClock(e.time, inPeriod2);

    if (e.type === "shot") {
      if (!isSide(e.teamSide)) continue;
      const side: 0 | 1 = e.teamSide === "home" ? 0 : 1;
      const playerId = idOf(side, e.player?.info.number);
      const playerName = e.player?.info.name ?? "Oyuncu";
      const xg = clamp(Math.round((e.chanceQuality ?? 0.28) * 30) / 100, 0.02, 0.58);
      stats[side].shots++;
      stats[side].chances++;
      stats[side].xg += xg;
      pendingShot[side] = {
        min,
        sec,
        side,
        x: Math.round(e.position.x * 10) / 10,
        y: Math.round(e.position.y * 10) / 10,
        xg,
        outcome: "miss",
        playerId,
        playerName,
      };
      continue;
    }

    if (e.type === "goal") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const isPenalty = e.outcome === "penalty_goal";
      const playerId = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Oyuncu";
      const assistId = !isPenalty && e.secondaryPlayer ? idOf(side, e.secondaryPlayer.info.number) : undefined;
      const assistName = !isPenalty && assistId ? e.secondaryPlayer?.info.name : undefined;

      if (side === 0) hg++;
      else ag++;

      const pending = pendingShot[side];
      pendingShot[side] = null;
      if (isPenalty) {
        stats[side].shots++;
        stats[side].chances++;
        stats[side].xg += 0.76;
        shots.push({
          min,
          sec,
          side,
          x: side === 0 ? 94 : 11,
          y: 34,
          xg: 0.76,
          outcome: "goal",
          playerId,
          playerName: name,
        });
      } else if (pending) {
        shots.push({ ...pending, outcome: "goal" });
      } else {
        shots.push({
          min,
          sec,
          side,
          x: Math.round(e.position.x * 10) / 10,
          y: Math.round(e.position.y * 10) / 10,
          xg: 0.22,
          outcome: "goal",
          playerId,
          playerName: name,
        });
      }
      stats[side].onTarget++;

      if (playerId) {
        scorers.push({ playerId, assistId, side, min, sec, penalty: isPenalty || undefined });
        goalsBy.set(playerId, (goalsBy.get(playerId) ?? 0) + 1);
      }
      if (assistId && assistId !== playerId) {
        assistsBy.set(assistId, (assistsBy.get(assistId) ?? 0) + 1);
      }

      const text = isPenalty
        ? `GOL! ${name} penaltı atışını gole çevirdi!`
        : assistName
          ? fillText(pick(GOAL_ASSIST_TEXT), name, assistName, teamName(side))
          : fillText(pick(GOAL_TEXT), name, "", teamName(side));

      push({
        min,
        sec,
        added,
        type: "goal",
        side,
        playerId,
        assistId: assistId !== playerId ? assistId : undefined,
        secondaryPlayerId: assistId !== playerId ? assistId : undefined,
        xg: pending?.xg ?? (isPenalty ? 0.76 : undefined),
        outcome: e.outcome,
        text,
      });
      continue;
    }

    if (e.type === "save") {
      const keeperSide: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const shooterSide: 0 | 1 = keeperSide === 0 ? 1 : 0;
      const gkId = idOf(keeperSide, e.player?.info.number);
      const gkName = e.player?.info.name ?? "Kaleci";
      const shooterId = idOf(shooterSide, e.secondaryPlayer?.info.number);
      const shooterName = e.secondaryPlayer?.info.name ?? "Forvet";

      stats[shooterSide].onTarget++;
      const pending = pendingShot[shooterSide];
      pendingShot[shooterSide] = null;
      if (pending) {
        shots.push({ ...pending, outcome: "save" });
      }
      if (gkId) savesBy.set(gkId, (savesBy.get(gkId) ?? 0) + 1);
      if (shooterId) sotBy.set(shooterId, (sotBy.get(shooterId) ?? 0) + 1);

      push({
        min,
        sec,
        added,
        type: "save",
        side: shooterSide,
        playerId: shooterId,
        secondaryPlayerId: gkId,
        xg: pending?.xg,
        outcome: e.outcome,
        text: fillText(pick(SAVE_TEXT), shooterName, gkName, teamName(shooterSide)),
      });
      continue;
    }

    if (e.type === "woodwork") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const shooterId = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Forvet";
      const pending = pendingShot[side];
      pendingShot[side] = null;
      if (pending) {
        shots.push({ ...pending, outcome: "woodwork" });
      }
      if (shooterId) woodworkBy.set(shooterId, (woodworkBy.get(shooterId) ?? 0) + 1);

      push({
        min,
        sec,
        added,
        type: "woodwork",
        side,
        playerId: shooterId,
        xg: pending?.xg,
        outcome: "woodwork",
        text: fillText(pick(WOODWORK_TEXT), name, "", teamName(side)),
      });
      continue;
    }

    if (e.type === "miss") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const shooterId = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Forvet";
      const pending = pendingShot[side];
      pendingShot[side] = null;
      if (pending) {
        shots.push({ ...pending, outcome: "miss" });
      }
      push({
        min,
        sec,
        added,
        type: "miss",
        side,
        playerId: shooterId,
        xg: pending?.xg,
        outcome: e.outcome,
        text: fillText(pick(MISS_TEXT), name, "", teamName(side)),
      });
      continue;
    }

    if (e.type === "blocked_shot") {
      // In RealTimeEngine, e.player is the defending blocker and e.secondaryPlayer is the shooter.
      const blockerSide: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const shooterSide: 0 | 1 = blockerSide === 0 ? 1 : 0;
      const blockerId = idOf(blockerSide, e.player?.info.number);
      const blockerName = e.player?.info.name ?? "Savunma";
      const shooterId = idOf(shooterSide, e.secondaryPlayer?.info.number);
      const shooterName = e.secondaryPlayer?.info.name ?? "Forvet";

      const pending = pendingShot[shooterSide];
      pendingShot[shooterSide] = null;
      if (pending) {
        shots.push({ ...pending, outcome: "blocked" });
      } else {
        stats[shooterSide].shots++;
        stats[shooterSide].chances++;
        const xg = clamp(Math.round((e.chanceQuality ?? 0.22) * 24) / 100, 0.02, 0.40);
        stats[shooterSide].xg += xg;
        shots.push({
          min,
          sec,
          side: shooterSide,
          x: Math.round(e.position.x * 10) / 10,
          y: Math.round(e.position.y * 10) / 10,
          xg,
          outcome: "blocked",
          playerId: shooterId,
          playerName: shooterName,
        });
      }

      push({
        min,
        sec,
        added,
        type: "miss",
        side: shooterSide,
        playerId: shooterId,
        secondaryPlayerId: blockerId,
        xg: pending?.xg,
        outcome: "blocked",
        text: fillText(pick(BLOCKED_TEXT), shooterName, blockerName, teamName(shooterSide)),
      });
      continue;
    }

    if (e.type === "penalty") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const defSide: 0 | 1 = side === 0 ? 1 : 0;
      const takerId = idOf(side, e.player?.info.number);
      const takerName = e.player?.info.name ?? "Oyuncu";
      const gkId = e.secondaryPlayer ? idOf(defSide, e.secondaryPlayer.info.number) : undefined;
      const gkName = e.secondaryPlayer?.info.name ?? "Kaleci";

      if (e.outcome === "miss") {
        stats[side].shots++;
        stats[side].chances++;
        stats[side].xg += 0.76;
        shots.push({ min, sec, side, x: side === 0 ? 94 : 11, y: 34, xg: 0.76, outcome: "miss", playerId: takerId, playerName: takerName });
        push({
          min,
          sec,
          added,
          type: "penalty",
          side,
          playerId: takerId,
          xg: 0.76,
          outcome: "miss",
          text: `Penaltı kaçtı! ${takerName} topu dışarı gönderdi!`,
        });
      } else if (e.outcome === "save" || e.outcome === "save_rebound") {
        stats[side].shots++;
        stats[side].onTarget++;
        stats[side].chances++;
        stats[side].xg += 0.76;
        if (gkId) savesBy.set(gkId, (savesBy.get(gkId) ?? 0) + 1);
        shots.push({ min, sec, side, x: side === 0 ? 94 : 11, y: 34, xg: 0.76, outcome: "save", playerId: takerId, playerName: takerName });
        push({
          min,
          sec,
          added,
          type: "penalty",
          side,
          playerId: takerId,
          secondaryPlayerId: gkId,
          xg: 0.76,
          outcome: e.outcome,
          text: `Penaltı kurtarıldı! Kaleci ${gkName}, ${takerName}'nin vuruşunu çıkardı!`,
        });
      } else {
        push({
          min,
          sec: Math.max(0, sec - 1),
          added,
          type: "penalty",
          side,
          playerId: takerId,
          xg: 0.76,
          outcome: "awarded",
          text: `Hakem penaltı noktasını gösterdi! ${takerName} topun başında.`,
        });
      }
      continue;
    }

    if (e.type === "corner") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const key = `${side}:${Math.floor(e.time / 6)}`;
      if (cornerKeys.has(key)) continue;
      cornerKeys.add(key);
      stats[side].corners++;
      const takerId = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Oyuncu";
      push({ min, sec, added, type: "corner", side, playerId: takerId, text: fillText(pick(CORNER_TEXT), name, "", teamName(side)) });
      continue;
    }

    if (e.type === "offside") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      stats[side].offsides = (stats[side].offsides ?? 0) + 1;
      const pid = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Oyuncu";
      push({ min, sec, added, type: "offside", side, playerId: pid, text: fillText(pick(OFFSIDE_TEXT), name, "", teamName(side)) });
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
      const pid = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Oyuncu";
      const slot = e.playerId ? engine.getPlayerSlot(e.playerId) : -1;
      const red = e.type === "red_card";
      if (pid) {
        if (red) redBy.set(pid, 1);
        else yellowBy.set(pid, (yellowBy.get(pid) ?? 0) + 1);
      }
      const tpl = red
        ? e.outcome === "second_yellow"
          ? SECOND_YELLOW_TEXT
          : RED_TEXT
        : YELLOW_TEXT;
      push({
        min,
        sec,
        added,
        type: "card",
        side,
        playerId: pid,
        red,
        slot: slot >= 0 ? slot : undefined,
        outcome: e.outcome,
        text: fillText(pick(tpl), name, "", teamName(side)),
      });
      continue;
    }

    if (e.type === "injury") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const pid = idOf(side, e.player?.info.number);
      const name = e.player?.info.name ?? "Oyuncu";
      const slot = e.playerId ? engine.getPlayerSlot(e.playerId) : -1;
      const forced = e.outcome === "forced";
      const injuryWeeks = forced ? 1 + Math.floor(rng() * 5) : undefined;
      push({
        min,
        sec,
        added,
        type: "injury",
        side,
        playerId: pid,
        slot: slot >= 0 ? slot : undefined,
        injuryWeeks,
        outcome: e.outcome,
        text: fillText(pick(forced ? INJURY_FORCED_TEXT : INJURY_KNOCK_TEXT), name, "", teamName(side)),
      });
      continue;
    }

    if (e.type === "substitution") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const inId = idOf(side, e.player?.info.number);
      const outId = idOf(side, e.secondaryPlayer?.info.number);
      const inName = e.player?.info.name ?? "Oyuncu";
      const outName = e.secondaryPlayer?.info.name ?? "Oyuncu";
      const slot = e.playerId ? engine.getPlayerSlot(e.playerId) : -1;
      if (inId) participated.add(inId);
      if (outId && inId) {
        subs.push({ min, sec, side, slot, outId, inId });
      }
      push({
        min,
        sec,
        added,
        type: "sub",
        side,
        playerId: inId,
        secondaryPlayerId: outId,
        slot,
        outcome: e.outcome,
        text: fillText(pick(SUB_TEXT), inName, outName, teamName(side)),
      });
      continue;
    }

    if (e.type === "tactical_change") {
      const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
      const reason = e.outcome;
      let text = `${teamName(side)} kenar yönetiminden taktik uyarısı.`;
      if (reason === "press") text = `${teamName(side)} ön alanda presi artırıyor!`;
      else if (reason === "calm") text = `${teamName(side)} tempoyu düşürüp pas oyunuyla oyunu sakinleştiriyor.`;
      else if (reason === "hold") text = `${teamName(side)} savunma güvenliğini ön planda tutuyor.`;
      else if (reason === "push") text = `${teamName(side)} hücuma daha fazla oyuncuyla yükleniyor!`;
      push({ min, sec, added, type: "info", side, outcome: reason, text });
    }
  }

  // Ambient live commentary between key actions (dedicated RNG stream so later P2 decisions never shift P1 events).
  const ambientRng = seeded(seed ^ 0x517cc1b7);
  const ambientPick: Pick = (list) => list[Math.floor(ambientRng() * list.length) % list.length];
  let lastAmbientSec = -90;
  for (const e of engine.events) {
    if (e.type !== "pass") continue;
    if (Math.abs(e.time - halfEndSec) < 25 || e.time > fullEndSec - 20) continue;
    if (e.time - lastAmbientSec < 220) continue;
    if (ambientRng() > 0.008) continue;
    lastAmbientSec = e.time;
    const isP2 = e.time > halfEndSec;
    const { min, sec, added } = toClock(e.time, isP2);
    const side: 0 | 1 = e.teamSide === "away" ? 1 : 0;
    push({
      min,
      sec,
      added,
      type: "info",
      side,
      text: fillText(ambientPick(AMBIENT_TEXT), e.player?.info.name ?? "Oyuncu", "", teamName(side)),
    });
  }

  push({
    min: 90,
    sec: fullEndSec,
    added: addedTime,
    type: "full",
    side: 0,
    text: `Maç sonu: ${teamName(0)} ${hg}-${ag} ${teamName(1)} (90+${addedTime}).`,
  });

  stats[0].possession = possSummary.homePct;
  stats[1].possession = 100 - possSummary.homePct;
  stats[0].xg = Math.round(stats[0].xg * 10) / 10;
  stats[1].xg = Math.round(stats[1].xg * 10) / 10;

  const ratingsFor = (ids: string[], side: 0 | 1): Record<string, number> => {
    const conceded = side === 0 ? ag : hg;
    const won = side === 0 ? hg > ag : ag > hg;
    const drew = hg === ag;
    const out: Record<string, number> = {};
    for (const id of ids) {
      if (!participated.has(id)) continue;
      const p = career.players[id];
      if (!p) continue;
      let r = 6.3 + rng() * 0.55;
      r += (goalsBy.get(id) ?? 0) * 0.95;
      r += (assistsBy.get(id) ?? 0) * 0.55;
      r += Math.min(0.65, (savesBy.get(id) ?? 0) * 0.16);
      r += Math.min(0.3, (sotBy.get(id) ?? 0) * 0.09);
      r += (woodworkBy.get(id) ?? 0) * 0.22;
      r -= (yellowBy.get(id) ?? 0) * 0.25;
      if (redBy.has(id)) r -= 1.1;
      if (won) r += 0.3;
      else if (drew) r += 0.05;
      else r -= 0.2;
      if (conceded === 0) r += p.line === "GK" ? 0.55 : p.line === "DEF" ? 0.35 : 0.12;
      else if (conceded >= 3 && (p.line === "GK" || p.line === "DEF")) r -= 0.25;
      out[id] = Math.round(clamp(r, 5.0, 9.9) * 10) / 10;
    }
    return out;
  };

  const homeAllPlayed = [...home.starterIds, ...home.benchIds].filter((id) => participated.has(id));
  const awayAllPlayed = [...away.starterIds, ...away.benchIds].filter((id) => participated.has(id));
  const ratings = { home: ratingsFor(homeAllPlayed, 0), away: ratingsFor(awayAllPlayed, 1) };
  const pool = [
    ...Object.entries(ratings.home).map(([id, v]) => ({ id, v })),
    ...Object.entries(ratings.away).map(([id, v]) => ({ id, v })),
  ].sort((a, b) => b.v - a.v);

  const attendance = Math.round(((career.clubs[fx.home]?.reputation ?? 70) ** 2) / 12) * 100;

  events.sort((a, b) => (a.sec ?? a.min * 60) - (b.sec ?? b.min * 60) || a.min - b.min);
  let runH = 0;
  let runA = 0;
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

  const finalStamina: Record<string, number> = {};
  for (const [k, val] of Object.entries(engineStamina)) {
    const [sideKey, numStr] = k.split(":");
    const num = Number(numStr);
    const pid = (sideKey === "home" ? home.idByNum : away.idByNum).get(num);
    if (pid) finalStamina[pid] = Math.round(val);
  }

  const replay: PitchReplay = {
    start: 0,
    step: compactReplay.step,
    frames: compactReplay.frames,
    stride: compactReplay.stride,
    halfSec: compactReplay.halfSec,
    fullSec: compactReplay.fullSec,
    data: compactReplay.data,
  };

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
    halfAddedTime,
    halfEndSec,
    fullEndSec,
    incidents,
    replay,
    shots,
    possessionByMin: possSummary.byMinute,
    lineups: {
      home: home.starterIds,
      away: away.starterIds,
      homeBench: home.benchIds,
      awayBench: away.benchIds,
    },
    subs,
    decisions,
    seed,
    finalStamina,
  };
}
