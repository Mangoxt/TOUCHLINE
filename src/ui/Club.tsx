import { useState } from "react";
import { useGame } from "../game/store";
import { Panel, Crest, Bar } from "./components";
import { money, sortTable, squadOf, caColor } from "../game/core";

export default function Club() {
  const career = useGame((s) => s.career)!;
  const retire = useGame((s) => s.retire);
  const [confirm, setConfirm] = useState(false);
  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const fin = career.finances[career.clubId];
  const squad = squadOf(career, career.clubId);
  const table = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
  const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);
  const squadValue = squad.reduce((s, p) => s + p.value, 0);
  const avg = squad.length ? Math.round(squad.reduce((s, p) => s + p.ca, 0) / squad.length) : 0;

  return (
    <div className="stagger space-y-4">
      <div className="panel lift relative overflow-hidden !rounded-[26px] p-5 sm:p-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-60"
          style={{ background: `radial-gradient(620px 160px at 12% -20%, rgba(255,255,255,0.10), transparent 72%)` }}
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <Crest club={club} size={76} glow />
          <div className="min-w-0">
            <h1 className="display text-[24px] font-bold tracking-tight text-white">{club.name}</h1>
            <div className="text-[12px] text-[#a8a8a8]">
              {league.name} · {league.country} · İtibar {club.reputation}
            </div>
            <div className="mt-1 text-[11px] text-[#9a9a9a]">Teknik direktör: {career.manager}</div>
          </div>
          <div className="ml-auto grid w-full grid-cols-3 gap-3 sm:w-auto sm:gap-4">
            <div className="tile px-3 py-2.5 text-center sm:min-w-[92px]">
              <div className="label">Sıra</div>
              <div className="num text-[18px] font-bold text-white">{pos > 0 ? pos : "—"}</div>
            </div>
            <div className="tile px-3 py-2.5 text-center sm:min-w-[92px]">
              <div className="label">Kadro değeri</div>
              <div className="num text-[18px] font-bold text-white">{money(squadValue)}</div>
            </div>
            <div className="tile px-3 py-2.5 text-center sm:min-w-[92px]">
              <div className="label">Ort. güç</div>
              <div className="num text-[18px] font-bold" style={{ color: caColor(avg) }}>{avg}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Finans">
          <div className="space-y-3 p-4">
            <Line label="Kasa" value={money(fin.balance)} />
            <Line label="Transfer bütçesi" value={money(fin.transferBudget)} />
            <Line label="Ücret bütçesi" value={money(fin.wageBudget)} />
            <Line label="Ücret yükü" value={money(wageBill)} />
            <div>
              <div className="label mb-1">Ücret bütçesi kullanımı</div>
              <Bar value={(wageBill / Math.max(1, fin.wageBudget)) * 100} color={wageBill > fin.wageBudget ? "#8c8c8c" : "#ffffff"} />
            </div>
          </div>
        </Panel>

        <Panel title="Yönetim">
          <div className="space-y-4 p-4">
            <div>
              <div className="label">Sezon hedefi</div>
              <div className="text-[14px] font-medium text-[#f2f5f8]">{career.boardTarget}</div>
            </div>
            <div>
              <div className="label mb-1">Yönetim güveni</div>
              <div className="flex items-center gap-2">
                <Bar value={career.boardConfidence} color={career.boardConfidence > 55 ? "#ffffff" : "#d8d8d8"} />
                <span className="num text-[12px] text-[#e2e2e2]">{career.boardConfidence}%</span>
              </div>
            </div>
            <div className="text-[12px] leading-5 text-[#a8a8a8]">
              Yönetim sonuçları ve ücret yükünü takip eder. Güveni yüksek tut, işini koru.
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Kadro dağılımı">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          {(["GK", "DEF", "MID", "ATT"] as const).map((line) => {
            const group = squad.filter((p) => p.line === line).sort((a, b) => b.ca - a.ca);
            return (
              <div key={line} className="subpanel p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="label">{line === "DEF" ? "Defans" : line === "MID" ? "Orta saha" : line === "ATT" ? "Hücum" : "Kaleciler"}</span>
                  <span className="num text-[11px] text-[#a4a4a4]">{group.length}</span>
                </div>
                {group.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-[#e9e9e9]">{p.name}</span>
                    <span className="num" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-medium text-[#f2f2f2]">Kariyeri bitir</div>
          <div className="text-[11px] leading-5 text-[#9a9a9a]">
            Emekli olursan kariyer burada biter. Özet ekranından geri dönebilirsin.
          </div>
        </div>
        <button className="btn btn-ghost !border-[#242424] !text-[#9c9c9c]" onClick={() => setConfirm(true)}>
          Emekli ol
        </button>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setConfirm(false)}>
          <div className="pop-in panel w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <div className="text-[14px] font-semibold text-white">Emekli olmak istiyor musun?</div>
            <p className="mt-1.5 text-[11.5px] leading-5 text-[#a0a0a0]">
              Kariyer biter ve kariyer özeti açılır. Kaydın silinmez; özet ekranından geri dönebilirsin.
            </p>
            <div className="mt-4 flex gap-2">
              <button className="btn btn-primary flex-1" onClick={() => retire()}>
                Evet, emekli ol
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[12px]">
      <span className="text-[#9a9a9a]">{label}</span>
      <span className="num font-medium text-[#f2f5f8]">{value}</span>
    </div>
  );
}
