import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Panel, CaBadge } from "./components";
import { caColor, money, moraleLabel, squadOf } from "../game/core";
import PlayerModal from "./PlayerModal";
import type { GPlayer } from "../types";

type SortKey = "pos" | "name" | "age" | "ca" | "pa" | "fitness" | "value" | "wage" | "apps" | "goals" | "contract";

const POS_ORDER = ["GK", "RB", "LB", "CB", "RWB", "LWB", "DM", "CM", "RM", "LM", "CAM", "RW", "LW", "CF", "ST"];

export default function Squad() {
  const career = useGame((s) => s.career)!;
  const [sort, setSort] = useState<SortKey>("ca");
  const [dir, setDir] = useState<1 | -1>(-1);
  const [selected, setSelected] = useState<GPlayer | null>(null);
  const [view, setView] = useState<"all" | "best" | "young">("all");

  const squad = useMemo(() => squadOf(career, career.clubId), [career]);

  const rows = useMemo(() => {
    let list = [...squad];
    if (view === "best") list = list.sort((a, b) => b.ca - a.ca).slice(0, 11);
    if (view === "young") list = list.filter((p) => p.age <= 23);
    const val = (p: GPlayer) => {
      switch (sort) {
        case "pos": return POS_ORDER.indexOf(p.pos);
        case "name": return p.name;
        case "age": return p.age;
        case "ca": return p.ca;
        case "pa": return p.pa;
        case "fitness": return p.fitness;
        case "value": return p.value;
        case "wage": return p.wage;
        case "apps": return p.stats.apps;
        case "goals": return p.stats.goals;
        case "contract": return p.contract;
      }
    };
    return list.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (typeof va === "string" && typeof vb === "string") return va.localeCompare(vb) * dir;
      return ((va as number) - (vb as number)) * dir;
    });
  }, [squad, sort, dir, view]);

  const totalWage = squad.reduce((s, p) => s + p.wage, 0);
  const totalValue = squad.reduce((s, p) => s + p.value, 0);
  const avgAge = squad.length ? (squad.reduce((s, p) => s + p.age, 0) / squad.length).toFixed(1) : "0";
  const avgCa = squad.length ? Math.round(squad.reduce((s, p) => s + p.ca, 0) / squad.length) : 0;

  const head = (key: SortKey, label: string, className = "") => (
    <th
      className={`cursor-pointer select-none hover:text-white ${className}`}
      onClick={() => {
        if (sort === key) setDir((d) => (d === 1 ? -1 : 1));
        else {
          setSort(key);
          setDir(key === "name" || key === "pos" ? 1 : -1);
        }
      }}
    >
      {label}
      {sort === key && <span className="ml-1 text-[#34d399]">{dir === 1 ? "▲" : "▼"}</span>}
    </th>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="panel px-4 py-3">
          <div className="label">Squad size</div>
          <div className="num text-lg font-semibold text-white">{squad.length}</div>
        </div>
        <div className="panel px-4 py-3">
          <div className="label">Average rating</div>
          <div className="num text-lg font-semibold" style={{ color: caColor(avgCa) }}>{avgCa}</div>
        </div>
        <div className="panel px-4 py-3">
          <div className="label">Average age</div>
          <div className="num text-lg font-semibold text-white">{avgAge}</div>
        </div>
        <div className="panel px-4 py-3">
          <div className="label">Wage bill / year</div>
          <div className="num text-lg font-semibold text-white">{money(totalWage)}</div>
          <div className="text-[10px] text-[#7f918d]">Squad value {money(totalValue)}</div>
        </div>
      </div>

      <Panel
        title="First team"
        action={
          <div className="flex gap-1">
            {(["all", "best", "young"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-md px-2 py-1 text-[11px] capitalize ${
                  view === v ? "bg-[#16302a] text-[#6ee7b7]" : "text-[#7f918d] hover:text-white"
                }`}
              >
                {v === "best" ? "Best XI" : v}
              </button>
            ))}
          </div>
        }
      >
        <div className="max-h-[calc(100vh-330px)] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                {head("pos", "Pos", "w-12")}
                {head("name", "Player")}
                {head("age", "Age", "w-12 text-right")}
                {head("ca", "CA", "w-14")}
                {head("pa", "PA", "w-12")}
                {head("fitness", "Fit", "w-16")}
                <th className="w-24">Morale</th>
                <th className="w-20">Form</th>
                {head("apps", "Apps", "w-12 text-right")}
                {head("goals", "Gls", "w-12 text-right")}
                {head("value", "Value", "w-24 text-right")}
                {head("wage", "Wage", "w-24 text-right")}
                {head("contract", "Exp", "w-12 text-right")}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const mor = moraleLabel(p.morale);
                return (
                  <tr key={p.id} className="row-hover cursor-pointer" onClick={() => setSelected(p)}>
                    <td className="num text-[11px] font-semibold text-[#8a9a96]">{p.pos}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#eaf2ef]">{p.name}</span>
                        {p.injury > 0 && <span className="rounded bg-[#3d1a1a] px-1 text-[9px] text-[#fca5a5]">INJ {p.injury}w</span>}
                        {p.alt.length > 0 && <span className="text-[9px] text-[#5d6d69]">{p.alt.join("/")}</span>}
                      </div>
                    </td>
                    <td className="num text-right text-[#a2b1ad]">{p.age}</td>
                    <td><CaBadge ca={p.ca} size={24} /></td>
                    <td className="num text-[12px] text-[#7f918d]">{p.pa}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className="num w-6 text-[11px] text-[#a2b1ad]">{Math.round(p.fitness)}</span>
                        <span className="h-[4px] w-8 overflow-hidden rounded bg-[#1a2523]">
                          <span
                            className="block h-full"
                            style={{ width: `${p.fitness}%`, background: p.fitness > 80 ? "#34d399" : p.fitness > 60 ? "#facc15" : "#f87171" }}
                          />
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="text-[11px]" style={{ color: mor.color }}>{mor.label}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-[4px] w-12 overflow-hidden rounded bg-[#1a2523]">
                          <span className="block h-full" style={{ width: `${p.form}%`, background: p.form > 66 ? "#34d399" : p.form > 40 ? "#facc15" : "#f87171" }} />
                        </span>
                        <span className="num text-[10px] text-[#7f918d]">{Math.round(p.form)}</span>
                      </span>
                    </td>
                    <td className="num text-right text-[#a2b1ad]">{p.stats.apps}</td>
                    <td className="num text-right text-[#a2b1ad]">{p.stats.goals}</td>
                    <td className="num text-right text-[#a2b1ad]">{money(p.value)}</td>
                    <td className="num text-right text-[#a2b1ad]">{money(p.wage)}</td>
                    <td className="num text-right text-[#7f918d]">{p.contract}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {selected && <PlayerModal career={career} player={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
