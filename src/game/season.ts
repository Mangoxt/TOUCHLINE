import type { Career, Finance, Fixture, GPlayer } from "../types";
import { applyResult, autoLineup, marketValue, money, wageFor } from "./core";
import { buildFixtures, SEASON_START } from "./calendar";
import { commitMatch, simulateDay } from "./match";
import { hashSeed, makeRng, rint } from "./rng";

export function askingPrice(p: GPlayer) {
  const potential = Math.max(0, p.pa - p.ca);
  return Math.round((p.value * (1.15 + potential * 0.012) + (p.listed ? 0 : p.value * 0.1)) / 100_000) * 100_000;
}

export function wageDemand(p: GPlayer) {
  return Math.round((p.wage * 1.18) / 1000) * 1000;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function userFixtureOn(career: Career, date: string): Fixture | undefined {
  return career.fixtures.find(
    (f) => f.date === date && !f.played && (f.home === career.clubId || f.away === career.clubId),
  );
}

export function nextUserFixture(career: Career): Fixture | undefined {
  return career.fixtures
    .filter((f) => !f.played && (f.home === career.clubId || f.away === career.clubId) && f.date >= career.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function lastSeasonDate(career: Career) {
  return career.fixtures.reduce((m, f) => (f.date > m ? f.date : m), SEASON_START);
}

/** Advance to the user's next match. Returns the fixture to play, if any. */
export function advanceToNextMatch(career: Career, maxDays = 400): Fixture | undefined {
  // A fixture can already be due today; never skip it.
  const due = userFixtureOn(career, career.date);
  if (due) return due;
  const endDate = lastSeasonDate(career);
  for (let i = 0; i < maxDays; i++) {
    if (career.date >= endDate) {
      if (career.fixtures.every((f) => f.played)) {
        career.seasonOver = true;
        return undefined;
      }
    }
    career.date = addDaysLocal(career.date, 1);
    simulateDay(career, career.date, career.clubId);
    weeklyTasks(career, career.date);
    const fx = userFixtureOn(career, career.date);
    if (fx) return fx;
  }
  return undefined;
}

export function addDaysLocal(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isMonday(iso: string) {
  return new Date(iso + "T12:00:00Z").getUTCDay() === 1;
}

export function weeklyTasks(career: Career, date: string) {
  if (!isMonday(date)) return;
  const rng = makeRng(hashSeed("week" + date + career.season));

  for (const p of Object.values(career.players)) {
    if (p.injury > 0) {
      p.injury = Math.max(0, p.injury - 1);
      p.fitness = clamp(p.fitness + 4, 30, 100);
      continue;
    }
    p.fitness = clamp(p.fitness + rint(rng, 5, 14), 20, 100);
    p.form = clamp(p.form + rint(rng, -4, 4), 10, 100);
    p.morale = clamp(p.morale + (p.morale > 62 ? -1 : 1), 15, 100);
    if (rng() < 0.035) {
      p.injury = rint(rng, 1, 5);
    } else if (p.age <= 23 && p.ca < p.pa && rng() < 0.28) {
      p.ca = Math.min(p.pa, p.ca + 1);
      p.value = marketValue(p.ca, p.age);
    } else if (p.age >= 31 && rng() < 0.12) {
      p.ca = Math.max(35, p.ca - 1);
      p.value = marketValue(p.ca, p.age);
    }
  }

  // Wage bill once a week for every club, only the user's club really matters.
  const fin = career.finances[career.clubId];
  if (fin) {
    const wageBill = (career.squads[career.clubId] ?? []).reduce((s, id) => s + (career.players[id]?.wage ?? 0), 0);
    fin.balance -= Math.round(wageBill / 52);
  }

  // Incoming bids for your players during the window.
  if (career.windowOpen && rng() < 0.45) {
    const squad = (career.squads[career.clubId] ?? []).map((id) => career.players[id]).filter(Boolean);
    if (squad.length > 16) {
      const target = squad.sort((a, b) => b.value - a.value)[rint(rng, 0, Math.min(6, squad.length - 1))];
      const buyers = Object.values(career.clubs).filter(
        (c) => c.id !== career.clubId && c.reputation >= career.clubs[career.clubId].reputation - 6,
      );
      const buyer = buyers[rint(rng, 0, Math.max(0, buyers.length - 1))];
      if (buyer) {
        const fee = Math.round((askingPrice(target) * 0.8) / 100_000) * 100_000;
        career.offers.push({
          id: `in-${date}-${target.id}`,
          playerId: target.id,
          fromClubId: buyer.id,
          toClubId: career.clubId,
          fee,
          wage: wageDemand(target),
          years: 3,
          date,
          status: "pending",
          incoming: true,
        });
        career.inbox.unshift({
          id: `io-${date}-${target.id}`,
          date,
          from: "Transfer Desk",
          subject: `Bid from ${buyer.name} for ${target.name}`,
          body: `${buyer.name} has made a bid of ${money(fee)} for ${target.name}. Open Transfers to accept or reject it.`,
          read: false,
          tone: "info",
        });
      }
    }
  }

  // AI clubs trade among themselves to keep the market alive.
  if (career.windowOpen && rng() < 0.6) {
    aiTransfer(career, rng);
  }
}

function aiTransfer(career: Career, rng: () => number) {
  const clubs = Object.values(career.clubs).filter((c) => c.id !== career.clubId);
  const buyer = clubs[rint(rng, 0, clubs.length - 1)];
  const sellers = clubs.filter((c) => c.id !== buyer.id && Math.abs(c.reputation - buyer.reputation) < 14);
  if (!sellers.length) return;
  const seller = sellers[rint(rng, 0, sellers.length - 1)];
  const pool = (career.squads[seller.id] ?? [])
    .map((id) => career.players[id])
    .filter((p) => p && p.value < (career.finances[buyer.id]?.transferBudget ?? 0) * 0.8);
  if (!pool.length) return;
  const p = pool[rint(rng, 0, pool.length - 1)];
  const fin = career.finances[buyer.id];
  if (!fin || fin.transferBudget < p.value) return;
  movePlayer(career, p.id, buyer.id, p.value);
  fin.transferBudget -= p.value;
  career.finances[seller.id].transferBudget += p.value;
}

export function movePlayer(career: Career, playerId: string, toClubId: string, fee: number) {
  const p = career.players[playerId];
  if (!p) return;
  const from = p.clubId;
  if (from) career.squads[from] = (career.squads[from] ?? []).filter((id) => id !== playerId);
  career.squads[toClubId] = [...(career.squads[toClubId] ?? []), playerId];
  p.clubId = toClubId;
  p.morale = clamp(p.morale + 8, 20, 100);
  p.listed = false;
  if (from) {
    const ft = career.tactics[from];
    if (ft && ft.lineup.includes(playerId)) {
      const { lineup, bench } = autoLineup(career, from, ft.formation);
      ft.lineup = lineup;
      ft.bench = bench;
    }
  }
  const t = career.tactics[toClubId];
  if (t) {
    const { lineup, bench } = autoLineup(career, toClubId, t.formation);
    t.lineup = lineup;
    t.bench = bench;
  }
  void fee;
}

export interface BidResult {
  ok: boolean;
  message: string;
  offerId?: string;
  completed?: boolean;
}

export function submitBid(career: Career, playerId: string, fee: number, wage: number, years: number): BidResult {
  const p = career.players[playerId];
  if (!p || !p.clubId) return { ok: false, message: "Player not found." };
  if (!career.windowOpen) return { ok: false, message: "The transfer window is closed." };
  const fin = career.finances[career.clubId];
  if (!fin) return { ok: false, message: "No budget." };
  if (fee > fin.transferBudget) {
    return { ok: false, message: `That fee is above your transfer budget (${money(fin.transferBudget)}).` };
  }
  const asking = askingPrice(p);
  if (fee < asking * 0.72) {
    return { ok: false, message: `${career.clubs[p.clubId].name} reject ${money(fee)}. They want about ${money(asking)}.` };
  }
  if (fee < asking) {
    const offer = {
      id: `out-${Date.now()}`,
      playerId,
      fromClubId: p.clubId,
      toClubId: career.clubId,
      fee,
      wage,
      years,
      date: career.date,
      status: "counter" as const,
      counterFee: asking,
      incoming: false,
    };
    career.offers.push(offer);
    return {
      ok: false,
      message: `${career.clubs[p.clubId].name} want ${money(asking)}. You can accept the counter offer in the Offers list.`,
      offerId: offer.id,
    };
  }
  const demand = wageDemand(p);
  if (wage < demand * 0.9) {
    return { ok: false, message: `${p.name} wants wages of about ${money(demand)} per year.` };
  }
  const squadSize = (career.squads[career.clubId] ?? []).length;
  if (squadSize >= 32) return { ok: false, message: "Your squad is full (32 players)." };
  fin.transferBudget -= fee;
  career.finances[p.clubId].transferBudget += fee;
  const fromName = career.clubs[p.clubId].name;
  movePlayer(career, playerId, career.clubId, fee);
  p.wage = wage;
  p.contract = career.season + years;
  career.inbox.unshift({
    id: `t-${playerId}-${career.date}`,
    date: career.date,
    from: "Transfer Desk",
    subject: `${p.name} signs from ${fromName}`,
    body: `${p.name} joins ${career.clubs[career.clubId].name} for ${money(fee)} on a ${years}-year deal at ${money(wage)} per year.`,
    read: false,
    tone: "good",
  });
  return { ok: true, message: `${p.name} is now your player.`, completed: true };
}

export function acceptCounter(career: Career, offerId: string): BidResult {
  const o = career.offers.find((x) => x.id === offerId);
  if (!o || !o.counterFee) return { ok: false, message: "Offer not found." };
  const fin = career.finances[career.clubId];
  if (!fin || fin.transferBudget < o.counterFee) return { ok: false, message: "Not enough transfer budget." };
  const p = career.players[o.playerId];
  fin.transferBudget -= o.counterFee;
  career.finances[o.fromClubId].transferBudget += o.counterFee;
  movePlayer(career, p.id, career.clubId, o.counterFee);
  p.wage = o.wage;
  p.contract = career.season + o.years;
  o.status = "accepted";
  career.inbox.unshift({
    id: `t2-${o.id}`,
    date: career.date,
    from: "Transfer Desk",
    subject: `${p.name} signs`,
    body: `The counter offer of ${money(o.counterFee)} was accepted. ${p.name} is now your player.`,
    read: false,
    tone: "good",
  });
  return { ok: true, message: `${p.name} joins for ${money(o.counterFee)}.`, completed: true };
}

export function resolveIncoming(career: Career, offerId: string, accept: boolean) {
  const o = career.offers.find((x) => x.id === offerId);
  if (!o || !o.incoming) return;
  const p = career.players[o.playerId];
  o.status = accept ? "accepted" : "rejected";
  if (!accept) {
    career.offers = career.offers.filter((x) => x.id !== offerId);
    return;
  }
  const fin = career.finances[career.clubId];
  fin.transferBudget += o.fee;
  career.finances[o.fromClubId].transferBudget -= o.fee;
  movePlayer(career, p.id, o.fromClubId, o.fee);
  p.contract = career.season + o.years;
  p.wage = Math.max(p.wage, o.wage);
  career.inbox.unshift({
    id: `sale-${offerId}`,
    date: career.date,
    from: "Transfer Desk",
    subject: `${p.name} sold to ${career.clubs[o.fromClubId].name}`,
    body: `${p.name} has left for ${money(o.fee)}. The money is added to your transfer budget.`,
    read: false,
    tone: "bad",
  });
}

/** Full time: commit the match and advance the clock to the next day. */
export function finishMatch(career: Career, result: Parameters<typeof commitMatch>[1]) {
  commitMatch(career, result);
  career.date = addDaysLocal(career.date, 1);
  simulateDay(career, career.date, career.clubId);
  weeklyTasks(career, career.date);
}

/** Start a new season: age players, expire contracts, promote and relegate, rebuild fixtures. */
export function startNewSeason(career: Career) {
  career.season += 1;
  career.seasonOver = false;
  career.tables = {};
  career.offers = [];

  for (const lg of Object.values(career.leagues)) {
    career.tables[lg.id] = {};
    for (const id of lg.clubIds) {
      career.tables[lg.id][id] = { clubId: id, pl: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
    }
  }

  // Promotion and relegation between tiers of the same country.
  const pairs: [string, string][] = [
    ["eng1", "eng2"],
    ["esp1", "esp2"],
    ["ita1", "ita2"],
    ["ger1", "ger2"],
    ["fra1", "fra2"],
  ];
  for (const [topId, secondId] of pairs) {
    const top = career.tables[topId];
    const second = career.tables[secondId];
    if (!top || !second) continue;
    const sortedTop = Object.values(top).sort((a, b) => b.pts - a.pts);
    const sortedSecond = Object.values(second).sort((a, b) => b.pts - a.pts);
    const down = sortedTop.slice(-3).map((r) => r.clubId);
    const up = sortedSecond.slice(0, 3).map((r) => r.clubId);
    const topLeague = career.leagues[topId];
    const secondLeague = career.leagues[secondId];
    for (const id of down) {
      topLeague.clubIds = topLeague.clubIds.filter((x) => x !== id);
      secondLeague.clubIds.push(id);
      career.clubs[id].leagueId = secondId;
    }
    for (const id of up) {
      secondLeague.clubIds = secondLeague.clubIds.filter((x) => x !== id);
      topLeague.clubIds.push(id);
      career.clubs[id].leagueId = topId;
    }
  }

  for (const p of Object.values(career.players)) {
    p.age += 1;
    p.stats = { apps: 0, goals: 0, assists: 0, ratingSum: 0 };
    p.contract -= 1;
    p.fitness = 90;
    p.injury = 0;
    if (p.age <= 23 && p.ca < p.pa) p.ca = Math.min(p.pa, p.ca + 2);
    else if (p.age >= 31) p.ca = Math.max(35, p.ca - 2);
    p.value = marketValue(p.ca, p.age);
    p.wage = wageFor(p.ca, p.age);
    if (p.contract < career.season) {
      p.clubId = null;
      p.listed = true;
    }
  }
  for (const clubId of Object.keys(career.squads)) {
    career.squads[clubId] = career.squads[clubId].filter((id) => career.players[id]?.clubId === clubId);
  }

  career.leagueId = career.clubs[career.clubId].leagueId;
  career.fixtures = buildFixtures(Object.values(career.leagues), career.season).map((f) => ({ ...f }) as Fixture);
  career.date = addDaysLocal(SEASON_START, 0);
  career.date = `${career.season}-08-15`;
  career.windowOpen = true;
  career.boardConfidence = clamp(career.boardConfidence, 20, 90);

  for (const club of Object.values(career.clubs)) {
    const t = career.tactics[club.id];
    if (!t) continue;
    const { lineup, bench } = autoLineup(career, club.id, t.formation);
    t.lineup = lineup;
    t.bench = bench;
  }

  career.inbox.unshift({
    id: `season-${career.season}`,
    date: career.date,
    from: "The Board",
    subject: `Season ${career.season}/${(career.season + 1) % 100}`,
    body: `A new season starts today. Objective: ${career.boardTarget}. Check the squad, renew the contracts and use the transfer window before it closes.`,
    read: false,
    tone: "board",
  });
}

export function financesOf(career: Career, clubId: string): Finance {
  return career.finances[clubId] ?? { balance: 0, transferBudget: 0, wageBudget: 0 };
}

export function sortedFixtures(career: Career, leagueId: string): Fixture[] {
  return career.fixtures.filter((f) => f.leagueId === leagueId).sort((a, b) => a.date.localeCompare(b.date));
}

export function seasonFixturesFor(career: Career, clubId: string): Fixture[] {
  return career.fixtures
    .filter((f) => f.home === clubId || f.away === clubId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export { applyResult };
