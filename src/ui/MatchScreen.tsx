import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../game/store";
import { Crest, Bar } from "./components";
import Pitch2D from "./Pitch2D";
import { Icon } from "./icons";
import { formationById } from "../game/formations";
import type { MatchEvent } from "../types";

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
    if (minute >= 90) setPlaying(false);
  }, [minute]);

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
  const last = visible[visible.length - 1];
  const userHome = live.home === career.clubId;
  const awayColor = similarColor(home.colors[0], away.colors[0]) ? away.colors[1] : away.colors[0];

  const ball = ballPosition(minute, last);
  const highlight = last && (last.type === "goal" || last.type === "save" || last.type === "miss") ? { ...ball, color: last.side === 0 ? home.colors[0] : away.colors[0] } : null;

  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];

  // Momentum from the last 12 minutes of action.
  const recent = visible.filter((e) => e.min > Math.max(0, minute - 12) && (e.type === "goal" || e.type === "save" || e.type === "miss"));
  const momentum = recent.length
    ? Math.round(((recent.filter((e) => e.side === 0).length + 1) / (recent.length + 2)) * 100)
    : 50;

  return (
    <div className="space-y-3.5">
      <div className="panel relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-40" style={{ background: `radial-gradient(600px 100px at 50% 0%, ${home.colors[0]}55, transparent)` }} />
        <div className="relative flex items-center gap-3 p-4 sm:gap-5">
          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="min-w-0 text-right">
              <div className="truncate text-[14px] font-semibold text-white">{home.name}</div>
              <div className="text-[9.5px] uppercase tracking-wider text-[#7c8794]">Ev · {homeT.formation}</div>
            </div>
            <Crest club={home} size={44} />
          </div>

          <div className="shrink-0 text-center">
            <div className="display num text-[34px] font-extrabold leading-none text-white">
              {score[0]}
              <span className="mx-1 text-[20px] text-[#3a434d]">:</span>
              {score[1]}
            </div>
            <div className="num mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#6ee7b7]">
              {minute >= 90 ? "MAÇ SONU" : minute === 45 ? "İLK YARI" : <><span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#3ddc97]" /> {minute}'</>}
            </div>
          </div>

          <div className="flex flex-1 items-center gap-3">
            <Crest club={away} size={44} />
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold text-white">{away.name}</div>
              <div className="text-[9.5px] uppercase tracking-wider text-[#7c8794]">Deplasman · {awayT.formation}</div>
            </div>
          </div>
        </div>

        <div className="relative px-4 pb-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3ddc97] to-[#8ff3c6] transition-[width] duration-700"
              style={{ width: `${momentum}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[9px] uppercase tracking-wider text-[#5c6672]">
            <span>Momentum</span>
            <span>{momentum}%</span>
          </div>
        </div>

        <div className="relative border-t border-white/[0.06] bg-[#060807]" style={{ height: "min(54vh, 480px)" }}>
          <Pitch2D
            homeSlots={formationById(homeT.formation).slots}
            awaySlots={formationById(awayT.formation).slots}
            homeColor={home.colors[0]}
            awayColor={awayColor}
            ball={ball}
            highlight={highlight}
            active={playing}
          />

          {flash && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/45">
              <div className="goal-flash px-6 text-center">
                <div className="display text-[38px] font-extrabold tracking-tight text-[#6ee7b7] drop-shadow-[0_0_30px_rgba(61,220,151,0.5)]">GOL!</div>
                <div className="mt-1 max-w-[420px] text-[12.5px] text-white">{flash}</div>
              </div>
            </div>
          )}

          {minute === 45 && (
            <div className="absolute inset-0 grid place-items-center bg-black/55">
              <div className="panel px-6 py-4 text-center">
                <div className="label">İlk yarı</div>
                <div className="display num text-2xl font-bold text-white">{score[0]} - {score[1]}</div>
                <div className="mt-1 text-[11px] text-[#8b96a3]">İkinci yarı birazdan başlıyor</div>
              </div>
            </div>
          )}

          {minute >= 90 && (
            <div className="absolute inset-0 grid place-items-center bg-black/65 backdrop-blur-sm">
              <div className="panel px-8 py-5 text-center">
                <div className="label">Maç sonu</div>
                <div className="display num text-3xl font-bold text-white">{score[0]} - {score[1]}</div>
                <div className="mt-1 text-[11.5px] text-[#8b96a3]">
                  {userHome
                    ? score[0] > score[1] ? "Kazandın" : score[0] === score[1] ? "Berabere" : "Kaybettin"
                    : score[1] > score[0] ? "Kazandın" : score[1] === score[0] ? "Berabere" : "Kaybettin"}
                </div>
                <button className="btn btn-primary mt-3" onClick={endMatch}>
                  Devam <Icon name="arrowRight" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-white/[0.06] px-3 py-2">
          <button className="btn btn-ghost !px-2.5" onClick={() => setPlaying((p) => !p)} disabled={minute >= 90}>
            <Icon name={playing ? "pause" : "play"} size={12} />
          </button>
          <div className="flex gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`rounded-md px-2 py-1 text-[10.5px] font-semibold transition ${
                  speed === s ? "bg-[#3ddc97] text-[#04140d]" : "text-[#8b96a3] hover:text-white"
                }`}
              >
                {s}×
              </button>
            ))}
          </div>
          <span className="ml-2 hidden text-[10.5px] text-[#6b7683] sm:block">
            Seyirci {(Math.round((home.reputation * home.reputation) / 12) * 100).toLocaleString("tr-TR")}
          </span>
          <button className="btn btn-ghost ml-auto !px-2.5 !py-1 text-[11px]" onClick={() => { setMinute(90); setPlaying(false); }}>
            Sonuca geç
          </button>
        </div>
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.35fr_1fr]">
        <div className="panel flex flex-col">
          <div className="flex gap-1 border-b border-white/[0.06] px-3 py-2">
            {(["commentary", "stats", "lineups"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1 text-[11.5px] capitalize transition ${
                  tab === t ? "bg-white/[0.07] font-semibold text-white" : "text-[#7c8794] hover:text-white"
                }`}
              >
                {t === "commentary" ? "Anlatım" : t === "stats" ? "İstatistik" : "Kadrolar"}
              </button>
            ))}
          </div>

          {tab === "commentary" && (
            <div className="max-h-[300px] min-h-[180px] overflow-y-auto p-2">
              {visible.length === 0 && <div className="px-3 py-6 text-center text-[11.5px] text-[#6b7683]">Maç birazdan başlıyor…</div>}
              {[...visible].reverse().map((e, i) => (
                <div key={`${e.min}-${i}`} className={`flex gap-2.5 rounded-lg px-2 py-1.5 text-[12px] ${e.type === "goal" ? "bg-[#12332a]/50" : ""}`}>
                  <span className="num w-7 shrink-0 text-right text-[10.5px] text-[#5c6672]">{e.min}'</span>
                  <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: e.side === 0 ? home.colors[0] : away.colors[0] }} />
                  <span className={e.type === "goal" ? "font-semibold text-[#6ee7b7]" : "text-[#cfd8e1]"}>{e.text}</span>
                </div>
              ))}
            </div>
          )}

          {tab === "stats" && (
            <div className="space-y-3 p-4">
              {[
                ["Topla oynama", `${live.stats[0].possession}%`, `${live.stats[1].possession}%`, live.stats[0].possession, live.stats[1].possession],
                ["Şut", live.stats[0].shots, live.stats[1].shots, live.stats[0].shots, live.stats[1].shots],
                ["İsabetli şut", live.stats[0].onTarget, live.stats[1].onTarget, live.stats[0].onTarget, live.stats[1].onTarget],
                ["Beklenen gol", live.stats[0].xg, live.stats[1].xg, live.stats[0].xg, live.stats[1].xg],
                ["Faul", live.stats[0].fouls, live.stats[1].fouls, live.stats[0].fouls, live.stats[1].fouls],
                ["Kart", live.stats[0].cards, live.stats[1].cards, live.stats[0].cards, live.stats[1].cards],
              ].map(([label, a, b, na, nb]) => (
                <div key={label as string} className="flex items-center gap-3">
                  <span className="num w-9 text-right text-[11.5px] font-semibold text-[#e8edf2]">{a as string}</span>
                  <div className="flex flex-1 items-center gap-1">
                    <div className="flex flex-1 justify-end">
                      <div className="h-1.5 rounded-full" style={{ background: home.colors[0], width: `${(Number(na) / Math.max(1, Number(na) + Number(nb))) * 100}%` }} />
                    </div>
                    <div className="flex flex-1">
                      <div className="h-1.5 rounded-full" style={{ background: awayColor, width: `${(Number(nb) / Math.max(1, Number(na) + Number(nb))) * 100}%` }} />
                    </div>
                  </div>
                  <span className="num w-9 text-[11.5px] font-semibold text-[#e8edf2]">{b as string}</span>
                  <span className="w-24 text-right text-[9.5px] uppercase tracking-wider text-[#6b7683]">{label as string}</span>
                </div>
              ))}
            </div>
          )}

          {tab === "lineups" && (
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {[{ club: home, t: homeT }, { club: away, t: awayT }].map(({ club, t }) => (
                <div key={club.id}>
                  <div className="mb-2 flex items-center gap-2">
                    <Crest club={club} size={18} />
                    <span className="text-[12px] font-semibold text-white">{club.name}</span>
                    <span className="ml-auto text-[9.5px] uppercase tracking-wider text-[#6b7683]">{t.formation}</span>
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
            <div className="label mb-2">Takım düzeni</div>
            <div className="flex items-center gap-3">
              <Crest club={home} size={28} />
              <div className="flex-1">
                <div className="text-[11.5px] text-[#dbe3ea]">{home.name}</div>
                <div className="text-[10px] text-[#6b7683]">{homeT.formation} · zihniyet {homeT.mentality + 1}/5</div>
              </div>
              <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[0].shots}</span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <Crest club={away} size={28} />
              <div className="flex-1">
                <div className="text-[11.5px] text-[#dbe3ea]">{away.name}</div>
                <div className="text-[10px] text-[#6b7683]">{awayT.formation} · zihniyet {awayT.mentality + 1}/5</div>
              </div>
              <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[1].shots}</span>
            </div>
          </div>

          <div className="panel p-4">
            <div className="label mb-2">Maç istatistikleri</div>
            <div className="space-y-2">
              <StatRow label="Topla oynama" h={live.stats[0].possession} a={live.stats[1].possession} suffix="%" />
              <StatRow label="Beklenen gol" h={live.stats[0].xg} a={live.stats[1].xg} />
              <StatRow label="İsabetli şut" h={live.stats[0].onTarget} a={live.stats[1].onTarget} />
              <div className="pt-2">
                <div className="mb-1 flex justify-between text-[10px] text-[#6b7683]"><span>Top kontrolü</span><span className="num">{live.stats[0].possession}%</span></div>
                <Bar value={live.stats[0].possession} />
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
      <span className="num w-8 text-right font-semibold text-[#e8edf2]">{h}{suffix}</span>
      <span className="flex-1 text-center text-[9.5px] uppercase tracking-wider text-[#6b7683]">{label}</span>
      <span className="num w-8 font-semibold text-[#e8edf2]">{a}{suffix}</span>
    </div>
  );
}

function ballPosition(minute: number, e?: MatchEvent) {
  if (e) {
    if (e.type === "goal") return { x: e.side === 0 ? 96 : 4, y: 50 };
    if (e.type === "save" || e.type === "miss") return { x: e.side === 0 ? 86 : 14, y: 50 + (e.min % 3) * 8 - 8 };
    if (e.type === "kickoff" || e.type === "half") return { x: 50, y: 50 };
    return { x: e.side === 0 ? 62 : 38, y: 40 + (e.min % 5) * 5 };
  }
  return { x: 50 + Math.sin(minute / 5) * 14, y: 50 + Math.cos(minute / 4) * 16 };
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
