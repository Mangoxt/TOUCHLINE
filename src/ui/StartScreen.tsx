import { useMemo, useState } from "react";
import type { World } from "../types";
import { useGame } from "../game/store";
import { Crest } from "./components";
import { squadOf } from "../game/core";
import { newCareer } from "../game/newCareer";

export default function StartScreen({ world }: { world: World }) {
  const startCareer = useGame((s) => s.startCareer);
  const [leagueId, setLeagueId] = useState("eng1");
  const [clubId, setClubId] = useState<string | null>(null);
  const [manager, setManager] = useState("");

  const league = world.leagues.find((l) => l.id === leagueId)!;
  const leaguesByCountry = useMemo(() => {
    const map = new Map<string, typeof world.leagues>();
    for (const l of world.leagues) map.set(l.country, [...(map.get(l.country) ?? []), l]);
    return [...map.entries()];
  }, [world]);

  const clubs = world.clubs
    .filter((c) => c.leagueId === leagueId)
    .sort((a, b) => b.reputation - a.reputation);

  const preview = useMemo(() => {
    if (!clubId) return null;
    const c = newCareer(world, clubId, "x");
    const squad = squadOf(c, clubId);
    const avg = squad.length ? Math.round(squad.reduce((s, p) => s + p.ca, 0) / squad.length) : 0;
    return { avg, count: squad.length, best: squad.sort((a, b) => b.ca - a.ca).slice(0, 3), budget: c.finances[clubId].transferBudget };
  }, [clubId, world]);

  return (
    <div className="min-h-screen bg-[radial-gradient(1200px_600px_at_50%_-10%,#123027_0%,#070b0a_60%)]">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-10 flex items-end justify-between">
          <div>
            <div className="label mb-2">Football management · 2026/27</div>
            <h1 className="text-5xl font-black tracking-tight text-white">
              TOUCH<span className="text-[#34d399]">LINE</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm text-[#9fb0ac]">
              Real leagues. Real clubs. Real players with their real strengths. Take a job, build the squad and
              watch every match on the pitch.
            </p>
          </div>
          <div className="hidden gap-8 text-right sm:flex">
            <div>
              <div className="num text-2xl font-bold text-white">{world.leagues.length}</div>
              <div className="label">Leagues</div>
            </div>
            <div>
              <div className="num text-2xl font-bold text-white">{world.clubs.length}</div>
              <div className="label">Clubs</div>
            </div>
            <div>
              <div className="num text-2xl font-bold text-white">{world.players.length.toLocaleString()}</div>
              <div className="label">Players</div>
            </div>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <aside className="panel h-fit p-3">
            {leaguesByCountry.map(([country, ls]) => (
              <div key={country} className="mb-3">
                <div className="label px-2 py-1">{country}</div>
                {ls.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => {
                      setLeagueId(l.id);
                      setClubId(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[13px] transition ${
                      l.id === leagueId ? "bg-[#16302a] text-[#6ee7b7]" : "text-[#a9b8b4] hover:bg-[#16211f]"
                    }`}
                  >
                    <span>{l.name}</span>
                    <span className="num text-[10px] text-[#6b7c78]">{l.clubIds.length}</span>
                  </button>
                ))}
              </div>
            ))}
          </aside>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{league.name}</h2>
              <span className="label">Choose a club</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {clubs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setClubId(c.id)}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                    clubId === c.id
                      ? "border-[#34d399] bg-[#12241f]"
                      : "border-[#1e2a28] bg-[#0f1615] hover:border-[#2c3a37] hover:bg-[#131c1a]"
                  }`}
                >
                  <Crest club={c} size={30} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-[#e6ecea]">{c.name}</span>
                    <span className="num block text-[10px] text-[#7f918d]">Reputation {c.reputation}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="panel mt-5 p-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
                <div>
                  <label className="label mb-1 block">Your name</label>
                  <input
                    value={manager}
                    onChange={(e) => setManager(e.target.value)}
                    placeholder="Manager name"
                    className="w-full"
                    maxLength={28}
                  />
                  {preview && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#9fb0ac]">
                      <span className="rounded-md bg-[#16211f] px-2 py-1">Squad {preview.count}</span>
                      <span className="rounded-md bg-[#16211f] px-2 py-1">Average rating {preview.avg}</span>
                      <span className="rounded-md bg-[#16211f] px-2 py-1">
                        Budget €{(preview.budget / 1_000_000).toFixed(1)}M
                      </span>
                      <span className="rounded-md bg-[#16211f] px-2 py-1">
                        Key players: {preview.best.map((p) => p.name).join(", ")}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-end">
                  <button
                    className="btn btn-primary w-full"
                    disabled={!clubId}
                    onClick={() => clubId && startCareer(clubId, manager)}
                  >
                    Take the job
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <footer className="mt-8 text-[11px] text-[#5d6d69]">
          Player data snapshot: {world.generatedAt}. Ratings come from the EA FC career database. This is a fan
          project, not connected to Sports Interactive or EA.
        </footer>
      </div>
    </div>
  );
}
