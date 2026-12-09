import { useMemo } from "react";
import { useGame } from "../game/store";
import { Bar, Panel, Pill } from "./components";
import { Icon } from "./icons";
import { caColor, squadOf } from "../game/core";
import type { TrainingFocus } from "../types";

const FOCUS: { id: TrainingFocus; label: string; desc: string; icon: "squad" | "club" | "chart" | "tactics" | "ball" }[] = [
  { id: "balanced", label: "Dengeli", desc: "Her alanda eşit gelişim.", icon: "squad" },
  { id: "attack", label: "Hücum", desc: "Forvet ve orta saha daha hızlı gelişir.", icon: "ball" },
  { id: "defence", label: "Defans", desc: "Defans ve kaleci gelişimi artar.", icon: "club" },
  { id: "fitness", label: "Fizik", desc: "Kondisyon ve toparlanma daha iyi.", icon: "chart" },
  { id: "technical", label: "Teknik", desc: "Pas, kontrol ve şut gelişir.", icon: "tactics" },
];

const INTENSITY = [
  { value: 0 as const, label: "Hafif", desc: "Az sakatlık, az gelişim" },
  { value: 1 as const, label: "Normal", desc: "Dengeli program" },
  { value: 2 as const, label: "Yoğun", desc: "Hızlı gelişim, sakatlık riski yüksek" },
];

export default function Training() {
  const career = useGame((s) => s.career)!;
  const setTraining = useGame((s) => s.setTraining);
  const viewPlayer = useGame((s) => s.viewPlayer);
  const training = career.training ?? { focus: "balanced" as TrainingFocus, intensity: 1 as const };
  const squad = useMemo(() => squadOf(career, career.clubId), [career]);

  const young = [...squad].filter((p) => p.age <= 23).sort((a, b) => b.pa - b.ca - (a.pa - a.ca));
  const tired = [...squad].sort((a, b) => a.fitness - b.fitness).slice(0, 6);
  const injured = squad.filter((p) => p.injury > 0);

  return (
    <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
      <div className="space-y-4">
        <Panel title="Haftalık antrenman planı">
          <div className="p-4">
            <div className="label mb-2">Odak</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {FOCUS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setTraining(f.id, training.intensity)}
                  className={`flex items-start gap-2.5 rounded-[12px] border p-3 text-left transition ${
                    training.focus === f.id
                      ? "border-[#3ddc97]/60 bg-[#102b23]"
                      : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14]"
                  }`}
                >
                  <span className={`mt-0.5 grid h-7 w-7 place-items-center rounded-lg ${training.focus === f.id ? "bg-[#3ddc97]/20 text-[#6ee7b7]" : "bg-white/[0.05] text-[#8b96a3]"}`}>
                    <Icon name={f.icon} size={14} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-semibold text-[#e8edf2]">{f.label}</span>
                    <span className="block text-[10.5px] leading-4 text-[#7c8794]">{f.desc}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="label mb-2 mt-4">Şiddet</div>
            <div className="grid grid-cols-3 gap-2">
              {INTENSITY.map((i) => (
                <button
                  key={i.value}
                  onClick={() => setTraining(training.focus, i.value)}
                  className={`rounded-[12px] border p-2.5 text-left transition ${
                    training.intensity === i.value
                      ? "border-[#3ddc97]/60 bg-[#102b23]"
                      : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14]"
                  }`}
                >
                  <div className="text-[12px] font-semibold text-[#e8edf2]">{i.label}</div>
                  <div className="text-[10px] leading-4 text-[#7c8794]">{i.desc}</div>
                </button>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-white/[0.06] bg-black/20 px-3 py-2 text-[11px] text-[#8b96a3]">
              <Icon name="check" size={13} className="text-[#3ddc97]" />
              Plan her Pazartesi uygulanır.
            </div>
          </div>
        </Panel>

        <Panel title="Gelişime açık oyuncular" action={<Pill tone="mint">{young.length}</Pill>}>
          <div className="divide-y divide-white/[0.04]">
            {young.slice(0, 7).map((p) => (
              <button key={p.id} onClick={() => viewPlayer(p.id)} className="row-hover flex w-full items-center gap-2.5 px-4 py-2 text-left">
                <span className="num w-6 text-[10px] font-semibold uppercase text-[#7c8794]">{p.pos}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] text-[#e8edf2]">{p.name}</span>
                  <span className="block text-[10px] text-[#6b7683]">{p.age} yaş · potansiyel {p.pa}</span>
                </span>
                <span className="w-16">
                  <Bar value={(p.ca / Math.max(1, p.pa)) * 100} height={4} />
                </span>
                <span className="num text-[11.5px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
              </button>
            ))}
            {young.length === 0 && <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Genç oyuncu yok.</div>}
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title="Kondisyon" action={<span className="text-[10px] text-[#6b7683]">En düşük 6</span>}>
          <div className="divide-y divide-white/[0.04]">
            {tired.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 px-4 py-2">
                <span className="min-w-0 flex-1 truncate text-[12px] text-[#dbe3ea]">{p.name}</span>
                <span className="w-20"><Bar value={p.fitness} height={4} color={p.fitness > 80 ? "#3ddc97" : p.fitness > 60 ? "#f5b757" : "#f2708a"} /></span>
                <span className="num w-8 text-right text-[11px] text-[#93a0ad]">{Math.round(p.fitness)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Sakatlar" action={<Pill tone={injured.length ? "bad" : "good"}>{injured.length}</Pill>}>
          {injured.length === 0 ? (
            <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Sakat oyuncu yok.</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {injured.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-4 py-2 text-[12px]">
                  <span className="truncate text-[#dbe3ea]">{p.name}</span>
                  <span className="rounded bg-[#3a1a20] px-1.5 text-[9.5px] font-semibold text-[#fca5b5]">{p.injury} hafta</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Cezalılar">
          {squad.filter((p) => p.ban > 0).length === 0 ? (
            <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Cezalı oyuncu yok.</div>
          ) : (
            squad.filter((p) => p.ban > 0).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-2 text-[12px]">
                <span className="truncate text-[#dbe3ea]">{p.name}</span>
                <span className="rounded bg-[#382f16] px-1.5 text-[9.5px] font-semibold text-[#fcd34d]">{p.ban} maç</span>
              </div>
            ))
          )}
        </Panel>
      </div>
    </div>
  );
}
