import { useEffect, useState } from "react";
import { useGame } from "../game/store";
import { Bar, Crest, Pill, Ring } from "./components";
import { Icon } from "./icons";
import Radar from "./Radar";
import { A, ATTR_LABELS } from "../game/formations";
import { caColor, money, moraleLabel } from "../game/core";
import { availability, realPrice } from "../game/market";
import { wageDemand } from "../game/season";

export default function PlayerPage() {
  const career = useGame((s) => s.career)!;
  const playerId = useGame((s) => s.playerId);
  const close = useGame((s) => s.closePlayer);
  const bid = useGame((s) => s.bid);
  const toggleShortlist = useGame((s) => s.toggleShortlist);
  const renew = useGame((s) => s.renew);

  const player = playerId ? career.players[playerId] : null;
  const [fee, setFee] = useState(0);
  const [wage, setWage] = useState(0);
  const [years, setYears] = useState(3);

  useEffect(() => {
    if (!player) return;
    setFee(player.clubId ? realPrice(career, player) : 0);
    setWage(wageDemand(player));
    setYears(3);
  }, [playerId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  if (!player) return null;
  const club = player.clubId ? career.clubs[player.clubId] : undefined;
  const mine = player.clubId === career.clubId;
  const freeAgent = !player.clubId;
  const av = availability(career, player);
  const ask = player.clubId ? realPrice(career, player) : 0;
  const starred = (career.shortlist ?? []).includes(player.id);
  const mor = moraleLabel(player.morale);
  const avg = player.stats.apps ? (player.stats.ratingSum / player.stats.apps / 100).toFixed(2) : "—";

  const groups =
    player.line === "GK"
      ? [
          { name: "Kalecilik", idx: [A.gkReflex, A.gkHandle, A.gkDive, A.gkPos, A.gkKick] },
          { name: "Fiziksel", idx: [A.pace, A.acceleration, A.stamina, A.composure, A.reactions] },
        ]
      : [
          { name: "Hücum", idx: [A.finishing, A.shooting, A.longShots, A.crossing] },
          { name: "Teknik", idx: [A.shortPass, A.vision, A.control, A.dribbling, A.agility] },
          { name: "Savunma", idx: [A.defending, A.tackling, A.strength] },
          { name: "Fiziksel", idx: [A.pace, A.acceleration, A.stamina, A.composure, A.reactions] },
        ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#050608]/85 backdrop-blur-md" onClick={close}>
      <div
        className="fade-up mx-auto my-4 w-full max-w-5xl overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#0b0e11] shadow-[0_40px_120px_-40px_rgba(0,0,0,1)] sm:my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="relative overflow-hidden border-b border-white/[0.06] p-5">
          <div
            className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{ background: "rgba(255,255,255,0.16)" }}
          />
          <div className="relative flex flex-wrap items-start gap-4">
            <div
              className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border text-2xl font-black"
              style={{ borderColor: `${caColor(player.ca)}55`, color: caColor(player.ca), background: `${caColor(player.ca)}12` }}
            >
              {player.ca}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="display text-[24px] font-bold leading-tight text-white">{player.name}</h1>
                {starred && <Icon name="starFilled" size={14} className="text-[#c8c8c8]" />}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[#a0a0a0]">
                <Pill tone="mint">{player.pos}</Pill>
                {player.alt.slice(0, 3).map((p) => (
                  <span key={p} className="rounded-md bg-white/[0.05] px-1.5 py-[1px]">{p}</span>
                ))}
                <span className="text-[#6e6e6e]">|</span>
                <span>{player.age} yaş</span>
                <span>·</span>
                <span>{player.nat}</span>
                <span>·</span>
                <span>{player.foot === "R" ? "Sağ ayak" : "Sol ayak"}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-[12.5px]">
                <Crest club={club} size={20} />
                <span className="text-[#e6e6e6]">{club?.name ?? "Serbest oyuncu"}</span>
                {player.injury > 0 && <Pill tone="bad">Sakat {player.injury} hafta</Pill>}
                {player.ban > 0 && <Pill tone="warn">Ceza {player.ban} maç</Pill>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleShortlist(player.id)}
                className={`btn ${starred ? "btn-primary" : "btn-ghost"} !px-2.5`}
                title="Kısa liste"
              >
                <Icon name={starred ? "starFilled" : "star"} size={13} />
              </button>
              <button onClick={close} className="btn btn-quiet">
                <Icon name="x" size={16} />
              </button>
            </div>
          </div>
        </header>

        <div className="grid gap-5 p-5 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              <div className="panel-flat flex items-center justify-center p-4">
                <Radar player={player} size={230} />
              </div>
              <div className="panel-flat p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="label">Durum</span>
                  <span className="num text-[10.5px] text-[#9a9a9a]">POT {player.pa}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <Meter label="Kondisyon" value={player.fitness} />
                  <Meter label="Moral" value={player.morale} color={mor.color} hint={mor.label} />
                  <Meter label="Form" value={player.form} />
                  <Meter
                    label="Sözleşme"
                    value={freeAgent ? 0 : Math.min(100, Math.max(0, (player.contract - career.season) * 25))}
                    hint={freeAgent ? "Yok" : `${player.contract}`}
                  />
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 border-t border-white/[0.06] pt-3">
                  <Small label="Maç" value={`${player.stats.apps}`} />
                  <Small label="Gol" value={`${player.stats.goals}`} />
                  <Small label="Asist" value={`${player.stats.assists}`} />
                  <Small label="Reyting" value={avg} />
                </div>
              </div>
            </div>

            <div className="panel-flat p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="label">Nitelikler</span>
                <span className="text-[10px] text-[#7e7e7e]">Oyuncu verileri</span>
              </div>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {groups.map((g) => (
                  <div key={g.name}>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#7e7e7e]">{g.name}</div>
                    {g.idx.map((i) => (
                      <div key={`${g.name}-${i}`} className="flex items-center gap-2 py-[2px]">
                        <span className="w-[74px] shrink-0 truncate text-[11px] text-[#a6a6a6]">
                          {ATTR_LABELS.find(([idx]) => idx === i)?.[1] ?? g.name}
                        </span>
                        <span className="num w-5 text-right text-[11px] font-medium" style={{ color: caColor(player.a[i] ?? 60) }}>
                          {player.a[i] ?? 60}
                        </span>
                        <Bar value={player.a[i] ?? 60} color={caColor(player.a[i] ?? 60)} height={4} />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {player.traits.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {player.traits.map((t) => (
                  <span key={t} className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10.5px] text-[#ababab]">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-3">
            <div className="panel-flat p-3">
              <div className="label mb-2">Değer</div>
              <div className="flex items-end justify-between">
                <div>
                  <div className="num text-[20px] font-bold text-white">{freeAgent ? "Bedelsiz" : money(player.value)}</div>
                  <div className="text-[10.5px] text-[#9a9a9a]">yıllık {money(player.wage)}</div>
                </div>
                <Ring value={Math.min(100, (player.ca / 99) * 100)} size={46} label="GÜÇ" />
              </div>
            </div>

            {freeAgent ? (
              <div className="panel-flat p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="label">Serbest transfer</span>
                  <Pill tone="good">Boşta</Pill>
                </div>
                <Field label="Yıllık ücret" value={wage} onChange={setWage} step={10000} />
                <Field label="Sözleşme yılı" value={years} onChange={(v) => setYears(Math.max(1, Math.min(5, v)))} step={1} />
                <div className="mb-2 space-y-0.5 text-[10.5px] text-[#8a8a8a]">
                  <div>Bonservis ödenmez</div>
                  <div>Ücret talebi yaklaşık {money(wageDemand(player))}</div>
                </div>
                <button className="btn btn-primary w-full" onClick={() => bid(player.id, 0, wage, years)}>
                  Sözleşme imzala
                </button>
              </div>
            ) : !mine ? (
              <div className="panel-flat p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="label">Teklif yap</span>
                  <Pill tone={av.open ? "good" : "bad"}>{av.label}</Pill>
                </div>
                <Field label="Bonservis" value={fee} onChange={setFee} step={100000} />
                <Field label="Yıllık ücret" value={wage} onChange={setWage} step={10000} />
                <Field label="Sözleşme yılı" value={years} onChange={(v) => setYears(Math.max(1, Math.min(5, v)))} step={1} />
                <div className="mb-2 space-y-0.5 text-[10.5px] text-[#8a8a8a]">
                  <div>İstenen bedel yaklaşık {money(ask)}</div>
                  <div>Ücret talebi yaklaşık {money(wageDemand(player))}</div>
                </div>
                <button className="btn btn-primary w-full" disabled={!career.windowOpen} onClick={() => bid(player.id, fee, wage, years)}>
                  {career.windowOpen ? "Teklifi gönder" : "Transfer penceresi kapalı"}
                </button>
              </div>
            ) : (
              <div className="panel-flat p-3">
                <div className="label mb-2">Sözleşme yenile</div>
                <Field label="Yeni yıllık ücret" value={wage} onChange={setWage} step={10000} />
                <Field label="Yıl" value={years} onChange={(v) => setYears(Math.max(1, Math.min(5, v)))} step={1} />
                <div className="mb-2 text-[10.5px] text-[#8a8a8a]">
                  Mevcut ücret {money(player.wage)} · sözleşme sonu {player.contract}
                </div>
                <button className="btn btn-primary w-full" onClick={() => renew(player.id, wage, years)}>
                  Sözleşme teklif et
                </button>
                <div className="mt-2 text-[10.5px] leading-4 text-[#9a9a9a]">
                  Oyuncu kadronda. İlk 11 için Taktik ekranını kullan.
                </div>
              </div>
            )}

            <div className="panel-flat p-3">
              <div className="label mb-2">Bilgiler</div>
              <Fact label="Potansiyel" value={`${player.pa}`} />
              <Fact label="Pozisyon" value={`${player.pos}${player.alt.length ? ` / ${player.alt.join(" / ")}` : ""}`} />
              <Fact label="Uyruk" value={player.nat} />
              <Fact label="Sözleşme sonu" value={freeAgent ? "Serbest" : `${player.contract}`} />
              <Fact label="Kısa listede" value={starred ? "Evet" : "Hayır"} />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Meter({ label, value, color, hint }: { label: string; value: number; color?: string; hint?: string }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[10.5px]">
        <span className="text-[#9a9a9a]">{label}</span>
        <span className="num" style={{ color: color ?? "#e6e6e6" }}>{hint ?? Math.round(value)}</span>
      </div>
      <Bar value={value} color={color} height={4} />
    </div>
  );
}

function Small({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9.5px] uppercase tracking-wider text-[#8a8a8a]">{label}</div>
      <div className="num text-[13px] font-semibold text-white">{value}</div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-[3px] text-[11.5px]">
      <span className="text-[#9a9a9a]">{label}</span>
      <span className="num truncate pl-2 text-[#e6e6e6]">{value}</span>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step: number;
}) {
  return (
    <div className="mb-2">
      <label className="label mb-1 block">{label}</label>
      <input type="number" value={value} step={step} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  );
}
