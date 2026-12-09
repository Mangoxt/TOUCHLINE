import { readFileSync } from "node:fs";
import { newCareer } from "../src/game/newCareer";
import { simulateMatch } from "../src/game/match";
import type { World } from "../src/types";

const world = JSON.parse(readFileSync("public/data/world.json", "utf8")) as World;

const LEAGUE = process.env.LEAGUE ?? "eng1";
const N = Number(process.env.N ?? 400);

const league = world.leagues.find((l) => l.id === LEAGUE)!;
const clubs = league.clubIds.map((id) => world.clubs.find((c) => c.id === id)!);

function run(clubId: string, label: string) {
  const career = newCareer(world, clubId, "Test");
  const opponents = clubs.filter((c) => c.id !== clubId);
  let gf = 0;
  let ga = 0;
  let pts = 0;
  let hw = 0;
  let dr = 0;
  let aw = 0;
  let bigWins = 0;
  let heavyLoss = 0;
  const results: string[] = [];

  for (let i = 0; i < N; i++) {
    const opp = opponents[i % opponents.length];
    const home = i % 2 === 0;
    const fx = {
      id: `b-${i}`,
      date: "2026-08-15",
      round: i + 1,
      leagueId: LEAGUE,
      home: home ? clubId : opp.id,
      away: home ? opp.id : clubId,
      played: false,
      hg: 0,
      ag: 0,
    };
    const res = simulateMatch(career, fx as never, { seed: 1000 + i * 7919 });
    const mine = home ? res.hg : res.ag;
    const theirs = home ? res.ag : res.hg;
    gf += mine;
    ga += theirs;
    if (mine > theirs) {
      pts += 3;
      hw++;
      if (mine - theirs >= 3) bigWins++;
    } else if (mine === theirs) {
      pts += 1;
      dr++;
    } else {
      aw++;
      if (theirs - mine >= 3) heavyLoss++;
    }
    if (i < 40) results.push(`${mine}-${theirs}`);
  }

  const per = (v: number) => (v / N).toFixed(2);
  console.log(
    `${label.padEnd(22)} gol ${per(gf)}-${per(ga)}  puan/maç ${(pts / N).toFixed(2)}  ` +
      `G/B/M % ${((hw / N) * 100).toFixed(0)}/${((dr / N) * 100).toFixed(0)}/${((aw / N) * 100).toFixed(0)}  ` +
      `fark3+ ${bigWins}/${heavyLoss}`,
  );
  return { gf: gf / N, ga: ga / N, ppg: pts / N, hw: hw / N, dr: dr / N, aw: aw / N };
}

console.log(`Lig: ${league.name}, ${N} maç\n`);
const top = [...clubs].sort((a, b) => b.reputation - a.reputation);
const all = [
  run(top[0].id, `1. ${top[0].name}`),
  run(top[Math.floor(top.length / 2)].id, `orta ${top[Math.floor(top.length / 2)].name}`),
  run(top[top.length - 1].id, `son ${top[top.length - 1].name}`),
];

const avg = (k: keyof (typeof all)[number]) => (all.reduce((s, r) => s + r[k], 0) / all.length).toFixed(2);
console.log(`\nortalama: gol ${avg("gf")}-${avg("ga")}  puan/maç ${avg("ppg")}  G/B/M ${avg("hw")}/${avg("dr")}/${avg("aw")}`);
