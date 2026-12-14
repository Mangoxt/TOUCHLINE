import type { Career, Finance, Fixture, GPlayer } from "../types";
import { applyResult, autoLineup, marketValue, money, wageFor } from "./core";
import { buildFixtures, inWindow, SEASON_START } from "./calendar";
import { addNews } from "./news";
import { generateYouth, padSquads } from "./newCareer";
import { buildPress } from "./morale";
import { maybeClubIncident } from "./incidents";
import { availability } from "./market";
import { keepSpecialMorale } from "./specialPlayers";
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

/** Play every fixture that is still open, so the tables are complete. */
function finishLeftovers(career: Career) {
  const dates = [...new Set(career.fixtures.filter((f) => !f.played).map((f) => f.date))].sort();
  for (const d of dates) simulateDay(career, d, career.clubId);
}

/** Advance to the user's next match. Returns the fixture to play, if any. */
export function advanceToNextMatch(career: Career, maxDays = 400): Fixture | undefined {
  // The other matches of today must be played as well, or they stay open forever.
  simulateDay(career, career.date, career.clubId);
  // A fixture can already be due today; never skip it.
  const due = userFixtureOn(career, career.date);
  if (due) return due;
  const endDate = lastSeasonDate(career);
  for (let i = 0; i < maxDays; i++) {
    career.date = addDaysLocal(career.date, 1);
    simulateDay(career, career.date, career.clubId);
    weeklyTasks(career, career.date);
    const fx = userFixtureOn(career, career.date);
    if (fx) return fx;
    if (career.date >= endDate && !nextUserFixture(career)) {
      finishLeftovers(career);
      career.seasonOver = true;
      return undefined;
    }
  }
  finishLeftovers(career);
  if (!nextUserFixture(career)) career.seasonOver = true;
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

  // A club story every few weeks: a fight, a late player, an angry board.
  maybeClubIncident(career, makeRng(hashSeed("incident" + date + career.season)));

  // The transfer window follows the calendar: summer, winter, and the short
  // window at the end of the season.
  const open = inWindow(date);
  if (open !== career.windowOpen) {
    career.windowOpen = open;
    addNews(career, {
      date,
      kind: "transfer",
      title: open ? "Transfer penceresi açıldı" : "Transfer penceresi kapandı",
      body: open
        ? "Kulüpler artık oyuncu alıp satabilir. Penceresi açık olan kulüpler görüşmelere başladı."
        : "Transfer penceresi kapandı. Yeni anlaşmalar bir sonraki döneme kaldı.",
    });
  }
  const training = career.training ?? { focus: "balanced" as const, intensity: 1 as const };
  const recovery = [13, 9, 5][training.intensity] ?? 9;
  const injuryRisk = [0.02, 0.035, 0.062][training.intensity] ?? 0.035;
  const focusBonus = (p: { line: string; pos: string }) => {
    const f = training.focus;
    if (f === "balanced") return 1;
    if (f === "attack") return p.line === "ATT" || p.line === "MID" ? 1.5 : 0.8;
    if (f === "defence") return p.line === "DEF" || p.line === "GK" ? 1.5 : 0.8;
    if (f === "fitness") return 1.25;
    if (f === "technical") return p.line === "MID" || p.line === "ATT" ? 1.45 : 0.9;
    return 1;
  };

  for (const p of Object.values(career.players)) {
    if (p.id === "p-ugur-bdhm") {
      p.morale = 100;
      continue;
    }
    const mine = p.clubId === career.clubId;
    const pRecovery = mine ? recovery : 9;
    const pRisk = mine ? injuryRisk : p.clubId ? 0.025 : 0;
    const pFocus = mine ? focusBonus(p) : 1;
    if (p.injury > 0) {
      p.injury = Math.max(0, p.injury - 1);
      p.fitness = clamp(p.fitness + 4, 30, 100);
      continue;
    }
    p.fitness = clamp(p.fitness + rint(rng, Math.max(3, pRecovery - 4), pRecovery), 20, 100);
    p.form = clamp(p.form + rint(rng, -4, 4), 10, 100);
    p.morale = clamp(p.morale + (p.morale > 62 ? -1 : 1), 15, 100);
    if (pRisk > 0 && rng() < pRisk) {
      p.injury = rint(rng, 1, 5);
    } else if (p.clubId && p.age <= 24 && p.ca < p.pa && rng() < 0.26 * pFocus) {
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
          from: "Transfer Ofisi",
          subject: `${buyer.name}, ${target.name} için teklif verdi`,
          body: `${buyer.name}, ${target.name} için ${money(fee)} teklif etti. Transfer ekranından kabul edebilir veya reddedebilirsin.`,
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
  const clubs = Object.values(career.clubs).filter(
    (c) => c.id !== career.clubId && (career.squads[c.id] ?? []).length < 32,
  );
  if (!clubs.length) return;
  const buyer = clubs[rint(rng, 0, clubs.length - 1)];
  const sellers = Object.values(career.clubs).filter(
    (c) =>
      c.id !== career.clubId &&
      c.id !== buyer.id &&
      (career.squads[c.id] ?? []).length > 18 &&
      Math.abs(c.reputation - buyer.reputation) < 14,
  );
  if (!sellers.length) return;
  const seller = sellers[rint(rng, 0, sellers.length - 1)];
  const sellerIds = career.squads[seller.id] ?? [];
  const gkCount = sellerIds.filter((id) => career.players[id]?.pos === "GK").length;
  const pool = sellerIds
    .map((id) => career.players[id])
    .filter(
      (p) =>
        p &&
        (p.pos !== "GK" || gkCount > 2) &&
        p.value < (career.finances[buyer.id]?.transferBudget ?? 0) * 0.8,
    );
  if (!pool.length) return;
  const p = pool[rint(rng, 0, pool.length - 1)];
  const fin = career.finances[buyer.id];
  if (!fin || fin.transferBudget < p.value) return;
  const fee = p.value;
  movePlayer(career, p.id, buyer.id, fee);
  fin.transferBudget -= fee;
  career.finances[seller.id].transferBudget += fee;
  const m = (v: number) => `${Math.round(v / 100_000) / 10}M €`;
  addNews(career, {
    date: career.date,
    kind: "transfer",
    title: `${buyer.name}, ${p.name}'i aldı`,
    body: `${seller.name}, ${p.name} için ${m(fee)} bonservis aldı. Oyuncu ${buyer.name} ile anlaştı.`,
  });
}

export function movePlayer(career: Career, playerId: string, toClubId: string, fee: number) {
  const p = career.players[playerId];
  if (!p) return;
  const from = p.clubId;
  if (from) career.squads[from] = (career.squads[from] ?? []).filter((id) => id !== playerId);
  career.squads[toClubId] = [...(career.squads[toClubId] ?? []), playerId];
  p.clubId = toClubId;
  p.morale = clamp(p.morale + 8, 20, 100);
  keepSpecialMorale(p);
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
  if (!p) return { ok: false, message: "Oyuncu bulunamadı." };
  if (p.clubId === career.clubId) return { ok: false, message: "Bu oyuncu zaten senin kadronda." };
  const fin = career.finances[career.clubId];
  if (!fin) return { ok: false, message: "Bütçe yok." };
  if (!p.clubId) {
    if (fee > 0) return { ok: false, message: "Serbest oyuncular için bonservis ödenmez." };
    const demand = wageDemand(p);
    if (wage < demand * 0.85) {
      return { ok: false, message: `${p.name} yıllık yaklaşık ${money(demand)} ücret istiyor.` };
    }
    const squadSize = (career.squads[career.clubId] ?? []).length;
    if (squadSize >= 32) return { ok: false, message: "Kadro dolu (32 oyuncu)." };
    const cleanYears = Math.max(1, Math.min(5, years));
    movePlayer(career, playerId, career.clubId, 0);
    p.wage = wage;
    p.contract = career.season + cleanYears;
    career.inbox.unshift({
      id: `t-free-${playerId}-${career.date}`,
      date: career.date,
      from: "Transfer Ofisi",
      subject: `${p.name} serbest transferle katıldı`,
      body: `${p.name}, ${career.clubs[career.clubId].name} ile yıllık ${money(wage)} ücretle ${cleanYears} yıllığına anlaştı.`,
      read: false,
      tone: "good",
    });
    return { ok: true, message: `${p.name} artık senin oyuncun.`, completed: true };
  }
  if (!career.windowOpen) return { ok: false, message: "Transfer penceresi kapalı." };
  if (fee > fin.transferBudget) {
    return { ok: false, message: `Bu bonservis transfer bütçenin üstünde (${money(fin.transferBudget)}).` };
  }
  // A club that wants to keep a player says no, or asks for a lot more.
  const av = availability(career, p);
  if (!av.open && fee < askingPrice(p) * av.premium * 1.05) {
    return {
      ok: false,
      message: `${career.clubs[p.clubId].name} ${p.name} için \u201ckulübün planında\u201d diyor (${av.label}). Bu seviyede bir teklif yetmez.`,
    };
  }
  const asking = Math.round(askingPrice(p) * av.premium);
  if (fee < asking * 0.72) {
    return { ok: false, message: `${career.clubs[p.clubId].name} ${money(fee)} teklifini reddetti. Yaklaşık ${money(asking)} istiyorlar.` };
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
      message: `${career.clubs[p.clubId].name} ${money(asking)} istiyor. Teklifler listesinden karşı teklifi kabul edebilirsin.`,
      offerId: offer.id,
    };
  }
  const demand = wageDemand(p);
  if (wage < demand * 0.9) {
    return { ok: false, message: `${p.name} yıllık yaklaşık ${money(demand)} ücret istiyor.` };
  }
  const squadSize = (career.squads[career.clubId] ?? []).length;
  if (squadSize >= 32) return { ok: false, message: "Kadro dolu (32 oyuncu)." };
  fin.transferBudget -= fee;
  if (career.finances[p.clubId]) career.finances[p.clubId].transferBudget += fee;
  const fromName = career.clubs[p.clubId].name;
  movePlayer(career, playerId, career.clubId, fee);
  p.wage = wage;
  p.contract = career.season + Math.max(1, Math.min(5, years));
  career.inbox.unshift({
    id: `t-${playerId}-${career.date}`,
    date: career.date,
    from: "Transfer Ofisi",
    subject: `${p.name} ${fromName} kulübünden geldi`,
    body: `${p.name}, ${career.clubs[career.clubId].name} ile ${money(fee)} bonservis ve yıllık ${money(wage)} ücretle ${years} yıllığına anlaştı.`,
    read: false,
    tone: "good",
  });
  return { ok: true, message: `${p.name} artık senin oyuncun.`, completed: true };
}

export function acceptCounter(career: Career, offerId: string): BidResult {
  const o = career.offers.find((x) => x.id === offerId);
  if (!o || !o.counterFee) return { ok: false, message: "Teklif bulunamadı." };
  const fin = career.finances[career.clubId];
  if (!fin || fin.transferBudget < o.counterFee) return { ok: false, message: "Transfer bütçesi yetersiz." };
  const p = career.players[o.playerId];
  if (!p || p.clubId !== o.fromClubId) return { ok: false, message: "Oyuncu artık bu kulüpte değil." };
  if ((career.squads[career.clubId] ?? []).length >= 32) return { ok: false, message: "Kadro dolu (32 oyuncu)." };
  fin.transferBudget -= o.counterFee;
  if (career.finances[o.fromClubId]) career.finances[o.fromClubId].transferBudget += o.counterFee;
  movePlayer(career, p.id, career.clubId, o.counterFee);
  p.wage = o.wage;
  p.contract = career.season + o.years;
  o.status = "accepted";
  career.inbox.unshift({
    id: `t2-${o.id}`,
    date: career.date,
    from: "Transfer Ofisi",
    subject: `${p.name} transfer tamamlandı`,
    body: `${money(o.counterFee)} tutarındaki karşı teklif kabul edildi. ${p.name} artık senin oyuncun.`,
    read: false,
    tone: "good",
  });
  return { ok: true, message: `${p.name} ${money(o.counterFee)} karşılığında katıldı.`, completed: true };
}

export function resolveIncoming(career: Career, offerId: string, accept: boolean) {
  const o = career.offers.find((x) => x.id === offerId);
  if (!o || !o.incoming) return;
  const p = career.players[o.playerId];
  const buyerFin = career.finances[o.fromClubId];
  const buyerClub = career.clubs[o.fromClubId];
  if (!accept || !p || p.clubId !== career.clubId || !buyerFin || !buyerClub || buyerFin.transferBudget < o.fee) {
    o.status = "rejected";
    career.offers = career.offers.filter((x) => x.id !== offerId);
    return;
  }
  o.status = "accepted";
  const fin = career.finances[career.clubId];
  fin.transferBudget += o.fee;
  buyerFin.transferBudget -= o.fee;
  movePlayer(career, p.id, o.fromClubId, o.fee);
  p.contract = career.season + o.years;
  p.wage = Math.max(p.wage, o.wage);
  career.inbox.unshift({
    id: `sale-${offerId}`,
    date: career.date,
    from: "Transfer Ofisi",
    subject: `${p.name} ${buyerClub.name} kulübüne satıldı`,
    body: `${p.name} ${money(o.fee)} karşılığında ayrıldı. Para transfer bütçene eklendi.`,
    read: false,
    tone: "bad",
  });
}

/** Full time: commit the match and advance the clock to the next day. */
export function finishMatch(career: Career, result: Parameters<typeof commitMatch>[1]) {
  commitMatch(career, result);
  career.incidents = (career.incidents ?? []).filter((i) => i.where !== "match");

  // Fan mood and the press conference that follows every match.
  const home = result.home === career.clubId;
  const gf = home ? result.hg : result.ag;
  const ga = home ? result.ag : result.hg;
  const fanDelta = gf > ga ? 3 : gf === ga ? 0 : -4;
  career.fans = clamp((career.fans ?? 55) + fanDelta, 0, 100);
  career.press = career.press ?? { pending: [], history: [] };
  career.press.pending = buildPress(career);

  // The rest of today's matches must be played before the clock moves on.
  simulateDay(career, career.date, career.clubId);
  career.date = addDaysLocal(career.date, 1);
  simulateDay(career, career.date, career.clubId);
  weeklyTasks(career, career.date);
}

/** Start a new season: age players, expire contracts, promote and relegate, rebuild fixtures. */
export function startNewSeason(career: Career) {
  // Keep the finished tables: promotion and relegation read them.
  const finalTables = career.tables ?? {};
  const oldLeagueId = career.leagueId;
  const oldSeason = career.season;

  career.season += 1;
  career.seasonOver = false;
  career.offers = [];
  career.incidents = [];

  // Promotion and relegation between tiers of the same country (snapshot first before mutating league rosters).
  const pairs: [string, string][] = [
    ["eng1", "eng2"],
    ["esp1", "esp2"],
    ["ita1", "ita2"],
    ["ger1", "ger2"],
    ["fra1", "fra2"],
  ];
  const swaps: { topId: string; secondId: string; down: string[]; up: string[] }[] = [];
  for (const [topId, secondId] of pairs) {
    const top = finalTables[topId];
    const second = finalTables[secondId];
    if (!top || !second) continue;
    const sortedTop = Object.values(top)
      .filter((r) => r.pl > 0)
      .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
    const sortedSecond = Object.values(second)
      .filter((r) => r.pl > 0)
      .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
    if (sortedTop.length < 4 || sortedSecond.length < 4) continue;
    swaps.push({
      topId,
      secondId,
      down: sortedTop.slice(-3).map((r) => r.clubId),
      up: sortedSecond.slice(0, 3).map((r) => r.clubId),
    });
  }
  for (const { topId, secondId, down, up } of swaps) {
    const topLeague = career.leagues[topId];
    const secondLeague = career.leagues[secondId];
    if (!topLeague || !secondLeague) continue;
    for (const id of down) {
      topLeague.clubIds = topLeague.clubIds.filter((x) => x !== id);
      if (!secondLeague.clubIds.includes(id)) secondLeague.clubIds.push(id);
      if (career.clubs[id]) career.clubs[id].leagueId = secondId;
    }
    for (const id of up) {
      secondLeague.clubIds = secondLeague.clubIds.filter((x) => x !== id);
      if (!topLeague.clubIds.includes(id)) topLeague.clubIds.push(id);
      if (career.clubs[id]) career.clubs[id].leagueId = topId;
    }
  }

  // Award final-position prize money and refresh seasonal transfer/wage budgets.
  const secondTierIds = new Set(pairs.map(([, s]) => s));
  for (const [lgId, table] of Object.entries(finalTables)) {
    const sorted = Object.values(table)
      .filter((r) => r.pl > 0)
      .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
    const n = sorted.length;
    if (!n) continue;
    const tierMult = secondTierIds.has(lgId) ? 0.35 : 1;
    for (let i = 0; i < n; i++) {
      const fin = career.finances[sorted[i].clubId];
      if (!fin) continue;
      const prize = Math.round(((1_200_000 + ((n - i) / n) * 14_000_000) * tierMult) / 100_000) * 100_000;
      fin.balance += prize;
    }
  }
  for (const c of Object.values(career.clubs)) {
    const fin = career.finances[c.id];
    if (!fin) continue;
    const baseBudget = Math.round((400_000 * Math.exp((c.reputation - 45) * 0.2)) / 100_000) * 100_000;
    fin.transferBudget = Math.max(baseBudget, Math.round((fin.transferBudget * 0.4 + baseBudget) / 100_000) * 100_000);
    fin.wageBudget = Math.round(baseBudget * 0.6);
  }

  // Fresh tables, built from the new league membership.
  career.tables = {};
  for (const lg of Object.values(career.leagues)) {
    career.tables[lg.id] = {};
    for (const id of lg.clubIds) {
      career.tables[lg.id][id] = { clubId: id, pl: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
    }
  }

  for (const p of Object.values(career.players)) {
    p.age += 1;
    p.stats = { apps: 0, goals: 0, assists: 0, ratingSum: 0 };
    p.fitness = 90;
    p.injury = 0;
    p.ban = 0;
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
  padSquads(career);

  career.leagueId = career.clubs[career.clubId].leagueId;
  const firstMatchDay = `${career.season}-08-15`;
  career.fixtures = buildFixtures(Object.values(career.leagues), career.season, firstMatchDay);
  // Pre-season: the transfer window is open and the first match is weeks away.
  career.date = `${career.season}-07-01`;
  career.windowOpen = true;
  career.lastMatchId = null;
  career.seasonOver = false;
  career.boardConfidence = clamp(career.boardConfidence, 20, 90);

  // A new target from the new squad strength.
  const leagueNow = career.leagues[career.leagueId];
  if (leagueNow) {
    const strength = (id: string) => {
      const ids = career.squads[id] ?? [];
      const ca = ids
        .map((pid) => career.players[pid]?.ca ?? 0)
        .sort((a, b) => b - a)
        .slice(0, 11);
      return ca.length ? ca.reduce((a, b) => a + b, 0) / ca.length : 40;
    };
    const ranked = [...leagueNow.clubIds].sort((a, b) => strength(b) - strength(a));
    const rank = ranked.indexOf(career.clubId) + 1;
    const size = leagueNow.clubIds.length;
    career.boardTarget =
      rank <= 2
        ? "Şampiyon ol"
        : rank <= 5
          ? `İlk ${Math.max(3, Math.round(size * 0.15))} içinde bitir`
          : rank <= 10
            ? "İlk yarıyı bitir"
            : "Küme düşmekten kurtul";
  }

  for (const club of Object.values(career.clubs)) {
    const t = career.tactics[club.id];
    if (!t) continue;
    const { lineup, bench } = autoLineup(career, club.id, t.formation);
    t.lineup = lineup;
    t.bench = bench;
  }

  // Youth intake: every club gets a small group of new young players.
  for (const clubId of Object.keys(career.clubs)) {
    generateYouth(career, clubId, 2, career.season * 7 + clubId.length);
  }

  career.inbox.unshift({
    id: `season-${career.season}`,
    date: career.date,
    from: "Yönetim",
    subject: `Sezon ${career.season}/${(career.season + 1) % 100} hazırlığı başladı`,
    body: `Yeni sezon hazırlığı bugün başlıyor. İlk lig maçı 15 Ağustos. Hedef: ${career.boardTarget}. Transfer penceresi açık; kadroyu gözden geçir, sözleşmeleri yenile ve hamlelerini yap.`,
    read: false,
    tone: "board",
  });

  // Season stories in the news feed.
  const champion = Object.values(finalTables[oldLeagueId] ?? {})
    .filter((r) => r.pl > 0)
    .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga))[0];
  if (champion) {
    addNews(career, {
      date: career.date,
      kind: "lig",
      title: `${career.clubs[champion.clubId].name} ${oldSeason}/${(oldSeason + 1) % 100} sezonunun şampiyonu`,
      body: `${career.leagues[oldLeagueId]?.name ?? "Lig"} ligini ${champion.pts} puanla ${career.clubs[champion.clubId].name} kazandı.`,
    });
  }
  addNews(career, {
    date: career.date,
    kind: "lig",
    title: `Sezon ${career.season}/${(career.season + 1) % 100} hazırlıkları başladı`,
    body: `Yeni sezon 15 Ağustos'ta başlıyor. Transfer penceresi açık, kulüpler kadrolarını kuruyor.`, 
  });
}

/** Offer a new contract to one of your players. */
export function renewContract(career: Career, playerId: string, wage: number, years: number): { ok: boolean; message: string } {
  const p = career.players[playerId];
  if (!p || p.clubId !== career.clubId) return { ok: false, message: "Bu oyuncu senin kadronda değil." };
  const demand = Math.round((p.wage * 1.1) / 1000) * 1000;
  if (wage < demand * 0.92) {
    return { ok: false, message: `${p.name} yıllık en az ${money(demand)} istiyor.` };
  }
  p.wage = wage;
  p.contract = career.season + Math.max(1, Math.min(5, years));
  p.morale = Math.min(100, p.morale + 6);
  return { ok: true, message: `${p.name} ile ${years} yıllık yeni sözleşme imzalandı.` };
}

/** Team talk before the match. Changes morale a little. */
export function teamTalk(career: Career, kind: "motivate" | "calm" | "demand") {
  const t = career.tactics[career.clubId];
  if (!t) return;
  const delta = kind === "motivate" ? 7 : kind === "calm" ? 2 : 4;
  const risk = kind === "demand" ? 5 : 0;
  for (const id of t.lineup) {
    const p = career.players[id];
    if (!p) continue;
    p.morale = Math.max(15, Math.min(100, p.morale + delta - (Math.random() < 0.2 ? risk : 0)));
    keepSpecialMorale(p);
  }
}

/** Sale value of a player, used by the AI and the board. */
export function squadValue(career: Career, clubId: string) {
  return (career.squads[clubId] ?? []).reduce((s, id) => s + (career.players[id]?.value ?? 0), 0);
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
