import { useEffect, useMemo, useState } from "react";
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
    if (inLineup >= 0 && inLineup !== slotIndex) {
      if (displaced) {
        lineup[inLineup] = displaced;
      } else {
        const rep = bench.shift() ?? squad.find((s) => !lineup.includes(s.id) && s.injury === 0 && s.ban === 0)?.id;
        if (rep) lineup[inLineup] = rep;
        else lineup.splice(inLineup, 1);
      }
    } else if (displaced) {
      bench.unshift(displaced);
    }
    setTactics({ ...t, lineup: lineup.filter(Boolean), bench: [...new Set(bench.filter(Boolean))].slice(0, 8) });
  };

  const candidates = useMemo(() => {
    if (!picking) return [];
    const slot = f.slots[picking.index];
    return [...squad].sort((a, b) => {
      const avA = a.injury === 0 && a.ban === 0 ? 1 : 0;
      const avB = b.injury === 0 && b.ban === 0 ? 1 : 0;
      if (avA !== avB) return avB - avA;
      if (!slot || picking.bench) return b.ca - a.ca;
      return roleRating(b, slot.role) * fitFactor(b, slot.role, slot.line) - roleRating(a, slot.role) * fitFactor(a, slot.role, slot.line);
    });
  }, [picking, squad, f]);

  const benchList = t.bench.map((id) => career.players[id]).filter(Boolean);
  const unused = squad.filter((p) => !t.lineup.includes(p.id) && !t.bench.includes(p.id));

  const unavailable = f.slots
    .map((slot, i) => ({ slot, p: career.players[t.lineup[i] ?? ""] }))
    .filter((x) => x.p && (x.p.injury > 0 || x.p.ban > 0));

  const misfits = f.slots
    .map((slot, i) => ({ slot, p: career.players[t.lineup[i] ?? ""] }))
    .filter((x) => x.p && fitFactor(x.p, x.slot.role, x.slot.line) < 0.92);

  const pickFit = picking ? f.slots[picking.index] : undefined;
  const rate = (p: GPlayer) =>
    pickFit ? Math.round(roleRating(p, pickFit.role) * fitFactor(p, pickFit.role, pickFit.line)) : p.ca;

  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking]);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <Panel
        title="Diziliş"
        action={<span className="text-[10px] text-[#8a8a8a]">Oyuncuyu sahaya sürükle veya formaya tıkla</span>}
      >
        <div className="p-4">
          <div
            className="relative mx-auto h-[min(60vh,540px)] overflow-hidden rounded-[14px] border border-white/10 shadow-[inset_0_0_90px_rgba(0,0,0,0.75)]"
            style={{ aspectRatio: "3 / 4", containerType: "size", background: "repeating-linear-gradient(180deg, #1b1b1b 0 7.14%, #131313 7.14% 14.28%)" }}
          >
            <div className="pointer-events-none absolute inset-3 rounded-md border border-white/20" />
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-white/20" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-16 w-36 -translate-x-1/2 rounded-b-md border border-t-0 border-white/20" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-16 w-36 -translate-x-1/2 rounded-t-md border border-b-0 border-white/20" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-6 w-16 -translate-x-1/2 border-x border-t border-white/15" />
            <div className="pointer-events-none absolute top-3 left-1/2 h-6 w-16 -translate-x-1/2 border-x border-b border-white/15" />

            <div className="absolute" style={{ left: "11%", right: "11%", top: "6%", bottom: "17%" }}>
            {f.slots.map((slot, i) => {
              const p = career.players[t.lineup[i] ?? ""];
              const fit = p ? fitFactor(p, slot.role, slot.line) : 1;
              const rr = p ? Math.round(roleRating(p, slot.role) * fit) : 0;
              const unavail = !!p && (p.injury > 0 || p.ban > 0);
              const oop = !!p && !unavail && fit < 0.92;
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
                    className={`group relative flex flex-col items-center gap-px transition ${isDragTarget ? "scale-[1.03]" : ""}`}
                  >
                    <div className="relative">
                      <div
                        className="grid h-7 w-7 place-items-center rounded-full border text-[10px] font-bold leading-none shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)] transition group-hover:scale-105"
                        style={{
                          background: unavail ? "#2a0d0d" : p ? "#0c0c0c" : "rgba(14,14,14,0.85)",
                          borderColor: unavail ? "#e05a5a" : p ? caColor(rr) : isDragTarget ? "#e8e8e8" : "rgba(255,255,255,0.18)",
                          color: unavail ? "#ff9b9b" : p ? caColor(rr) : "#7e7e7e",
                          borderStyle: p ? "solid" : "dashed",
                        }}
                      >
                        {p ? rr : "+"}
                      </div>
                      {unavail ? (
                        <span
                          title={p.injury > 0 ? `Sakat · ${p.injury} hafta` : `Cezalı · ${p.ban} maç`}
                          className="absolute -right-[7px] -top-[3px] grid h-[14px] w-[14px] place-items-center rounded-full border border-[#ff9b9b] bg-[#9e2424] text-[8px] font-bold leading-none text-white"
                        >
                          {p.injury > 0 ? "S" : "C"}
                        </span>
                      ) : (
                        oop && (
                          <span
                            title={`Pozisyon dışı · %${Math.round(fit * 100)} uyum`}
                            className="absolute -right-[7px] -top-[3px] grid h-[13px] w-[13px] place-items-center rounded-full border border-white/50 bg-[#0b0b0b] text-[8px] font-bold leading-none text-white"
                          >
                            !
                          </span>
                        )
                      )}
                    </div>
                    <div className="max-w-[60px] truncate whitespace-nowrap rounded bg-black/55 px-1 text-[9px] font-medium leading-[12px] text-[#f2f2f2] sm:max-w-[78px] sm:text-[9px]">
                      {p ? p.name.split(" ").slice(-1)[0] : slot.role}
                    </div>
                    <div className="text-[8px] uppercase leading-[10px] tracking-wider text-[#9a9a9a]">{slot.role}</div>
                  </button>
                </div>
              );
            })}
            </div>
          </div>

          {unavailable.length > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-[11px] border border-[#e05a5a]/45 bg-[#2a0f12]/70 px-3 py-2">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#e05a5a] text-[9px] font-bold leading-none text-black">
                !
              </span>
              <div className="min-w-0 flex-1 text-[10.5px] leading-snug text-[#f4c7c7]">
                <span className="font-semibold text-white">{unavailable.length} oyuncu oynayamıyor:</span>{" "}
                {unavailable
                  .map((x) => `${x.p!.name.split(" ").slice(-1)[0]} (${x.p!.injury > 0 ? "Sakat" : "Cezalı"})`)
                  .join(", ")}
              </div>
              <button
                className="btn btn-primary shrink-0 !px-2.5 !py-1 text-[10.5px]"
                onClick={() => {
                  const { lineup, bench } = autoLineup(career, career.clubId, t.formation);
                  setTactics({ ...t, lineup, bench });
                }}
              >
                Otomatik düzelt
              </button>
            </div>
          )}

          {misfits.length > 0 && (
            <div className="mt-3 flex items-start gap-2 rounded-[11px] border border-white/[0.08] bg-white/[0.03] px-2.5 py-2">
              <span className="mt-[1px] grid h-4 w-4 shrink-0 place-items-center rounded-full border border-white/45 text-[9px] font-bold leading-none text-white">
                !
              </span>
              <div className="text-[10.5px] leading-snug text-[#b4b4b4]">
                <span className="text-[#e8e8e8]">{misfits.length} oyuncu pozisyon dışı:</span>{" "}
                {misfits.map((x) => `${x.p!.name.split(" ").slice(-1)[0]} (${x.slot.role})`).join(", ")}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-4 gap-2">
            {[
              ["Hücum", strength.att],
              ["Orta saha", strength.mid],
              ["Defans", strength.def],
              ["Kaleci", strength.gk],
            ].map(([label, v]) => (
              <div key={label as string} className="rounded-[11px] border border-white/[0.06] bg-white/[0.02] px-2 py-2 text-center">
                <div className="text-[9px] uppercase tracking-wider text-[#8a8a8a]">{label}</div>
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
                        ? "border-[#e8e8e8]/60 bg-[#1c1c1c] text-[#d0d0d0]"
                        : "border-white/[0.07] text-[#a6a6a6] hover:bg-white/[0.05] hover:text-white"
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
                <span className="text-[#d0d0d0]">{MENTALITIES[t.mentality]}</span>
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
                  <span className="num text-[#a6a6a6]">{t[key]}</span>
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

        <Panel title="Yedekler" action={<span className="text-[10px] text-[#8a8a8a]">8 kişilik</span>}>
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
                  <span className="num w-3 text-[10px] text-[#7e7e7e]">{idx + 1}</span>
                  <span className="flex-1 truncate text-[11.5px] text-[#e6e6e6]">{p?.name ?? <span className="text-[#7e7e7e]">Boş</span>}</span>
                  {p && (p.injury > 0 || p.ban > 0) && (
                    <span className="rounded bg-[#9e2424] px-1 text-[8px] font-bold text-white">
                      {p.injury > 0 ? "S" : "C"}
                    </span>
                  )}
                  {p && <span className="num text-[10.5px]" style={{ color: caColor(p.ca) }}>{p.ca}</span>}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Kadro" action={<span className="text-[10px] text-[#8a8a8a]">Sahaya sürükle</span>}>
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
                <span className="num w-6 text-[9.5px] font-semibold uppercase text-[#9a9a9a]">{p.pos}</span>
                <span className="flex-1 truncate text-[11.5px] text-[#e6e6e6]">{p.name}</span>
                <span className="num text-[10px] text-[#8a8a8a]">{Math.round(condition(p) * 100)}%</span>
                <span className="num text-[11px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
              </div>
            ))}
            {unused.length === 0 && <div className="px-3 py-4 text-center text-[11px] text-[#8a8a8a]">Herkes kadro listesinde.</div>}
          </div>
        </Panel>
      </div>

      {picking && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={() => setPicking(null)}>
          <div className="fade-up h-full w-[380px] border-l border-white/[0.08] bg-[#0a0d10] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <div className="label">{picking.bench ? "Yedek" : "Saha"}</div>
                <div className="display text-[14px] font-semibold text-white">
                  {picking.bench ? `${picking.index + 1}. yedek` : `${f.slots[picking.index]?.role} · ${f.slots[picking.index]?.line}`}
                </div>
                {!picking.bench && (
                  <div className="mt-0.5 text-[10px] text-[#8a8a8a]">
                    Şu an: {career.players[t.lineup[picking.index] ?? ""]?.name ?? "boş"}
                  </div>
                )}
              </div>
              <button className="btn btn-quiet" onClick={() => setPicking(null)} title="Kapat (Esc)">
                <Icon name="x" size={15} />
              </button>
            </div>
            <div className="mb-2 grid grid-cols-[18px_1fr_42px_42px_22px] gap-1 px-2 text-[8px] uppercase tracking-wider text-[#6f6f6f]">
              <span />
              <span>Oyuncu</span>
              <span className="text-right">Kond.</span>
              <span className="text-right">{picking.bench ? "CA" : "Puan"}</span>
              <span />
            </div>
            <div className="max-h-[calc(100vh-150px)] overflow-y-auto">
              {candidates.map((p, idx) => {
                const fit = pickFit ? fitFactor(p, pickFit.role, pickFit.line) : 1;
                const inXI = t.lineup.includes(p.id);
                return (
                <button
                  key={p.id}
                  onClick={() => {
                    if (picking.bench) {
                      const bench = [...t.bench];
                      const inLineup = t.lineup.indexOf(p.id);
                      if (inLineup >= 0) {
                        const swap = bench[picking.index];
                        const lineup = [...t.lineup];
                        const rep = swap ?? squad.find((s) => !lineup.includes(s.id) && !bench.includes(s.id) && s.injury === 0 && s.ban === 0)?.id ?? squad.find((s) => !lineup.includes(s.id) && !bench.includes(s.id))?.id;
                        if (!rep) {
                          setPicking(null);
                          return;
                        }
                        lineup[inLineup] = rep;
                        bench[picking.index] = p.id;
                        setTactics({ ...t, lineup: lineup.filter(Boolean), bench: [...new Set(bench.filter(Boolean))].slice(0, 8) });
                      } else {
                        const oldBench = bench.indexOf(p.id);
                        if (oldBench >= 0 && oldBench !== picking.index) {
                          const prev = bench[picking.index];
                          bench[picking.index] = p.id;
                          if (prev) bench[oldBench] = prev;
                          else bench.splice(oldBench, 1);
                        } else {
                          bench[picking.index] = p.id;
                        }
                        setTactics({ ...t, bench: [...new Set(bench.filter(Boolean))].slice(0, 8) });
                      }
                    } else {
                      place(p, picking.index);
                    }
                    setPicking(null);
                  }}
                  className="row-hover grid w-full grid-cols-[18px_1fr_42px_42px_22px] items-center gap-1 rounded-lg px-2 py-2 text-left"
                >
                  <span className="num text-[9.5px] font-semibold uppercase text-[#9a9a9a]">{p.pos}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12px] text-[#f2f2f2]">{p.name}</span>
                    <span className="text-[8.5px] uppercase tracking-wider text-[#7e7e7e]">
                      {inXI ? "İlk 11" : t.bench.includes(p.id) ? "Yedek" : "Kadro dışı"}
                      {!picking.bench && fit < 0.92 ? ` · %${Math.round(fit * 100)} uyum` : ""}
                      {p.injury > 0 ? " · Sakat" : ""}
                      {p.ban > 0 ? " · Cezalı" : ""}
                    </span>
                  </span>
                  <span className="num text-right text-[10px] text-[#8a8a8a]">{Math.round(condition(p) * 100)}%</span>
                  <span className="num text-right text-[11.5px] font-semibold" style={{ color: caColor(rate(p)) }}>{rate(p)}</span>
                  <span className="text-[8px] font-bold text-[#e8e8e8]">{idx === 0 ? "★" : ""}</span>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
