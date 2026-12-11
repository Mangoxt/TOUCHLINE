import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../game/store";
import { Crest } from "./components";
import Pitch2D, { type PitchAction } from "./Pitch2D";
import { Icon } from "./icons";
import { formationById } from "../game/formations";
import { fmtDate, shortName } from "../game/core";
import type { MatchEvent } from "../types";
import { card as cardSound, crowdRoar, fullTime, kick, netHit, post, setMuted, startCrowd, stopCrowd, unlockAudio, whistle } from "./matchAudio";

type Tab = "commentary" | "stats" | "lineups" | "events";

const REFEREES = ["M. Kaya", "A. Yıldırım", "S. Demir", "E. Şahin", "C. Aydın", "H. Çelik"];

const PITCH_TYPES = new Set<MatchEvent["type"]>(["kickoff", "half", "full", "goal", "shot", "miss", "save", "card", "sub", "injury", "info"]);

function toPitch(e: MatchEvent): PitchAction {
  let type: PitchAction["type"] = "info";
  if (e.type === "penalty") type = /kaçtı|kurtardı|auta|direğe/.test(e.text) ? "miss" : "goal";
  else if (e.type === "woodwork") type = "miss";
  else if (e.type === "corner" || e.type === "offside") type = "info";
  else if (PITCH_TYPES.has(e.type)) type = e.type as PitchAction["type"];
  return { type, side: e.side, min: e.min, red: e.red };
}

/** These minutes run at normal speed. Every other minute goes by fast. */
const KEY_TYPES = new Set<MatchEvent["type"]>(["goal", "penalty", "save", "miss", "woodwork", "card"]);

const PRIORITY: Record<MatchEvent["type"], number> = {
  goal: 100,
  penalty: 90,
  woodwork: 80,
  save: 70,
  miss: 65,
  corner: 40,
  card: 50,
  offside: 30,
  kickoff: 60,
  half: 60,
  full: 60,
  shot: 70,
  sub: 45,
  injury: 55,
  info: 10,
};

