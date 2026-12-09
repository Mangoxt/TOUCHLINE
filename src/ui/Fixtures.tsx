import { useState } from "react";
import { useGame } from "../game/store";
import { Panel, Crest } from "./components";
import { fmtDate } from "../game/core";
import { seasonFixturesFor } from "../game/season";

export default function Fixtures() {
  const career = useGame((s) => s.career)!;
  const [mode, setMode] = useState<"club" | "league">("club");
  const mine = seasonFixturesFor(career, career.clubId);
  const leagueFx = career.fixtures
    .filter((f) => f.leagueId === career.leagueId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const list = mode === "club" ? mine : leagueFx;

  return (
    <Panel
      title={mode === "club" ? "Fikstürün" : `${career.leagues[career.leagueId].name} fikstürü`}
      action={
        <div className="flex gap-1">
          {(["club", "league"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-md px-2 py-1 text-[11px] capitalize ${
                mode === m ? "bg-[#16302a] text-[#6ee7b7]" : "text-[#7f918d] hover:text-white"
              }`}
            >
              {m === "club" ? "Takım" : "Lig"}
            </button>
          ))}
        </div>
      }
    >
      <div className="max-h-[calc(100vh-190px)] overflow-auto">
        <table className="grid-table">
          <thead>
            <tr>
              <th className="w-16">Hafta</th>
              <th className="w-32">Tarih</th>
              <th>Maç</th>
              <th className="w-20 text-center">Skor</th>
              <th className="w-24">Sonuç</th>
            </tr>
          </thead>
          <tbody>
            {list.map((f) => {
              const home = career.clubs[f.home];
              const away = career.clubs[f.away];
              const isMine = f.home === career.clubId || f.away === career.clubId;
              const gf = f.home === career.clubId ? f.hg : f.ag;
              const ga = f.home === career.clubId ? f.ag : f.hg;
              return (
                <tr key={f.id} className={`row-hover ${isMine && mode === "league" ? "bg-[#101d19]" : ""}`}>
                  <td className="num text-[11px] text-[#7f918d]">{f.round}</td>
                  <td className="num text-[11px] text-[#a2b1ad]">{fmtDate(f.date)}</td>
                  <td>
                    <div className="flex items-center gap-2 text-[12px]">
                      <Crest club={home} size={18} />
                      <span className={home.id === career.clubId ? "font-semibold text-[#6ee7b7]" : "text-[#dbe6e3]"}>{home.name}</span>
                      <span className="text-[10px] text-[#5d6d69]">-</span>
                      <span className={away.id === career.clubId ? "font-semibold text-[#6ee7b7]" : "text-[#dbe6e3]"}>{away.name}</span>
                      <Crest club={away} size={18} />
                    </div>
                  </td>
                  <td className="num text-center text-[12px] text-[#eaf2ef]">
                    {f.played ? `${f.hg} - ${f.ag}` : "—"}
                  </td>
                  <td>
                    {f.played && isMine ? (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: gf > ga ? "#14532d" : gf === ga ? "#3f3f26" : "#4c1d1d",
                          color: gf > ga ? "#86efac" : gf === ga ? "#fde68a" : "#fca5a5",
                        }}
                      >
                        {gf > ga ? "Galibiyet" : gf === ga ? "Beraberlik" : "Yenilgi"}
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#5d6d69]">{f.played ? "Oynandı" : "Oynanacak"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
