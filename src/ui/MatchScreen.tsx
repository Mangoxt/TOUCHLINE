import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../game/store";
import { Crest } from "./components";
import Pitch2D, { type PitchAction } from "./Pitch2D";
import { Icon } from "./icons";
import { formationById } from "../game/formations";
import { condition, fmtDate, shortName } from "../game/core";
import type { MatchEvent, MatchResult } from "../types";
import { createPortal } from "react-dom";
import IncidentPanel from "./IncidentPanel";
import { card as cardSound, crowdRoar, fullTime, kick, netHit, post, setMuted, startCrowd, stopCrowd, unlockAudio, whistle } from "./matchAudio";

type Tab = "commentary" | "stats" | "lineups" | "events";

const REFEREES = ["M. Kaya", "A. Yıldırım", "S. Demir", "E. Şahin", "C. Aydın", "H. Çelik"];

const PITCH_TYPES = new Set<MatchEvent["type"]>(["kickoff", "half", "full", "goal", "shot", "miss", "save", "card", "sub", "injury", "info"]);

/** The build-up path of this minute's move, if the engine made one. */
function chainFor(live: MatchResult, minute: number, side: 0 | 1): { x: number; y: number }[] | undefined {
  const play = (live.plays ?? []).find((p) => p.min === minute && p.side === side);
  if (!play) return undefined;
  return [...play.points, play.end];
}