export default function MatchScreen() {
  const career = useGame((s) => s.career)!;
  const live = useGame((s) => s.live);
  const endMatch = useGame((s) => s.endMatch);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [tab, setTab] = useState<Tab>("commentary");
  const [started, setStarted] = useState(false);
  const [settled, setSettled] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [flashScore, setFlashScore] = useState<[number, number]>([0, 0]);
  const [popKey, setPopKey] = useState(0);
  const [mute, setMute] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Minutes with a big moment play at real speed. The rest race past. */
  const keyMinutes = useMemo(() => {
    const set = new Set<number>();
    if (!live) return set;
    for (const e of live.events) if (KEY_TYPES.has(e.type)) set.add(e.min);
    return set;
  }, [live]);

  useEffect(() => {
    if (!started || !playing || !live || minute >= 90) return;
    const next = minute + 1;
    if (next === 45) {
      setPlaying(false);
      setMinute(45);
      return;
    }
    // A big moment always gets the same calm length. Quiet minutes race by.
    const key = keyMinutes.has(next);
    const delay = key ? 1700 : Math.max(40, 105 / speed);
    const id = setTimeout(() => setMinute(next), delay);
    return () => clearTimeout(id);
  }, [started, playing, live, minute, speed, keyMinutes]);

  // Crowd noise runs for the whole match. Big minutes add their own sounds.
  useEffect(() => {
    if (!started) return;
    unlockAudio();
    startCrowd();
    return () => stopCrowd();
  }, [started]);

  useEffect(() => {
    if (!started || !live || mute) return;
    const here = live.events.filter((e) => e.min === minute);
    for (const e of here) {
      if (e.type === "kickoff") whistle("short");
      else if (e.type === "half") whistle("long");
      else if (e.type === "full") fullTime();
      else if (e.type === "goal" || e.type === "penalty") {
        kick(1.2);
        netHit();
        crowdRoar(1.3);
      } else if (e.type === "save" || e.type === "miss" || e.type === "shot") {
        kick(0.8);
        if (e.type === "save") crowdRoar(0.7);
      } else if (e.type === "woodwork") {
        kick(0.9);
        post();
        crowdRoar(0.6);
      } else if (e.type === "card") cardSound();
    }
  }, [minute, started, live, mute]);

  useEffect(() => {
    if (minute !== 45 || !started) return;
    const id = setTimeout(() => setPlaying(true), 2200);
    return () => clearTimeout(id);
  }, [minute, started]);

  useEffect(() => {
    if (minute < 90) {
      setSettled(false);
      return;
    }
    setPlaying(false);
    const id = setTimeout(() => setSettled(true), Math.max(700, 1900 / speed));
    return () => clearTimeout(id);
  }, [minute, speed]);

  const score = useMemo<[number, number]>(() => {
    if (!live) return [0, 0];
    let s: [number, number] = [0, 0];
    for (const e of live.events) {
      if (e.min <= minute) s = [e.score[0], e.score[1]];
    }
    return s;
  }, [live, minute]);

  const lastGoal = useMemo<MatchEvent | null>(() => {
    if (!live) return null;
    for (let i = live.events.length - 1; i >= 0; i--) {
      const e = live.events[i];
      if (e.min > minute) continue;
      if (e.min < minute) break;
      const prev = live.events[i - 1];
      const ps: [number, number] = prev ? [prev.score[0], prev.score[1]] : [0, 0];
      if (e.score[0] !== ps[0] || e.score[1] !== ps[1]) return e;
    }
    return null;
  }, [live, minute]);

  useEffect(() => {
    if (!lastGoal) return;
    setFlash(lastGoal.text);
    setFlashScore([lastGoal.score[0], lastGoal.score[1]]);
    setPopKey((k) => k + 1);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2200);
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [lastGoal]);

  const seedNum = useMemo(() => {
    if (!live) return 0;
    let h = 0;
    for (const c of live.fixtureId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h;
  }, [live]);

  if (!live) {
    return <div className="panel p-6 text-[13px] text-[#8b96a3]">Maç yüklenmedi. Devam düğmesine bas.</div>;
  }

  const home = career.clubs[live.home];
  const away = career.clubs[live.away];
  const visible = live.events.filter((e) => e.min <= minute);
  const userHome = live.home === career.clubId;
  const awayColor = similarColor(home.colors[0], away.colors[0]) ? away.colors[1] : away.colors[0];
  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];

  const thisMinute = live.events.filter((e) => e.min === minute);
  const action: PitchAction | null = thisMinute.length
    ? toPitch(thisMinute.reduce((a, b) => (PRIORITY[b.type] > PRIORITY[a.type] ? b : a)))
    : null;

  const recent = visible.filter(
    (e) =>
      e.min > Math.max(0, minute - 12) &&
      (e.type === "goal" || e.type === "penalty" || e.type === "save" || e.type === "miss" || e.type === "woodwork"),
  );
  const momentum = recent.length
    ? Math.round(((recent.filter((e) => e.side === 0).length + 1) / (recent.length + 2)) * 100)
    : 50;

  const phase =
    !started ? "Maç öncesi" : minute >= 90 ? "Maç sonu" : minute === 45 ? "İlk yarı" : minute >= 80 ? "Son dakikalar" : minute >= 46 && minute < 60 ? "İkinci yarı" : "Oynanıyor";
  const referee = REFEREES[seedNum % REFEREES.length];
  const goalsBy = new Map<string, number>();
  for (const s of live.scorers) goalsBy.set(s.playerId, (goalsBy.get(s.playerId) ?? 0) + 1);

  const motmPlayer = live.motm ? career.players[live.motm] : null;

  const topRated = [...Object.entries(live.ratings.home), ...Object.entries(live.ratings.away)]
    .map(([id, r]) => ({ p: career.players[id], r }))
    .filter((x) => x.p)
    .sort((a, b) => b.r - a.r)
    .slice(0, 4);

  return (
    <div className="space-y-3.5">
      <div className="panel relative overflow-hidden !rounded-[24px]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            background: `radial-gradient(820px 210px at 50% -60px, ${home.colors[0]}44, transparent 70%),
              radial-gradient(820px 210px at 50% -60px, ${awayColor}28, transparent 78%)`,
          }}
        />

        <div className="relative flex items-center gap-3 px-4 pb-3 pt-5 sm:gap-6 sm:px-7">
          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="min-w-0 text-right">
              <div className="truncate text-[15px] font-semibold tracking-tight text-white sm:text-[17px]">{home.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#7c8794]">
                Ev · {homeT.formation}
              </div>
            </div>
            <div className="relative shrink-0">
              <div className="absolute inset-0 -z-10 rounded-2xl blur-xl" style={{ background: `${home.colors[0]}66` }} />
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
              {minute >= 90 || minute === 45 || !started ? (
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
              <div className="absolute inset-0 -z-10 rounded-2xl blur-xl" style={{ background: `${awayColor}66` }} />
              <Crest club={away} size={52} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight text-white sm:text-[17px]">{away.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#7c8794]">
                Deplasman · {awayT.formation}
              </div>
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

        <div className="relative border-t border-white/[0.06] bg-[#050907] p-2 sm:p-3" style={{ aspectRatio: "1.42", maxHeight: "min(62vh, 580px)" }}>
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
              active={started && (playing || (minute >= 90 && !settled))}
            />
          </div>

          {!started && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-[#040807]/85 backdrop-blur-[3px] sm:inset-3">
              <div className="pop-in max-w-[440px] px-6 text-center">
                <div className="label">Maç öncesi · {live.addedTime > 0 ? "Hazır" : "Hazır"}</div>
                <div className="mt-2 flex items-center justify-center gap-5">
                  <div className="text-center">
                    <Crest club={home} size={44} />
                    <div className="mt-1.5 max-w-[120px] truncate text-[12px] font-semibold text-white">{home.name}</div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#7c8794]">{homeT.formation}</div>
                  </div>
                  <div className="display text-[16px] font-bold text-[#4a5460]">VS</div>
                  <div className="text-center">
                    <Crest club={away} size={44} />
                    <div className="mt-1.5 max-w-[120px] truncate text-[12px] font-semibold text-white">{away.name}</div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#7c8794]">{awayT.formation}</div>
                  </div>
                </div>
                <div className="mt-3 text-[11.5px] text-[#93a0ad]">
                  {home.stadium || home.name} · Hakem {referee}
                </div>
                <button
                  className="btn btn-primary mt-4"
                  onClick={() => {
                    setStarted(true);
                    setPlaying(true);
                  }}
                >
                  <Icon name="play" size={12} /> Maçı başlat
                </button>
              </div>
            </div>
          )}

          {flash && started && (
            <div className="pointer-events-none absolute inset-2 grid place-items-center overflow-hidden rounded-[18px] sm:inset-3">
              <div className="goal-flash absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(12,40,30,0.42),rgba(4,10,8,0.12))]" />
              <div className="goal-flash relative px-6 text-center">
                <div className="goal-word display text-[46px] font-extrabold tracking-tight text-[#b9ffe0] drop-shadow-[0_0_46px_rgba(61,220,151,0.8)] sm:text-[58px]">
                  GOL!
                </div>
                <div className="goal-score display num mt-0.5 text-[22px] font-bold tracking-tight text-white sm:text-[26px]">
                  {flashScore[0]} <span className="text-[#4f6b60]">–</span> {flashScore[1]}
                </div>
                <div className="mx-auto mt-2 max-w-[420px] text-[12.5px] leading-5 text-white/90">{flash}</div>
              </div>
            </div>
          )}

          {minute === 45 && started && (
            <div className="pointer-events-none absolute inset-x-2 top-2 grid place-items-center sm:inset-x-3 sm:top-3">
              <div className="pop-in flex items-center gap-3 rounded-full border border-white/10 bg-[#0b0f12]/92 px-5 py-2 shadow-2xl backdrop-blur">
                <span className="label">İlk yarı</span>
                <span className="display num text-lg font-bold text-white">
                  {score[0]} - {score[1]}
                </span>
                <span className="text-[10.5px] text-[#8b96a3]">İkinci yarı birazdan</span>
              </div>
            </div>
          )}

          {minute >= 90 && settled && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-black/65 backdrop-blur-[3px] sm:inset-3">
              <div className="pop-in max-w-[440px] rounded-[20px] border border-white/[0.08] bg-[#0b0f12]/95 px-8 py-6 text-center shadow-[0_40px_90px_-40px_rgba(0,0,0,1)]">
                <div className="label">Maç sonu · 90+{live.addedTime}</div>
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
                {motmPlayer && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#1c5544] bg-[#0f2b22] px-3 py-1.5">
                    <Icon name="starFilled" size={12} className="text-[#f5c451]" />
                    <span className="text-[10px] uppercase tracking-[0.12em] text-[#7c8794]">Maçın adamı</span>
                    <span className="text-[12px] font-semibold text-[#8ff3c6]">{motmPlayer.name}</span>
                    <span className="num text-[11px] font-bold text-white">{live.ratings.home[motmPlayer.id] ?? live.ratings.away[motmPlayer.id]}</span>
                  </div>
                )}
                <div>
                  <button className="btn btn-primary mt-4" onClick={endMatch}>
                    Devam <Icon name="arrowRight" size={13} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-3 py-2.5 sm:px-4">
          <button
            className="btn btn-ghost !rounded-[11px] !px-3"
            onClick={() => {
              if (!started) {
                setStarted(true);
                setPlaying(true);
              } else setPlaying((p) => !p);
            }}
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
          <button
            className="btn btn-ghost !rounded-[11px] !px-3"
            title={mute ? "Sesi aç" : "Sesi kapat"}
            onClick={() => {
              const next = !mute;
              setMute(next);
              setMuted(next);
              if (!next) unlockAudio();
            }}
          >
            <Icon name={mute ? "x" : "bell"} size={12} />
          </button>
          <span className="ml-1 hidden items-center gap-1.5 text-[10.5px] text-[#6b7683] sm:flex">
            <Icon name="user" size={11} />
            {live.attendance.toLocaleString("tr-TR")} seyirci
          </span>
          <span className="ml-auto hidden text-[10.5px] text-[#6b7683] md:block">
            {shortName(home.name)} vs {shortName(away.name)} · {fmtDate(career.date)}
          </span>
          <button
            className="btn btn-ghost ml-auto !px-3 !py-1 text-[11px] md:ml-0"
            onClick={() => {
              setStarted(true);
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
              {(
                [
                  ["commentary", "Anlatım"],
                  ["stats", "İstatistik"],
                  ["lineups", "Kadro"],
                  ["events", "Önemli anlar"],
                ] as [Tab, string][]
              ).map(([t, label]) => (
                <button key={t} data-active={tab === t} onClick={() => setTab(t)} className="seg-item">
                  {label}
                </button>
              ))}
            </div>
            <span className="ml-auto flex items-center gap-1.5 text-[10px] text-[#6b7683]">
              <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#3ddc97]" />
              CANLI
            </span>
          </div>

          {tab === "commentary" && (
            <div className="max-h-[320px] min-h-[220px] overflow-y-auto p-2">
              {visible.length === 0 && (
                <div className="px-3 py-8 text-center text-[11.5px] text-[#6b7683]">
                  Maçı başlatmak için yukarıdaki düğmeye bas.
                </div>
              )}
              {[...visible].reverse().map((e, i) => (
                <div
                  key={`${e.min}-${i}`}
                  className={`pop-in flex gap-2.5 rounded-[10px] px-2 py-1.5 text-[12px] ${
                    e.type === "goal" || e.type === "penalty" ? "bg-[#12332a]/60" : ""
                  }`}
                >
                  <span className="num w-7 shrink-0 pt-[1px] text-right text-[10.5px] text-[#5c6672]">{e.min}'</span>
                  <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: e.side === 0 ? home.colors[0] : awayColor }} />
                  <span className={`${eventTextClass(e)}`}>{e.text}</span>
                </div>
              ))}
            </div>
          )}

          {tab === "stats" && (
            <div className="space-y-3.5 p-4">
              {(
                [
                  ["Topla oynama", `${live.stats[0].possession}%`, `${live.stats[1].possession}%`, live.stats[0].possession, live.stats[1].possession],
                  ["Şut", live.stats[0].shots, live.stats[1].shots, live.stats[0].shots, live.stats[1].shots],
                  ["İsabetli şut", live.stats[0].onTarget, live.stats[1].onTarget, live.stats[0].onTarget, live.stats[1].onTarget],
                  ["Beklenen gol", live.stats[0].xg, live.stats[1].xg, live.stats[0].xg, live.stats[1].xg],
                  ["Korner", live.stats[0].corners, live.stats[1].corners, live.stats[0].corners, live.stats[1].corners],
                  ["Ofsayt", live.stats[0].offsides ?? 0, live.stats[1].offsides ?? 0, live.stats[0].offsides ?? 0, live.stats[1].offsides ?? 0],
                  ["Faul", live.stats[0].fouls, live.stats[1].fouls, live.stats[0].fouls, live.stats[1].fouls],
                  ["Kart", live.stats[0].cards, live.stats[1].cards, live.stats[0].cards, live.stats[1].cards],
                ] as [string, string | number, string | number, number, number][]
              ).map(([label, a, b, na, nb]) => {
                const total = Math.max(1, Number(na) + Number(nb));
                return (
                  <div key={label} className="flex items-center gap-3">
                    <span className="num w-9 text-right text-[11.5px] font-semibold text-[#e9eef4]">{a}</span>
                    <div className="flex flex-1 items-center gap-1.5">
                      <div className="flex flex-1 justify-end">
                        <div className="h-[6px] rounded-full transition-[width] duration-500" style={{ background: home.colors[0], width: `${(Number(na) / total) * 100}%` }} />
                      </div>
                      <div className="flex flex-1">
                        <div className="h-[6px] rounded-full transition-[width] duration-500" style={{ background: awayColor, width: `${(Number(nb) / total) * 100}%` }} />
                      </div>
                    </div>
                    <span className="num w-9 text-[11.5px] font-semibold text-[#e9eef4]">{b}</span>
                    <span className="w-24 text-right text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "lineups" && (
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {[
                { club: home, t: homeT, ratings: live.ratings.home, side: 0 as const },
                { club: away, t: awayT, ratings: live.ratings.away, side: 1 as const },
              ].map(({ club, t, ratings }) => (
                <div key={club.id}>
                  <div className="mb-2 flex items-center gap-2">
                    <Crest club={club} size={18} />
                    <span className="text-[12px] font-semibold text-white">{club.name}</span>
                    <span className="ml-auto text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{t.formation}</span>
                  </div>
                  {t.lineup.map((id) => {
                    const p = career.players[id];
                    if (!p) return null;
                    const g = goalsBy.get(id) ?? 0;
                    return (
                      <div key={id} className="flex items-center justify-between border-b border-white/[0.04] py-1 text-[11px]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[#dbe3ea]">{p.name}</span>
                          {g > 0 && <span className="num shrink-0 rounded bg-[#12332a] px-1 text-[9px] font-bold text-[#6ee7b7]">{g}⚽</span>}
                        </span>
                        <span className="ml-2 flex shrink-0 items-center gap-2">
                          <span className="num text-[10px] text-[#7c8794]">{p.pos}</span>
                          {ratings[id] !== undefined && <RatingChip value={ratings[id]} />}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {tab === "events" && (
            <div className="max-h-[320px] min-h-[220px] overflow-y-auto p-3">
              {visible.filter((e) => e.type === "goal" || e.type === "penalty" || e.type === "card").length === 0 && (
                <div className="px-3 py-8 text-center text-[11.5px] text-[#6b7683]">Henüz önemli an yok.</div>
              )}
              {[...visible]
                .filter((e) => e.type === "goal" || e.type === "penalty" || e.type === "card")
                .reverse()
                .map((e, i) => (
                  <div key={`k-${e.min}-${i}`} className="flex items-start gap-2.5 border-b border-white/[0.04] px-1 py-2">
                    <span className="num mt-0.5 w-8 shrink-0 text-right text-[10.5px] text-[#5c6672]">{e.min}'</span>
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${e.type === "card" ? "bg-[#f5c451]" : ""}`} style={e.type === "card" ? undefined : { background: e.side === 0 ? home.colors[0] : awayColor }} />
                    <span className={`text-[11.5px] leading-5 ${eventTextClass(e)}`}>{e.text}</span>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="space-y-3.5">
          <div className="panel p-4">
            <div className="label mb-2.5">Maç bilgisi</div>
            <div className="grid grid-cols-2 gap-2">
              <Info2 label="Stadyum" value={home.stadium || home.name} />
              <Info2 label="Hakem" value={referee} />
              <Info2 label="Seyirci" value={live.attendance.toLocaleString("tr-TR")} />
              <Info2 label="Tarih" value={fmtDate(career.date)} />
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-3">
                <Crest club={home} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-[#dbe3ea]">{home.name}</div>
                  <div className="text-[10px] text-[#6b7683]">
                    {homeT.formation} · zihniyet {homeT.mentality + 1}/5
                  </div>
                </div>
                <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[0].shots}</span>
              </div>
              <div className="flex items-center gap-3">
                <Crest club={away} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-[#dbe3ea]">{away.name}</div>
                  <div className="text-[10px] text-[#6b7683]">
                    {awayT.formation} · zihniyet {awayT.mentality + 1}/5
                  </div>
                </div>
                <span className="num text-[12px] font-semibold text-[#3ddc97]">{live.stats[1].shots}</span>
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="label">Öne çıkanlar</div>
              <span className="text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">Reyting</span>
            </div>
            <div className="space-y-1.5">
              {topRated.map(({ p, r }) => (
                <div key={p.id} className="flex items-center gap-2 text-[11.5px]">
                  <Crest club={career.clubs[p.clubId ?? live.home]} size={18} />
                  <span className="min-w-0 flex-1 truncate text-[#dbe3ea]">{p.name}</span>
                  <RatingChip value={r} />
                </div>
              ))}
            </div>
            <div className="mt-3 border-t border-white/[0.06] pt-2.5">
              <div className="mb-1.5 flex justify-between text-[10px] text-[#6b7683]">
                <span>Top kontrolü</span>
                <span className="num">
                  {live.stats[0].possession}% · {live.stats[1].possession}%
                </span>
              </div>
              <div className="flex h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full bg-gradient-to-r from-[#2bc98a] to-[#8ff3c6]" style={{ width: `${live.stats[0].possession}%` }} />
                <div className="h-full" style={{ width: `${live.stats[1].possession}%`, background: awayColor }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RatingChip({ value }: { value: number }) {
  const color = value >= 7.5 ? "#6ee7b7" : value >= 6.6 ? "#fcd34d" : value >= 6 ? "#f5b757" : "#fca5b5";
  return (
    <span
      className="num inline-flex items-center justify-center rounded-[6px] px-1.5 text-[10px] font-bold"
      style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 34%, transparent)` }}
    >
      {value.toFixed(1)}
    </span>
  );
}

function Info2({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile px-2.5 py-2">
      <div className="truncate text-[9px] font-semibold uppercase tracking-[0.1em] text-[#6b7686]">{label}</div>
      <div className="mt-0.5 truncate text-[11.5px] font-semibold text-[#f2f5f8]">{value}</div>
    </div>
  );
}

function eventTextClass(e: MatchEvent) {
  if (e.type === "goal") return "font-semibold text-[#8ff3c6]";
  if (e.type === "penalty") return "font-semibold text-[#fcd34d]";
  if (e.type === "card") return "text-[#fcd34d]";
  if (e.type === "woodwork") return "font-medium text-[#fca5b5]";
  return "text-[#cfd8e1]";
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
