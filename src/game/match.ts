import type { Career, Fixture, GPlayer, MatchDecision, MatchResult, MatchShout, TeamMatchStats } from "../types";
import { applyResult, autoLineup, condition, roleRating, teamStrength } from "./core";
import { A, formationById } from "./formations";
import { hashSeed, makeRng, type Rng } from "./rng";
import { keepSpecialMorale } from "./specialPlayers";
import { addNews } from "./news";
import { engineMatch } from "./engineMatch";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface SimOptions {
  detailed?: boolean;
  seed?: number;
  decisions?: MatchDecision[];
  autoSubHome?: boolean;
  autoSubAway?: boolean;
  /** Legacy/compat optional fields */
  from?: number;
  startScore?: [number, number];
  startStats?: [TeamMatchStats, TeamMatchStats];
  shout?: MatchShout | null;
  shoutHome?: MatchShout | null;
  shoutAway?: MatchShout | null;
}

/** Ensure an AI club's starting XI contains no injured or suspended players when healthy alternatives exist. */
export function ensureHealthyLineup(career: Career, clubId: string) {
  const t = career.tactics[clubId];
  if (!t) return;
  const squad = (career.squads[clubId] ?? []).map((id) => career.players[id]).filter((p): p is GPlayer => !!p);
  const needsFix =
    t.lineup.length < 11 ||
    t.lineup.some((id) => {
      const p = career.players[id];
      return !p || p.injury > 0 || p.ban > 0;
    });
  if (needsFix && squad.some((p) => p.injury === 0 && p.ban === 0)) {
    const fixed = autoLineup(career, clubId, t.formation);
    t.lineup = fixed.lineup;
    t.bench = fixed.bench;
  }
}

