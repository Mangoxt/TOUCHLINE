import { useMemo } from "react";
import { useGame } from "../game/store";
import { Panel, Crest, FormDots } from "./components";
import { sortTable } from "../game/core";

export default function LeagueTable() {
  const career = useGame((s) => s.career)!;
  const viewPlayer = useGame((s) => s.viewPlayer);
  const league = career.leagues[career.leagueId];
  const rows = useMemo(() => sortTable(Object.values(career.tables[career.leagueId] ?? {})), [career, league]);

  const scorers = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.clubId && career.clubs[p.clubId]?.leagueId === career.leagueId && p.stats.goals > 0)
      .sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists)
      .slice(0, 10);
  }, [career]);

  const assisters = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.clubId && career.clubs[p.clubId]?.leagueId === career.leagueId && p.stats.assists > 0)
      .sort((a, b) => b.stats.assists - a.stats.assists || b.stats.goals - a.stats.goals)
      .slice(0, 8);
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
                  <tr key={r.clubId} className={isMe ? "bg-[#1c1c1c]/55" : "row-hover"}>
                    <td className="num text-[11px] text-[#9a9a9a]">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="inline-block h-4 w-[3px] rounded"
                          style={{ background: i < 4 ? "#ffffff" : i >= rows.length - 3 ? "#7c7c7c" : "transparent" }}
                        />
                        {i + 1}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Crest club={club} size={22} />
                        <span className={`text-[12px] ${isMe ? "font-semibold text-[#d0d0d0]" : "text-[#efefef]"}`}>{club.name}</span>
                      </div>
                    </td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.pl}</td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.w}</td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.d}</td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.l}</td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.gf}</td>
                    <td className="num text-center text-[12px] text-[#b0b0b0]">{r.ga}</td>
                    <td className="num text-center text-[12px] text-[#a4a4a4]">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                    <td className="num text-center text-[13px] font-bold text-white">{r.pts}</td>
                    <td><FormDots form={r.form} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex gap-4 px-4 py-2 text-[10px] text-[#9a9a9a]">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#ffffff]" />Avrupa kupaları</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#7c7c7c]" />Küme düşme</span>
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Gol krallığı">
          <div className="divide-y divide-[#16201e]">
            {scorers.length === 0 && <div className="p-4 text-[12px] text-[#a4a4a4]">Henüz gol yok.</div>}
            {scorers.map((p, i) => (
              <button
                key={p.id}
                onClick={() => viewPlayer(p.id)}
                className="row-hover flex w-full items-center gap-2 px-4 py-2 text-left"
              >
                <span className="num w-4 text-[11px] text-[#8c8c8c]">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] text-[#f0f0f0]">{p.name}</div>
                  <div className="truncate text-[10px] text-[#a4a4a4]">{p.clubId ? career.clubs[p.clubId].name : ""}</div>
                </div>
                <span className="num text-[12px] font-semibold text-[#d0d0d0]">{p.stats.goals}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Asist krallığı">
          <div className="divide-y divide-[#16201e]">
            {assisters.length === 0 && <div className="p-4 text-[12px] text-[#a4a4a4]">Henüz asist yok.</div>}
            {assisters.map((p, i) => (
              <button
                key={p.id}
                onClick={() => viewPlayer(p.id)}
                className="row-hover flex w-full items-center gap-2 px-4 py-2 text-left"
              >
                <span className="num w-4 text-[11px] text-[#8c8c8c]">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] text-[#f0f0f0]">{p.name}</div>
                  <div className="truncate text-[10px] text-[#a4a4a4]">{p.clubId ? career.clubs[p.clubId].name : ""}</div>
                </div>
                <span className="num text-[12px] font-semibold text-[#d0d0d0]">{p.stats.assists}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
