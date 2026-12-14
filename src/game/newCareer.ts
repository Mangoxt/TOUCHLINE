import type { Career, Finance, GPlayer, TableRow, World } from "../types";
import { defaultTactics, money, marketValue, wageFor } from "./core";
import { buildFixtures, SEASON_START } from "./calendar";
import { hashSeed, makeRng, rint } from "./rng";
import { ensureSpecialPlayer } from "./specialPlayers";

export const SEASON = 2026;

export function newCareer(world: World, clubId: string, manager: string): Career {
  const marketRng = makeRng(hashSeed(`liste:${clubId}:${SEASON}`));
  const players: Record<string, GPlayer> = {};
  const squads: Record<string, string[]> = {};
  for (const c of world.clubs) squads[c.id] = [];

  for (const p of world.players) {
    const age = p.age + (SEASON - 2026);
    const ca = p.ovr;
    const gp: GPlayer = {
      id: p.id,
      clubId: p.clubId,
      name: p.name,
      pos: p.pos,
      line: p.line,
      alt: p.alt,
      nat: p.nat,
      age,
      foot: p.foot,
      ca,
      pa: Math.max(ca, p.pa),
      a: p.a,
      value: marketValue(ca, age),
      wage: p.wage,
      contract: SEASON + (age < 24 ? 4 : age < 29 ? 3 : 2),
      fitness: 92 + rint(makeRng(ca * 7 + age), 0, 8),
      morale: 62 + rint(makeRng(ca * 13 + age), 0, 18),
      form: 50 + rint(makeRng(ca * 29 + age), 0, 20),
      injury: 0,
      ban: 0,
      stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
      traits: p.traits,
      // Some players are on the transfer list from the start. Old and
      // cheap squad players go first; a star almost never does.
      listed: marketRng() < (ca > 84 ? 0.03 : ca > 78 ? 0.07 : 0.16),
    };
    players[gp.id] = gp;
    (squads[p.clubId] ??= []).push(gp.id);
  }

  const clubs: Career["clubs"] = {};
  for (const c of world.clubs) clubs[c.id] = { ...c };
  const leagues: Career["leagues"] = {};
  const tables: Record<string, Record<string, TableRow>> = {};
  for (const l of world.leagues) {
    leagues[l.id] = l;
    tables[l.id] = {};
    for (const id of l.clubIds) {
      tables[l.id][id] = { clubId: id, pl: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
    }
  }

  const finances: Record<string, Finance> = {};
  for (const c of world.clubs) {
    const rep = c.reputation;
    const budget = Math.round((400_000 * Math.exp((rep - 45) * 0.2)) / 100_000) * 100_000;
    finances[c.id] = {
      balance: budget * 2.2 + 2_000_000,
      transferBudget: budget,
      wageBudget: Math.round(budget * 0.6),
    };
  }

  const career: Career = {
    version: 1,
    manager,
    clubId,
    leagueId: clubs[clubId].leagueId,
    season: SEASON,
    date: SEASON_START,
    players,
    squads,
    clubs,
    leagues,
    fixtures: buildFixtures(world.leagues, SEASON),
    tables,
    inbox: [],
    offers: [],
    shortlist: [],
    training: { focus: "balanced", intensity: 1 },
    fans: 55,
    press: { pending: [], history: [] },
    talks: [],
    finances,
    tactics: {},
    windowOpen: true,
    lastMatchId: null,
    boardTarget: "",
    boardConfidence: 60,
    seasonOver: false,
  };

  const league = leagues[career.leagueId];
  const size = league.clubIds.length;
  const sorted = [...league.clubIds].sort((a, b) => clubs[b].reputation - clubs[a].reputation);
  const rank = sorted.indexOf(clubId) + 1;
  const objective =
    rank <= 2 ? "Şampiyon ol" : rank <= 5 ? `İlk ${Math.max(3, Math.round(size * 0.15))} içinde bitir` : rank <= 10 ? "İlk yarıyı bitir" : "Küme düşmekten kurtul";
  career.boardTarget = objective;

  const top = sorted.slice(0, 4).map((id) => clubs[id].name);
  career.inbox.push(
    {
      id: "m-welcome",
      date: career.date,
      from: "Yönetim",
      subject: `${clubs[clubId].name} ailesine hoş geldiniz`,
      body: `${clubs[clubId].name} kulübü sizi yeni teknik direktör olarak atadı. Bu sezonki hedefimiz: ${objective}.\n\nTransfer için ${money(finances[clubId].transferBudget)} bütçeniz var. ${league.name} uzun bir sezon; taraftar emek bekliyor.\n\nBaşarılar.`,
      read: false,
      tone: "board",
    },
    {
      id: "m-squad",
      date: career.date,
      from: "Yardımcı Antrenör",
      subject: "Kadro raporu",
      body: `Kadroyu inceledim. ${squads[clubId].length} oyuncu kayıtlı. Ligin en güçlü takımları: ${top.join(", ")}.\n\nTaktik ekranından dizilişini seç, başlayalım.`,
      read: false,
      tone: "info",
    },
  );

  for (const c of world.clubs) {
    const rep = clubs[c.id].reputation;
    const base = rep > 84 ? "4-3-3" : rep > 72 ? "4-2-3-1" : rep > 62 ? "4-4-2" : "4-4-1-1";
    career.tactics[c.id] = defaultTactics(career, c.id, base);
  }

  ensureSpecialPlayer(career);

  return career;
}

/** Generate young players for a club (used for thin squads and the yearly youth intake). */
export function generateYouth(career: Career, clubId: string, count: number, seed = 999) {
  const rng = makeRng(seed);
  const first = ["Luca", "Marco", "Deniz", "Tom", "Jonas", "Ali", "Pedro", "Nico", "Kenan", "Owen", "Hugo", "Milan", "Emre", "Kerem", "Arda", "Efe"];
  const last = ["Silva", "Yılmaz", "Novak", "Duarte", "Mertens", "Okafor", "Bianchi", "Kovac", "Lindqvist", "Moreau", "Hansen", "Reyes", "Demir", "Aydın", "Kaya", "Şahin"];
  const positions: [string, "GK" | "DEF" | "MID" | "ATT"][] = [
    ["GK", "GK"], ["CB", "DEF"], ["LB", "DEF"], ["RB", "DEF"],
    ["DM", "MID"], ["CM", "MID"], ["CAM", "MID"],
    ["ST", "ATT"], ["RW", "ATT"], ["LW", "ATT"],
  ];
  const rep = career.clubs[clubId].reputation;
  for (let i = 0; i < count; i++) {
    const [pos, line] = positions[rint(rng, 0, positions.length - 1)];
    const ca = Math.max(40, Math.min(70, Math.round(rep * 0.52 + rint(rng, -8, 7))));
    const age = rint(rng, 16, 19);
    const id = `y-${clubId}-${career.season}-${i}-${Math.floor(rng() * 1e9).toString(36)}`;
    const a = Array.from({ length: 24 }, () => Math.max(22, Math.min(85, ca + rint(rng, -12, 12))));
    career.players[id] = {
      id,
      clubId,
      name: `${first[rint(rng, 0, first.length - 1)]} ${last[rint(rng, 0, last.length - 1)]}`,
      pos,
      line,
      alt: [],
      nat: "—",
      age,
      foot: rng() > 0.25 ? "R" : "L",
      ca,
      pa: Math.min(99, ca + rint(rng, 8, 22)),
      a,
      value: marketValue(ca, age),
      wage: wageFor(ca, age),
      contract: career.season + 3,
      fitness: 90,
      morale: 70,
      form: 50,
      injury: 0,
      ban: 0,
      stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
      traits: [],
      listed: false,
    };
    (career.squads[clubId] ??= []).push(id);
  }
}

/** Fill thin squads (fewer than 16 players) with generated youth players. */
export function padSquads(career: Career) {
  const rng = makeRng(12345 + career.season * 997);
  const first = ["Luca", "Marco", "Deniz", "Tom", "Jonas", "Ali", "Pedro", "Nico", "Kenan", "Owen", "Hugo", "Milan"];
  const last = ["Silva", "Yilmaz", "Novak", "Duarte", "Mertens", "Okafor", "Bianchi", "Kovac", "Lindqvist", "Moreau", "Hansen", "Reyes"];
  const positions: [string, "GK" | "DEF" | "MID" | "ATT"][] = [
    ["GK", "GK"], ["CB", "DEF"], ["CB", "DEF"], ["LB", "DEF"], ["RB", "DEF"],
    ["DM", "MID"], ["CM", "MID"], ["CM", "MID"], ["CAM", "MID"],
    ["ST", "ATT"], ["RW", "ATT"], ["LW", "ATT"],
  ];
  for (const [clubId, ids] of Object.entries(career.squads)) {
    let need = 18 - ids.length;
    while (need > 0) {
      const [pos, line] = positions[rint(rng, 0, positions.length - 1)];
      const rep = career.clubs[clubId].reputation;
      const ca = Math.max(42, Math.min(72, Math.round(rep * 0.55 + rint(rng, -6, 8))));
      const age = rint(rng, 17, 21);
      const id = `y-${clubId}-${career.season}-${need}-${randId(rng)}`;
      const a = Array.from({ length: 24 }, () => Math.max(25, Math.min(85, ca + rint(rng, -10, 10))));
      career.players[id] = {
        id,
        clubId,
        name: `${first[rint(rng, 0, first.length - 1)]} ${last[rint(rng, 0, last.length - 1)]}`,
        pos,
        line,
        alt: [],
        nat: "—",
        age,
        foot: rng() > 0.25 ? "R" : "L",
        ca,
        pa: Math.min(99, ca + rint(rng, 6, 18)),
        a,
        value: marketValue(ca, age),
        wage: wageFor(ca, age),
        contract: career.season + 3,
        fitness: 90,
        morale: 65,
        form: 50,
        injury: 0,
        ban: 0,
        stats: { apps: 0, goals: 0, assists: 0, ratingSum: 0 },
        traits: [],
        listed: false,
      };
      career.squads[clubId].push(id);
      need--;
    }
  }
}

function randId(rng: () => number) {
  return Math.floor(rng() * 1e9).toString(36);
}
