import type { Career, Fixture, MatchResult, TeamMatchStats } from "../types";
import { applyResult, condition, roleRating, teamStrength } from "./core";
import { formationById } from "./formations";
import { hashSeed, makeRng, type Rng } from "./rng";
import { keepSpecialMorale } from "./specialPlayers";
import { addNews } from "./news";
import { engineMatch } from "./engineMatch";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
  // Other clubs' matches only need a score, so they skip the full simulation.
  if (!opts.detailed) {
    const rng = makeRng(opts.seed ?? hashSeed(fx.id + career.season));
    const [hg, ag] = quickScore(career, fx, rng);
    const empty: TeamMatchStats = { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 };
    return {
      fixtureId: fx.id,
      home: fx.home,
      away: fx.away,
      hg,
      ag,
      events: [],
      stats: [{ ...empty }, { ...empty }],
      scorers: [],
      ratings: { home: {}, away: {} },
      motm: null,
      attendance: 0,
      addedTime: 0,
      incidents: [],
    };
  }
  return engineMatch(career, fx, opts);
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
