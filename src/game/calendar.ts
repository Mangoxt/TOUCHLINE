import type { Fixture, WorldLeague } from "../types";
import { addDays } from "./core";

export const SEASON_START = "2026-08-15";

/** Double round robin fixture list with dates spread across the season. */
export function buildFixtures(leagues: WorldLeague[], season: number, startDate = SEASON_START): Fixture[] {
  const all: Fixture[] = [];
  for (const lg of leagues) {
    const ids = [...lg.clubIds];
    if (ids.length % 2 === 1) ids.push("BYE");
    const n = ids.length;
    const rounds: [string, string][][] = [];
    const pool = [...ids];
    for (let r = 0; r < n - 1; r++) {
      const pairs: [string, string][] = [];
      for (let i = 0; i < n / 2; i++) {
        const a = pool[i];
        const b = pool[n - 1 - i];
        if (a !== "BYE" && b !== "BYE") pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
      rounds.push(pairs);
      pool.splice(1, 0, pool.pop()!);
    }
    const second = rounds.map((rnd) => rnd.map(([h, a]) => [a, h] as [string, string]));
    const full = [...rounds, ...second];
    const spacing = Math.max(4, Math.min(9, Math.floor(285 / full.length)));
    full.forEach((rnd, i) => {
      const date = addDays(startDate, i * spacing);
      rnd.forEach(([home, away], j) => {
        all.push({
          id: `${lg.id}-${season}-${i}-${j}`,
          leagueId: lg.id,
          round: i + 1,
          date,
          home,
          away,
          played: false,
          hg: 0,
          ag: 0,
        });
      });
    });
  }
  return all.sort((a, b) => a.date.localeCompare(b.date));
}

export function seasonEnd(fixtures: Fixture[]) {
  return fixtures.length ? fixtures[fixtures.length - 1].date : SEASON_START;
}

export function inWindow(iso: string) {
  const m = iso.slice(5, 7);
  const d = iso.slice(8, 10);
  return (m === "07" || m === "08" || (m === "01" && d <= "31") || (m === "06" && d >= "15"));
}
