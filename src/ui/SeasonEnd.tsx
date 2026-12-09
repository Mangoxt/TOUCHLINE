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
    pos === 1 ? "Şampiyon! Yönetim çok memnun." : pos <= 4 ? "Üst sıralarda güçlü bir sezon." : pos <= 10 ? "Sağlam bir orta sıra." : pos >= rows.length - 2 ? "Yönetim lig sırasından endişeli." : "Unutulacak bir sezon.";
  const sacked = career.boardConfidence < 18;

  if (sacked) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="panel p-7 text-center">
          <div className="label">Sezon {career.season}/{(career.season + 1) % 100}</div>
          <h1 className="display mt-2 text-[26px] font-bold text-[#fca5b5]">Yollar ayrıldı</h1>
          <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-6 text-[#9fb0ac]">
            Yönetim güveni {career.boardConfidence}% seviyesine düştü. {career.clubs[career.clubId].name} kulübü
            sözleşmeni sonlandırdı. Yeni bir kariyer başlatabilirsin.
          </p>
          <button className="btn btn-primary mt-4" onClick={() => void reset()}>Yeni kariyer</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="panel p-6 text-center">
        <div className="label">Sezon {career.season}/{(career.season + 1) % 100} tamamlandı</div>
        <h1 className="mt-1 text-3xl font-bold text-white">{career.clubs[career.clubId].name}</h1>
        <p className="num mt-2 text-[13px] text-[#9fb0ac]">
          {career.leagues[career.leagueId].name} liginde {pos > 0 ? `${pos}.` : "—"} sırada bitirdin. {verdict}
        </p>
        {champion && (
          <p className="mt-1 text-[12px] text-[#6ee7b7]">
            Şampiyon: {career.clubs[champion.clubId].name} ({champion.pts} puan)
          </p>
        )}
        <div className="mt-4 flex justify-center gap-2">
          <button className="btn btn-primary" onClick={newSeason}>Yeni sezona başla</button>
          <button className="btn btn-ghost" onClick={() => void reset()}>Yeni kariyer</button>
        </div>
      </div>

      <Panel title="Sezon sonu tablosu">
        <div className="max-h-[420px] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th>Kulüp</th>
                <th className="w-10 text-center">O</th>
                <th className="w-10 text-center">G</th>
                <th className="w-10 text-center">B</th>
                <th className="w-10 text-center">M</th>
                <th className="w-12 text-center">AV</th>
                <th className="w-12 text-center">P</th>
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