/** Simulate one fixture. Returns the result; the caller decides when to commit it. */
export function simulateMatch(career: Career, fx: Fixture, opts: SimOptions = {}): MatchResult {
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

/** Half time: append a half-time decision and deterministically re-run the match from the same seed without mutating career.tactics. */
export function playSecondHalf(
  career: Career,
  live: MatchResult,
  fx: Fixture,
  plan: {
    outId?: string | null;
    inId?: string | null;
    shout?: MatchShout | null;
    mentality?: number;
    pressing?: number;
    tempo?: number;
  },
  clubId: string = career.clubId,
): MatchResult {
  const side: 0 | 1 = clubId === fx.away ? 1 : 0;
  const htDecision: MatchDecision = {
    atSec: live.halfEndSec ?? 2700,
    atHalfTime: true,
    side,
    outId: plan.outId ?? null,
    inId: plan.inId ?? null,
    shout: plan.shout ?? null,
    ...(plan.mentality !== undefined ? { mentality: plan.mentality } : {}),
    ...(plan.pressing !== undefined ? { pressing: plan.pressing } : {}),
    ...(plan.tempo !== undefined ? { tempo: plan.tempo } : {}),
  };

  const prior = (live.decisions ?? []).filter((d) => !(d.atHalfTime && (d.side ?? side) === side));
  const decisions = [...prior, htDecision].sort((a, b) => a.atSec - b.atSec);

  const merged = simulateMatch(career, fx, {
    detailed: true,
    seed: live.seed,
    decisions,
  });

  if (live.incidents) merged.incidents = live.incidents;
  return merged;
}

/** Apply a live touchline decision (substitution, shout, mentality/pressing/tempo) at atSec and deterministically update the match. */
export function applyLiveDecision(
  career: Career,
  live: MatchResult,
  fx: Fixture,
  decision: MatchDecision,
): MatchResult {
  const side: 0 | 1 = decision.side ?? (career.clubId === fx.away ? 1 : 0);
  const nextDecision: MatchDecision = { ...decision, side };
  const decisions = [...(live.decisions ?? []), nextDecision].sort((a, b) => a.atSec - b.atSec);

  const updated = simulateMatch(career, fx, {
    detailed: true,
    seed: live.seed,
    decisions,
  });

  if (live.incidents) updated.incidents = live.incidents;
  return updated;
}

export function quickScore(career: Career, fx: Fixture, rng: Rng): [number, number] {
  const t = career.tactics[fx.home] ?? career.tactics[career.clubId];
  const sH = teamStrength(career, fx.home, t);
  const sA = teamStrength(career, fx.away, career.tactics[fx.away] ?? t);
  // Elo-style expected goals: overall quality gap drives the scoreline, with
  // a small home edge. Calibrated so a top side beats a bottom side about
  // three times in four, while the league average stays near 2.6 goals.
  const gap = sH.overall - sA.overall;
  const k = 0.048;
  const homeEdge = 0.09;
  const lh = clamp(1.33 * Math.exp(k * gap + homeEdge), 0.18, 4.4);
  const la = clamp(1.22 * Math.exp(-k * gap - homeEdge), 0.16, 4.0);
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

/** Apply a finished match to the career: table, stats, fitness, form, bans, injuries, morale, finances, inbox. */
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

  // Decrement existing match bans FIRST for all squad members of both clubs before applying new red card bans.
  for (const clubId of [fx.home, fx.away]) {
    for (const id of career.squads[clubId] ?? []) {
      const p = career.players[id];
      if (p && p.ban > 0) p.ban = Math.max(0, p.ban - 1);
    }
  }

  for (const side of [0, 1] as const) {
    const clubId = side === 0 ? fx.home : fx.away;
    const t = career.tactics[clubId];
    const starters = res.lineups ? (side === 0 ? res.lineups.home : res.lineups.away) : t?.lineup ?? [];
    const subIns = (res.subs ?? []).filter((s) => s.side === side).map((s) => s.inId);
    const playedSet = new Set<string>([...starters, ...subIns]);
    const subOutMin = new Map<string, number>();
    const subInMin = new Map<string, number>();
    for (const s of res.subs ?? []) {
      if (s.side !== side) continue;
      subOutMin.set(s.outId, s.min);
      subInMin.set(s.inId, s.min);
    }

    const sideRatings = side === 0 ? res.ratings.home : res.ratings.away;

    for (const id of playedSet) {
      const p = career.players[id];
      if (!p) continue;
      p.stats.apps++;
      const r = sideRatings[id] ?? 6.5;
      p.stats.ratingSum += Math.round(r * 100);

      // Weight fitness impact using actual engine final stamina and minutes played.
      const minsPlayed = subInMin.has(id)
        ? clamp(90 - (subInMin.get(id) ?? 65), 5, 85)
        : subOutMin.has(id)
          ? clamp(subOutMin.get(id) ?? 65, 5, 89)
          : 90;
      const engineStam = res.finalStamina?.[id];
      if (engineStam !== undefined) {
        const startEst = clamp(Math.round(55 + clamp(p.fitness, 30, 100) * 0.45), 65, 100);
        const spent = Math.max(4, startEst - engineStam);
        const drain = clamp(Math.round((spent * 0.34 * minsPlayed) / 90), 3, 22);
        p.fitness = clamp(p.fitness - drain, 25, 100);
      } else {
        const drain = clamp(Math.round((10 * minsPlayed) / 90), 3, 18);
        p.fitness = clamp(p.fitness - drain, 25, 100);
      }

      // Form follows match rating smoothly.
      p.form = clamp(Math.round(p.form * 0.72 + clamp(50 + (r - 6.5) * 18, 15, 99) * 0.28), 10, 99);
    }

    // Small fitness recovery for unused squad members of both clubs.
    for (const id of career.squads[clubId] ?? []) {
      if (playedSet.has(id)) continue;
      const p = career.players[id];
      if (p && p.injury === 0) p.fitness = clamp(p.fitness + 4, 25, 100);
    }

    for (const s of res.scorers) {
      if (s.side !== side) continue;
      const scorer = career.players[s.playerId];
      if (scorer) scorer.stats.goals++;
      if (s.assistId && s.assistId !== s.playerId) {
        const assister = career.players[s.assistId];
        if (assister) assister.stats.assists++;
      }
    }
  }

  // Apply new red card bans (1 for second yellow, 2 for straight red).
  for (const e of res.events) {
    if (e.red && e.playerId) {
      const p = career.players[e.playerId];
      if (p) p.ban = Math.max(p.ban, e.outcome === "straight_red" ? 2 : 1);
    }
    if (e.type === "injury" && e.injuryWeeks && e.playerId) {
      const p = career.players[e.playerId];
      if (p) p.injury = Math.max(p.injury, e.injuryWeeks);
    }
  }

  // Morale and confidence updates for user club.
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

  // Finances: home gate receipts + away matchday share.
  const homeFin = career.finances[fx.home];
  if (homeFin) {
    const homeWon = res.hg > res.ag;
    const gate = Math.max(150_000, res.attendance * 28) * (homeWon ? 1.12 : 1);
    homeFin.balance += Math.round(gate);
  }
  const awayFin = career.finances[fx.away];
  if (awayFin) {
    const awayWon = res.ag > res.hg;
    const awayShare = Math.max(80_000, res.attendance * 8) * (awayWon ? 1.15 : 1);
    awayFin.balance += Math.round(awayShare);
  }

  const homeName = career.clubs[fx.home].name;
  const awayName = career.clubs[fx.away].name;
  const goalLines = res.events
    .filter((e) => e.type === "goal" || (e.type === "penalty" && e.outcome !== "awarded"))
    .map((e) => `${e.min}'${e.added ? `+${e.added}` : ""} ${e.text}`)
    .join("\n");

  career.inbox.unshift({
    id: `r-${fx.id}`,
    date: career.date,
    from: "Maç Raporu",
    subject: `${homeName} ${res.hg}-${res.ag} ${awayName}`,
    body: `${won ? "Galibiyet." : drew ? "Beraberlik." : "Yenilgi."} Topla oynama %${res.stats[0].possession}-%${res.stats[1].possession}, şut ${res.stats[0].shots}-${res.stats[1].shots}, xG ${res.stats[0].xg}-${res.stats[1].xg}.\n\n${goalLines || "Gol yok."}`,
    read: false,
    tone: won ? "good" : drew ? "info" : "bad",
  });
  career.lastMatchId = fx.id;
}

function pickWeightedScorer(starters: GPlayer[], rng: Rng): GPlayer | undefined {
  if (!starters.length) return undefined;
  const weights = starters.map((p) => {
    const base = p.line === "ATT" ? 9 : p.line === "MID" ? 3.5 : p.line === "DEF" ? 0.7 : 0.02;
    return base * (0.6 + (p.a?.[A.finishing] ?? p.ca) / 90);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < starters.length; i++) {
    r -= weights[i];
    if (r <= 0) return starters[i];
  }
  return starters[starters.length - 1];
}

function pickWeightedAssister(starters: GPlayer[], excludeId: string, rng: Rng): GPlayer | undefined {
  const pool = starters.filter((p) => p.id !== excludeId && p.line !== "GK");
  if (!pool.length) return undefined;
  const weights = pool.map((p) => {
    const base = p.line === "MID" ? 6 : p.line === "ATT" ? 4.5 : 1.8;
    return base * (0.6 + (p.a?.[A.shortPass] ?? p.a?.[A.vision] ?? p.ca) / 90);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Simulate every fixture on a date except the user's club. */
export function simulateDay(career: Career, date: string, skipClub?: string) {
  const rng = makeRng(hashSeed(date + career.season));
  let n = 0;
  const stories: { title: string; body: string; weight: number }[] = [];

  for (const fx of career.fixtures) {
    if (fx.date !== date || fx.played) continue;
    if (skipClub && (fx.home === skipClub || fx.away === skipClub)) continue;

    // Auto-fix any injured/banned AI starters and tick down existing bans on matchday.
    for (const cid of [fx.home, fx.away]) {
      for (const pid of career.squads[cid] ?? []) {
        const p = career.players[pid];
        if (p && p.ban > 0) p.ban = Math.max(0, p.ban - 1);
      }
      if (cid !== career.clubId) ensureHealthyLineup(career, cid);
    }

    const [hg, ag] = quickScore(career, fx, rng);
    fx.played = true;
    fx.hg = hg;
    fx.ag = ag;
    applyResult(career, fx, hg, ag);
    n++;

    // Populate apps, goals, assists, ratings, and occasional cards for user's league so tables & top scorers stay rich.
    if (fx.leagueId === career.leagueId) {
      const goalsPerSide: [number, number] = [hg, ag];
      for (const side of [0, 1] as const) {
        const cid = side === 0 ? fx.home : fx.away;
        const gCount = goalsPerSide[side];
        const conceded = goalsPerSide[side === 0 ? 1 : 0];
        const won = gCount > conceded;
        const drew = gCount === conceded;
        const lineupIds = career.tactics[cid]?.lineup ?? [];
        const starters = lineupIds.map((id) => career.players[id]).filter((p): p is GPlayer => !!p);

        for (const p of starters) {
          p.stats.apps++;
          let r = 6.3 + rng() * 0.65 + (won ? 0.3 : drew ? 0.05 : -0.2);
          if (conceded === 0 && (p.line === "GK" || p.line === "DEF")) r += 0.3;
          p.stats.ratingSum += Math.round(clamp(r, 5.2, 9.2) * 100);
          p.form = clamp(Math.round(p.form * 0.75 + (60 + (r - 6.5) * 15) * 0.25), 15, 95);
        }

        for (let g = 0; g < gCount; g++) {
          const scorer = pickWeightedScorer(starters, rng);
          if (scorer) {
            scorer.stats.goals++;
            scorer.stats.ratingSum += 85;
            if (rng() < 0.72) {
              const assister = pickWeightedAssister(starters, scorer.id, rng);
              if (assister) {
                assister.stats.assists++;
                assister.stats.ratingSum += 50;
              }
            }
          }
        }

        if (starters.length && rng() < 0.025) {
          const carded = starters[Math.floor(rng() * starters.length)];
          if (carded && carded.line !== "GK") carded.ban = Math.max(carded.ban, 1);
        }
      }
    }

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
