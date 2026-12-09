import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Panel } from "./components";
import { FORMATIONS, MENTALITIES, formationById } from "../game/formations";
import { autoLineup, caColor, condition, fitFactor, roleRating, squadOf, teamStrength } from "../game/core";
import type { GPlayer } from "../types";

export default function Tactics() {
  const career = useGame((s) => s.career)!;
  const setTactics = useGame((s) => s.setTactics);
  const t = career.tactics[career.clubId];
  const [picking, setPicking] = useState<{ index: number; bench: boolean } | null>(null);

  const squad = useMemo(() => squadOf(career, career.clubId), [career]);
  const f = formationById(t.formation);
  const strength = teamStrength(career, career.clubId, t);

  const update = (patch: Partial<typeof t>) => setTactics({ ...t, ...patch });

  const pick = (player: GPlayer) => {
    if (!picking) return;
    const lineup = [...t.lineup];
    const bench = [...t.bench];
    const inLineup = lineup.indexOf(player.id);
    const inBench = bench.indexOf(player.id);

    if (picking.bench) {
      if (inLineup >= 0) {
        const swap = bench[picking.index];
        lineup[inLineup] = swap;
        bench[picking.index] = player.id;
      } else {
        if (inBench >= 0) bench.splice(inBench, 1);
        const displaced = bench[picking.index];
        bench[picking.index] = player.id;
        if (displaced && inBench < 0) bench.push(displaced);
      }
    } else {
      if (inBench >= 0) bench.splice(inBench, 1);
      const displaced = lineup[picking.index];
      lineup[picking.index] = player.id;
      if (inLineup >= 0 && inLineup !== picking.index) lineup[inLineup] = displaced;
      else if (displaced) bench.unshift(displaced);
    }
    setTactics({ ...t, lineup, bench: bench.filter(Boolean).slice(0, 7) });
    setPicking(null);
  };

  const candidates = useMemo(() => {
    if (!picking) return [];
    const slot = f.slots[picking.index];
    return [...squad]
      .sort((a, b) => {
        if (!slot) return b.ca - a.ca;
        return (
          roleRating(b, slot.role) * fitFactor(b, slot.role, slot.line) - roleRating(a, slot.role) * fitFactor(a, slot.role, slot.line)
        );
      })
      .slice(0, 12);
  }, [picking, squad, f]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Panel title="Team shape" action={<span className="label">Click a shirt to change it</span>}>
        <div className="p-4">
          <div
            className="relative mx-auto h-[min(58vh,520px)] overflow-hidden rounded-xl border border-[#1f3a2a]"
            style={{
              aspectRatio: "3 / 4",
              background:
                "repeating-linear-gradient(180deg, #0f2a1e 0 8%, #0d271c 8% 16%)",
            }}
          >
            {/* pitch lines */}
            <div className="pointer-events-none absolute inset-3 rounded-md border border-[#2f5a45]/60" />
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-px bg-[#2f5a45]/60" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#2f5a45]/60" />
            <div className="pointer-events-none absolute left-1/2 top-3 h-14 w-32 -translate-x-1/2 border border-[#2f5a45]/60 border-t-0" />
            <div className="pointer-events-none absolute bottom-3 left-1/2 h-14 w-32 -translate-x-1/2 border border-[#2f5a45]/60 border-b-0" />

            {f.slots.map((slot, i) => {
              const p = career.players[t.lineup[i] ?? ""];
              const rr = p ? Math.round(roleRating(p, slot.role) * fitFactor(p, slot.role, slot.line)) : 0;
              return (
                <button
                  key={i}
                  onClick={() => setPicking({ index: i, bench: false })}
                  className="absolute -translate-x-1/2 -translate-y-1/2 transition hover:scale-105"
                  style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
                >
                  <div className="flex flex-col items-center gap-1">
                    <div
                      className="grid h-9 w-9 place-items-center rounded-full border text-[11px] font-bold shadow-lg"
                      style={{
                        background: p ? "#0c1a15" : "#17231f",
                        borderColor: p ? caColor(rr) : "#2c3a37",
                        color: p ? caColor(rr) : "#5d6d69",
                      }}
                    >
                      {p ? rr : "+"}
                    </div>
                    <div className="max-w-[86px] truncate rounded bg-black/55 px-1 text-[9px] text-[#dbe6e3]">
                      {p ? p.name.split(" ").slice(-1)[0] : slot.role}
                    </div>
                    <div className="text-[8px] uppercase tracking-wide text-[#8fb3a4]">{slot.role}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              ["Attack", strength.att],
              ["Midfield", strength.mid],
              ["Defence", strength.def],
              ["Goalkeeper", strength.gk],
            ].map(([label, v]) => (
              <div key={label as string} className="rounded-lg border border-[#1e2a28] bg-[#0e1514] py-2">
                <div className="label">{label}</div>
                <div className="num text-[15px] font-semibold" style={{ color: caColor(v as number) }}>
                  {Math.round(v as number)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Instructions">
          <div className="space-y-3 p-4">
            <div>
              <div className="label mb-1 flex justify-between">
                <span>Formation</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FORMATIONS.map((fm) => (
                  <button
                    key={fm.id}
                    onClick={() => {
                      const { lineup, bench } = autoLineup(career, career.clubId, fm.id);
                      setTactics({ ...t, formation: fm.id, lineup, bench });
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] ${
                      fm.id === t.formation
                        ? "border-[#34d399] bg-[#12332a] text-[#6ee7b7]"
                        : "border-[#243330] text-[#a2b1ad] hover:bg-[#16211f]"
                    }`}
                  >
                    {fm.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="label mb-1">Mentality: <span className="text-[#6ee7b7]">{MENTALITIES[t.mentality]}</span></div>
              <input
                type="range"
                min={0}
                max={4}
                value={t.mentality}
                onChange={(e) => update({ mentality: Number(e.target.value) })}
                className="w-full accent-[#34d399]"
              />
            </div>
            {(["pressing", "tempo", "width", "line"] as const).map((key) => (
              <div key={key}>
                <div className="label mb-1 flex justify-between">
                  <span className="capitalize">{key === "line" ? "Defensive line" : key}</span>
                  <span className="num text-[#a2b1ad]">{t[key]}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={t[key]}
                  onChange={(e) => update({ [key]: Number(e.target.value) } as never)}
                  className="w-full accent-[#34d399]"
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
              Auto pick best eleven
            </button>
          </div>
        </Panel>

        <Panel title="Substitutes">
          <div className="divide-y divide-[#16201e]">
            {t.bench.map((id, idx) => {
              const p = career.players[id];
              return (
                <button
                  key={id}
                  onClick={() => setPicking({ index: idx, bench: true })}
                  className="row-hover flex w-full items-center justify-between px-4 py-2 text-left"
                >
                  <span className="text-[12px] text-[#dbe6e3]">{p?.name ?? "—"}</span>
                  <span className="num text-[11px]" style={{ color: caColor(p?.ca ?? 50) }}>{p?.ca ?? 0}</span>
                </button>
              );
            })}
          </div>
        </Panel>
      </div>

      {picking && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setPicking(null)}>
          <div className="fade-up h-full w-[380px] border-l border-[#1e2a28] bg-[#0b1110] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="label">Choose player</div>
                <div className="text-[13px] font-semibold text-white">
                  {picking.bench ? "Substitute" : `${f.slots[picking.index]?.role} · ${f.slots[picking.index]?.line}`}
                </div>
              </div>
              <button className="text-[#7f918d] hover:text-white" onClick={() => setPicking(null)}>✕</button>
            </div>
            <div className="max-h-[calc(100vh-110px)] overflow-y-auto">
              {candidates.map((p) => (
                <button
                  key={p.id}
                  onClick={() => pick(p)}
                  className="row-hover flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left"
                >
                  <span className="num w-6 text-[11px] font-semibold text-[#8a9a96]">{p.pos}</span>
                  <span className="flex-1 truncate text-[12px] text-[#eaf2ef]">{p.name}</span>
                  <span className="num text-[10px] text-[#7f918d]">{Math.round(condition(p) * 100)}%</span>
                  <span className="num text-[12px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
