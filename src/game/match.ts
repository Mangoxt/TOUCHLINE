import type { Career, Fixture, GPlayer, MatchEvent, MatchResult, PendingIncident, TeamMatchStats } from "../types";
import { applyResult, condition, roleRating, teamStrength } from "./core";
import { formationById } from "./formations";
import { hashSeed, makeRng, pick, weighted, type Rng } from "./rng";
import { keepSpecialMorale } from "./specialPlayers";
import { addNews } from "./news";
import { rollMatchIncidents } from "./incidents";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const fill = (tpl: string, p: string, team: string) => tpl.replace(/\{p\}/g, p).replace(/\{team\}/g, team);

const GOAL_PHRASES = [
  "GOL! {p} topu ağlara gönderdi!",
  "GOL! {p} sert bir şutla köşeyi buldu!",
  "GOL! {p} kafayla ağları havalandırdı!",
  "GOL! {p} güzel bir paslaşmanın sonunda bitirdi!",
  "GOL! {p} kaleciyle karşı karşıya kaldı ve attı!",
  "GOL! {p} yakın mesafeden boş bırakmadı!",
  "GOL! {p} ceza sahası dışından patlattı!",
  "GOL! {p} savunmanın arasından sıyrıldı ve tamamladı!",
  "GOL! {p} penaltı noktası gibi bir vuruş yaptı!",
  "GOL! {p} son saniyede topu çizgiden içeri soktu!",
  "GOL! {p} çalımlarla kaleciyi geçti, boş kaleye attı!",
  "GOL! {p} uzak direğe mükemmel bir vuruş yaptı!",
  "GOL! {p} arka direkte bitirdi!",
  "GOL! {p} kontratağın sonunda soğukkanlı bitirdi!",
  "GOL! {p} çaprazdan çıkardığı şutla fileleri buldu!",
  "GOL! {p} ikinci denemesinde topu içeri gönderdi!",
  "GOL! {p} frikikten harika bir gol attı!",
  "GOL! {p} iki savunmacıyı geçti ve skoru değiştirdi!",
];

const MISS_PHRASES = [
  "{p} şutu dışarı attı.",
  "{p} üstten auta vurdu.",
  "{p} direği buldu!",
  "{p} son anda bloklandı.",
  "{p} az farkla auta çıkardı.",
  "{p} boş pozisyonda topu kötü kullandı.",
  "{p} şutunda top savunmaya çarptı.",
  "{p} kaleciyi geçti, top yandan auta gitti!",
  "{p} ofsayt bayrağına takıldı.",
  "{p} çok yükseğe vurdu, tribünler üzüldü.",
  "{p} ayak dışıyla denedi, top auta gitti.",
  "{p} topu kontrol edemedi, fırsat kaçtı.",
  "{p} ters ayakla vurdu, topu dengeleyemedi.",
  "{p} vuruşunu fazla açtı, auta.",
  "{p} yan ağları buldu.",
];

const SAVE_PHRASES = [
  "Muhteşem kurtarış! Kaleci {p}'nin şutunu çıkardı.",
  "{p} şutunu çekti, kaleci uçtu.",
  "Kaleci {p}'nin sert şutunu tokatladı.",
  "Kaleci refleksle {p}'nin vuruşunu engelledi!",
  "{p} köşeyi zorladı, kaleci son anda çeldi.",
  "Kaleci {p}'nin kafa vuruşunu çizgiden çıkardı!",
  "{p} bir kez daha denedi, kaleci güvenli.",
  "Savunma son anda {p}'nin önüne girdi.",
  "Kaleci {p}'nin yakın mesafe şutunu blokladı!",
  "{p} çaprazdan vurdu, kaleci ayaklarıyla çıkardı.",
  "Kaleci {p}'nin vuruşunu iki hamlede kontrol etti.",
  "{p} sert vurdu, kaleci yumruklayarak uzaklaştırdı.",
  "Büyük kurtarış! Kaleci {p}'nin şutunu filelerden çekti.",
  "{p} boş gibi görünen pozisyonda kaleciye takıldı.",
];

