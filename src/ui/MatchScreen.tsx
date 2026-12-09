import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../game/store";
import { Crest } from "./components";
import Pitch2D, { type PitchAction } from "./Pitch2D";
import { Icon } from "./icons";
import { formationById } from "../game/formations";

export default function MatchScreen() {
  const career = useGame((s) => s.career)!;
  const live = useGame((s) => s.live);
  const endMatch = useGame((s) => s.endMatch);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);
  const [tab, setTab] = useState<"commentary" | "stats" | "lineups">("commentary");
  const [flash, setFlash] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [popKey, setPopKey] = useState(0);
  // Wait a moment after the last minute, so the final move can finish on the pitch.
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!playing || !live) return;
    const id = setInterval(() => {
      setMinute((m) => {
        if (m >= 90) return 90;
        const next = m + 1;
        if (next === 45) {
          setPlaying(false);
          return 45;
        }
        return next;
      });
    }, 300 / speed);
    return () => clearInterval(id);
  }, [playing, speed, live]);

  useEffect(() => {
    if (minute !== 45) return;
    const id = setTimeout(() => setPlaying(true), 2200);
    return () => clearTimeout(id);
  }, [minute]);

  useEffect(() => {
    if (minute < 90) {
      setSettled(false);
      return;
    }
    setPlaying(false);
    const id = setTimeout(() => setSettled(true), Math.max(700, 1900 / speed));
    return () => clearTimeout(id);
  }, [minute, speed]);

  const score = useMemo(() => {
    if (!live) return [0, 0];
    let h = 0;
    let a = 0;
    for (const e of live.events) {
      if (e.type !== "goal" || e.min > minute) continue;
      if (e.side === 0) h++;
      else a++;
    }
    return [h, a];
  }, [live, minute]);

  const lastGoal = useMemo(() => {
    if (!live) return null;
    const goals = live.events.filter((e) => e.type === "goal" && e.min === minute);
    return goals[goals.length - 1] ?? null;
  }, [live, minute]);

  useEffect(() => {
    if (!lastGoal) return;
    setFlash(lastGoal.text);
    setPopKey((k) => k + 1);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2100);
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [lastGoal]);

  if (!live) {
    return <div className="panel p-6 text-[13px] text-[#8b96a3]">Maç yüklenmedi. Devam düğmesine bas.</div>;
  }

  const home = career.clubs[live.home];
  const away = career.clubs[live.away];
  const visible = live.events.filter((e) => e.min <= minute);
  const userHome = live.home === career.clubId;
  const awayColor = similarColor(home.colors[0], away.colors[0]) ? away.colors[1] : away.colors[0];

  // The pitch plays the event that belongs to the current minute.
  const action = useMemo<PitchAction | null>(() => {
    const thisMinute = live.events.filter((e) => e.min === minute);
    const pick =
      thisMinute.find((e) => e.type === "goal") ??
      thisMinute.find((e) => e.type === "save" || e.type === "miss") ??
      thisMinute.find((e) => e.type === "kickoff" || e.type === "half" || e.type === "full") ??
      thisMinute.find((e) => e.type === "card") ??
      thisMinute.find((e) => e.type === "info");
    return pick ? { type: pick.type, side: pick.side, min: pick.min } : null;
  }, [live, minute]);

  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];

  const recent = visible.filter(
    (e) => e.min > Math.max(0, minute - 12) && (e.type === "goal" || e.type === "save" || e.type === "miss"),
  );
  const momentum = recent.length
    ? Math.round(((recent.filter((e) => e.side === 0).length + 1) / (recent.length + 2)) * 100)
    : 50;

  const phase = minute >= 90 ? "Maç sonu" : minute === 45 ? "İlk yarı" : minute >= 80 ? "Son dakikalar" : "Oynanıyor";

  return (
    <div className="space-y-3.5">
      <div className="panel relative overflow-hidden !rounded-[24px]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-40"
          style={{
            background: `radial-gradient(760px 190px at 50% -60px, ${home.colors[0]}40, transparent 70%),
              radial-gradient(760px 190px at 50% -60px, ${awayColor}26, transparent 78%)`,
          }}
        />

        <div className="relative flex items-center gap-3 px-4 pb-3 pt-5 sm:gap-6 sm:px-7">
          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="min-w-0 text-right">
              <div className="truncate text-[15px] font-semibold tracking-tight text-white sm:text-[17px]">{home.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#7c8794]">Ev · {homeT.formation}</div>
            </div>
            <div className="relative shrink-0">
              <div
                className="absolute inset-0 -z-10 rounded-2xl blur-xl"
                style={{ background: `${home.colors[0]}66` }}
              />
              <Crest club={home} size={52} />
            </div>
          </div>

          <div className="shrink-0 text-center">
            <div key={popKey} className="score-pop display num flex items-baseline justify-center gap-2 text-[38px] font-extrabold leading-none text-white sm:text-[44px]">
              <span>{score[0]}</span>
              <span className="text-[20px] font-medium text-[#39424c]">:</span>
              <span>{score[1]}</span>
            </div>
            <div className="num mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/35 px-3 py-1 text-[10.5px] font-semibold text-[#6ee7b7]">
              {minute >= 90 || minute === 45 ? (
                phase
              ) : (
                <>
                  <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#3ddc97]" />
                  {minute}' · {phase}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-1 items-center gap-3">
            <div className="relative shrink-0">
              <div
                className="absolute inset-0 -z-10 rounded-2xl blur-xl"
                style={{ background: `${awayColor}66` }}
              />
              <Crest club={away} size={52} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight text-white sm:text-[17px]">{away.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#7c8794]">Deplasman · {awayT.formation}</div>
            </div>
          </div>
        </div>

        <div className="relative px-4 pb-3 sm:px-7">
          <div className="relative h-[5px] w-full overflow-hidden rounded-full bg-white/[0.055]">
            <div
              className="h-full rounded-full transition-[width] duration-700"
              style={{
                width: `${momentum}%`,
                background: "linear-gradient(90deg, #2bc98a, #8ff3c6)",
                boxShadow: "0 0 12px rgba(61,220,151,0.45)",
              }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[9px] uppercase tracking-[0.14em] text-[#5c6672]">
            <span>Momentum</span>
            <span className="num">%{momentum}</span>
          </div>
        </div>

        <div
          className="relative border-t border-white/[0.06] bg-[#050907] p-2 sm:p-3"
          style={{ aspectRatio: "1.42", maxHeight: "min(62vh, 580px)" }}
        >
          <div className="h-full overflow-hidden rounded-[18px] ring-1 ring-white/[0.05]">
            <Pitch2D
              homeSlots={formationById(homeT.formation).slots}
              awaySlots={formationById(awayT.formation).slots}
              homeColor={home.colors[0]}
              awayColor={awayColor}
              homeAccent={home.colors[1]}
              awayAccent={away.colors[1]}
              action={action}
              minute={minute}
              speed={speed}
              highlight={null}
              active={playing || (minute >= 90 && !settled)}
            />
          </div>

          {flash && (
            <div className="pointer-events-none absolute inset-2 grid place-items-center overflow-hidden rounded-[18px] sm:inset-3">
              <div className="goal-flash absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(12,40,30,0.82),rgba(4,10,8,0.55))]" />
              <div className="goal-flash relative px-6 text-center">
                <div className="goal-word display text-[46px] font-extrabold tracking-tight text-[#b9ffe0] drop-shadow-[0_0_46px_rgba(61,220,151,0.8)] sm:text-[58px]">
                  GOL!
                </div>
                <div className="goal-score display num mt-0.5 text-[22px] font-bold tracking-tight text-white sm:text-[26px]">
                  {score[0]} <span className="text-[#4f6b60]">–</span> {score[1]}
                </div>
                <div className="mx-auto mt-2 max-w-[420px] text-[12.5px] leading-5 text-white/90">{flash}</div>
              </div>
            </div>
          )}

          {minute === 45 && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-black/55 backdrop-blur-[2px] sm:inset-3">
              <div className="pop-in rounded-[18px] border border-white/[0.08] bg-[#0b0f12]/90 px-7 py-4 text-center shadow-2xl">
                <div className="label">İlk yarı</div>
                <div className="display num mt-1 text-2xl font-bold text-white">
                  {score[0]} - {score[1]}
                </div>
                <div className="mt-1 text-[11px] text-[#8b96a3]">İkinci yarı birazdan başlıyor</div>
              </div>
            </div>
          )}

          {minute >= 90 && settled && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-black/65 backdrop-blur-[3px] sm:inset-3">
              <div className="pop-in rounded-[20px] border border-white/[0.08] bg-[#0b0f12]/95 px-9 py-6 text-center shadow-[0_40px_90px_-40px_rgba(0,0,0,1)]">
                <div className="label">Maç sonu</div>
                <div className="display num mt-1 text-3xl font-bold text-white">
                  {score[0]} - {score[1]}
                </div>
                <div className="mt-1 text-[11.5px] text-[#8b96a3]">
                  {userHome
                    ? score[0] > score[1]
                      ? "Kazandın"
                      : score[0] === score[1]
                        ? "Berabere"
                        : "Kaybettin"
                    : score[1] > score[0]
                      ? "Kazandın"
                      : score[1] === score[0]
                        ? "Berabere"
                        : "Kaybettin"}
                </div>
                <button className="btn btn-primary mt-4" onClick={endMatch}>
                  Devam <Icon name="arrowRight" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-3 py-2.5 sm:px-4">
          <button
            className="btn btn-ghost !rounded-[11px] !px-3"
            onClick={() => setPlaying((p) => !p)}
            disabled={minute >= 90}
            title={playing ? "Duraklat" : "Devam"}
          >
            <Icon name={playing ? "pause" : "play"} size={12} />
          </button>
          <div className="seg">
            {[1, 2, 4].map((s) => (
              <button key={s} data-active={speed === s} onClick={() => setSpeed(s)} className="seg-item num">
                {s}×
              </button>
            ))}
          </div>
          <span className="ml-1 hidden text-[10.5px] text-[#6b7683] sm:block">
            Seyirci {(Math.round((home.reputation * home.reputation) / 12) * 100).toLocaleString("tr-TR")}
          </span>
          <button
            className="btn btn-ghost ml-auto !px-3 !py-1 text-[11px]"
            onClick={() => {
              setMinute(90);
              setPlaying(false);
            }}
          >
            Sonuca geç <Icon name="skip" size={10} />
          </button>
        </div>
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.35fr_1fr]">
        <div className="panel flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5">
            <div className="seg">
              {(["commentary", "stats", "lineups"] as const).map((t) => (
                <button key={t} data-active={tab === t} onClick={() => setTab(t)} className="seg-item">
                  {t === "commentary" ? "Anlatım" : t === "stats" ? "İstatistik" : "Kadrolar"}
                </button>
              ))}
            </div>
            <span className="ml-auto flex items-center gap-1.5 text-[10px] text-[#6b7683]">
              <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#3ddc97]" />
              CANLI
            </span>
          </div>

          {tab === "commentary" && (
            <div className="max-h-[300px] min-h-[190px] overflow-y-auto p-2">
              {visible.length === 0 && (
                <div className="px-3 py-8 text-center text-[11.5px] text-[#6b7683]">Maç birazdan başlıyor…</div>
              )}
              {[...visible].reverse().map((e, i) => (
                <div
                  key={`${e.min}-${i}`}
                  className={`pop-in flex gap-2.5 rounded-[10px] px-2 py-1.5 text-[12px] ${
                    e.type === "goal" ? "bg-[#12332a]/60" : ""
                  }`}
                >
                  <span className="num w-7 shrink-0 pt-[1px] text-right text-[10.5px] text-[#5c6672]">{e.min}'</span>
                  <span
                    className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: e.side === 0 ? home.colors[0] : awayColor }}
                  />
                  <span className={e.type === "goal" ? "font-semibold text-[#8ff3c6]" : "text-[#cfd8e1]"}>{e.text}</span>
                </div>
              ))}
            </div>
          )}

          {tab === "stats" && (
            <div className="space-y-3.5 p-4">
              {[
                ["Topla oynama", `${live.stats[0].possession}%`, `${live.stats[1].possession}%`, live.stats[0].possession, live.stats[1].possession],
                ["Şut", live.stats[0].shots, live.stats[1].shots, live.stats[0].shots, live.stats[1].shots],
                ["İsabetli şut", live.stats[0].onTarget, live.stats[1].onTarget, live.stats[0].onTarget, live.stats[1].onTarget],
                ["Beklenen gol", live.stats[0].xg, live.stats[1].xg, live.stats[0].xg, live.stats[1].xg],
                ["Faul", live.stats[0].fouls, live.stats[1].fouls, live.stats[0].fouls, live.stats[1].fouls],
                ["Kart", live.stats[0].cards, live.stats[1].cards, live.stats[0].cards, live.stats[1].cards],
              ].map(([label, a, b, na, nb]) => {
                const total = Math.max(1, Number(na) + Number(nb));
                return (
                  <div key={label as string} className="flex items-center gap-3">
                    <span className="num w-9 text-right text-[11.5px] font-semibold text-[#e9eef4]">{a as string}</span>
                    <div className="flex flex-1 items-center gap-1.5">
                      <div className="flex flex-1 justify-end">
                        <div
                          className="h-[6px] rounded-full transition-[width] duration-500"
                          style={{ background: home.colors[0], width: `${(Number(na) / total) * 100}%` }}
                        />
                      </div>
                      <div className="flex flex-1">
                        <div
                          className="h-[6px] rounded-full transition-[width] duration-500"
                          style={{ background: awayColor, width: `${(Number(nb) / total) * 100}%` }}
                        />
                      </div>
                    </div>
                    <span className="num w-9 text-[11.5px] font-semibold text-[#e9eef4]">{b as string}</span>
                    <span className="w-24 text-right text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{label as string}</span>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "lineups" && (
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {[
                { club: home, t: homeT },
                { club: away, t: awayT },
              ].map(({ club, t }) => (
                <div key={club.id}>
                  <div className="mb-2 flex items-center gap-2">
                    <Crest club={club} size={18} />
                    <span className="text-[12px] font-semibold text-white">{club.name}</span>
                    <span className="ml-auto text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{t.formation}</span>
                  </div>
                  {t.lineup.map((id) => {
                    const p = career.players[id];
                    if (!p) return null;
                    return (
                      <div key={id} className="flex items-center justify-between border-b border-white/[0.04] py-1 text-[11px]">
                        <span className="truncate text-[#dbe3ea]">{p.name}</span>
                        <span className="num ml-2 text-[#7c8794]">{p.pos}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3.5">
          <div className="panel p-4">
            <div className="label mb-2.5">Takım düzeni</div>
            <div className="flex items-center gap-3">
              <Crest club={home} size={28} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] text-[#dbe3ea]">{home.name}</div>
                <div className="text-[10px] text-[#6b7683]">
                  {homeT.formation} · zihniyet {homeT.mentality + 1}/5
                </div>
              </div>
              <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[0].shots}</span>
            </div>
            <div className="mt-2.5 flex items-center gap-3">
              <Crest club={away} size={28} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] text-[#dbe3ea]">{away.name}</div>
                <div className="text-[10px] text-[#6b7683]">
                  {awayT.formation} · zihniyet {awayT.mentality + 1}/5
                </div>
              </div>
              <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[1].shots}</span>
            </div>
          </div>

          <div className="panel p-4">
            <div className="label mb-2.5">Maç istatistikleri</div>
            <div className="space-y-2">
              <StatRow label="Topla oynama" h={live.stats[0].possession} a={live.stats[1].possession} suffix="%" />
              <StatRow label="Beklenen gol" h={live.stats[0].xg} a={live.stats[1].xg} />
              <StatRow label="İsabetli şut" h={live.stats[0].onTarget} a={live.stats[1].onTarget} />
              <div className="pt-2">
                <div className="mb-1.5 flex justify-between text-[10px] text-[#6b7683]">
                  <span>Top kontrolü</span>
                  <span className="num">{live.stats[0].possession}%</span>
                </div>
                <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2bc98a] to-[#8ff3c6] transition-[width] duration-500"
                    style={{ width: `${live.stats[0].possession}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatRow({ label, h, a, suffix = "" }: { label: string; h: number; a: number; suffix?: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="num w-8 text-right font-semibold text-[#e9eef4]">
        {h}
        {suffix}
      </span>
      <span className="flex-1 text-center text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{label}</span>
      <span className="num w-8 font-semibold text-[#e9eef4]">
        {a}
        {suffix}
      </span>
    </div>
  );
}

function similarColor(a: string, b: string) {
  const parse = (h: string) => {
    const n = parseInt(h.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2) < 120;
}
