import type { Career, Fixture, GPlayer, MatchEvent, MatchResult, TeamMatchStats } from "../types";
import { applyResult, condition, roleRating, teamStrength } from "./core";
import { formationById } from "./formations";
import { hashSeed, makeRng, weighted, type Rng } from "./rng";
import { keepSpecialMorale } from "./specialPlayers";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
  "{p} korneri kullanacak.",
  "{p} topu kazanmak için mücadele ediyor.",
  "{team} savunmayı öne çıkardı.",
  "{p} orta açtı, kaleci topu aldı.",
];

export interface SimOptions {
  detailed?: boolean;
  seed?: number;
}

/** Simulate one fixture. Returns the result; the caller decides when to commit it. */
export function simulateMatch(career: Career, fx: Fixture, opts: SimOptions = {}): MatchResult {
  const rng = makeRng(opts.seed ?? hashSeed(fx.id + career.season));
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

  const events: MatchEvent[] = [];
  const stats: [TeamMatchStats, TeamMatchStats] = [
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0 },
    { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0 },
  ];
  const scorers: MatchResult["scorers"] = [];
  let hg = 0;
  let ag = 0;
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

  const attWeight = (p: GPlayer) =>
    Math.max(1, (p.a[6] + p.a[1] + p.a[10]) / 3 + (p.line === "ATT" ? 30 : p.line === "MID" ? 12 : 0));

  push({ min: 0, type: "kickoff", side: 0, text: `${career.clubs[fx.home].name} maçı başlattı.` });

  const possessionProb = clamp(0.5 + (sH.mid - sA.mid) * 0.012, 0.32, 0.68);

  for (let min = 1; min <= 90; min++) {
    const homeHasBall = rng() < possessionProb;
    if (homeHasBall) posHome++;
    else posAway++;

    // Slight fatigue: strength falls after 60 minutes.
    const fatigue = min > 60 ? 1 - (min - 60) * 0.0018 : 1;

    if (rng() < 0.19 * clamp((attH / (attH + defA)) * 2, 0.7, 1.42) * fatigue) {
      // Home attack
      stats[0].shots++;
      const shooter = weighted(rng, shootersH, shootersH.map(attWeight));
      const xg = clamp(0.118 + (attH - defA) * 0.0032 + (rng() - 0.5) * 0.085, 0.03, 0.55);
      stats[0].xg += xg;
      stats[0].chances++;
      if (rng() < xg) {
        hg++;
        scorers.push({ playerId: shooter.id, side: 0, min });
        stats[0].onTarget++;
        push({
          min,
          type: "goal",
          side: 0,
          playerId: shooter.id,
          text: GOAL_PHRASES[Math.floor(rng() * GOAL_PHRASES.length)].replace("{p}", shooter.name),
        });
      } else if (rng() < 0.5) {
        stats[0].onTarget++;
        push({
          min,
          type: "save",
          side: 0,
          playerId: shooter.id,
          text: SAVE_PHRASES[Math.floor(rng() * SAVE_PHRASES.length)].replace("{p}", shooter.name),
        });
      } else {
        push({
          min,
          type: "miss",
          side: 0,
          playerId: shooter.id,
          text: MISS_PHRASES[Math.floor(rng() * MISS_PHRASES.length)].replace("{p}", shooter.name),
        });
      }
    }

    if (rng() < 0.172 * clamp((attA / (attA + defH)) * 2, 0.7, 1.42) * fatigue) {
      stats[1].shots++;
      const shooter = weighted(rng, shootersA, shootersA.map(attWeight));
      const xg = clamp(0.108 + (attA - defH) * 0.0032 + (rng() - 0.5) * 0.085, 0.03, 0.53);
      stats[1].xg += xg;
      stats[1].chances++;
      if (rng() < xg) {
        ag++;
        scorers.push({ playerId: shooter.id, side: 1, min });
        stats[1].onTarget++;
        push({
          min,
          type: "goal",
          side: 1,
          playerId: shooter.id,
          text: GOAL_PHRASES[Math.floor(rng() * GOAL_PHRASES.length)].replace("{p}", shooter.name),
        });
      } else if (rng() < 0.5) {
        stats[1].onTarget++;
        push({
          min,
          type: "save",
          side: 1,
          playerId: shooter.id,
          text: SAVE_PHRASES[Math.floor(rng() * SAVE_PHRASES.length)].replace("{p}", shooter.name),
        });
      } else {
        push({
          min,
          type: "miss",
          side: 1,
          playerId: shooter.id,
          text: MISS_PHRASES[Math.floor(rng() * MISS_PHRASES.length)].replace("{p}", shooter.name),
        });
      }
    }

    if (rng() < 0.055) {
      const side = rng() < 0.5 ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      const p = list[Math.floor(rng() * list.length)];
      stats[side].fouls++;
      if (!opts.detailed) continue;
      if (p && rng() < 0.22) {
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

    // Ambient commentary keeps the feed alive between the big chances.
    if (rng() < 0.4) {
      const side = rng() < possessionProb ? 0 : 1;
      const list = side === 0 ? shootersH : shootersA;
      const p = list[Math.floor(rng() * list.length)];
      if (p) {
        const teamName = career.clubs[side === 0 ? fx.home : fx.away].name;
        push({
          min,
          type: "info",
          side,
          playerId: p.id,
          text: AMBIENT_PHRASES[Math.floor(rng() * AMBIENT_PHRASES.length)]
            .replace("{p}", p.name)
            .replace("{team}", teamName),
        });
      }
    }

    if (min === 45) push({ min, type: "half", side: 0, text: `İlk yarı: ${hg}-${ag}.` });
  }

  push({ min: 90, type: "full", side: 0, text: `Maç sonu: ${career.clubs[fx.home].name} ${hg}-${ag} ${career.clubs[fx.away].name}.` });

  const total = Math.max(1, posHome + posAway);
  stats[0].possession = Math.round((posHome / total) * 100);
  stats[1].possession = 100 - stats[0].possession;
  stats[0].xg = Math.round(stats[0].xg * 10) / 10;
  stats[1].xg = Math.round(stats[1].xg * 10) / 10;

  events.sort((a, b) => a.min - b.min);

  return { fixtureId: fx.id, home: fx.home, away: fx.away, hg, ag, events, stats, scorers };
}

/** Fast result for other leagues: score only. */
export function quickScore(career: Career, fx: Fixture, rng: Rng): [number, number] {
  const t = career.tactics[fx.home] ?? career.tactics[career.clubId];
  const sH = teamStrength(career, fx.home, t);
  const sA = teamStrength(career, fx.away, career.tactics[fx.away] ?? t);
  const lh = clamp(1.35 * Math.pow(sH.att / Math.max(40, sA.def), 1.6), 0.25, 4.2);
  const la = clamp(1.15 * Math.pow(sA.att / Math.max(40, sH.def), 1.6), 0.2, 4);
  return [poisson(rng, lh), poisson(rng, la)];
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
    body: `${won ? "Galibiyet." : drew ? "Beraberlik." : "Yenilgi."} Topla oynama %${res.stats[0].possession}-%${res.stats[1].possession}, şut ${res.stats[0].shots}-${res.stats[1].shots}.\n\n${res.events.filter((e) => e.type === "goal").map((e) => `${e.min}' ${e.text}`).join("\n") || "Gol yok."}`,
    read: false,
    tone: won ? "good" : drew ? "info" : "bad",
  });
  career.lastMatchId = fx.id;
}

/** Simulate every fixture on a date except the user's club. */
export function simulateDay(career: Career, date: string, skipClub?: string) {
  const rng = makeRng(hashSeed(date + career.season));
  let n = 0;
  for (const fx of career.fixtures) {
    if (fx.date !== date || fx.played) continue;
    if (skipClub && (fx.home === skipClub || fx.away === skipClub)) continue;
    const [hg, ag] = quickScore(career, fx, rng);
    fx.played = true;
    fx.hg = hg;
    fx.ag = ag;
    applyResult(career, fx, hg, ag);
    n++;
  }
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