const AMBIENT_PHRASES = [
  "{team} topu kontrol ediyor, oyun orta sahada sıkıştı.",
  "{p} kanattan hızla ilerliyor.",
  "{p} baskı yapıyor, rakip zorlanıyor.",
  "{team} uzun top deniyor.",
  "{p} pas hatası yaptı, top rakipte.",
  "{p} ara pası denedi, savunma kesti.",
  "{p} tempoyu düşürüyor, takımı nefes alıyor.",
  "{team} kanatları kullanmaya başladı.",
  "{p} topu kazanmak için mücadele ediyor.",
  "{team} savunmayı öne çıkardı.",
  "{p} orta açtı, kaleci topu aldı.",
  "{team} pas trafiğini artırdı.",
  "{p} rakibine baskı kurdu, top kazanıldı.",
  "{team} oyunu sağ kanada taşıdı.",
  "{p} geriye çıktı, topu saklıyor.",
  "{team} yüksek baskıyı deniyor.",
  "{p} uzaktan denedi, top kalecide.",
  "{team} kontratak hazırlıyor.",
  "{p} topuk pasıyla arkadaşını buldu.",
  "{p} faul yaptı, oyun durdu.",
  "{team} tempo yükseltti.",
  "{p} hızlı düşünüp topu ileri taşıdı.",
];

const CORNER_PHRASES = [
  "{team} korner kazanacak. {p} topun başında.",
  "Korner! {p} ortayı yapacak.",
  "{team} köşe vuruşu kazandı.",
  "{p} köşeye gidiyor, ceza sahası karışık.",
  "Kornerden {team} umutlanıyor.",
  "{p} korneri kullanacak, herkes hazır.",
  "{team} bir korner daha kazandı.",
  "Korner! Savunma topu uzaklaştırmalı.",
];

const OFFSIDE_PHRASES = [
  "{p} ofsaytta kaldı, bayrak kalktı.",
  "Ofsayt! {p} erken çıktı.",
  "{p} ofsayt tuzağına düştü.",
  "{team} atağı ofsaytla kesildi.",
  "Yardımcı hakem {p} için bayrağı kaldırdı.",
  "{p} çizgide ofsaytta yakalandı.",
];

const WOODWORK_PHRASES = [
  "Direk! {p} çok yaklaştı!",
  "Üst direk! {p} inanamıyor!",
  "{p} direğe takıldı, top oyun alanına döndü.",
  "Yan direk! {p} az farkla kaçırdı.",
  "DİREK! {p}'nin şutu demirde patladı!",
  "{p} çerçeveyi buldu, top auta gitti.",
  "Direk sesi geldi! {p} yıkıldı.",
  "Kale çerçevesi kurtardı! {p} çok yakındı.",
];

const PENALTY_GOAL_PHRASES = [
  "PENALTI! {p} soğukkanlılıkla attı!",
  "Penaltı golü! {p} köşeye yerleştirdi!",
  "{p} penaltıyı gole çevirdi!",
  "Penaltı! {p} kaleciyi yatırdı, boş kaleye attı!",
  "{p} penaltı noktasından skoru değiştirdi!",
];

const PENALTY_MISS_PHRASES = [
  "Penaltı kaçtı! {p} üstten auta vurdu!",
  "Kaleci penaltıyı kurtardı! {p} inanamıyor!",
  "{p} penaltıda direğe takıldı!",
  "Penaltı! {p} çok kötü vurdu, top auta!",
  "{p} penaltıyı kaçırdı, kaleci kahraman!",
];

