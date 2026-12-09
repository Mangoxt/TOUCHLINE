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
    <div className="stagger space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="panel lift px-4 py-3">
          <div className="label">Kadro</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{squad.length}</div>
          <div className="text-[10px] text-[#7c8794]">kayıtlı oyuncu</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Ortalama güç</div>
          <div className="display num mt-0.5 text-[19px] font-semibold" style={{ color: caColor(avgCa) }}>{avgCa}</div>
          <div className="text-[10px] text-[#7c8794]">CA ortalaması</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Ortalama yaş</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{avgAge}</div>
          <div className="text-[10px] text-[#7c8794]">kadro dengesi</div>
        </div>
        <div className="panel lift px-4 py-3">
          <div className="label">Yıllık ücret</div>
          <div className="display num mt-0.5 text-[19px] font-semibold text-white">{money(totalWage)}</div>
          <div className="text-[10px] text-[#7c8794]">Kadro değeri {money(totalValue)}</div>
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
                    <td className="num text-[11px] font-semibold text-[#8a9a96]">{p.pos}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="whitespace-nowrap font-medium text-[#f2f5f8]">{p.name}</span>
                        {p.injury > 0 && <span className="whitespace-nowrap rounded bg-[#3d1a1a] px-1 text-[9px] text-[#fca5a5]">SAKAT {p.injury}h</span>}
                        {p.ban > 0 && <span className="whitespace-nowrap rounded bg-[#382f16] px-1 text-[9px] text-[#fcd34d]">CEZA</span>}
                        {p.alt.length > 0 && <span className="text-[9px] text-[#5d6d69]">{p.alt.join("/")}</span>}
                      </div>
                    </td>
                    <td className="num text-right text-[#a2b1ad]">{p.age}</td>
                    <td><CaBadge ca={p.ca} size={24} /></td>
                    <td className="num hidden text-[12px] text-[#7f918d] md:table-cell">{p.pa}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className="num w-6 text-[11px] text-[#a2b1ad]">{Math.round(p.fitness)}</span>
                        <span className="w-8">
                          <Bar value={p.fitness} height={4} color={p.fitness > 80 ? "#3ddc97" : p.fitness > 60 ? "#f5b757" : "#f2708a"} />
                        </span>
                      </div>
                    </td>
                    <td className="hidden lg:table-cell">
                      <span className="whitespace-nowrap text-[11px]" style={{ color: mor.color }}>{mor.label}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-12">
                          <Bar value={p.form} height={4} color={p.form > 66 ? "#3ddc97" : p.form > 40 ? "#f5b757" : "#f2708a"} />
                        </span>
                        <span className="num text-[10px] text-[#7f918d]">{Math.round(p.form)}</span>
                      </span>
                    </td>
                    <td className="num hidden text-right text-[#a2b1ad] lg:table-cell">{p.stats.apps}</td>
                    <td className="num hidden text-right text-[#a2b1ad] lg:table-cell">{p.stats.goals}</td>
                    <td className="num hidden text-right text-[#a2b1ad] xl:table-cell">{money(p.value)}</td>
                    <td className="num hidden text-right text-[#a2b1ad] xl:table-cell">{money(p.wage)}</td>
                    <td className="num hidden text-right text-[#7f918d] md:table-cell">{p.contract}</td>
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
