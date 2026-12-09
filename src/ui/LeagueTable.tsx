import { useMemo } from "react";
import { useGame } from "../game/store";
import { Panel, Crest, FormDots } from "./components";
import { sortTable } from "../game/core";

export default function LeagueTable() {
  const career = useGame((s) => s.career)!;
  const league = career.leagues[career.leagueId];
  const rows = useMemo(() => sortTable(Object.values(career.tables[career.leagueId] ?? {})), [career, league]);

  const scorers = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.clubId && career.clubs[p.clubId]?.leagueId === career.leagueId && p.stats.goals > 0)
      .sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists)
      .slice(0, 10);
  }, [career]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Panel title={league.name}>
        <div className="max-h-[calc(100vh-190px)] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th>Club</th>
                <th className="w-10 text-center">Pl</th>
                <th className="w-10 text-center">W</th>
                <th className="w-10 text-center">D</th>
                <th className="w-10 text-center">L</th>
                <th className="w-12 text-center">GF</th>
                <th className="w-12 text-center">GA</th>
                <th className="w-12 text-center">GD</th>
                <th className="w-12 text-center">Pts</th>
                <th className="w-28">Form</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const club = career.clubs[r.clubId];
                const isMe = r.clubId === career.clubId;
                return (
                  <tr key={r.clubId} className={isMe ? "bg-[#11241d]" : "row-hover"}>
                    <td className="num text-[11px] text-[#7f918d]">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="inline-block h-4 w-[3px] rounded"
                          style={{ background: i < 4 ? "#34d399" : i >= rows.length - 3 ? "#ef4444" : "transparent" }}
                        />
                        {i + 1}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Crest club={club} size={20} />
                        <span className={`text-[12px] ${isMe ? "font-semibold text-[#6ee7b7]" : "text-[#e6ecea]"}`}>{club.name}</span>
                      </div>
                    </td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.pl}</td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.w}</td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.d}</td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.l}</td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.gf}</td>
                    <td className="num text-center text-[12px] text-[#a2b1ad]">{r.ga}</td>
                    <td className="num text-center text-[12px] text-[#8a9a96]">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                    <td className="num text-center text-[13px] font-bold text-white">{r.pts}</td>
                    <td><FormDots form={r.form} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex gap-4 px-4 py-2 text-[10px] text-[#7f918d]">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#34d399]" />Continental places</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#ef4444]" />Relegation</span>
        </div>
      </Panel>

      <Panel title="Top scorers">
        <div className="divide-y divide-[#16201e]">
          {scorers.length === 0 && <div className="p-4 text-[12px] text-[#7f918d]">No goals scored yet.</div>}
          {scorers.map((p, i) => (
            <div key={p.id} className="flex items-center gap-2 px-4 py-2">
              <span className="num w-4 text-[11px] text-[#5d6d69]">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-[#eaf2ef]">{p.name}</div>
                <div className="truncate text-[10px] text-[#7f918d]">{p.clubId ? career.clubs[p.clubId].name : ""}</div>
              </div>
              <span className="num text-[12px] font-semibold text-[#6ee7b7]">{p.stats.goals}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