export interface SimOptions {
  detailed?: boolean;
  seed?: number;
  /** First minute to play. 46 resumes after half time. */
  from?: number;
  /** Score and stats carried over from the first half. */
  startScore?: [number, number];
  startStats?: [TeamMatchStats, TeamMatchStats];
  /** A touchline instruction for the user's club. */
  shout?: "push" | "calm" | "hold" | null;
  /** Multiplayer: instructions for both sides. */
  shoutHome?: "push" | "calm" | "hold" | null;
  shoutAway?: "push" | "calm" | "hold" | null;
}

/** Simulate one fixture. Returns the result; the caller decides when to commit it. */
export function simulateMatch(career: Career, fx: Fixture, opts: SimOptions = {}): MatchResult {
  const seed = opts.seed ?? hashSeed(fx.id + career.season);
  const rng = makeRng(seed);
  const rateRng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const homeT = career.tactics[fx.home] ?? career.tactics[career.clubId];
  const awayT = career.tactics[fx.away] ?? career.tactics[career.clubId];
  const sH = teamStrength(career, fx.home, homeT);
  const sA = teamStrength(career, fx.away, awayT);

  // The gap between two teams is compressed, so a weaker side still competes.
  // The match is also a little harder for the player: every team gets a small
  // boost except the club the manager runs.
  const isUser = (id: string) => id === career.clubId;
  const compress = (v: number, floor: number) => floor + (v - floor) * 0.72;
  const edge = (id: string) => (isUser(id) ? 1 : 1.02);
  const homeBoost = 1.05;
  const attH = compress(sH.att, 40) * homeBoost * edge(fx.home);
  const attA = compress(sA.att, 40) * edge(fx.away);
  const defH = compress(sH.def, 40) * homeBoost * edge(fx.home);
  const defA = compress(sA.def, 40) * edge(fx.away);

  const from = Math.max(1, Math.min(90, opts.from ?? 1));
  const events: MatchEvent[] = [];
  const stats: [TeamMatchStats, TeamMatchStats] = opts.startStats
    ? structuredClone(opts.startStats)
    : [
        { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
        { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 },
      ];
  const scorers: MatchResult["scorers"] = [];
  let hg = opts.startScore?.[0] ?? 0;
  let ag = opts.startScore?.[1] ?? 0;
  let posHome = 0;
  let posAway = 0;

  const push = (e: Omit<MatchEvent, "score">) => events.push({ ...e, score: [hg, ag] });

  const outfield = (t: typeof homeT): GPlayer[] =>
    t.lineup
      .map((id) => career.players[id])
      .filter((p): p is GPlayer => !!p)
      .filter((p) => p.line !== "GK");

  const shootersH = outfield(homeT);
  const shootersA = outfield(awayT);
  if (shootersH.length === 0) shootersH.push(...outfield(homeT));
  if (shootersA.length === 0) shootersA.push(...outfield(awayT));

  const attWeight = (p: GPlayer) =>
    Math.max(1, (p.a[6] + p.a[1] + p.a[10]) / 3 + (p.line === "ATT" ? 30 : p.line === "MID" ? 12 : 0));

  const teamName = (side: 0 | 1) => career.clubs[side === 0 ? fx.home : fx.away].name;

  if (from <= 1) push({ min: 0, type: "kickoff", side: 0, text: `${career.clubs[fx.home].name} maçı başlattı.` });

  // A touchline shout lifts or settles the team for the rest of the match.
  const shoutSide = fx.home === career.clubId ? 0 : fx.away === career.clubId ? 1 : -1;
  const boostFor = (s: "push" | "calm" | "hold" | null | undefined) =>
    s === "push" ? 1.14 : s === "hold" ? 0.86 : s === "calm" ? 1.05 : 1;
  const homeShout = opts.shoutHome ?? (shoutSide === 0 ? opts.shout : null);
  const awayShout = opts.shoutAway ?? (shoutSide === 1 ? opts.shout : null);
  const shoutBoostHome = boostFor(homeShout);
  const shoutBoostAway = boostFor(awayShout);

  const possessionProb = clamp(0.5 + (sH.mid - sA.mid) * 0.012, 0.32, 0.68);

  /** Build-up: a short passing move that ends near the goal. The pitch view
   * plays these points, so the ball always travels a real path. */
  const plays: MatchResult["plays"] = [];
  const buildUp = (side: 0 | 1, min: number) => {
    const home = side === 0;
    const dir = home ? 1 : -1;
    const startX = home ? 18 + rng() * 20 : 82 - rng() * 20;
    const points: { x: number; y: number }[] = [{ x: startX, y: 12 + rng() * 44 }];
    const passes = 2 + Math.floor(rng() * 3);
    for (let i = 1; i <= passes; i++) {
      const t = i / (passes + 1);
      const x = startX + dir * t * (62 - Math.abs(startX - 52) * 0.3) * 0.62;
      points.push({
        x: clamp(x, 8, 97),
        y: clamp(points[i - 1].y + (rng() - 0.5) * 26, 8, 60),
      });
    }
    const end = {
      x: clamp(home ? 78 + rng() * 12 : 22 - rng() * 12, 12, 93),
      y: clamp(24 + rng() * 20, 16, 52),
    };
    plays.push({ min, side, points, end });
  };

  /** One attack: a shot that can be a goal, a save, a woodwork hit or a miss. */
  const attack = (side: 0 | 1, att: number, def: number, min: number) => {
    const list = side === 0 ? shootersH : shootersA;
    if (list.length === 0) return;
    buildUp(side, min);
    const shooter = weighted(rng, list, list.map(attWeight));
    const team = teamName(side);
    const xg = clamp(0.095 + (att - def) * 0.0026 + (rng() - 0.5) * 0.07, 0.02, 0.5);
    stats[side].shots++;
    stats[side].xg += xg;
    stats[side].chances++;
    const roll = rng();
    if (roll < xg) {
      if (side === 0) hg++;
      else ag++;
      scorers.push({ playerId: shooter.id, side, min });
      stats[side].onTarget++;
      push({ min, type: "goal", side, playerId: shooter.id, text: fill(pick(rng, GOAL_PHRASES), shooter.name, team) });
    } else if (roll < xg + 0.14) {
      stats[side].onTarget++;
      push({ min, type: "woodwork", side, playerId: shooter.id, text: fill(pick(rng, WOODWORK_PHRASES), shooter.name, team) });
    } else if (roll < xg + 0.52) {
      stats[side].onTarget++;
      push({ min, type: "save", side, playerId: shooter.id, text: fill(pick(rng, SAVE_PHRASES), shooter.name, team) });
    } else {
      push({ min, type: "miss", side, playerId: shooter.id, text: fill(pick(rng, MISS_PHRASES), shooter.name, team) });
    }
  };

  for (let min = from; min <= 90; min++) {
    const homeHasBall = rng() < possessionProb;
    if (homeHasBall) posHome++;
    else posAway++;

    // Slight fatigue: strength falls after 60 minutes.
    const fatigue = min > 60 ? 1 - (min - 60) * 0.0018 : 1;

    const shoutBoost = (side: 0 | 1) => (side === 0 ? shoutBoostHome : shoutBoostAway);

    if (rng() < 0.165 * clamp((attH / (attH + defA)) * 2, 0.7, 1.42) * fatigue * shoutBoost(0)) {
      attack(0, attH * shoutBoost(0), defA, min);
    }

    if (rng() < 0.15 * clamp((attA / (attA + defH)) * 2, 0.7, 1.42) * fatigue * shoutBoost(1)) {
      attack(1, attA * shoutBoost(1), defH, min);
    }

    // Corners keep the pressure alive.
    if (rng() < 0.085) {
      const side: 0 | 1 = homeHasBall ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      if (list.length) {
        stats[side].corners++;
        const p = list[Math.floor(rng() * list.length)];
        push({ min, type: "corner", side, playerId: p.id, text: fill(pick(rng, CORNER_PHRASES), p.name, teamName(side)) });
      }
    }

    // Offsides.
    if (rng() < 0.05) {
      const side: 0 | 1 = homeHasBall ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      if (list.length) {
        stats[side].offsides = (stats[side].offsides ?? 0) + 1;
        const p = list[Math.floor(rng() * list.length)];
        push({ min, type: "offside", side, playerId: p.id, text: fill(pick(rng, OFFSIDE_PHRASES), p.name, teamName(side)) });
      }
    }

    // Fouls and cards.
    if (rng() < 0.055) {
      const side: 0 | 1 = rng() < 0.5 ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      const p = list[Math.floor(rng() * list.length)];
      stats[side].fouls++;
      if (opts.detailed && p && rng() < 0.22) {
        stats[side].cards++;
        const red = rng() < 0.08;
        push({
          min,
          type: "card",
          side,
          playerId: p.id,
          red,
          text: red ? `${p.name} kırmızı kart gördü!` : `${p.name} sert bir müdahaleden sarı kart gördü.`,
        });
      }
    }

    // A penalty is rare but it changes the story.
    if (opts.detailed && rng() < 0.006) {
      const side: 0 | 1 = rng() < 0.5 ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      if (list.length) {
        const p = list[Math.floor(rng() * list.length)];
        stats[side].shots++;
        if (rng() < 0.78) {
          if (side === 0) hg++;
          else ag++;
          scorers.push({ playerId: p.id, side, min });
          stats[side].onTarget++;
          stats[side].xg += 0.76;
          push({ min, type: "penalty", side, playerId: p.id, text: fill(pick(rng, PENALTY_GOAL_PHRASES), p.name, teamName(side)) });
        } else {
          stats[side].xg += 0.76;
          push({ min, type: "penalty", side, playerId: p.id, text: fill(pick(rng, PENALTY_MISS_PHRASES), p.name, teamName(side)) });
        }
      }
    }

    // Ambient commentary keeps the feed alive between the big chances.
    if (rng() < 0.42) {
      const side: 0 | 1 = rng() < possessionProb ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      const p = list[Math.floor(rng() * list.length)];
      if (p) {
        push({
          min,
          type: "info",
          side,
          playerId: p.id,
          text: fill(pick(rng, AMBIENT_PHRASES), p.name, teamName(side)),
        });
      }
    }

    if (min === 45) push({ min, type: "half", side: 0, text: `İlk yarı: ${hg}-${ag}.` });
  }


  const addedTime = 2 + Math.floor(rng() * 4);
  push({
    min: 90,
    type: "full",
    side: 0,
    text: `Maç sonu: ${career.clubs[fx.home].name} ${hg}-${ag} ${career.clubs[fx.away].name} (90+${addedTime}).`,
  });

  const total = Math.max(1, posHome + posAway);
  // A resumed half mixes its own possession with the stored first-half split.
  const own = Math.round((posHome / total) * 100);
  stats[0].possession = from > 1 ? Math.round((stats[0].possession + own) / 2) : own;
  stats[1].possession = 100 - stats[0].possession;
  stats[0].xg = Math.round(stats[0].xg * 10) / 10;
  stats[1].xg = Math.round(stats[1].xg * 10) / 10;

  // Live ratings for every starter. Goals, the result and a clean sheet move them.
  const ratingsFor = (t: typeof homeT, side: 0 | 1): Record<string, number> => {
    const conceded = side === 0 ? ag : hg;
    const won = side === 0 ? hg > ag : ag > hg;
    const drew = hg === ag;
    const goalsBy = new Map<string, number>();
    for (const s of scorers) {
      if (s.side !== side) continue;
      goalsBy.set(s.playerId, (goalsBy.get(s.playerId) ?? 0) + 1);
    }
    const out: Record<string, number> = {};
    for (const id of t.lineup) {
      const p = career.players[id];
      if (!p) continue;
      let r = 6.25 + rateRng() * 0.85;
      r += (goalsBy.get(id) ?? 0) * 0.85;
      if (won) r += 0.28;
      else if (drew) r += 0.05;
      else r -= 0.18;
      if (conceded === 0) r += p.line === "GK" ? 0.45 : p.line === "DEF" ? 0.28 : 0.1;
      if (p.line === "GK" && conceded > 2) r -= 0.2;
      out[id] = Math.round(clamp(r, 5.0, 9.7) * 10) / 10;
    }
    return out;
  };

  const ratings = { home: ratingsFor(homeT, 0), away: ratingsFor(awayT, 1) };
  const pool = [
    ...Object.entries(ratings.home).map(([id, v]) => ({ id, v, side: 0 as const })),
    ...Object.entries(ratings.away).map(([id, v]) => ({ id, v, side: 1 as const })),
  ];
  pool.sort((a, b) => b.v - a.v);
  const motm = pool[0]?.id ?? null;

  const attendance = Math.round((career.clubs[fx.home].reputation * career.clubs[fx.home].reputation) / 12) * 100;

  events.sort((a, b) => a.min - b.min);

  // Trouble on the pitch: bottles, scuffles, a bad call. Bad play brings more.
  const userSide = fx.home === career.clubId ? 0 : fx.away === career.clubId ? 1 : -1;
  let incidents: PendingIncident[] = [];
  if (opts.detailed && userSide >= 0) {
    const us = userSide === 0 ? hg : ag;
    const them = userSide === 0 ? ag : hg;
    incidents = rollMatchIncidents(career, rng, us < them);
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
    motm,
    attendance,
    addedTime,
    incidents,
    plays,
  };
}

/** Fast result for other leagues: score only. */
/** Half time: apply the manager's plan and play the second 45 minutes.
 * The single-player store and the multiplayer host both use this, so the
 * same inputs always give the same score. */
export function playSecondHalf(
  career: Career,
  live: MatchResult,
  fx: Fixture,
  plan: { outId?: string | null; inId?: string | null; shout?: "push" | "calm" | "hold" | null },
  clubId: string = career.clubId,
): MatchResult {
  const t = career.tactics[clubId];
  if (t && plan.outId && plan.inId) {
    const at = t.lineup.indexOf(plan.outId);
    const benchAt = t.bench.indexOf(plan.inId);
    if (at >= 0 && benchAt >= 0) {
      t.lineup[at] = plan.inId;
      t.bench[benchAt] = plan.outId;
    }
  }
  if (t && plan.shout === "push") t.mentality = Math.min(4, t.mentality + 1);
  if (t && plan.shout === "hold") t.mentality = Math.max(0, t.mentality - 1);

  // The break score comes from the first-half events, not from live.hg: that
  // one is the full-time score, so the second half would add goals twice.
  let halfScore: [number, number] = [0, 0];
  for (const e of live.events) if (e.min <= 45) halfScore = [e.score[0], e.score[1]];
  const firstHalfShare = 45 / 90;
  const carry = (s: TeamMatchStats): TeamMatchStats => ({
    possession: s.possession,
    shots: Math.round(s.shots * firstHalfShare),
    onTarget: Math.round(s.onTarget * firstHalfShare),
    chances: Math.round(s.chances * firstHalfShare),
    xg: Math.round(s.xg * firstHalfShare * 10) / 10,
    corners: Math.round(s.corners * firstHalfShare),
    fouls: Math.round(s.fouls * firstHalfShare),
    cards: Math.round(s.cards * firstHalfShare),
    offsides: Math.round((s.offsides ?? 0) * firstHalfShare),
  });

  const rest = simulateMatch(career, fx, {
    detailed: true,
    from: 46,
    startScore: halfScore,
    startStats: [carry(live.stats[0]), carry(live.stats[1])],
    shout: plan.shout ?? null,
    seed: hashSeed(`${fx.id}:${career.season}:ikinci-yari:${plan.shout ?? "yok"}`),
  });

  const before = live.events.filter((e) => e.min <= 45 && e.type !== "full");
  const after = rest.events.filter((e) => e.min > 45 && e.type !== "full" && e.type !== "half");
  const full = rest.events.find((e) => e.type === "full");
  return {
    ...rest,
    events: [...before, ...after, ...(full ? [full] : [])],
    scorers: [...live.scorers.filter((s) => s.min <= 45), ...rest.scorers],
  };
}

export function quickScore(career: Career, fx: Fixture, rng: Rng): [number, number] {
  const t = career.tactics[fx.home] ?? career.tactics[career.clubId];
  const sH = teamStrength(career, fx.home, t);
  const sA = teamStrength(career, fx.away, career.tactics[fx.away] ?? t);
  const lh = clamp(1.35 * Math.pow(sH.att / Math.max(40, sA.def), 1.6), 0.25, 4.2);
  const la = clamp(1.15 * Math.pow(sA.att / Math.max(40, sH.def), 1.6), 0.2, 4);
  // Cap the tail: a 9-0 result should stay very rare.
  return [Math.min(7, poisson(rng, lh)), Math.min(6, poisson(rng, la))];
}

function poisson(rng: Rng, lambda: number) {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > l);
  return k - 1;
}