function toPitch(e: MatchEvent, live?: MatchResult): PitchAction {
  let type: PitchAction["type"] = "info";
  if (e.type === "penalty") type = /kaçtı|kurtardı|auta|direğe/.test(e.text) ? "miss" : "goal";
  else if (e.type === "woodwork") type = "miss";
  else if (e.type === "corner" || e.type === "offside") type = "info";
  else if (PITCH_TYPES.has(e.type)) type = e.type as PitchAction["type"];
  const path = live ? chainFor(live, e.min, e.side) : undefined;
  return { type, side: e.side, min: e.min, red: e.red, path };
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
  const secondHalf = useGame((s) => s.secondHalf);
  const [halfPlan, setHalfPlan] = useState<{ outId?: string; inId?: string; shout: "push" | "calm" | "hold" }>({
    shout: "push",
  });
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [tab, setTab] = useState<Tab>("commentary");
  const [started, setStarted] = useState(false);
  const [settled, setSettled] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [flashScore, setFlashScore] = useState<[number, number]>([0, 0]);
  const [flashSide, setFlashSide] = useState<0 | 1>(0);
  const [popKey, setPopKey] = useState(0);
  const [mute, setMute] = useState(false);
  const [replayOn, setReplayOn] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Shots come from the match events, so the map always shows real shots. */
  const shots = useMemo(() => {
    if (!live) return [] as { x: number; y: number; side: 0 | 1 }[];
    const out: { x: number; y: number; side: 0 | 1 }[] = [];
    live.events.forEach((e, i) => {
      if (e.min > minute) return;
      if (!["goal", "save", "miss", "shot", "woodwork", "penalty"].includes(e.type)) return;
      if (e.type === "penalty" && /kaçtı|kurtardı|auta|direğe/.test(e.text)) return;
      const a = h01(`${e.min}:${i}:x`);
      const b = h01(`${i}:${e.min}:y`);
      out.push({ x: e.side === 0 ? 64 + a * 32 : 36 - a * 32, y: 18 + b * 64, side: e.side });
    });
    return out;
  }, [live, minute]);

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
    setReplayOn(false);
  }, [live?.fixtureId]);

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

  // Half time waits for the manager: the second half starts from the panel.
  useEffect(() => {
    if (minute !== 45 || !started) return;
    const id = setTimeout(() => setFlash(null), 2400);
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
    setFlashSide(lastGoal.side);
    setPopKey((k) => k + 1);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2200);
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
    // Depend on the text, not the object: the memo makes a new object each render.
  }, [lastGoal?.text]);

  // A new incident stops the clock until the manager answers.
  useEffect(() => {
    if (!started || !career) return;
    const open = (career.incidents ?? []).some((i) => i.where === "match" && (i.min ?? 0) <= minute);
    if (open) setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, started, career?.incidents?.length]);

  const seedNum = useMemo(() => {
    if (!live) return 0;
    let h = 0;
    for (const c of live.fixtureId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h;
  }, [live]);

  if (!live) {
    return <div className="panel p-6 text-[13px] text-[#a0a0a0]">Maç yüklenmedi. Devam düğmesine bas.</div>;
  }

  // Trouble on the pitch: the game waits for one answer from the manager.
  const openIncident = started
    ? (career.incidents ?? []).find((i) => i.where === "match" && (i.min ?? 0) <= minute)
    : undefined;

  const home = career.clubs[live.home];
  const away = career.clubs[live.away];
  const visible = live.events.filter((e) => e.min <= minute);
  const userHome = live.home === career.clubId;
  // Real club colours, lifted a little so a dark kit still reads on grass.
  const homeColor = readable(home.colors?.[0] ?? "#2f6fed");
  const awayColor = readable(away.colors?.[0] ?? "#d62828");
  const homeColor2 = readable(home.colors?.[1] ?? homeColor);
  const awayColor2 = readable(away.colors?.[1] ?? awayColor);
  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];

  const thisMinute = live.events.filter((e) => e.min === minute);
  const action: PitchAction | null = thisMinute.length
    ? toPitch(
        thisMinute.reduce((a, b) => (PRIORITY[b.type] > PRIORITY[a.type] ? b : a)),
        live,
      )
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

  // The engine gives the full-time stats. Show only the part already played,
  // so the numbers grow with the clock and match the screen.
  const k = Math.min(1, Math.max(0, minute) / 90);
  const shown = live.stats.map((s) =>
    minute >= 90
      ? s
      : {
          ...s,
          shots: Math.round(s.shots * k),
          onTarget: Math.round(s.onTarget * k),
          corners: Math.round(s.corners * k),
          fouls: Math.round(s.fouls * k),
          cards: Math.round(s.cards * k),
          offsides: Math.round((s.offsides ?? 0) * k),
          xg: Math.round(s.xg * k * 10) / 10,
        },
  );

  const topRated = [...Object.entries(live.ratings.home), ...Object.entries(live.ratings.away)]
    .map(([id, r]) => ({ p: career.players[id], r }))
    .filter((x) => x.p)
    .sort((a, b) => b.r - a.r)
    .slice(0, 4);

  return (
    <div className="space-y-3.5">
      {openIncident &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/85 p-4 pt-[8vh]">
            <div className="w-full max-w-[520px]">
              <div className="mb-2 flex items-center justify-between">
                <span className="label">Maç içi olay · {minute}'</span>
                <span className="text-[10px] text-[#e0c15a]">Kararını bekliyor, saat durdu</span>
              </div>
              <IncidentPanel only="match" />
            </div>
          </div>,
          document.body,
        )}
            <div className="panel relative overflow-hidden !rounded-[24px]">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-[3px]">
          <div className="flex-1" style={{ background: `linear-gradient(90deg, ${homeColor}, ${withAlpha(homeColor, 0)})` }} />
          <div className="flex-1" style={{ background: `linear-gradient(90deg, ${withAlpha(awayColor, 0)}, ${awayColor})` }} />
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            background: `radial-gradient(820px 210px at 20% -60px, ${withAlpha(homeColor, 0.22)}, transparent 70%), radial-gradient(820px 210px at 80% -60px, ${withAlpha(awayColor, 0.22)}, transparent 70%)`,
          }}
        />

        <div className="relative flex items-center gap-2 px-3 pb-3 pt-5 sm:gap-6 sm:px-7">
          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="min-w-0 text-right">
              <div className="truncate text-[12.5px] font-semibold tracking-tight text-white sm:text-[17px]">{home.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#9a9a9a]">
                Ev · {homeT.formation}
              </div>
            </div>
            <div className="relative shrink-0">
              <div className="absolute inset-0 -z-10 rounded-2xl blur-xl" style={{ background: withAlpha(homeColor, 0.4) }} />
              <Crest club={home} size={52} />
            </div>
          </div>

          <div className="shrink-0 text-center">
            <div key={popKey} className="score-pop display num flex items-baseline justify-center gap-2 text-[38px] font-extrabold leading-none text-white sm:text-[44px]">
              <span>{score[0]}</span>
              <span className="text-[20px] font-medium text-[#4a4a4a]">:</span>
              <span>{score[1]}</span>
            </div>
            <div className="num mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/35 px-3 py-1 text-[10.5px] font-semibold text-[#d0d0d0]">
              {minute >= 90 || minute === 45 || !started ? (
                phase
              ) : (
                <>
                  <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#e8e8e8]" />
                  {minute}' · {phase}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-1 items-center gap-3">
            <div className="relative shrink-0">
              <div className="absolute inset-0 -z-10 rounded-2xl blur-xl" style={{ background: withAlpha(awayColor, 0.4) }} />
              <Crest club={away} size={52} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold tracking-tight text-white sm:text-[17px]">{away.name}</div>
              <div className="mt-0.5 truncate text-[9.5px] uppercase tracking-[0.16em] text-[#9a9a9a]">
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
                background: `linear-gradient(90deg, ${withAlpha(homeColor, 0.75)}, ${homeColor})`,
                boxShadow: `0 0 12px ${withAlpha(homeColor, 0.45)}`,
              }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[9px] uppercase tracking-[0.14em] text-[#7e7e7e]">
            <span>Momentum</span>
            <span className="num">%{momentum}</span>
          </div>
        </div>

        <div
          className="relative flex justify-center border-t border-white/[0.06] p-2 sm:p-3 lg:h-[min(64vh,600px)]"
          style={{ background: "radial-gradient(120% 100% at 50% 0%, #0d1712, #04070600)" }}
        >
          <div
            className="w-full overflow-hidden rounded-[18px] ring-1 ring-black/50 lg:h-full lg:w-auto"
            style={{ aspectRatio: "105 / 68", maxHeight: "min(64vh, 600px)" }}
          >
            <Pitch2D
              homeSlots={formationById(homeT.formation).slots}
              awaySlots={formationById(awayT.formation).slots}
              homePlayers={pitchPlayers(homeT.lineup, career)}
              awayPlayers={pitchPlayers(awayT.lineup, career)}
              homeColor={homeColor}
              awayColor={awayColor}
              homeAccent={homeColor2}
              awayAccent={awayColor2}
              action={action}
              minute={minute}
              speed={speed}
              highlight={null}
              active={started && (playing || (minute >= 90 && !settled))}
              onReplay={setReplayOn}
            />
          </div>

          {replayOn && (
            <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-white/25 bg-black/70 px-2.5 py-1 backdrop-blur sm:left-5 sm:top-5">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-white" />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-white">Tekrar</span>
            </div>
          )}

          {started && visible.length > 0 && !flash && !replayOn && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 sm:inset-x-6">
              <div
                key={`${visible[visible.length - 1].min}-${visible[visible.length - 1].type}`}
                className="pop-in flex items-center gap-2 rounded-lg border border-white/15 bg-black/65 px-2.5 py-1.5 backdrop-blur-[3px]"
              >
                <span
                  className="num shrink-0 rounded px-1 text-[9.5px] font-bold text-white"
                  style={{ background: withAlpha(visible[visible.length - 1].side === 0 ? homeColor : awayColor, 0.8) }}
                >
                  {visible[visible.length - 1].min}'
                </span>
                <span className="truncate text-[11px] text-white/90">{visible[visible.length - 1].text}</span>
              </div>
            </div>
          )}

          {started && !playing && minute < 90 && minute !== 45 && !flash && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
              <div className="pop-in flex items-center gap-2 rounded-full border border-white/20 bg-black/70 px-4 py-2 backdrop-blur">
                <Icon name="pause" size={12} className="text-white" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/85">Duraklatıldı</span>
              </div>
            </div>
          )}

          {!started && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-[#060606]/85 backdrop-blur-[3px] sm:inset-3">
              <div className="pop-in max-w-[440px] px-6 text-center">
                <div className="label">Maç öncesi · {live.addedTime > 0 ? "Hazır" : "Hazır"}</div>
                <div className="mt-2 flex items-center justify-center gap-5">
                  <div className="text-center">
                    <Crest club={home} size={44} />
                    <div className="mt-1.5 max-w-[120px] truncate text-[12px] font-semibold text-white">{home.name}</div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#9a9a9a]">{homeT.formation}</div>
                  </div>
                  <div className="display text-[16px] font-bold text-[#6e6e6e]">VS</div>
                  <div className="text-center">
                    <Crest club={away} size={44} />
                    <div className="mt-1.5 max-w-[120px] truncate text-[12px] font-semibold text-white">{away.name}</div>
                    <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#9a9a9a]">{awayT.formation}</div>
                  </div>
                </div>
                <div className="mt-3 text-[11.5px] text-[#a6a6a6]">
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
              <div className="goal-flash absolute inset-0 bg-black/55" />
              <div className="goal-flash relative px-4 text-center">
                <div
                  className="mx-auto max-w-[520px] rounded-[22px] border px-8 py-5 backdrop-blur-[3px]"
                  style={{
                    borderColor: withAlpha(flashSide === 0 ? homeColor : awayColor, 0.8),
                    background: `linear-gradient(180deg, ${withAlpha(
                      flashSide === 0 ? homeColor : awayColor,
                      0.35,
                    )}, rgba(4,6,5,0.9))`,
                    boxShadow: `0 0 60px ${withAlpha(flashSide === 0 ? homeColor : awayColor, 0.45)}`,
                  }}
                >
                  <div className="text-[9px] font-semibold uppercase tracking-[0.3em] text-white/75">
                    {flashSide === 0 ? home.name : away.name} attı
                  </div>
                  <div
                    className="display mt-1 text-[56px] font-extrabold leading-none tracking-tight text-white sm:text-[70px]"
                    style={{ textShadow: "0 3px 20px rgba(0,0,0,0.9)" }}
                  >
                    GOL!
                  </div>
                  <div className="goal-score display num mt-1 text-[24px] font-bold tracking-tight text-white sm:text-[28px]">
                    {flashScore[0]} <span className="text-white/45">–</span> {flashScore[1]}
                  </div>
                  <div className="mx-auto mt-1.5 max-w-[400px] text-[12px] leading-5 text-white/90">{flash}</div>
                </div>
              </div>
            </div>
          )}

          {minute === 45 && started && !flash && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-black/70 p-3 backdrop-blur-[3px]">
              <div className="pop-in w-full max-w-[520px] rounded-[18px] border border-white/15 bg-[#0a0d0b]/95 p-4 shadow-[0_40px_90px_-40px_rgba(0,0,0,1)]">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="label">İlk yarı</div>
                    <div className="display num text-2xl font-bold text-white">
                      {score[0]} - {score[1]}
                    </div>
                  </div>
                                    <div className="text-right text-[10px] uppercase tracking-[0.14em] text-[#8a8a8a]">
                    Devre arası
                  </div>
                </div>

                <div className="mt-3">
                  <div className="label mb-1">Takıma ne söyleyeceksin?</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["push", "Yüklenin", "Daha çok hücum"],
                        ["calm", "Sakin kalın", "Dengeli"],
                        ["hold", "Skoru koruyun", "Daha defansif"],
                      ] as ["push" | "calm" | "hold", string, string][]
                    ).map(([k, title, sub]) => (
                      <button
                        key={k}
                        onClick={() => setHalfPlan((p) => ({ ...p, shout: k }))}
                        className={`rounded-[10px] border px-2 py-2 text-left transition ${
                          halfPlan.shout === k
                            ? "border-white/70 bg-white/[0.1] text-white"
                            : "border-white/10 text-[#b4b4b4] hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{title}</div>
                        <div className="text-[9px] text-[#8a8a8a]">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  <label className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                    Çıkan oyuncu
                    <select
                      className="mt-1 w-full"
                      value={halfPlan.outId ?? ""}
                      onChange={(e) => setHalfPlan((p) => ({ ...p, outId: e.target.value || undefined }))}
                    >
                      <option value="">Değişiklik yok</option>
                      {(userHome ? homeT : awayT).lineup.map((id) => (
                        <option key={id} value={id}>
                          {career.players[id]?.name ?? id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                    Giren oyuncu
                    <select
                      className="mt-1 w-full"
                      value={halfPlan.inId ?? ""}
                      onChange={(e) => setHalfPlan((p) => ({ ...p, inId: e.target.value || undefined }))}
                    >
                      <option value="">—</option>
                      {(userHome ? homeT : awayT).bench.map((id) => (
                        <option key={id} value={id}>
                          {career.players[id]?.name ?? id}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <button
                  className="btn btn-primary mt-3 w-full"
                  onClick={() => {
                    const dec = { ...halfPlan };
                    // Multiplayer watches its own match, so the break works as in single player.
                    secondHalf(dec);
                    setHalfPlan({ shout: "push" });
                    setPlaying(true);
                  }}
                >
                  İkinci yarıyı başlat <Icon name="arrowRight" size={12} />
                </button>
              </div>
            </div>
          )}

          {minute >= 90 && settled && (
            <div className="absolute inset-2 grid place-items-center rounded-[18px] bg-black/65 backdrop-blur-[3px] sm:inset-3">
              <div className="pop-in max-w-[440px] rounded-[20px] border border-white/[0.08] bg-[#0d0d0d]/95 px-8 py-6 text-center shadow-[0_40px_90px_-40px_rgba(0,0,0,1)]">
                <div className="label">Maç sonu · 90+{live.addedTime}</div>
                <div className="display num mt-1 text-3xl font-bold text-white">
                  {score[0]} - {score[1]}
                </div>
                <div className="mt-1 text-[11.5px] text-[#a0a0a0]">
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
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#181818] px-3 py-1.5">
                    <Icon name="starFilled" size={12} className="text-[#d6d6d6]" />
                    <span className="text-[10px] uppercase tracking-[0.12em] text-[#9a9a9a]">Maçın adamı</span>
                    <span className="text-[12px] font-semibold text-[#ededed]">{motmPlayer.name}</span>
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

        {/* ── timeline ── */}
        <div className="relative border-t border-white/[0.06] px-4 pb-1 pt-2 sm:px-7">
          <div className="relative h-8">
            <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/10" />
            <div
              className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full"
              style={{ width: `${Math.min(100, (minute / 90) * 100)}%`, background: homeColor }}
            />
            {visible
              .filter(
                (e) =>
                  e.type === "goal" ||
                  e.type === "card" ||
                  (e.type === "penalty" && !/kaçtı|kurtardı|auta|direğe/.test(e.text)),
              )
              .map((e, i) => {
                const left = `${Math.min(100, (e.min / 90) * 100)}%`;
                if (e.type === "card") {
                  return (
                    <span
                      key={`tm-${i}`}
                      title={`${e.min}' · ${e.text}`}
                      className="absolute top-1/2 h-2.5 w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-[1px]"
                      style={{ left, background: e.red ? "#e05252" : "#e8c445" }}
                    />
                  );
                }
                return (
                  <span
                    key={`tm-${i}`}
                    title={`${e.min}' · ${e.text}`}
                    className="absolute h-2 w-2 -translate-x-1/2 rounded-full"
                    style={{
                      left,
                      top: e.side === 0 ? "calc(50% - 9px)" : "calc(50% + 5px)",
                      background: e.side === 0 ? homeColor : awayColor,
                      boxShadow: "0 0 0 1.5px rgba(0,0,0,0.75)",
                    }}
                  />
                );
              })}
            <span
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black"
              style={{ left: `${Math.min(100, (minute / 90) * 100)}%` }}
            />
          </div>
          <div className="num flex justify-between text-[8.5px] uppercase tracking-[0.16em] text-white/30">
            <span>0'</span>
            <span>45'</span>
            <span>90'</span>
          </div>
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
          <span className="ml-1 hidden items-center gap-1.5 text-[10.5px] text-[#8a8a8a] sm:flex">
            <Icon name="user" size={11} />
            {live.attendance.toLocaleString("tr-TR")} seyirci
          </span>
          <span className="ml-auto hidden text-[10.5px] text-[#8a8a8a] md:block">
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
            <span className="ml-auto flex items-center gap-1.5 text-[10px] text-[#8a8a8a]">
              <span className="live-dot inline-block h-1.5 w-1.5 rounded-full" style={{ background: homeColor }} />
              CANLI
            </span>
          </div>

          {tab === "commentary" && (
            <div className="max-h-[320px] min-h-[220px] overflow-y-auto p-2">
              {visible.length === 0 && (
                <div className="px-3 py-8 text-center text-[11.5px] text-[#8a8a8a]">
                  Maçı başlatmak için yukarıdaki düğmeye bas.
                </div>
              )}
              {[...visible].reverse().map((e, i) => (
                <div
                  key={`${e.min}-${i}`}
                  className={`pop-in flex gap-2.5 rounded-[10px] px-2 py-1.5 text-[12px] ${
                    e.type === "goal" || e.type === "penalty" ? "bg-[#1c1c1c]/60" : ""
                  }`}
                >
                  <span className="num w-7 shrink-0 pt-[1px] text-right text-[10.5px] text-[#7e7e7e]">{e.min}'</span>
                  <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: e.side === 0 ? homeColor : awayColor }} />
                  <span className={`${eventTextClass(e)}`}>{e.text}</span>
                </div>
              ))}
            </div>
          )}

          {tab === "stats" && (
            <div className="space-y-3.5 p-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                  <span>Şut haritası</span>
                  <span className="num">{shots.length} izlenen şut</span>
                </div>
                <svg viewBox="0 0 105 68" className="mx-auto block w-full max-w-[430px] rounded-[10px] border border-white/[0.08] bg-[#0d1512]">
                  <line x1="52.5" y1="0" x2="52.5" y2="68" stroke="rgba(255,255,255,0.14)" />
                  <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.14)" />
                  <rect x="0" y="13.8" width="16.5" height="40.4" fill="none" stroke="rgba(255,255,255,0.14)" />
                  <rect x="88.5" y="13.8" width="16.5" height="40.4" fill="none" stroke="rgba(255,255,255,0.14)" />
                  <rect x="0.4" y="0.4" width="104.2" height="67.2" fill="none" stroke="rgba(255,255,255,0.22)" />
                  {shots.map((s, i) => (
                    <circle
                      key={i}
                      cx={Math.min(102, Math.max(3, (s.x / 100) * 105))}
                      cy={Math.min(65, Math.max(3, (s.y / 100) * 68))}
                      r={2.4}
                      fill={s.side === 0 ? homeColor : awayColor}
                      fillOpacity={0.8}
                      stroke="rgba(0,0,0,0.6)"
                      strokeWidth={0.6}
                    />
                  ))}
                </svg>
                <div className="mt-1 flex items-center gap-3 text-[9px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: homeColor }} />
                    {shortName(home.name)}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: awayColor }} />
                    {shortName(away.name)}
                  </span>
                </div>
              </div>
              {(
                [
                  ["Topla oynama", `${shown[0].possession}%`, `${shown[1].possession}%`, shown[0].possession, shown[1].possession],
                  ["Şut", shown[0].shots, shown[1].shots, shown[0].shots, shown[1].shots],
                  ["İsabetli şut", shown[0].onTarget, shown[1].onTarget, shown[0].onTarget, shown[1].onTarget],
                  ["Beklenen gol", shown[0].xg, shown[1].xg, shown[0].xg, shown[1].xg],
                  ["Korner", shown[0].corners, shown[1].corners, shown[0].corners, shown[1].corners],
                  ["Ofsayt", shown[0].offsides ?? 0, shown[1].offsides ?? 0, shown[0].offsides ?? 0, shown[1].offsides ?? 0],
                  ["Faul", shown[0].fouls, shown[1].fouls, shown[0].fouls, shown[1].fouls],
                  ["Kart", shown[0].cards, shown[1].cards, shown[0].cards, shown[1].cards],
                ] as [string, string | number, string | number, number, number][]
              ).map(([label, a, b, na, nb]) => {
                const total = Math.max(1, Number(na) + Number(nb));
                return (
                  <div key={label} className="flex items-center gap-3">
                    <span className="num w-9 text-right text-[11.5px] font-semibold text-[#f4f4f4]">{a}</span>
                    <div className="flex flex-1 items-center gap-1.5">
                      <div className="flex flex-1 justify-end">
                        <div className="h-[6px] rounded-full transition-[width] duration-500" style={{ background: homeColor, width: `${(Number(na) / total) * 100}%` }} />
                      </div>
                      <div className="flex flex-1">
                        <div className="h-[6px] rounded-full transition-[width] duration-500" style={{ background: awayColor, width: `${(Number(nb) / total) * 100}%` }} />
                      </div>
                    </div>
                    <span className="num w-9 text-[11.5px] font-semibold text-[#f4f4f4]">{b}</span>
                    <span className="w-24 text-right text-[9.5px] uppercase tracking-[0.1em] text-[#8a8a8a]">{label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "stats" && (
            <div className="border-t border-white/[0.06] p-4">
              <div className="mb-2 flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                <span>Oyuncu istatistikleri</span>
                <span>Reyting · Gol</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { club: home, lineup: homeT.lineup, ratings: live.ratings.home },
                  { club: away, lineup: awayT.lineup, ratings: live.ratings.away },
                ].map(({ club, lineup, ratings }) => (
                  <div key={club.id}>
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <Crest club={club} size={14} />
                      <span className="truncate text-[11px] font-semibold text-white">{club.name}</span>
                    </div>
                    {lineup.map((id) => {
                      const p = career.players[id];
                      if (!p) return null;
                      return (
                        <div key={id} className="flex items-center gap-2 border-b border-white/[0.04] py-1 text-[11px]">
                          <span className="num w-4 shrink-0 text-[9.5px] text-[#7e7e7e]">{p.pos}</span>
                          <span className="min-w-0 flex-1 truncate text-[#e0e0e0]">{p.name}</span>
                          <span className="num shrink-0 text-[10.5px] text-[#b8b8b8]">{goalsBy.get(id) ?? 0}</span>
                          {ratings[id] !== undefined && <RatingChip value={ratings[id]} />}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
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
                    <span className="ml-auto text-[9.5px] uppercase tracking-[0.1em] text-[#8a8a8a]">{t.formation}</span>
                  </div>
                  {t.lineup.map((id) => {
                    const p = career.players[id];
                    if (!p) return null;
                    const g = goalsBy.get(id) ?? 0;
                    return (
                      <div key={id} className="flex items-center justify-between border-b border-white/[0.04] py-1 text-[11px]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[#e6e6e6]">{p.name}</span>
                          {g > 0 && <span className="num shrink-0 rounded bg-[#1c1c1c] px-1 text-[9px] font-bold text-[#d0d0d0]">{g}⚽</span>}
                        </span>
                        <span className="ml-2 flex shrink-0 items-center gap-2">
                          <span
                            className="h-1 w-7 overflow-hidden rounded-full bg-white/10"
                            title={`Kondisyon %${Math.round(condition(p) * 100)}`}
                          >
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${Math.round(condition(p) * 100)}%`,
                                background:
                                  condition(p) > 0.85 ? "#e8e8e8" : condition(p) > 0.7 ? "#e0c15a" : "#d9603f",
                              }}
                            />
                          </span>
                          <span className="num text-[10px] text-[#9a9a9a]">{p.pos}</span>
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
                <div className="px-3 py-8 text-center text-[11.5px] text-[#8a8a8a]">Henüz önemli an yok.</div>
              )}
              {[...visible]
                .filter((e) => e.type === "goal" || e.type === "penalty" || e.type === "card")
                .reverse()
                .map((e, i) => (
                  <div key={`k-${e.min}-${i}`} className="flex items-start gap-2.5 border-b border-white/[0.04] px-1 py-2">
                    <span className="num mt-0.5 w-8 shrink-0 text-right text-[10.5px] text-[#7e7e7e]">{e.min}'</span>
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${e.type === "card" ? "bg-[#e8e8e8]" : ""}`} style={e.type === "card" ? undefined : { background: e.side === 0 ? homeColor : awayColor }} />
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
                  <div className="truncate text-[11.5px] text-[#e6e6e6]">{home.name}</div>
                  <div className="text-[10px] text-[#8a8a8a]">
                    {homeT.formation} · zihniyet {homeT.mentality + 1}/5
                  </div>
                </div>
                <span className="num text-[12px] font-semibold text-[#e8e8e8]">{shown[0].shots}</span>
              </div>
              <div className="flex items-center gap-3">
                <Crest club={away} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-[#e6e6e6]">{away.name}</div>
                  <div className="text-[10px] text-[#8a8a8a]">
                    {awayT.formation} · zihniyet {awayT.mentality + 1}/5
                  </div>
                </div>
                <span className="num text-[12px] font-semibold text-[#e8e8e8]">{shown[1].shots}</span>
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="label">Öne çıkanlar</div>
              <span className="text-[9.5px] uppercase tracking-[0.1em] text-[#8a8a8a]">Reyting</span>
            </div>
            <div className="space-y-1.5">
              {topRated.map(({ p, r }) => (
                <div key={p.id} className="flex items-center gap-2 text-[11.5px]">
                  <Crest club={career.clubs[p.clubId ?? live.home]} size={18} />
                  <span className="min-w-0 flex-1 truncate text-[#e6e6e6]">{p.name}</span>
                  <RatingChip value={r} />
                </div>
              ))}
            </div>
            <div className="mt-3 border-t border-white/[0.06] pt-2.5">
              <div className="mb-1.5 flex justify-between text-[10px] text-[#8a8a8a]">
                <span>Top kontrolü</span>
                <span className="num">
                  {live.stats[0].possession}% · {live.stats[1].possession}%
                </span>
              </div>
              <div className="flex h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full" style={{ width: `${live.stats[0].possession}%`, background: homeColor }} />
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
  const color = value >= 7.5 ? "#d0d0d0" : value >= 6.6 ? "#dcdcdc" : value >= 6 ? "#c8c8c8" : "#9c9c9c";
  return (
    <span
      className="num inline-flex items-center justify-center rounded-[6px] px-1.5 text-[10px] font-bold"
      style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 34%, transparent)` }}
    >
      {value.toFixed(1)}
    </span>
  );
}

/** Small stable number from a string, 0-1. The shot map uses it for spots. */
function h01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/** Shirt list for the pitch view: name, number, role. */
function pitchPlayers(lineup: string[], career: { players: Record<string, { name: string; pos: string }> }) {
  const used = new Set<number>();
  return lineup.map((id, i) => {
    const p = career.players[id];
    let num = i + 1;
    if (p?.pos === "GK") num = 1;
    while (used.has(num)) num++;
    used.add(num);
    return { name: p?.name ?? "", num: String(num), role: p?.pos ?? "", line: p?.pos === "GK" ? "GK" : "OUT" };
  });
}

/** Lift very dark club colours so they stay visible on a dark screen. */
function readable(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (l >= 0.3) return hex;
  const lift = (c: number) => Math.round(c + (255 - c) * (0.3 - l) * 1.9);
  return `#${[lift(r), lift(g), lift(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function withAlpha(hex: string, alpha: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function Info2({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile px-2.5 py-2">
      <div className="truncate text-[9px] font-semibold uppercase tracking-[0.1em] text-[#8a8a8a]">{label}</div>
      <div className="mt-0.5 truncate text-[11.5px] font-semibold text-[#f2f5f8]">{value}</div>
    </div>
  );
}

function eventTextClass(e: MatchEvent) {
  if (e.type === "goal") return "font-semibold text-[#ededed]";
  if (e.type === "penalty") return "font-semibold text-[#dcdcdc]";
  if (e.type === "card") return "text-[#dcdcdc]";
  if (e.type === "woodwork") return "font-medium text-[#9c9c9c]";
  return "text-[#cfd8e1]";
}

