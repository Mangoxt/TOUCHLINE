import { useState } from "react";
import type { Career, GPlayer } from "../types";
import { A, ATTR_LABELS } from "../game/formations";
import { caColor, money, moraleLabel } from "../game/core";
import { askingPrice, wageDemand } from "../game/season";
import { useGame } from "../game/store";
import { Crest, Modal, Pill } from "./components";

export default function PlayerModal({ career, player, onClose }: { career: Career; player: GPlayer; onClose: () => void }) {
  const bid = useGame((s) => s.bid);
  const club = player.clubId ? career.clubs[player.clubId] : undefined;
  const mine = player.clubId === career.clubId;
  const [fee, setFee] = useState(Math.round(askingPrice(player) / 100_000) * 100_000);
  const [wage, setWage] = useState(wageDemand(player));
  const [years, setYears] = useState(3);
  const m = moraleLabel(player.morale);

  const groups = [
    { name: "Attacking", idx: [A.finishing, A.shooting, A.longShots, A.crossing] },
    { name: "Technical", idx: [A.shortPass, A.vision, A.control, A.dribbling, A.agility] },
    { name: "Defending", idx: [A.defending, A.tackling, A.strength] },
    { name: "Physical", idx: [A.pace, A.acceleration, A.stamina, A.composure, A.reactions] },
  ];
  if (player.line === "GK") {
    groups.splice(0, groups.length, { name: "Goalkeeping", idx: [A.gkReflex, A.gkHandle, A.gkDive, A.gkPos, A.gkKick] });
  }

  return (
    <Modal onClose={onClose} width={860}>
      <header className="flex items-start gap-4 border-b border-[#1e2a28] p-5">
        <div className="grid h-14 w-14 place-items-center rounded-xl border border-[#2a3a37] bg-[#101917] text-lg font-black" style={{ color: caColor(player.ca) }}>
          {player.ca}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-white">{player.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#9fb0ac]">
            <Pill tone="mint">{player.pos}</Pill>
            {player.alt.slice(0, 3).map((p) => (
              <span key={p} className="rounded bg-[#16211f] px-1.5 py-[1px]">{p}</span>
            ))}
            <span>{player.age} years</span>
            <span>·</span>
            <span>{player.nat}</span>
            <span>·</span>
            <span>{player.foot === "R" ? "Right foot" : "Left foot"}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[12px] text-[#a2b1ad]">
            <Crest club={club} size={18} />
            {club?.name ?? "Free agent"}
          </div>
        </div>
        <button className="text-[#7f918d] hover:text-white" onClick={onClose}>✕</button>
      </header>

      <div className="grid gap-5 p-5 md:grid-cols-[1fr_260px]">
        <div>
          <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {groups.flatMap((g) =>
              g.idx.map((i) => (
                <div key={`${g.name}-${i}`} className="flex items-center gap-2">
                  <span className="w-[92px] shrink-0 text-[11px] text-[#9fb0ac]">
                    {ATTR_LABELS.find(([idx]) => idx === i)?.[1] ?? g.name}
                  </span>
                  <span className="num w-5 text-right text-[11px]" style={{ color: caColor(player.a[i] ?? 60) }}>
                    {player.a[i] ?? 60}
                  </span>
                  <span className="h-[4px] flex-1 overflow-hidden rounded bg-[#1a2523]">
                    <span
                      className="block h-full"
                      style={{ width: `${player.a[i] ?? 60}%`, background: caColor(player.a[i] ?? 60) }}
                    />
                  </span>
                </div>
              )),
            )}
          </div>

          {player.traits.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {player.traits.map((t) => (
                <span key={t} className="rounded-md border border-[#243330] bg-[#111a18] px-2 py-1 text-[10px] text-[#a2b1ad]">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Info label="Value" value={money(player.value)} />
            <Info label="Wage / yr" value={money(player.wage)} />
            <Info label="Contract" value={player.contract >= career.season + 6 ? "Long" : `${player.contract}`} />
            <Info label="Potential" value={`${player.pa}`} />
            <Info label="Apps" value={`${player.stats.apps}`} />
            <Info label="Goals" value={`${player.stats.goals}`} />
            <Info label="Assists" value={`${player.stats.assists}`} />
            <Info
              label="Avg rating"
              value={player.stats.apps ? (player.stats.ratingSum / player.stats.apps / 100).toFixed(2) : "—"}
            />
          </div>
        </div>

        <aside className="space-y-3">
          <div className="rounded-xl border border-[#1e2a28] bg-[#0e1514] p-3">
            <div className="label mb-1">Condition</div>
            <Row label="Fitness" value={`${Math.round(player.fitness)}%`} />
            <Row label="Morale" value={m.label} color={m.color} />
            <Row label="Form" value={`${Math.round(player.form)}`} />
            {player.injury > 0 && <Row label="Injured" value={`${player.injury} w`} color="#fca5a5" />}
          </div>

          {!mine && player.clubId && (
            <div className="rounded-xl border border-[#1e2a28] bg-[#0e1514] p-3">
              <div className="label mb-2">Make an offer</div>
              <label className="label">Fee</label>
              <input
                type="number"
                step={100000}
                className="mb-2 w-full"
                value={fee}
                onChange={(e) => setFee(Number(e.target.value))}
              />
              <label className="label">Wage / year</label>
              <input
                type="number"
                step={10000}
                className="mb-2 w-full"
                value={wage}
                onChange={(e) => setWage(Number(e.target.value))}
              />
              <label className="label">Contract years</label>
              <input
                type="number"
                min={1}
                max={5}
                className="mb-3 w-full"
                value={years}
                onChange={(e) => setYears(Number(e.target.value) || 3)}
              />
              <div className="mb-2 text-[11px] text-[#7f918d]">
                Asking price about {money(askingPrice(player))}. Wage demand about {money(wageDemand(player))}.
              </div>
              <button className="btn btn-primary w-full" onClick={() => bid(player.id, fee, wage, years)}>
                Submit bid
              </button>
            </div>
          )}
          {mine && (
            <div className="rounded-xl border border-[#1e2a28] bg-[#0e1514] p-3 text-[12px] text-[#9fb0ac]">
              Your player. Use Tactics to put him in the eleven.
            </div>
          )}
        </aside>
      </div>
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="num text-[13px] text-[#eaf2ef]">{value}</div>
    </div>
  );
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex items-center justify-between py-0.5 text-[12px]">
      <span className="text-[#7f918d]">{label}</span>
      <span className="num font-medium" style={{ color: color ?? "#dbe6e3" }}>{value}</span>
    </div>
  );
}