/** Apply a finished match to the career: table, stats, fitness, morale, money, inbox. */
export function commitMatch(career: Career, res: MatchResult) {
  const fx = career.fixtures.find((f) => f.id === res.fixtureId);
  if (!fx || fx.played) return;
  fx.played = true;
  fx.hg = res.hg;
  fx.ag = res.ag;
  applyResult(career, fx, res.hg, res.ag);

  const userIsHome = fx.home === career.clubId;
  const userGoals = userIsHome ? res.hg : res.ag;
  const oppGoals = userIsHome ? res.ag : res.hg;
  const won = userGoals > oppGoals;
  const drew = userGoals === oppGoals;

  for (const side of [0, 1] as const) {
    const clubId = side === 0 ? fx.home : fx.away;
    const t = career.tactics[clubId];
    if (!t) continue;
    const conceded = side === 0 ? res.ag : res.hg;
    for (const id of t.lineup) {
      const p = career.players[id];
      if (!p) continue;
      p.stats.apps++;
      p.fitness = clamp(p.fitness - (8 + Math.round(Math.random() * 8)), 25, 100);
      const base = 6.4 + (res.stats[side].shots > res.stats[side === 0 ? 1 : 0].shots ? 0.15 : 0);
      p.stats.ratingSum += clamp(base + Math.random() * 0.9, 5.2, 8.4) * 100;
    }
    for (const s of res.scorers.filter((x) => x.side === side)) {
      const p = career.players[s.playerId];
      if (p) p.stats.goals++;
    }
    // assist: a random attacking teammate of the scorer
    for (const s of res.scorers.filter((x) => x.side === side)) {
      const mates = t.lineup.map((id) => career.players[id]).filter((p) => p && p.line !== "GK" && p.id !== s.playerId);
      if (mates.length && Math.random() < 0.7) {
        const a = mates[Math.floor(Math.random() * mates.length)];
        a.stats.assists++;
      }
    }
    if (conceded === 0) {
      for (const id of t.lineup) {
        const p = career.players[id];
        if (p) p.stats.ratingSum += 15;
      }
    }
  }

  // Red cards mean a one match ban.
  for (const e of res.events) {
    if (e.red && e.playerId) {
      const p = career.players[e.playerId];
      if (p) p.ban = Math.max(p.ban, 1);
    }
  }

  // Morale and confidence
  const delta = won ? 6 : drew ? 0 : -7;
  const t = career.tactics[career.clubId];
  if (t) {
    for (const id of t.lineup) {
      const p = career.players[id];
      if (p) {
        p.morale = clamp(p.morale + delta + (Math.random() * 4 - 2), 15, 100);
        keepSpecialMorale(p);
      }
    }
    for (const id of t.bench) {
      const p = career.players[id];
      if (p) {
        p.morale = clamp(p.morale - 1 + (Math.random() * 2 - 1), 15, 100);
        keepSpecialMorale(p);
      }
    }
  }
  career.boardConfidence = clamp(career.boardConfidence + delta, 5, 100);

  const fin = career.finances[career.clubId];
  if (fin) {
    const gate = 900_000 * (career.clubs[career.clubId].reputation / 80) * (won ? 1.15 : 1);
    fin.balance += Math.round(gate);
  }

  const home = career.clubs[fx.home].name;
  const away = career.clubs[fx.away].name;
  career.inbox.unshift({
    id: `r-${fx.id}`,
    date: career.date,
    from: "Maç Raporu",
    subject: `${home} ${res.hg}-${res.ag} ${away}`,
    body: `${won ? "Galibiyet." : drew ? "Beraberlik." : "Yenilgi."} Topla oynama %${res.stats[0].possession}-%${res.stats[1].possession}, şut ${res.stats[0].shots}-${res.stats[1].shots}.\n\n${res.events.filter((e) => e.type === "goal" || e.type === "penalty").map((e) => `${e.min}' ${e.text}`).join("\n") || "Gol yok."}`,
    read: false,
    tone: won ? "good" : drew ? "info" : "bad",
  });
  career.lastMatchId = fx.id;
}

