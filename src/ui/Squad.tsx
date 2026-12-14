import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Panel, CaBadge, Bar } from "./components";
import { caColor, money, moraleLabel, squadOf } from "../game/core";
import type { GPlayer } from "../types";

type SortKey = "pos" | "name" | "age" | "ca" | "pa" | "fitness" | "value" | "wage" | "apps" | "goals" | "contract";

const POS_ORDER = ["GK", "RB", "LB", "CB", "RWB", "LWB", "DM", "CM", "RM", "LM", "CAM", "RW", "LW", "CF", "ST"];

export default function Squad() {
  const career = useGame((s) => s.career)!;
  const viewPlayer = useGame((s) => s.viewPlayer);
  const [sort, setSort] = useState<SortKey>("ca");
  const [dir, setDir] = useState<1 | -1>(-1);
  const [view, setView] = useState<"all" | "best" | "young">("all");

  const squad = useMemo(() => squadOf(career, career.clubId), [career]);
  const xi = career.tactics[career.clubId]?.lineup ?? [];

  const rows = useMemo(() => {
    let list = [...squad];
    if (view === "best") list = xi.length ? list.filter((p) => xi.includes(p.id)) : list.sort((a, b) => b.ca - a.ca).slice(0, 11);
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
  }, [squad, xi, sort, dir, view]);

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
      {sort === key && <span className="ml-1 text-[#ffffff]">{dir === 1 ? "▲" : "▼"}</span>}
    </th>
  );

  return (
    <div className="stagger space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="panel lift px-4 py-3">
          <div className="label">Kadro</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{squad.length}</div>
          <div className="text-[10px] text-[#9a9a9a]">kayıtlı oyuncu</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Ortalama güç</div>
          <div className="display num mt-0.5 text-[19px] font-semibold" style={{ color: caColor(avgCa) }}>{avgCa}</div>
          <div className="text-[10px] text-[#9a9a9a]">CA ortalaması</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Ortalama yaş</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{avgAge}</div>
          <div className="text-[10px] text-[#9a9a9a]">kadro dengesi</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Yıllık ücret</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{money(totalWage)}</div>
          <div className="text-[10px] text-[#9a9a9a]">Kadro değeri {money(totalValue)}</div>
        </div>
      </div>

      <Panel
        title="A takım"
        action={
          <div className="seg">
            {(["all", "best", "young"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} data-active={view === v} className="seg-item">
                {v === "best" ? "İlk 11" : v === "all" ? "Tümü" : "Gençler"}
              </button>
            ))}
          </div>
        }
      >
        <div className="max-h-[calc(100vh-330px)] overflow-auto">
          <table className="grid-table">
            <thead>
              <tr>
                {head("pos", "Poz", "w-12")}
                {head("name", "Oyuncu")}
                {head("age", "Yaş", "w-12 text-right")}
                {head("ca", "GÜÇ", "w-14")}
                {head("pa", "POT", "hidden w-12 md:table-cell")}
                {head("fitness", "Kond", "w-16")}
                <th className="hidden w-20 lg:table-cell">Moral</th>
                <th className="w-20">Form</th>
                {head("apps", "Maç", "hidden w-12 text-right lg:table-cell")}
                {head("goals", "Gol", "hidden w-12 text-right lg:table-cell")}
                {head("value", "Değer", "hidden w-24 text-right xl:table-cell")}
                {head("wage", "Ücret", "hidden w-24 text-right xl:table-cell")}
                {head("contract", "Bit", "hidden w-12 text-right md:table-cell")}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const mor = moraleLabel(p.morale);
                return (
                  <tr key={p.id} className="row-hover cursor-pointer" onClick={() => viewPlayer(p.id)}>
                    <td className="num text-[11px] font-semibold text-[#a4a4a4]">{p.pos}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="whitespace-nowrap font-medium text-[#f2f5f8]">{p.name}</span>
                        {p.injury > 0 && <span className="whitespace-nowrap rounded bg-[#262626] px-1 text-[9px] text-[#9c9c9c]">SAKAT {p.injury}h</span>}
                        {p.ban > 0 && <span className="whitespace-nowrap rounded bg-[#1c1c1c] px-1 text-[9px] text-[#dcdcdc]">CEZA</span>}
                        {p.alt.length > 0 && <span className="text-[9px] text-[#8c8c8c]">{p.alt.join("/")}</span>}
                      </div>
                    </td>
                    <td className="num text-right text-[#b0b0b0]">{p.age}</td>
                    <td><CaBadge ca={p.ca} size={24} /></td>
                    <td className="num hidden text-[12px] text-[#a4a4a4] md:table-cell">{p.pa}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className="num w-6 text-[11px] text-[#b0b0b0]">{Math.round(p.fitness)}</span>
                        <span className="w-8">
                          <Bar value={p.fitness} height={4} color={p.fitness > 80 ? "#e8e8e8" : p.fitness > 60 ? "#c8c8c8" : "#8a8a8a"} />
                        </span>
                      </div>
                    </td>
                    <td className="hidden lg:table-cell">
                      <span className="whitespace-nowrap text-[11px]" style={{ color: mor.color }}>{mor.label}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-12">
                          <Bar value={p.form} height={4} color={p.form > 66 ? "#e8e8e8" : p.form > 40 ? "#c8c8c8" : "#8a8a8a"} />
                        </span>
                        <span className="num text-[10px] text-[#a4a4a4]">{Math.round(p.form)}</span>
                      </span>
                    </td>
                    <td className="num hidden text-right text-[#b0b0b0] lg:table-cell">{p.stats.apps}</td>
                    <td className="num hidden text-right text-[#b0b0b0] lg:table-cell">{p.stats.goals}</td>
                    <td className="num hidden text-right text-[#b0b0b0] xl:table-cell">{money(p.value)}</td>
                    <td className="num hidden text-right text-[#b0b0b0] xl:table-cell">{money(p.wage)}</td>
                    <td className="num hidden text-right text-[#a4a4a4] md:table-cell">{p.contract}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

    </div>
  );
}
