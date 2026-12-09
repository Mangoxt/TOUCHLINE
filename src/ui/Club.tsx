import { useGame } from "../game/store";
import { Panel, Crest, Bar } from "./components";
import { money, sortTable, squadOf, caColor } from "../game/core";

export default function Club() {
  const career = useGame((s) => s.career)!;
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
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center gap-5 p-5">
        <Crest club={club} size={64} />
        <div>
          <h1 className="text-2xl font-bold text-white">{club.name}</h1>
          <div className="text-[12px] text-[#9fb0ac]">
            {league.name} · {league.country} · Reputation {club.reputation}
          </div>
          <div className="mt-1 text-[11px] text-[#7f918d]">Manager: {career.manager}</div>
        </div>
        <div className="ml-auto grid grid-cols-3 gap-6 text-right">
          <div>
            <div className="label">Position</div>
            <div className="num text-xl font-bold text-white">{pos > 0 ? pos : "—"}</div>
          </div>
          <div>
            <div className="label">Squad value</div>
            <div className="num text-xl font-bold text-white">{money(squadValue)}</div>
          </div>
          <div>
            <div className="label">Average CA</div>
            <div className="num text-xl font-bold" style={{ color: caColor(avg) }}>{avg}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Finances">
          <div className="space-y-3 p-4">
            <Line label="Balance" value={money(fin.balance)} />
            <Line label="Transfer budget" value={money(fin.transferBudget)} />
            <Line label="Wage budget" value={money(fin.wageBudget)} />
            <Line label="Wage bill" value={money(wageBill)} />
            <div>
              <div className="label mb-1">Wage budget usage</div>
              <Bar value={(wageBill / Math.max(1, fin.wageBudget)) * 100} color={wageBill > fin.wageBudget ? "#f87171" : "#34d399"} />
            </div>
          </div>
        </Panel>

        <Panel title="The board">
          <div className="space-y-4 p-4">
            <div>
              <div className="label">Season objective</div>
              <div className="text-[14px] font-medium text-[#eaf2ef]">{career.boardTarget}</div>
            </div>
            <div>
              <div className="label mb-1">Board confidence</div>
              <div className="flex items-center gap-2">
                <Bar value={career.boardConfidence} color={career.boardConfidence > 55 ? "#34d399" : "#f59e0b"} />
                <span className="num text-[12px] text-[#dbe6e3]">{career.boardConfidence}%</span>
              </div>
            </div>
            <div className="text-[12px] leading-5 text-[#9fb0ac]">
              The board watches results and the wage bill. Keep confidence high to stay in the job.
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Squad breakdown">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          {(["GK", "DEF", "MID", "ATT"] as const).map((line) => {
            const group = squad.filter((p) => p.line === line).sort((a, b) => b.ca - a.ca);
            return (
              <div key={line} className="rounded-lg border border-[#1e2a28] bg-[#0e1514] p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="label">{line === "DEF" ? "Defenders" : line === "MID" ? "Midfielders" : line === "ATT" ? "Attackers" : "Keepers"}</span>
                  <span className="num text-[11px] text-[#7f918d]">{group.length}</span>
                </div>
                {group.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-[#dbe6e3]">{p.name}</span>
                    <span className="num" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[12px]">
      <span className="text-[#7f918d]">{label}</span>
      <span className="num font-medium text-[#eaf2ef]">{value}</span>
    </div>
  );
}