/** Simulate every fixture on a date except the user's club. */
export function simulateDay(career: Career, date: string, skipClub?: string) {
  const rng = makeRng(hashSeed(date + career.season));
  let n = 0;
  const stories: { title: string; body: string; weight: number }[] = [];
  for (const fx of career.fixtures) {
    if (fx.date !== date || fx.played) continue;
    if (skipClub && (fx.home === skipClub || fx.away === skipClub)) continue;
    const [hg, ag] = quickScore(career, fx, rng);
    fx.played = true;
    fx.hg = hg;
    fx.ag = ag;
    applyResult(career, fx, hg, ag);
    n++;

    // Only the loud results and the big clubs become news.
    const home = career.clubs[fx.home];
    const away = career.clubs[fx.away];
    const diff = Math.abs(hg - ag);
    const topClash = home.reputation >= 84 && away.reputation >= 84;
    const sameLeague = fx.leagueId === career.leagueId;
    const leagueName = career.leagues[fx.leagueId]?.name ?? "Lig";
    const homeWon = hg > ag;
    const winner = homeWon ? home : away;
    const loser = homeWon ? away : home;
    const line = homeWon ? `${hg}-${ag}` : `${ag}-${hg}`;
    if (diff >= 4) {
      stories.push({
        weight: diff * 2 + (sameLeague ? 8 : 0) + (topClash ? 4 : 0),
        title: homeWon ? `${winner.name}, ${loser.name}'i ${line} yendi` : `${winner.name}, ${loser.name} deplasmanında ${line} kazandı`,
        body: `${leagueName} maçında ${winner.name}, ${loser.name} karşısında ${line} galip geldi.`,
      });
    } else if (topClash) {
      stories.push({
        weight: 5 + (sameLeague ? 8 : 0),
        title: `${home.name} ${hg}-${ag} ${away.name}`,
        body: `${leagueName} zirve mücadelesi: ${home.name} ile ${away.name} arasındaki maç ${hg}-${ag} bitti.`,
      });
    }
  }
  // One story a day, the most important one.
  stories.sort((a, b) => b.weight - a.weight);
  const top = stories[0];
  if (top) addNews(career, { date, kind: "mac", title: top.title, body: top.body });
  return n;
}

export function roleLineupRating(career: Career, clubId: string) {
  const t = career.tactics[clubId];
  if (!t) return 60;
  const f = formationById(t.formation);
  const vals = f.slots.map((s, i) => {
    const p = career.players[t.lineup[i]];
    return p ? roleRating(p, s.role) * condition(p) : 55;
  });
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
