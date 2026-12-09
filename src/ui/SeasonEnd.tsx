import { useGame } from "../game/store";
import { Panel, Crest, FormDots } from "./components";
import { sortTable } from "../game/core";

export default function SeasonEnd() {
  const career = useGame((s) => s.career)!;
  const newSeason = useGame((s) => s.newSeason);
  const reset = useGame((s) => s.reset);
  const rows = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
  const pos = rows.findIndex((r) => r.clubId === career.clubId) + 1;
  const champion = rows[0];
  const verdict =
    pos === 1 ? "Champions. The board is delighted." : pos <= 4 ? "A strong season in the top places." : pos <= 10 ? "A solid mid-table finish." : pos >= rows.length - 2 ? "The board is worried about the league position." : "A season to forget.";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="panel p-6 text-center">
        <div className="label">Season {career.season}/{(career.season + 1) % 100} complete</div>
        <h1 className="mt-1 text-3xl font-bold text-white">{career.clubs[career.clubId].name}</h1>
        <p className="num mt-2 text-[13px] text-[#9fb0ac]">
          Finished {pos > 0 ? ordinal(pos) : "—"} in the {career.leagues[career.leagueId].name}. {verdict}
        </p>
        {champion && (
          <p className="mt-1 text-[12px] text-[#6ee7b7]">
            Champions: {career.clubs[champion.clubId].name} ({champion.pts} pts)
          </p>
        )}
        <div className="mt-4 flex justify-center gap-2">
          <button className="btn btn-primary" onClick={newSeason}>Start next season</button>
          <button className="btn btn-ghost" onClick={() => void reset()}>New career</button>
        </div>
      </div>

      <Panel title="Final table">
        <div className="max-h-[420px] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th>Club</th>
                <th className="w-10 text-center">Pl</th>
                <th className="w-10 text-center">W</th>
                <th className="w-10 text-center">D</th>
                <th className="w-10 text-center">L</th>
                <th className="w-12 text-center">GD</th>
                <th className="w-12 text-center">Pts</th>
                <th className="w-24">Form</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.clubId} className={r.clubId === career.clubId ? "bg-[#11241d]" : ""}>
                  <td className="num text-[11px] text-[#7f918d]">{i + 1}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Crest club={career.clubs[r.clubId]} size={18} />
                      <span className="text-[12px] text-[#e6ecea]">{career.clubs[r.clubId].name}</span>
                    </div>
                  </td>
                  <td className="num text-center text-[12px]">{r.pl}</td>
                  <td className="num text-center text-[12px]">{r.w}</td>
                  <td className="num text-center text-[12px]">{r.d}</td>
                  <td className="num text-center text-[12px]">{r.l}</td>
                  <td className="num text-center text-[12px]">{r.gf - r.ga}</td>
                  <td className="num text-center text-[13px] font-bold text-white">{r.pts}</td>
                  <td><FormDots form={r.form} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
