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
    <div className="stagger grid gap-4 lg:grid-cols-[1fr_320px]">
      <Panel title={league.name}>
        <div className="max-h-[calc(100vh-190px)] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th>Kulüp</th>
                <th className="w-10 text-center">O</th>
                <th className="w-10 text-center">G</th>
                <th className="w-10 text-center">B</th>
                <th className="w-10 text-center">M</th>
                <th className="w-12 text-center">A</th>
                <th className="w-12 text-center">Y</th>
                <th className="w-12 text-center">AV</th>
                <th className="w-12 text-center">P</th>
                <th className="w-28">Form</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const club = career.clubs[r.clubId];
                const isMe = r.clubId === career.clubId;
                return (
                  <tr key={r.clubId} className={isMe ? "bg-[#12332a]/55" : "row-hover"}>
                    <td className="num text-[11px] text-[#7b8794]">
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
                        <Crest club={club} size={22} />
                        <span className={`text-[12px] ${isMe ? "font-semibold text-[#6ee7b7]" : "text-[#e3eaf0]"}`}>{club.name}</span>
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
        <div className="flex gap-4 px-4 py-2 text-[10px] text-[#7b8794]">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#34d399]" />Avrupa kupaları</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#ef4444]" />Küme düşme</span>
        </div>
      </Panel>

      <Panel title="Gol krallığı">
        <div className="divide-y divide-[#16201e]">
          {scorers.length === 0 && <div className="p-4 text-[12px] text-[#7f918d]">Henüz gol yok.</div>}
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
