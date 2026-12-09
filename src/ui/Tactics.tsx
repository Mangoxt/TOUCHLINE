import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Bar, Panel } from "./components";
import { Icon } from "./icons";
import { FORMATIONS, MENTALITIES, formationById } from "../game/formations";
import { autoLineup, caColor, condition, fitFactor, roleRating, squadOf, teamStrength } from "../game/core";
import type { GPlayer } from "../types";

export default function Tactics() {
  const career = useGame((s) => s.career)!;
  const setTactics = useGame((s) => s.setTactics);
  const viewPlayer = useGame((s) => s.viewPlayer);
  const t = career.tactics[career.clubId];
  const [picking, setPicking] = useState<{ index: number; bench: boolean } | null>(null);
  const [drag, setDrag] = useState<string | null>(null);

  const squad = useMemo(() => squadOf(career, career.clubId), [career]);
  const f = formationById(t.formation);
  const strength = teamStrength(career, career.clubId, t);

  const update = (patch: Partial<typeof t>) => setTactics({ ...t, ...patch });

  const place = (player: GPlayer, slotIndex: number) => {
    const lineup = [...t.lineup];
    const bench = [...t.bench];
    const inLineup = lineup.indexOf(player.id);
    const inBench = bench.indexOf(player.id);
    if (inBench >= 0) bench.splice(inBench, 1);
    const displaced = lineup[slotIndex];
    lineup[slotIndex] = player.id;
    if (inLineup >= 0 && inLineup !== slotIndex) lineup[inLineup] = displaced;
    else if (displaced) bench.unshift(displaced);
    setTactics({ ...t, lineup, bench: bench.filter(Boolean).slice(0, 7) });
  };

  const candidates = useMemo(() => {
    if (!picking) return [];
    const slot = f.slots[picking.index];
    return [...squad].sort((a, b) => {
      if (!slot) return b.ca - a.ca;
      return roleRating(b, slot.role) * fitFactor(b, slot.role, slot.line) - roleRating(a, slot.role) * fitFactor(a, slot.role, slot.line);
    });
  }, [picking, squad, f]);

  const benchList = t.bench.map((id) => career.players[id]).filter(Boolean);
  const unused = squad.filter((p) => !t.lineup.includes(p.id) && !t.bench.includes(p.id));

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <Panel
        title="Diziliş"
        action={<span className="text-[10px] text-[#6b7683]">Oyuncuyu sahaya sürükle veya formaya tıkla</span>}
      >
        <div className="p-4">
          <div
            className="relative mx-auto h-[min(60vh,540px)] overflow-hidden rounded-[18px] border border-[#1f3a2a] shadow-[inset_0_0_80px_rgba(0,0,0,0.6)]"
            style={{ aspectRatio: "3 / 4", background: "repeating-linear-gradient(180deg, #0d2a20 0 7%, #0a241b 7% 14%)" }}
          >
            <div className="pointer-events-none absolute inset-3 rounded-lg border border-[#2f5a45]/50" />
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-px bg-[#2f5a45]/50" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#2f5a45]/50" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-16 w-36 -translate-x-1/2 rounded-b border border-t-0 border-[#2f5a45]/50" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-16 w-36 -translate-x-1/2 rounded-t border border-b-0 border-[#2f5a45]/50" />

            {f.slots.map((slot, i) => {
              const p = career.players[t.lineup[i] ?? ""];
              const rr = p ? Math.round(roleRating(p, slot.role) * fitFactor(p, slot.role, slot.line)) : 0;
              const isDragTarget = drag !== null;
              return (
                <div
                  key={i}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.currentTarget.dataset.hover = "1";
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("text/player");
                    const p2 = career.players[id];
                    if (p2) place(p2, i);
                    setDrag(null);
                  }}
                >
                  <button
                    onClick={() => setPicking({ index: i, bench: false })}
                    className={`group flex flex-col items-center gap-1 transition ${isDragTarget ? "scale-[1.03]" : ""}`}
                  >
                    <div
                      className="grid h-10 w-10 place-items-center rounded-full border text-[11.5px] font-bold shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)] transition group-hover:scale-105"
                      style={{
                        background: p ? "#0b1a15" : "rgba(12,20,17,0.85)",
                        borderColor: p ? caColor(rr) : isDragTarget ? "#3ddc97" : "rgba(255,255,255,0.18)",
                        color: p ? caColor(rr) : "#5c6672",
                        borderStyle: p ? "solid" : "dashed",
                      }}
                    >
                      {p ? rr : "+"}
                    </div>
                    <div className="max-w-[92px] truncate rounded bg-black/55 px-1.5 text-[9.5px] font-medium text-[#e8edf2]">
                      {p ? p.name.split(" ").slice(-1)[0] : slot.role}
                    </div>
                    <div className="text-[8px] uppercase tracking-wider text-[#8fb3a4]">{slot.role}</div>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            {[
              ["Hücum", strength.att],
              ["Orta saha", strength.mid],
              ["Defans", strength.def],
              ["Kaleci", strength.gk],
            ].map(([label, v]) => (
              <div key={label as string} className="rounded-[11px] border border-white/[0.06] bg-white/[0.02] px-2 py-2 text-center">
                <div className="text-[9px] uppercase tracking-wider text-[#6b7683]">{label}</div>
                <div className="num mt-0.5 text-[15px] font-bold" style={{ color: caColor(v as number) }}>{Math.round(v as number)}</div>
                <Bar value={v as number} color={caColor(v as number)} height={3} />
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Taktik ayarları">
          <div className="space-y-3 p-4">
            <div>
              <div className="label mb-1.5">Diziliş</div>
              <div className="flex flex-wrap gap-1.5">
                {FORMATIONS.map((fm) => (
                  <button
                    key={fm.id}
                    onClick={() => {
                      const { lineup, bench } = autoLineup(career, career.clubId, fm.id);
                      setTactics({ ...t, formation: fm.id, lineup, bench });
                    }}
                    className={`rounded-lg border px-2 py-1 text-[11px] transition ${
                      fm.id === t.formation
                        ? "border-[#3ddc97]/60 bg-[#12332a] text-[#6ee7b7]"
                        : "border-white/[0.07] text-[#93a0ad] hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    {fm.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="label mb-1 flex justify-between">
                <span>Zihniyet</span>
                <span className="text-[#6ee7b7]">{MENTALITIES[t.mentality]}</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                value={t.mentality}
                onChange={(e) => update({ mentality: Number(e.target.value) })}
                className="w-full"
                style={{ ["--fill" as never]: `${(t.mentality / 4) * 100}%` }}
              />
            </div>
            {(["pressing", "tempo", "width", "line"] as const).map((key) => (
              <div key={key}>
                <div className="label mb-1 flex justify-between">
                  <span>
                    {key === "line"
                      ? "Defans hattı"
                      : key === "pressing"
                        ? "Pres"
                        : key === "tempo"
                          ? "Tempo"
                          : "Genişlik"}
                  </span>
                  <span className="num text-[#93a0ad]">{t[key]}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={t[key]}
                  onChange={(e) => update({ [key]: Number(e.target.value) } as never)}
                  className="w-full"
                  style={{ ["--fill" as never]: `${t[key]}%` }}
                />
              </div>
            ))}

            <button
              className="btn btn-ghost w-full"
              onClick={() => {
                const { lineup, bench } = autoLineup(career, career.clubId, t.formation);
                setTactics({ ...t, lineup, bench });
              }}
            >
              <Icon name="check" size={13} /> En iyi 11'i otomatik seç
            </button>
          </div>
        </Panel>

        <Panel title="Yedekler" action={<span className="text-[10px] text-[#6b7683]">8 kişilik</span>}>
          <div className="divide-y divide-white/[0.04]">
            {Array.from({ length: 8 }).map((_, idx) => {
              const p = benchList[idx];
              return (
                <div
                  key={idx}
                  draggable={!!p}
                  onDragStart={(e) => p && e.dataTransfer.setData("text/player", p.id)}
                  onClick={() => setPicking({ index: idx, bench: true })}
                  className="row-hover flex cursor-pointer items-center gap-2 px-3 py-1.5"
                >
                  <span className="num w-3 text-[10px] text-[#5c6672]">{idx + 1}</span>
                  <span className="flex-1 truncate text-[11.5px] text-[#dbe3ea]">{p?.name ?? <span className="text-[#5c6672]">Boş</span>}</span>
                  {p && <span className="num text-[10.5px]" style={{ color: caColor(p.ca) }}>{p.ca}</span>}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Kadro" action={<span className="text-[10px] text-[#6b7683]">Sahaya sürükle</span>}>
          <div className="max-h-[280px] overflow-y-auto divide-y divide-white/[0.04]">
            {[...unused, ...benchList].map((p) => (
              <div
                key={p.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/player", p.id);
                  setDrag(p.id);
                }}
                onDragEnd={() => setDrag(null)}
                onClick={() => viewPlayer(p.id)}
                className="row-hover flex cursor-grab items-center gap-2 px-3 py-1.5"
              >
                <span className="num w-6 text-[9.5px] font-semibold uppercase text-[#7c8794]">{p.pos}</span>
                <span className="flex-1 truncate text-[11.5px] text-[#dbe3ea]">{p.name}</span>
                <span className="num text-[10px] text-[#6b7683]">{Math.round(condition(p) * 100)}%</span>
                <span className="num text-[11px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
              </div>
            ))}
            {unused.length === 0 && <div className="px-3 py-4 text-center text-[11px] text-[#6b7683]">Herkes kadro listesinde.</div>}
          </div>
        </Panel>
      </div>

      {picking && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={() => setPicking(null)}>
          <div className="fade-up h-full w-[380px] border-l border-white/[0.08] bg-[#0a0d10] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="label">{picking.bench ? "Yedek" : "Saha"}</div>
                <div className="display text-[14px] font-semibold text-white">
                  {picking.bench ? `${picking.index + 1}. yedek` : `${f.slots[picking.index]?.role} · ${f.slots[picking.index]?.line}`}
                </div>
              </div>
              <button className="btn btn-quiet" onClick={() => setPicking(null)}>
                <Icon name="x" size={15} />
              </button>
            </div>
            <div className="max-h-[calc(100vh-120px)] overflow-y-auto">
              {candidates.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    if (picking.bench) {
                      const bench = [...t.bench];
                      const inLineup = t.lineup.indexOf(p.id);
                      if (inLineup >= 0) {
                        const swap = bench[picking.index];
                        const lineup = [...t.lineup];
                        lineup[inLineup] = swap;
                        bench[picking.index] = p.id;
                        setTactics({ ...t, lineup, bench });
                      } else {
                        bench[picking.index] = p.id;
                        setTactics({ ...t, bench: [...new Set(bench)].slice(0, 7) });
                      }
                    } else {
                      place(p, picking.index);
                    }
                    setPicking(null);
                  }}
                  className="row-hover flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left"
                >
                  <span className="num w-6 text-[10px] font-semibold uppercase text-[#7c8794]">{p.pos}</span>
                  <span className="flex-1 truncate text-[12px] text-[#e8edf2]">{p.name}</span>
                  <span className="num text-[10px] text-[#6b7683]">{Math.round(condition(p) * 100)}%</span>
                  <span className="num text-[11.5px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
