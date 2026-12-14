import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGame } from "../game/store";
import { condition, fmtDate, shortName } from "../game/core";
import { MENTALITIES } from "../game/formations";
import type { MatchEvent, MatchShot, MatchShout } from "../types";
import { Crest } from "./components";
import { Icon } from "./icons";
import IncidentPanel from "./IncidentPanel";
import Pitch2D, { type BroadcastCamera, type PitchCard, type PitchPlayer } from "./Pitch2D";
import { resolveMatchKits } from "./kitColors";
import {
  card as cardSound,
  crowdRoar,
  fullTime,
  kick,
  netHit,
  post,
  setCrowdExcitement,
  setCrowdPaused,
  setMuted,
  startCrowd,
  stopCrowd,
  unlockAudio,
  whistle,
} from "./matchAudio";

type SideTab = "feed" | "stats" | "squad";
type FeedFilter = "all" | "key";
type ViewMode = "highlights" | "full";

const REFEREES = ["M. Kaya", "A. Yıldırım", "S. Demir", "E. Şahin", "C. Aydın", "H. Çelik"];
const HIGHLIGHT_RATES: Record<number, number> = { 1: 1.4, 2: 2.2, 4: 3.8, 8: 6.4 };
const FULL_RATES: Record<number, number> = { 1: 1.8, 2: 3.6, 4: 7.5, 8: 15.0 };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export default function MatchScreen() {
  const career = useGame((s) => s.career)!;
  const live = useGame((s) => s.live);
  const endMatch = useGame((s) => s.endMatch);
  const secondHalf = useGame((s) => s.secondHalf);
  const applyMatchDecision = useGame((s) => s.applyMatchDecision);

  const [halfPlan, setHalfPlan] = useState<{
    outId?: string;
    inId?: string;
    shout: MatchShout;
    mentality?: number;
  }>({ shout: "push" });

  const [clockSec, setClockSec] = useState(0);
  const clockRef = useRef(0);
  const replayClockRef = useRef(0);

  const [secondHalfOn, setSecondHalfOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [viewMode, setViewMode] = useState<ViewMode>("highlights");
  const [camera, setCamera] = useState<BroadcastCamera>("broadcast");
  const [showAllNames, setShowAllNames] = useState(false);
  const [fastForwarding, setFastForwarding] = useState(false);
  const [slowMoActive, setSlowMoActive] = useState(false);
  const [dangerLevel, setDangerLevel] = useState(0);

  const ffRef = useRef(false);
  const slowRef = useRef(false);

  const [sideTab, setSideTab] = useState<SideTab>("feed");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [squadSide, setSquadSide] = useState<0 | 1>(0);

  const [started, setStarted] = useState(false);
  const [settled, setSettled] = useState(false);
  const [goalBanner, setGoalBanner] = useState<{
    text: string;
    score: [number, number];
    side: 0 | 1;
    sec: number;
    scorer?: string;
    assist?: string;
  } | null>(null);
  const [popKey, setPopKey] = useState(0);
  const [mute, setMute] = useState(false);

  const [replayWindow, setReplayWindow] = useState<{ start: number; end: number; label: string } | null>(null);
  const [selectedShot, setSelectedShot] = useState<MatchShot | null>(null);
  const [subDrawerOpen, setSubDrawerOpen] = useState(false);
  const [subOutId, setSubOutId] = useState<string>("");
  const [subInId, setSubInId] = useState<string>("");

  const [liveShout, setLiveShout] = useState<MatchShout | null>(null);
  const [liveMentality, setLiveMentality] = useState<number>(2);

  const flashDelayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAudioSecRef = useRef(-1);
  const lastGoalFlashKeyRef = useRef("");
  const wasPlayingBeforeIncidentRef = useRef(false);

  const halfEndSec = live?.halfEndSec ?? live?.replay?.halfSec ?? 2760;
  const fullEndSec = live?.fullEndSec ?? live?.replay?.fullSec ?? 5580;

  useEffect(() => {
    clockRef.current = 0;
    replayClockRef.current = 0;
    ffRef.current = false;
    slowRef.current = false;
    setFastForwarding(false);
    setSlowMoActive(false);
    setDangerLevel(0);
    setClockSec(0);
    setSecondHalfOn(false);
    setPlaying(false);
    setStarted(false);
    setSettled(false);
    setGoalBanner(null);
    setReplayWindow(null);
    setSelectedShot(null);
    setSubDrawerOpen(false);
    setLiveShout(null);
    lastAudioSecRef.current = -1;
    lastGoalFlashKeyRef.current = "";
    if (flashDelayTimer.current) clearTimeout(flashDelayTimer.current);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    const userT = career?.tactics[career.clubId];
    const initMent = userT?.mentality ?? 2;
    setLiveMentality(initMent);
    setHalfPlan({ shout: "push", mentality: initMent });
    setSquadSide(live && career && live.away === career.clubId ? 1 : 0);
  }, [live?.fixtureId]);

  useEffect(() => {
    return () => {
      if (flashDelayTimer.current) clearTimeout(flashDelayTimer.current);
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!career) return;
    const t = career.tactics[career.clubId];
    if (t && !started) {
      setLiveMentality(t.mentality);
      setHalfPlan((p) => ({ ...p, mentality: t.mentality }));
    }
  }, [career, started]);

  const sortedEvents = useMemo(
    () => (live?.events ? [...live.events].sort((a, b) => (a.sec ?? a.min * 60) - (b.sec ?? b.min * 60)) : ([] as MatchEvent[])),
    [live],
  );
  const sortedEventSecs = useMemo(() => sortedEvents.map((e) => e.sec ?? e.min * 60), [sortedEvents]);

  const sortedShots = useMemo(
    () => (live?.shots ? [...live.shots].sort((a, b) => a.sec - b.sec) : ([] as MatchShot[])),
    [live],
  );
  const sortedShotSecs = useMemo(() => sortedShots.map((s) => s.sec), [sortedShots]);

  const sortedScorers = useMemo(
    () =>
      live?.scorers
        ? [...live.scorers].sort((a, b) => (a.sec ?? a.min * 60) - (b.sec ?? b.min * 60))
        : ([] as MatchResultScorer[]),
    [live],
  );
  const sortedScorerSecs = useMemo(() => sortedScorers.map((s) => s.sec ?? s.min * 60), [sortedScorers]);

  const sortedSubs = useMemo(
    () => (live?.subs ? [...live.subs].sort((a, b) => a.sec - b.sec) : []),
    [live],
  );
  const sortedSubSecs = useMemo(() => sortedSubs.map((s) => s.sec), [sortedSubs]);

  const highlightWindows = useMemo(() => {
    if (!sortedEvents.length) return [] as [number, number][];
    const raw: [number, number][] = [[0, 7]];
    for (const e of sortedEvents) {
      if (["goal", "penalty", "save", "woodwork", "card", "sub", "injury"].includes(e.type)) {
        const s = e.sec ?? e.min * 60;
        raw.push([Math.max(0, s - 9), Math.min(fullEndSec, s + 4.5)]);
      }
    }
    raw.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [start, end] of raw) {
      const prev = merged[merged.length - 1];
      if (prev && start <= prev[1] + 2.5) prev[1] = Math.max(prev[1], end);
      else merged.push([start, end]);
    }
    return merged;
  }, [sortedEvents, fullEndSec]);

  // Dramatic slow-mo intervals right around huge match moments (shots in, woodwork, saves, penalties)
  const dramaticWindows = useMemo(() => {
    if (!sortedEvents.length) return [] as [number, number][];
    const raw: [number, number][] = [];
    for (const e of sortedEvents) {
      if (e.type === "goal" || e.type === "woodwork" || e.type === "save" || (e.type === "penalty" && e.outcome !== "awarded")) {
        const s = e.sec ?? e.min * 60;
        raw.push([Math.max(0, s - 1.7), Math.min(fullEndSec, s + 0.65)]);
      }
    }
    raw.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [a, b] of raw) {
      const prev = merged[merged.length - 1];
      if (prev && a <= prev[1] + 0.5) prev[1] = Math.max(prev[1], b);
      else merged.push([a, b]);
    }
    return merged;
  }, [sortedEvents, fullEndSec]);

  // Main real-time 60 FPS match clock loop with highlights seeking & dramatic tension slow-mo.
  useEffect(() => {
    if (!started || !playing || !live || replayWindow) {
      if (ffRef.current) {
        ffRef.current = false;
        setFastForwarding(false);
      }
      if (slowRef.current) {
        slowRef.current = false;
        setSlowMoActive(false);
      }
      return;
    }
    let raf = 0;
    let last = 0;
    let lastUiSync = 0;
    let lastFloorSec = Math.floor(clockRef.current);
    let lastEvCount = upperBound(sortedEventSecs, clockRef.current);
    const cap = secondHalfOn ? fullEndSec : halfEndSec;

    const inWindows = (sec: number, wins: [number, number][]) => {
      for (const [a, b] of wins) {
        if (sec >= a && sec <= b) return true;
        if (a > sec) break;
      }
      return false;
    };

    const nextHighlightStart = (sec: number) => {
      for (const [a] of highlightWindows) {
        if (a > sec) return a;
      }
      return cap;
    };

    const step = (t: number) => {
      const dt = last ? Math.min(0.06, (t - last) / 1000) : 0;
      last = t;
      const cur = clockRef.current;

      let rate = FULL_RATES[speed] ?? speed * 2;
      let seeking = false;
      let slow = false;

      if (viewMode === "highlights") {
        if (inWindows(cur, highlightWindows)) {
          if (inWindows(cur, dramaticWindows)) {
            rate = 0.65;
            slow = true;
          } else {
            rate = HIGHLIGHT_RATES[speed] ?? speed * 1.4;
          }
        } else {
          seeking = true;
          rate = 95 * speed;
        }
      } else if (speed <= 2 && inWindows(cur, dramaticWindows)) {
        rate = 0.65;
        slow = true;
      }

      if (seeking !== ffRef.current) {
        ffRef.current = seeking;
        setFastForwarding(seeking);
      }
      if (slow !== slowRef.current) {
        slowRef.current = slow;
        setSlowMoActive(slow);
      }

      let next = cur + dt * rate;
      if (seeking) {
        const nextWin = nextHighlightStart(cur);
        if (next > nextWin && nextWin < cap) next = nextWin;
      }
      next = Math.min(cap, next);
      clockRef.current = next;

      const curEvCount = upperBound(sortedEventSecs, next);
      const floorSec = Math.floor(next);
      const crossedEvent = curEvCount !== lastEvCount;
      const minInterval = seeking ? 120 : 160;
      if (next >= cap || crossedEvent || (t - lastUiSync >= minInterval && floorSec !== lastFloorSec)) {
        lastUiSync = t;
        lastFloorSec = floorSec;
        lastEvCount = curEvCount;
        setClockSec(next);
      }

      if (next >= cap) {
        if (ffRef.current) {
          ffRef.current = false;
          setFastForwarding(false);
        }
        if (slowRef.current) {
          slowRef.current = false;
          setSlowMoActive(false);
        }
        setPlaying(false);
        setClockSec(cap);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [started, playing, live, speed, secondHalfOn, viewMode, replayWindow, sortedEventSecs, highlightWindows, dramaticWindows, halfEndSec, fullEndSec]);

  // Independent Goal Replay clock loop (cinematic 0.65x slow-mo close-up without touching clockRef).
  useEffect(() => {
    if (!replayWindow) return;
    replayClockRef.current = replayWindow.start;
    let raf = 0;
    let last = 0;
    let endHold: ReturnType<typeof setTimeout> | null = null;
    const step = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t;
      const next = replayClockRef.current + dt * 0.65;
      replayClockRef.current = Math.min(replayWindow.end, next);
      if (replayClockRef.current >= replayWindow.end) {
        endHold = setTimeout(() => setReplayWindow(null), 900);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      if (endHold) clearTimeout(endHold);
    };
  }, [replayWindow]);

  useEffect(() => {
    if (!started) return;
    unlockAudio();
    startCrowd();
    return () => stopCrowd();
  }, [started]);

  const atHalfTime = started && !secondHalfOn && clockSec >= halfEndSec;
  const atFullTime = started && secondHalfOn && clockSec >= fullEndSec;
  const openIncident = started
    ? (career.incidents ?? []).find((i) => i.where === "match" && (i.min ?? 0) * 60 <= clockSec)
    : undefined;

  useEffect(() => {
    setCrowdPaused(!started || !playing || atHalfTime || atFullTime || !!openIncident || !!replayWindow);
  }, [started, playing, atHalfTime, atFullTime, openIncident, replayWindow]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        if (openIncident || atHalfTime || atFullTime || subDrawerOpen) return;
        e.preventDefault();
        if (replayWindow) setReplayWindow(null);
        else if (!started) {
          setStarted(true);
          setPlaying(true);
        } else {
          setPlaying((p) => !p);
        }
      } else if (e.key === "1") setSpeed(1);
      else if (e.key === "2") setSpeed(2);
      else if (e.key === "3") setSpeed(4);
      else if (e.key === "4") setSpeed(8);
      else if (e.key === "c" || e.key === "C") {
        setCamera((c) => (c === "broadcast" ? "dynamic" : c === "dynamic" ? "tactical" : "broadcast"));
      } else if (e.key === "Escape") {
        if (subDrawerOpen) setSubDrawerOpen(false);
        else if (replayWindow) setReplayWindow(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, openIncident, atHalfTime, atFullTime, subDrawerOpen, replayWindow]);

  useEffect(() => {
    if (!started || !live || mute || !playing) return;
    const prevSec = lastAudioSecRef.current;
    if (clockSec <= prevSec) return;
    lastAudioSecRef.current = clockSec;
    if (clockSec - prevSec > 120 && viewMode === "full") return;

    const crossed = live.events.filter((e) => {
      const es = e.sec ?? e.min * 60;
      return es > prevSec && es <= clockSec;
    });
    for (const e of crossed) {
      if (e.type === "kickoff") whistle("short");
      else if (e.type === "half") whistle("long");
      else if (e.type === "full") fullTime();
      else if (e.type === "goal") {
        kick(1.25);
        netHit();
        crowdRoar(1.4);
      } else if (e.type === "penalty") {
        if (e.outcome === "save" || e.outcome === "save_rebound") {
          kick(1.0);
          crowdRoar(0.85);
        } else if (e.outcome === "miss") {
          kick(0.9);
        } else {
          whistle("short");
        }
      } else if (e.type === "save" || e.type === "miss") {
        kick(0.85);
        if (e.type === "save") crowdRoar(0.7);
      } else if (e.type === "woodwork") {
        kick(0.95);
        post();
        crowdRoar(0.75);
      } else if (e.type === "card") {
        cardSound();
      }
    }
  }, [clockSec, started, live, mute, playing, viewMode]);

  useEffect(() => {
    if (!atFullTime) {
      setSettled(false);
      return;
    }
    setPlaying(false);
    const id = setTimeout(() => setSettled(true), Math.max(550, 1200 / speed));
    return () => clearTimeout(id);
  }, [atFullTime, speed]);

  useEffect(() => {
    if (!started) return;
    if (openIncident) {
      if (playing) {
        wasPlayingBeforeIncidentRef.current = true;
        setPlaying(false);
      }
    } else if (wasPlayingBeforeIncidentRef.current && !atHalfTime && !atFullTime) {
      wasPlayingBeforeIncidentRef.current = false;
      setPlaying(true);
    }
  }, [openIncident, started, playing, atHalfTime, atFullTime]);

  const home = live ? career.clubs[live.home] : undefined;
  const away = live ? career.clubs[live.away] : undefined;
  const kits = useMemo(() => resolveMatchKits(home, away), [home, away]);

  const visibleCount = upperBound(sortedEventSecs, clockSec);
  const visibleShotCount = upperBound(sortedShotSecs, clockSec);
  const visibleScorerCount = upperBound(sortedScorerSecs, clockSec);
  const subsCount = upperBound(sortedSubSecs, clockSec);
  const minBucket = clamp(Math.floor(clockSec / 60), 0, Math.max(0, (live?.possessionByMin?.length ?? 1) - 1));

  const visible = useMemo(() => sortedEvents.slice(0, visibleCount), [sortedEvents, visibleCount]);

  const score = useMemo<[number, number]>(() => {
    if (!visible.length) return [0, 0];
    const last = visible[visible.length - 1];
    return [last.score[0], last.score[1]];
  }, [visible]);

  // Delayed 850ms Champions-League angled GOL! broadcast wipe so net bulge & crowd pop play first.
  useEffect(() => {
    if (!started || !visible.length || !career) return;
    for (let i = visible.length - 1; i >= 0; i--) {
      const e = visible[i];
      if (e.type !== "goal") continue;
      const es = e.sec ?? e.min * 60;
      const key = `${es}:${e.side}:${e.playerId ?? i}`;
      if (clockSec - es <= 15 && key !== lastGoalFlashKeyRef.current) {
        lastGoalFlashKeyRef.current = key;
        setPopKey((k) => k + 1);
        const scorer = e.playerId ? shortName(career.players[e.playerId]?.name ?? "") : undefined;
        const assist = e.assistId ? shortName(career.players[e.assistId]?.name ?? "") : undefined;
        if (flashDelayTimer.current) clearTimeout(flashDelayTimer.current);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashDelayTimer.current = setTimeout(() => {
          setGoalBanner({
            text: e.text,
            score: [e.score[0], e.score[1]],
            side: e.side,
            sec: es,
            scorer,
            assist,
          });
          flashTimer.current = setTimeout(() => setGoalBanner(null), 3100);
        }, 850);
      }
      break;
    }
  }, [visible, clockSec, started, career]);

  const visibleShots = useMemo(() => sortedShots.slice(0, visibleShotCount), [sortedShots, visibleShotCount]);

  const visibleScorers = useMemo(() => {
    const sliced = sortedScorers.slice(0, visibleScorerCount);
    return {
      home: sliced.filter((s) => s.side === 0),
      away: sliced.filter((s) => s.side === 1),
    };
  }, [sortedScorers, visibleScorerCount]);

  const shown = useMemo(() => {
    const empty = { possession: 50, shots: 0, onTarget: 0, chances: 0, xg: 0, corners: 0, fouls: 0, cards: 0, offsides: 0 };
    if (!live) return [empty, { ...empty }];
    if (atFullTime) return live.stats;

    const out = [{ ...empty }, { ...empty }];
    for (const s of visibleShots) {
      out[s.side].shots++;
      out[s.side].chances++;
      out[s.side].xg += s.xg;
      if (s.outcome === "goal" || s.outcome === "save") out[s.side].onTarget++;
    }
    for (const e of visible) {
      if (e.type === "corner") out[e.side].corners++;
      else if (e.type === "card") out[e.side].cards++;
      else if (e.type === "offside") out[e.side].offsides++;
    }
    const progress = clamp((minBucket * 60) / Math.max(1, fullEndSec), 0, 1);
    out[0].fouls = Math.round(live.stats[0].fouls * progress);
    out[1].fouls = Math.round(live.stats[1].fouls * progress);
    out[0].xg = Math.round(out[0].xg * 10) / 10;
    out[1].xg = Math.round(out[1].xg * 10) / 10;

    const possHome = live.possessionByMin?.[minBucket] ?? 50;
    out[0].possession = started ? possHome : 50;
    out[1].possession = 100 - out[0].possession;
    return out;
  }, [live, visibleShots, visible, minBucket, fullEndSec, atFullTime, started]);

  const seedNum = useMemo(() => {
    if (!live) return 0;
    let h = 0;
    for (const c of live.fixtureId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h;
  }, [live]);

  const goalEventsForPitch = useMemo(() => {
    if (!sortedEvents.length) return [];
    return sortedEvents
      .filter((e) => e.type === "goal")
      .map((e) => ({ side: e.side, sec: e.sec ?? e.min * 60 }));
  }, [sortedEvents]);

  const cardEventsForPitch = useMemo(() => {
    if (!live) return [] as PitchCard[];
    const homeIds = live.lineups?.home ?? career.tactics[live.home]?.lineup ?? [];
    const awayIds = live.lineups?.away ?? career.tactics[live.away]?.lineup ?? [];
    const subs = live.subs ?? [];
    const out: PitchCard[] = [];

    for (const e of sortedEvents) {
      if (e.type !== "card" || !e.playerId) continue;
      const es = e.sec ?? e.min * 60;
      let slot =
        typeof e.slot === "number" && e.slot >= 0
          ? e.slot
          : e.side === 0
            ? homeIds.indexOf(e.playerId)
            : awayIds.indexOf(e.playerId);
      if (slot >= 0 && typeof e.slot !== "number" && e.side === 1) slot += 11;
      if (slot < 0) {
        const sub = subs.find((s) => s.inId === e.playerId && s.sec <= es);
        if (sub) slot = sub.slot;
      }
      if (slot >= 0) out.push({ side: e.side, slot, sec: es, red: e.red });
    }
    return out;
  }, [live, sortedEvents, career]);

  const homeStarterIds = useMemo(
    () => (live ? live.lineups?.home ?? career.tactics[live.home]?.lineup ?? [] : []),
    [live, career],
  );
  const awayStarterIds = useMemo(
    () => (live ? live.lineups?.away ?? career.tactics[live.away]?.lineup ?? [] : []),
    [live, career],
  );
  const homeBenchIds = useMemo(
    () => (live ? live.lineups?.homeBench ?? career.tactics[live.home]?.bench ?? [] : []),
    [live, career],
  );
  const awayBenchIds = useMemo(
    () => (live ? live.lineups?.awayBench ?? career.tactics[live.away]?.bench ?? [] : []),
    [live, career],
  );

  const homePitchPlayers = useMemo(() => pitchPlayers(homeStarterIds, career), [homeStarterIds, career]);
  const awayPitchPlayers = useMemo(() => pitchPlayers(awayStarterIds, career), [awayStarterIds, career]);

  const computeSideState = (
    side: 0 | 1,
    startersInput: string[],
    benchInput: string[],
    activeSubs: typeof sortedSubs,
    visibleEvs: MatchEvent[],
  ) => {
    const baseStarters = [...startersInput];
    const usedBench = new Set<string>();
    const subbedOff = new Set<string>();
    const redCarded = new Set<string>();

    let subsUsed = 0;
    for (let i = 0; i < activeSubs.length; i++) {
      const s = activeSubs[i];
      if (s.side !== side) continue;
      subsUsed++;
      const idx = baseStarters.indexOf(s.outId);
      if (idx >= 0) baseStarters[idx] = s.inId;
      usedBench.add(s.inId);
      subbedOff.add(s.outId);
    }
    for (let i = 0; i < visibleEvs.length; i++) {
      const e = visibleEvs[i];
      if (e.side === side && e.type === "card" && e.red && e.playerId) redCarded.add(e.playerId);
    }

    const onPitch = baseStarters.filter((id) => !redCarded.has(id));
    const remainingBench = benchInput.filter((id) => !usedBench.has(id) && !subbedOff.has(id));
    return { onPitch, remainingBench, subsUsed, subbedOff, redCarded };
  };

  const activeSubsUpToNow = useMemo(() => sortedSubs.slice(0, subsCount), [sortedSubs, subsCount]);

  const homeMatchState = useMemo(
    () => computeSideState(0, homeStarterIds, homeBenchIds, activeSubsUpToNow, visible),
    [homeStarterIds, homeBenchIds, activeSubsUpToNow, visible],
  );
  const awayMatchState = useMemo(
    () => computeSideState(1, awayStarterIds, awayBenchIds, activeSubsUpToNow, visible),
    [awayStarterIds, awayBenchIds, activeSubsUpToNow, visible],
  );

  const userHome = live?.home === career.clubId;
  const userPlaying = !!(live && (userHome || live.away === career.clubId));
  const mySide: 0 | 1 = userHome ? 0 : 1;
  const myMatchState = mySide === 0 ? homeMatchState : awayMatchState;

  const tiredCount = useMemo(() => {
    let count = 0;
    const minRatio = (minBucket * 60) / Math.max(1, fullEndSec);
    for (const id of myMatchState.onPitch) {
      const p = career.players[id];
      if (!p) continue;
      const est = p.fitness - minRatio * (p.line === "GK" ? 10 : 38);
      if (est < 62) count++;
    }
    return count;
  }, [myMatchState, career, minBucket, fullEndSec]);

  const feedList = useMemo(
    () =>
      (feedFilter === "key"
        ? visible.filter((e) => ["goal", "penalty", "card", "woodwork", "sub", "injury", "save", "half", "full"].includes(e.type))
        : visible
      )
        .slice()
        .reverse(),
    [visible, feedFilter],
  );

  const { goalsBy, assistsBy } = useMemo(() => {
    const gMap = new Map<string, number>();
    const aMap = new Map<string, number>();
    for (const s of visibleScorers.home) {
      gMap.set(s.playerId, (gMap.get(s.playerId) ?? 0) + 1);
      if (s.assistId) aMap.set(s.assistId, (aMap.get(s.assistId) ?? 0) + 1);
    }
    for (const s of visibleScorers.away) {
      gMap.set(s.playerId, (gMap.get(s.playerId) ?? 0) + 1);
      if (s.assistId) aMap.set(s.assistId, (aMap.get(s.assistId) ?? 0) + 1);
    }
    return { goalsBy: gMap, assistsBy: aMap };
  }, [visibleScorers]);

  const handleDanger = useCallback((lvl: number) => {
    setDangerLevel(lvl);
    setCrowdExcitement(lvl);
  }, []);

  if (!live || !home || !away) {
    return <div className="panel p-6 text-[13px] text-[#a0a0a0]">Maç yüklenmedi. Devam düğmesine bas.</div>;
  }

  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];
  const pitchPaused = !started || (!playing && !replayWindow) || atHalfTime || atFullTime || !!openIncident || subDrawerOpen;

  const clockLabel = formatClockDetailed(clockSec, halfEndSec);
  const clockShort = formatClockShort(clockSec, halfEndSec);
  const progressPct = calcProgress(clockSec, halfEndSec, fullEndSec);

  const recent = visible.filter(
    (e) =>
      (e.sec ?? e.min * 60) > Math.max(0, clockSec - 600) &&
      ["goal", "penalty", "save", "miss", "woodwork"].includes(e.type),
  );
  const momentum = recent.length
    ? Math.round(((recent.filter((e) => e.side === 0).length + 1) / (recent.length + 2)) * 100)
    : 50;

  const phaseText = !started
    ? "MAÇ ÖNCESİ"
    : atFullTime
      ? "MAÇ SONU"
      : atHalfTime
        ? "DEVRE"
        : clockSec > halfEndSec + 2700 || (clockSec > 2700 && clockSec <= halfEndSec)
          ? "UZATMA"
          : secondHalfOn
            ? "2. YARI"
            : "1. YARI";

  const referee = REFEREES[seedNum % REFEREES.length];
  const motmPlayer = live.motm ? career.players[live.motm] : null;
  const homeColor = kits.home.fill;
  const awayColor = kits.away.fill;
  const latestEvent = visible[visible.length - 1];
  const penaltyAwardedNow =
    started &&
    latestEvent?.type === "penalty" &&
    latestEvent.outcome === "awarded" &&
    clockSec - (latestEvent.sec ?? latestEvent.min * 60) < 8;

  const handleShout = (s: MatchShout) => {
    const next = liveShout === s ? null : s;
    setLiveShout(next);
    applyMatchDecision({ atSec: Math.round(clockRef.current), side: mySide, shout: next });
  };

  const handleMentality = (m: number) => {
    const clampedM = clamp(m, 0, 4);
    setLiveMentality(clampedM);
    applyMatchDecision({ atSec: Math.round(clockRef.current), side: mySide, mentality: clampedM });
  };

  const handleConfirmLiveSub = () => {
    if (!subOutId || !subInId) return;
    applyMatchDecision({
      atSec: Math.round(clockRef.current),
      side: mySide,
      outId: subOutId,
      inId: subInId,
    });
    setSubOutId("");
    setSubInId("");
    setSubDrawerOpen(false);
  };

  const openGoalReplay = (goalSec: number, label: string) => {
    setGoalBanner(null);
    setReplayWindow({
      start: Math.max(0, goalSec - 6.5),
      end: Math.min(fullEndSec, goalSec + 2.4),
      label,
    });
  };

  return (
    <div className="space-y-2.5">
      {openIncident &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/85 p-4 pt-[8vh]">
            <div className="w-full max-w-[520px]">
              <div className="mb-2 flex items-center justify-between">
                <span className="label">Maç içi olay · {clockShort}</span>
                <span className="text-[10px] text-[#e0c15a]">Kararını bekliyor, saat durdu</span>
              </div>
              <IncidentPanel only="match" />
            </div>
          </div>,
          document.body,
        )}

      {/* ── Main Cinema Broadcast Layout ── */}
      <div className="grid gap-3 xl:grid-cols-[1fr_340px] xl:items-start">
        <div className="space-y-2">
          {/* 3D Cinema Stadium Stage with Floating TV Broadcast Scorebug */}
          <div className="panel overflow-hidden">
            <div className="relative h-[min(70vh,620px)] min-h-[390px] w-full bg-[#04080f]">
              <Pitch2D
                replay={live.replay ?? null}
                clockRef={replayWindow ? replayClockRef : clockRef}
                events={live.events}
                goals={goalEventsForPitch}
                subs={live.subs}
                cards={cardEventsForPitch}
                homePlayers={homePitchPlayers}
                awayPlayers={awayPitchPlayers}
                allPlayers={career.players}
                kits={kits}
                homeColor={homeColor}
                awayColor={awayColor}
                homeName={home.name}
                awayName={away.name}
                camera={camera}
                showAllNames={showAllNames}
                fastForwarding={fastForwarding}
                isGoalReplay={!!replayWindow}
                paused={pitchPaused}
                halfSec={halfEndSec}
                onDangerChange={handleDanger}
              />

              {/* Top-Left Floating Broadcast Scorebug + Live Hype Alert */}
              <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col gap-1 sm:left-3.5 sm:top-3.5">
                <div className="pointer-events-auto flex items-center border border-white/20 bg-[#06090b]/94 shadow-lg">
                  <div className="h-full w-1 self-stretch" style={{ background: homeColor }} />
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                    <Crest club={home} size={20} />
                    <span className="max-w-[90px] truncate text-[11.5px] font-bold tracking-tight text-white sm:max-w-[130px]">
                      {shortName(home.name)}
                    </span>
                  </div>

                  <div key={popKey} className="score-pop display num flex items-center gap-1.5 border-x border-white/15 bg-white/[0.06] px-2.5 py-1 text-[20px] leading-none text-white">
                    <span>{score[0]}</span>
                    <span className="text-[12px] text-white/40">:</span>
                    <span>{score[1]}</span>
                  </div>

                  <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                    <span className="max-w-[90px] truncate text-[11.5px] font-bold tracking-tight text-white sm:max-w-[130px]">
                      {shortName(away.name)}
                    </span>
                    <Crest club={away} size={20} />
                  </div>
                  <div className="h-full w-1 self-stretch" style={{ background: awayColor }} />

                  <div className="flex items-center gap-1.5 border-l border-white/15 px-2.5 py-1.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        started && playing && !atHalfTime && !atFullTime ? "live-dot bg-[#34d399]" : "bg-white/30"
                      }`}
                    />
                    <span className="num text-[11px] font-bold text-white">{clockLabel}</span>
                    <span className="hidden text-[8.5px] font-semibold uppercase tracking-[0.14em] text-white/60 sm:inline">
                      {phaseText}
                    </span>
                  </div>

                  {started && playing && !fastForwarding && !atHalfTime && !atFullTime && (penaltyAwardedNow || dangerLevel >= 0.78) && (
                    <div className="hype-pulse border-l border-red-400/50 bg-red-600/85 px-2 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-white">
                      {penaltyAwardedNow ? "PENALTI!" : "TEHLİKE!"}
                    </div>
                  )}
                </div>

                {(visibleScorers.home.length > 0 || visibleScorers.away.length > 0) && (
                  <div className="flex flex-wrap gap-x-3 border border-white/10 bg-[#06090b]/90 px-2.5 py-1 text-[9.5px] text-white/80">
                    {visibleScorers.home.map((s, idx) => (
                      <span key={`hs-${idx}`} className="num">
                        ⚽ {shortName(career.players[s.playerId]?.name ?? "")} {s.min}'{s.penalty ? " (P)" : ""}
                      </span>
                    ))}
                    {visibleScorers.away.map((s, idx) => (
                      <span key={`as-${idx}`} className="num text-white/65">
                        ⚽ {shortName(career.players[s.playerId]?.name ?? "")} {s.min}'{s.penalty ? " (P)" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Top-Right Live Replay / Slow-Mo / Possession + xG Pill */}
              <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5 sm:right-3.5 sm:top-3.5">
                {replayWindow ? (
                  <div className="flex items-center gap-2 border border-red-400/50 bg-[#06090b]/94 px-3 py-1">
                    <span className="live-dot h-1.5 w-1.5 rounded-full bg-red-500" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white">
                      GOL TEKRARI · 0.65× · {replayWindow.label}
                    </span>
                    <button
                      onClick={() => setReplayWindow(null)}
                      className="ml-1 border border-white/25 bg-white/10 px-2 py-0.5 text-[9.5px] font-semibold text-white hover:bg-white/20"
                    >
                      Canlıya dön
                    </button>
                  </div>
                ) : (
                  <>
                    {started && fastForwarding && playing && (
                      <div className="pointer-events-none flex items-center gap-1.5 border border-white/15 bg-[#06090b]/90 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/85">
                        <span className="live-dot h-1.5 w-1.5 rounded-full bg-white" />
                        Sonraki atak…
                      </div>
                    )}
                    {started && slowMoActive && playing && (
                      <div className="pointer-events-none border border-amber-400/45 bg-amber-950/92 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-amber-200">
                        Ağır Çekim · 0.65×
                      </div>
                    )}
                    {started && !atHalfTime && !atFullTime && (
                      <div className="pointer-events-none hidden items-center gap-2 border border-white/15 bg-[#06090b]/92 px-2.5 py-1 text-[10px] text-white/85 sm:flex">
                        <span className="num font-semibold">%{shown[0].possession}</span>
                        <span className="text-white/25">|</span>
                        <span className="num text-[9.5px] text-white/75">
                          xG {shown[0].xg.toFixed(1)} – {shown[1].xg.toFixed(1)}
                        </span>
                        <span className="text-white/25">|</span>
                        <span className="num font-semibold">%{shown[1].possession}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Bottom Broadcast Lower-Third Commentary Ticker */}
              {started && latestEvent && !goalBanner && !replayWindow && !atHalfTime && !atFullTime && (
                <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-10 flex justify-center">
                  <div
                    key={`${latestEvent.sec ?? latestEvent.min}-${latestEvent.type}-${visible.length}`}
                    className="ticker-slide flex max-w-[660px] items-center gap-2 border border-white/18 bg-[#06090b]/94 px-3 py-1.5 shadow-xl"
                  >
                    <span
                      className="num shrink-0 px-1.5 py-[1px] text-[9.5px] font-bold"
                      style={{
                        background: latestEvent.side === 0 ? homeColor : awayColor,
                        color: latestEvent.side === 0 ? kits.home.text : kits.away.text,
                      }}
                    >
                      {formatEventMin(latestEvent)}
                    </span>
                    <span className="truncate text-[11.5px] font-medium text-white">{latestEvent.text}</span>
                  </div>
                </div>
              )}

              {/* Paused Badge */}
              {started && !playing && !atHalfTime && !atFullTime && !goalBanner && !replayWindow && !subDrawerOpen && !openIncident && (
                <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
                  <div className="pop-in flex items-center gap-2 border border-white/25 bg-black/82 px-4 py-1.5 backdrop-blur-sm">
                    <Icon name="pause" size={11} className="text-white" />
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/90">Duraklatıldı</span>
                  </div>
                </div>
              )}

              {/* Pre-Match Kickoff Overlay */}
              {!started && (
                <div className="absolute inset-0 z-20 grid place-items-center bg-[#05080b]/82 p-4 backdrop-blur-[2px]">
                  <div className="pop-in w-full max-w-[460px] border border-white/18 bg-[#090c0e]/95 p-6 text-center shadow-2xl">
                    <div className="label">Canlı Yayın · Maç Önü</div>
                    <div className="mt-4 flex items-center justify-center gap-6">
                      <div className="w-[125px] text-center">
                        <Crest club={home} size={46} />
                        <div className="mt-2 truncate text-[13px] font-semibold text-white">{home.name}</div>
                        <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">{homeT.formation}</div>
                      </div>
                      <div className="display text-[20px] text-white/35">v</div>
                      <div className="w-[125px] text-center">
                        <Crest club={away} size={46} />
                        <div className="mt-2 truncate text-[13px] font-semibold text-white">{away.name}</div>
                        <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">{awayT.formation}</div>
                      </div>
                    </div>
                    <div className="mt-4 text-[11px] text-[#9a9a9a]">
                      {home.stadium || home.name} · Hakem {referee} · {fmtDate(career.date)}
                    </div>
                    <button
                      className="btn btn-primary mt-5 w-full sm:w-auto sm:px-9"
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

              {/* Champions-League Angled Broadcast GOL! Banner (delayed 850ms so shot + net ripple hit first!) */}
              {goalBanner && started && !replayWindow && (
                <div className="pointer-events-none absolute inset-x-3 bottom-4 z-20 flex justify-center sm:inset-x-6">
                  <div className="goal-slash pointer-events-auto relative flex w-full max-w-[560px] items-center gap-3.5 border border-white/25 bg-[#06090b]/96 px-4 py-3 shadow-2xl">
                    <div
                      className="absolute inset-y-0 left-0 w-2"
                      style={{ background: goalBanner.side === 0 ? homeColor : awayColor }}
                    />
                    <div className="pl-2">
                      <Crest club={goalBanner.side === 0 ? home : away} size={34} />
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-white/65">
                        {goalBanner.side === 0 ? home.name : away.name}
                      </div>
                      <div className="display text-[30px] leading-none text-white sm:text-[34px]">GOL!</div>
                    </div>
                    <div className="h-9 w-px bg-white/15" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-white">
                        {goalBanner.scorer || "Gol"}
                        {goalBanner.assist ? <span className="font-normal text-white/65"> · asist {goalBanner.assist}</span> : ""}
                      </div>
                      <div className="truncate text-[10.5px] text-white/75">{goalBanner.text}</div>
                    </div>
                    <div className="display num shrink-0 border-l border-white/15 pl-3 text-[26px] text-white">
                      {goalBanner.score[0]}–{goalBanner.score[1]}
                    </div>
                    {live.replay && (
                      <button
                        onClick={() => openGoalReplay(goalBanner.sec, `${goalBanner.score[0]}-${goalBanner.score[1]}`)}
                        className="shrink-0 border border-white/30 bg-white/12 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/25"
                      >
                        Tekrar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Half-Time Tactical Modal */}
              {atHalfTime && !goalBanner && !replayWindow && (
                <div className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-black/82 p-3 backdrop-blur-[2px]">
                  <div className="pop-in w-full max-w-[540px] border border-white/18 bg-[#0b0d0c]/96 p-4">
                    <div className="flex items-baseline justify-between border-b border-white/10 pb-2.5">
                      <div>
                        <div className="label">İlk yarı sona erdi · 45+{live.halfAddedTime ?? 1}</div>
                        <div className="display num mt-0.5 text-2xl text-white">
                          {home.name} {score[0]} – {score[1]} {away.name}
                        </div>
                      </div>
                      <span className="text-[9.5px] uppercase tracking-[0.16em] text-[#8a8a8a]">Devre arası</span>
                    </div>

                    <div className="mt-3 grid grid-cols-4 gap-1.5 border border-white/10 bg-white/[0.02] px-2.5 py-2 text-center text-[10.5px]">
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">Top</div>
                        <div className="num font-semibold text-white">%{shown[0].possession} – %{shown[1].possession}</div>
                      </div>
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">Şut</div>
                        <div className="num font-semibold text-white">{shown[0].shots} – {shown[1].shots}</div>
                      </div>
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">İsabet</div>
                        <div className="num font-semibold text-white">{shown[0].onTarget} – {shown[1].onTarget}</div>
                      </div>
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">xG</div>
                        <div className="num font-semibold text-white">{shown[0].xg} – {shown[1].xg}</div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="label mb-1">Devre arası konuşması</div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {(
                          [
                            ["push", "Yüklenin", "Hücuma çık"],
                            ["press", "Baskı kurun", "Önde bas"],
                            ["calm", "Sakin kalın", "Pas & kontrol"],
                            ["hold", "Skoru koru", "Defansif düzen"],
                          ] as [MatchShout, string, string][]
                        ).map(([k, title, sub]) => (
                          <button
                            key={k}
                            onClick={() => setHalfPlan((p) => ({ ...p, shout: k }))}
                            className={`border px-2 py-2 text-left transition ${
                              halfPlan.shout === k
                                ? "border-white/75 bg-white/[0.12] text-white"
                                : "border-white/10 text-[#b4b4b4] hover:bg-white/[0.05]"
                            }`}
                          >
                            <div className="text-[11px] font-semibold">{title}</div>
                            <div className="text-[9px] text-[#8a8a8a]">{sub}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {userPlaying && (
                      <>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                            Zihniyet · <span className="text-white">{MENTALITIES[halfPlan.mentality ?? liveMentality]}</span>
                          </span>
                          <div className="seg">
                            {MENTALITIES.map((label, mIdx) => (
                              <button
                                key={label}
                                data-active={(halfPlan.mentality ?? liveMentality) === mIdx}
                                onClick={() => setHalfPlan((p) => ({ ...p, mentality: mIdx }))}
                                className="seg-item text-[10px]"
                                title={label}
                              >
                                {mIdx + 1}
                              </button>
                            ))}
                          </div>
                        </div>

                        {myMatchState.subsUsed < 5 && myMatchState.remainingBench.length > 0 && (
                          <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                            <label className="text-[9.5px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                              Çıkan oyuncu ({myMatchState.subsUsed}/5)
                              <select
                                className="mt-1 w-full"
                                value={halfPlan.outId ?? ""}
                                onChange={(e) => setHalfPlan((p) => ({ ...p, outId: e.target.value || undefined }))}
                              >
                                <option value="">Değişiklik yok</option>
                                {myMatchState.onPitch.map((id) => (
                                  <option key={id} value={id}>
                                    {career.players[id]?.name ?? id} ({career.players[id]?.pos})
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
                                {myMatchState.remainingBench.map((id) => (
                                  <option key={id} value={id}>
                                    {career.players[id]?.name ?? id} ({career.players[id]?.pos} · GÜÇ {career.players[id]?.ca})
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                      </>
                    )}

                    <button
                      className="btn btn-primary mt-3.5 w-full"
                      onClick={() => {
                        const chosenMent = halfPlan.mentality ?? liveMentality;
                        setLiveShout(halfPlan.shout);
                        setLiveMentality(chosenMent);
                        secondHalf({
                          outId: halfPlan.outId,
                          inId: halfPlan.inId,
                          shout: halfPlan.shout,
                          mentality: chosenMent,
                        });
                        setSecondHalfOn(true);
                        setHalfPlan({ shout: "push", mentality: chosenMent });
                        setPlaying(true);
                      }}
                    >
                      İkinci yarıyı başlat <Icon name="arrowRight" size={12} />
                    </button>
                  </div>
                </div>
              )}

              {/* Full-Time Modal */}
              {atFullTime && settled && !replayWindow && (
                <div className="absolute inset-0 z-20 grid place-items-center bg-black/80 p-4 backdrop-blur-[2px]">
                  <div className="pop-in w-full max-w-[460px] border border-white/18 bg-[#0b0d0c]/96 px-6 py-5 text-center shadow-2xl">
                    <div className="label">Maç sonu · 90+{live.addedTime}</div>
                    <div className="display num mt-1 text-3xl text-white">
                      {home.name} {score[0]} – {score[1]} {away.name}
                    </div>
                    <div className="mt-1 text-[11.5px] font-medium text-[#b4b4b4]">
                      {userPlaying
                        ? (userHome ? score[0] > score[1] : score[1] > score[0])
                          ? "Galibiyet!"
                          : score[0] === score[1]
                            ? "Beraberlik"
                            : "Mağlubiyet"
                        : "Karşılaşma tamamlandı"}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5 border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[10.5px]">
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">Topla Oynama</div>
                        <div className="num font-semibold text-white">%{shown[0].possession} – %{shown[1].possession}</div>
                      </div>
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">Şut (İsabet)</div>
                        <div className="num font-semibold text-white">
                          {shown[0].shots}({shown[0].onTarget}) – {shown[1].shots}({shown[1].onTarget})
                        </div>
                      </div>
                      <div>
                        <div className="text-[8.5px] uppercase text-[#8a8a8a]">Beklenen Gol</div>
                        <div className="num font-semibold text-white">{shown[0].xg} – {shown[1].xg}</div>
                      </div>
                    </div>

                    {motmPlayer && (
                      <div className="mt-3 inline-flex items-center gap-2 border border-white/15 bg-white/[0.04] px-3 py-1.5">
                        <Icon name="starFilled" size={11} className="text-[#e8c445]" />
                        <span className="text-[9.5px] uppercase tracking-[0.12em] text-[#9a9a9a]">Maçın adamı</span>
                        <span className="text-[12px] font-semibold text-white">{motmPlayer.name}</span>
                        <span className="num text-[11px] font-bold text-[#e8e8e8]">
                          {(live.ratings.home[motmPlayer.id] ?? live.ratings.away[motmPlayer.id])?.toFixed(1)}
                        </span>
                      </div>
                    )}

                    <div className="mt-4">
                      <button className="btn btn-primary w-full sm:w-auto sm:px-8" onClick={endMatch}>
                        Devam <Icon name="arrowRight" size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Substitution Modal */}
              {subDrawerOpen && userPlaying && (
                <div className="absolute inset-0 z-30 grid place-items-center bg-black/84 p-3 backdrop-blur-[2px]">
                  <div className="pop-in w-full max-w-[500px] border border-white/18 bg-[#0b0d0c]/96 p-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <div>
                        <div className="label">Oyuncu değişikliği · {clockShort}</div>
                        <div className="text-[12px] text-[#b8b8b8]">Kalan hak: {5 - myMatchState.subsUsed} / 5</div>
                      </div>
                      <button className="btn btn-ghost !px-2 !py-1" onClick={() => setSubDrawerOpen(false)}>
                        <Icon name="x" size={13} />
                      </button>
                    </div>

                    {myMatchState.subsUsed >= 5 ? (
                      <div className="py-6 text-center text-[12px] text-[#9a9a9a]">Tüm değişiklik hakları kullanıldı.</div>
                    ) : myMatchState.remainingBench.length === 0 ? (
                      <div className="py-6 text-center text-[12px] text-[#9a9a9a]">Yedek kulübesinde uygun oyuncu kalmadı.</div>
                    ) : (
                      <>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div>
                            <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#8a8a8a]">Sahadan çıkan</div>
                            <div className="max-h-[210px] space-y-1 overflow-y-auto pr-1">
                              {myMatchState.onPitch.map((id) => {
                                const p = career.players[id];
                                if (!p) return null;
                                const estStam = Math.max(25, Math.round(p.fitness - (clockSec / fullEndSec) * (p.line === "GK" ? 10 : 38)));
                                return (
                                  <button
                                    key={id}
                                    onClick={() => setSubOutId(id)}
                                    className={`flex w-full items-center justify-between border px-2.5 py-1.5 text-left text-[11px] transition ${
                                      subOutId === id ? "border-white/80 bg-white/15 text-white" : "border-white/10 text-[#d0d0d0] hover:bg-white/[0.05]"
                                    }`}
                                  >
                                    <span className="truncate">
                                      <span className="num mr-1 text-[9.5px] text-[#888]">{p.pos}</span>
                                      {p.name}
                                    </span>
                                    <span className={`num ml-1 text-[10px] ${estStam < 62 ? "text-[#f87171]" : "text-[#9a9a9a]"}`}>%{estStam}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div>
                            <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#8a8a8a]">Oyuna giren</div>
                            <div className="max-h-[210px] space-y-1 overflow-y-auto pr-1">
                              {myMatchState.remainingBench.map((id) => {
                                const p = career.players[id];
                                if (!p) return null;
                                return (
                                  <button
                                    key={id}
                                    onClick={() => setSubInId(id)}
                                    className={`flex w-full items-center justify-between border px-2.5 py-1.5 text-left text-[11px] transition ${
                                      subInId === id ? "border-white/80 bg-white/15 text-white" : "border-white/10 text-[#d0d0d0] hover:bg-white/[0.05]"
                                    }`}
                                  >
                                    <span className="truncate">
                                      <span className="num mr-1 text-[9.5px] text-[#888]">{p.pos}</span>
                                      {p.name}
                                    </span>
                                    <span className="num ml-1 text-[10px] font-semibold text-white">{p.ca}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <button
                          className="btn btn-primary mt-3 w-full"
                          disabled={!subOutId || !subInId}
                          onClick={handleConfirmLiveSub}
                        >
                          Değişikliği onayla
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Timeline (clickable goal dots jump to replay!) + Transport Bar */}
            <div className="border-t border-white/[0.08] px-3 pb-2.5 pt-2 sm:px-4">
              <div className="relative h-6">
                <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-white/10" />
                <div
                  className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2"
                  style={{ width: `${progressPct}%`, background: homeColor }}
                />
                {visible
                  .filter((e) => e.type === "goal" || e.type === "card" || e.type === "sub" || (e.type === "penalty" && e.outcome === "awarded"))
                  .map((e, i) => {
                    const es = e.sec ?? e.min * 60;
                    const left = `${calcProgress(es, halfEndSec, fullEndSec)}%`;
                    if (e.type === "card") {
                      return (
                        <span
                          key={`tm-${i}`}
                          title={`${formatEventMin(e)} · ${e.text}`}
                          className="absolute top-1/2 h-2.5 w-[5px] -translate-x-1/2 -translate-y-1/2"
                          style={{ left, background: e.red ? "#ef4444" : "#facc15" }}
                        />
                      );
                    }
                    if (e.type === "sub") {
                      return (
                        <span
                          key={`tm-${i}`}
                          title={`${formatEventMin(e)} · ${e.text}`}
                          className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 bg-[#6ee7b7]/80"
                          style={{ left }}
                        />
                      );
                    }
                    if (e.type === "goal") {
                      return (
                        <button
                          key={`tm-${i}`}
                          onClick={() => live.replay && openGoalReplay(es, `${e.score[0]}-${e.score[1]}`)}
                          title={`Gol tekrarını izle · ${formatEventMin(e)} ${e.text}`}
                          className="absolute h-3 w-3 -translate-x-1/2 rounded-full transition hover:scale-125"
                          style={{
                            left,
                            top: e.side === 0 ? "calc(50% - 13px)" : "calc(50% + 4px)",
                            background: e.side === 0 ? homeColor : awayColor,
                            boxShadow: "0 0 0 1.5px #ffffff",
                          }}
                        />
                      );
                    }
                    return (
                      <span
                        key={`tm-${i}`}
                        title={`${formatEventMin(e)} · ${e.text}`}
                        className="absolute h-2 w-2 -translate-x-1/2 rounded-full"
                        style={{
                          left,
                          top: e.side === 0 ? "calc(50% - 10px)" : "calc(50% + 4px)",
                          background: e.side === 0 ? homeColor : awayColor,
                        }}
                      />
                    );
                  })}
                <span
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0a0a0a]"
                  style={{ left: `${progressPct}%` }}
                />
              </div>

              <div className="mb-1.5 flex justify-between text-[8.5px] uppercase tracking-[0.16em] text-white/30">
                <span className="num">0'</span>
                <span className="num">45'</span>
                <span className="num">90'</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  className="btn btn-ghost !px-3 !py-1.5"
                  onClick={() => {
                    if (replayWindow) {
                      setReplayWindow(null);
                      return;
                    }
                    if (!started) {
                      setStarted(true);
                      setPlaying(true);
                    } else {
                      setPlaying((p) => !p);
                    }
                  }}
                  disabled={atFullTime || atHalfTime}
                  title={playing ? "Duraklat (Space)" : "Devam (Space)"}
                >
                  <Icon name={playing ? "pause" : "play"} size={12} />
                </button>

                <div className="seg">
                  {[1, 2, 4, 8].map((s) => (
                    <button key={s} data-active={speed === s} onClick={() => setSpeed(s)} className="seg-item num !px-2.5 !py-1">
                      {s}×
                    </button>
                  ))}
                </div>

                <div className="seg">
                  <button data-active={viewMode === "highlights"} onClick={() => setViewMode("highlights")} className="seg-item !px-2.5 !py-1">
                    Önemli anlar
                  </button>
                  <button data-active={viewMode === "full"} onClick={() => setViewMode("full")} className="seg-item !px-2.5 !py-1">
                    Tam maç
                  </button>
                </div>

                <div className="seg">
                  <button data-active={camera === "broadcast"} onClick={() => setCamera("broadcast")} className="seg-item !px-2.5 !py-1" title="Kamera (C)">
                    Yayın
                  </button>
                  <button data-active={camera === "dynamic"} onClick={() => setCamera("dynamic")} className="seg-item !px-2.5 !py-1" title="Aksiyon kamerası (C)">
                    Dinamik
                  </button>
                  <button data-active={camera === "tactical"} onClick={() => setCamera("tactical")} className="seg-item !px-2.5 !py-1" title="Genel bakış (C)">
                    Taktik
                  </button>
                </div>

                <button
                  className={`btn !px-2.5 !py-1 text-[10.5px] ${showAllNames ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => setShowAllNames((v) => !v)}
                  title="Sahadaki tüm oyuncu isimlerini göster"
                >
                  İsimler
                </button>

                <button
                  className="btn btn-ghost !px-2.5 !py-1"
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

                <button
                  className="btn btn-ghost ml-auto !px-2.5 !py-1 text-[10.5px]"
                  onClick={() => {
                    setReplayWindow(null);
                    setGoalBanner(null);
                    if (!started) setStarted(true);
                    const target = !secondHalfOn && clockSec < halfEndSec ? halfEndSec : fullEndSec;
                    lastAudioSecRef.current = target;
                    clockRef.current = target;
                    setClockSec(target);
                    if (target >= fullEndSec) setSecondHalfOn(true);
                    setPlaying(false);
                  }}
                >
                  {!secondHalfOn && clockSec < halfEndSec ? "Devreye geç" : "Sonuca geç"} <Icon name="skip" size={10} />
                </button>
              </div>
            </div>

            {/* Live Touchline Command Strip */}
            {started && userPlaying && !atFullTime && !atHalfTime && (
              <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] bg-white/[0.02] px-3 py-2 sm:px-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8a8a8a]">
                    Zihniyet · <span className="text-white">{MENTALITIES[liveMentality]}</span>
                  </span>
                  <div className="seg">
                    {[0, 1, 2, 3, 4].map((m) => (
                      <button
                        key={m}
                        data-active={liveMentality === m}
                        onClick={() => handleMentality(m)}
                        className="seg-item num !px-2 !py-0.5 text-[10.5px]"
                        title={MENTALITIES[m]}
                      >
                        {m + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ["push", "Yüklen"],
                      ["press", "Pres"],
                      ["calm", "Sakin"],
                      ["hold", "Koru"],
                    ] as [MatchShout, string][]
                  ).map(([s, label]) => (
                    <button
                      key={s}
                      onClick={() => handleShout(s)}
                      className={`border px-2.5 py-0.5 text-[10.5px] font-semibold transition ${
                        liveShout === s
                          ? "border-white/80 bg-white/15 text-white"
                          : "border-white/12 text-[#b4b4b4] hover:bg-white/[0.06]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  className="btn btn-ghost ml-auto !px-2.5 !py-1 text-[10.5px]"
                  onClick={() => {
                    setPlaying(false);
                    setSubDrawerOpen(true);
                  }}
                >
                  <Icon name="squad" size={12} /> Değişiklik ({myMatchState.subsUsed}/5)
                  {tiredCount > 0 && myMatchState.subsUsed < 5 && (
                    <span className="num ml-1 bg-[#7f1d1d] px-1 text-[9px] text-[#fecaca]">{tiredCount} yorgun</span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── Right Live Tactical Rail ── */}
        <aside className="panel flex flex-col overflow-hidden xl:h-[calc(min(70vh,620px)+118px)] xl:min-h-[508px]">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2">
            <div className="seg w-full">
              {(
                [
                  ["feed", "Akış"],
                  ["stats", "İstatistik"],
                  ["squad", "Kadro"],
                ] as [SideTab, string][]
              ).map(([t, label]) => (
                <button
                  key={t}
                  data-active={sideTab === t}
                  onClick={() => setSideTab(t)}
                  className="seg-item flex-1 text-center"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {sideTab === "feed" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5">
                <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#7e7e7e]">
                  Anlatım ({feedList.length})
                </span>
                <div className="seg">
                  <button data-active={feedFilter === "all"} onClick={() => setFeedFilter("all")} className="seg-item !px-2 !py-0.5 text-[10px]">
                    Tümü
                  </button>
                  <button data-active={feedFilter === "key"} onClick={() => setFeedFilter("key")} className="seg-item !px-2 !py-0.5 text-[10px]">
                    Önemli
                  </button>
                </div>
              </div>
              <div className="max-h-[380px] flex-1 overflow-y-auto p-2 xl:max-h-none">
                {feedList.length === 0 && (
                  <div className="px-3 py-10 text-center text-[11.5px] text-[#8a8a8a]">
                    {started ? "Önemli aksiyon bekleniyor." : "Maçı başlattığında canlı akış burada görünür."}
                  </div>
                )}
                {feedList.map((e, i) => (
                  <div
                    key={`${e.sec ?? e.min}-${e.type}-${i}`}
                    className={`pop-in flex items-start gap-2 border-b border-white/[0.04] px-2 py-1.5 text-[11.5px] ${
                      e.type === "goal" ? "bg-white/[0.04]" : ""
                    }`}
                  >
                    <span className="num w-8 shrink-0 pt-[1px] text-right text-[10px] text-[#7e7e7e]">{formatEventMin(e)}</span>
                    <span
                      className="mt-[5px] h-2 w-[3px] shrink-0"
                      style={{
                        background:
                          e.type === "card"
                            ? e.red
                              ? "#ef4444"
                              : "#facc15"
                            : e.side === 0
                              ? homeColor
                              : awayColor,
                      }}
                    />
                    <span className={`min-w-0 flex-1 leading-snug ${eventTextClass(e)}`}>{e.text}</span>
                    {e.type === "goal" && live.replay && (
                      <button
                        onClick={() => openGoalReplay(e.sec ?? e.min * 60, `${e.score[0]}-${e.score[1]}`)}
                        className="shrink-0 border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] text-white/85 hover:bg-white/15"
                      >
                        Tekrar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sideTab === "stats" && (
            <div className="max-h-[460px] flex-1 space-y-3 overflow-y-auto p-3 xl:max-h-none">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8a8a8a]">
                  <span>Şut haritası</span>
                  <span className="num">{visibleShots.length} şut</span>
                </div>
                <svg viewBox="0 0 105 68" className="block w-full border border-white/10 bg-[#0d1f16]">
                  <rect x="0.3" y="0.3" width="104.4" height="67.4" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
                  <line x1="52.5" y1="0" x2="52.5" y2="68" stroke="rgba(255,255,255,0.16)" strokeWidth="0.5" />
                  <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.5" />
                  <rect x="0" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.5" />
                  <rect x="88.5" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.5" />
                  <rect x="0" y="24.84" width="5.5" height="18.32" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.4" />
                  <rect x="99.5" y="24.84" width="5.5" height="18.32" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.4" />
                  {visibleShots.map((s, i) => {
                    const isP2 = s.sec > halfEndSec;
                    const cx = clamp(isP2 ? 105 - s.x : s.x, 2, 103);
                    const cy = clamp(isP2 ? 68 - s.y : s.y, 2, 66);
                    const color = s.side === 0 ? homeColor : awayColor;
                    const isGoal = s.outcome === "goal";
                    const isSave = s.outcome === "save";
                    const isPost = s.outcome === "woodwork";
                    const rad = clamp(1.5 + s.xg * 4.2, 1.8, 3.8);
                    return (
                      <circle
                        key={`shot-${i}`}
                        cx={cx}
                        cy={cy}
                        r={isGoal ? rad + 0.6 : rad}
                        fill={isGoal || isSave ? color : "transparent"}
                        fillOpacity={isGoal ? 0.95 : 0.55}
                        stroke={isGoal ? "#ffffff" : isPost ? "#facc15" : color}
                        strokeWidth={isGoal ? 0.9 : 0.7}
                        className="cursor-pointer"
                        onClick={() => setSelectedShot(s)}
                      >
                        <title>{`${s.min}' ${s.playerName} · ${shotOutcomeLabel(s.outcome)} (xG ${s.xg.toFixed(2)})`}</title>
                      </circle>
                    );
                  })}
                </svg>

                {selectedShot && (
                  <div className="mt-1.5 flex items-center justify-between border border-white/12 bg-white/[0.04] px-2 py-1 text-[10.5px] text-white">
                    <span className="truncate">
                      <b className="num">{selectedShot.min}'</b> {selectedShot.playerName} · {shotOutcomeLabel(selectedShot.outcome)} (xG{" "}
                      <span className="num">{selectedShot.xg.toFixed(2)}</span>)
                    </span>
                    <button onClick={() => setSelectedShot(null)} className="ml-2 text-[#8a8a8a] hover:text-white">
                      <Icon name="x" size={11} />
                    </button>
                  </div>
                )}

                <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[8.5px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full border border-white" style={{ background: homeColor }} />
                    {shortName(home.name)}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full border border-white" style={{ background: awayColor }} />
                    {shortName(away.name)}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full border border-[#facc15]" />
                    Direk
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full border border-white/40" />
                    Aut/Blok
                  </span>
                </div>
              </div>

              <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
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
                    <div key={label}>
                      <div className="mb-0.5 flex items-center justify-between text-[10.5px]">
                        <span className="num font-semibold text-white">{a}</span>
                        <span className="text-[9px] uppercase tracking-[0.1em] text-[#8a8a8a]">{label}</span>
                        <span className="num font-semibold text-white">{b}</span>
                      </div>
                      <div className="flex h-[5px] gap-1">
                        <div className="flex flex-1 justify-end bg-white/[0.04]">
                          <div className="h-full transition-[width] duration-300" style={{ background: homeColor, width: `${(Number(na) / total) * 100}%` }} />
                        </div>
                        <div className="flex flex-1 bg-white/[0.04]">
                          <div className="h-full transition-[width] duration-300" style={{ background: awayColor, width: `${(Number(nb) / total) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-white/[0.06] pt-2">
                <div className="mb-1 flex justify-between text-[9px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                  <span>Momentum ({shortName(home.name)})</span>
                  <span className="num">%{momentum}</span>
                </div>
                <div className="flex h-[5px] bg-white/[0.06]">
                  <div className="h-full transition-[width] duration-500" style={{ width: `${momentum}%`, background: homeColor }} />
                  <div className="h-full transition-[width] duration-500" style={{ width: `${100 - momentum}%`, background: awayColor }} />
                </div>
              </div>
            </div>
          )}

          {sideTab === "squad" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-1 border-b border-white/[0.06] px-3 py-1.5">
                <div className="seg w-full">
                  <button data-active={squadSide === 0} onClick={() => setSquadSide(0)} className="seg-item flex-1 truncate text-center">
                    {shortName(home.name)}
                  </button>
                  <button data-active={squadSide === 1} onClick={() => setSquadSide(1)} className="seg-item flex-1 truncate text-center">
                    {shortName(away.name)}
                  </button>
                </div>
              </div>

              {(() => {
                const isUserTeam = userPlaying && squadSide === mySide;
                const baseIds = squadSide === 0 ? homeStarterIds : awayStarterIds;
                const ratings = squadSide === 0 ? live.ratings.home : live.ratings.away;
                const st = squadSide === 0 ? homeMatchState : awayMatchState;
                const listIds = [...new Set([...baseIds, ...st.onPitch])];
                return (
                  <div className="max-h-[420px] flex-1 overflow-y-auto p-3 xl:max-h-none">
                    <div className="mb-1.5 flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-[#7e7e7e]">
                      <span>İlk 11 · {(squadSide === 0 ? homeT : awayT).formation}</span>
                      <span>{atFullTime ? "Reyting" : "Kondisyon"}</span>
                    </div>
                    {listIds.map((id) => {
                      const p = career.players[id];
                      if (!p) return null;
                      const g = goalsBy.get(id) ?? 0;
                      const as = assistsBy.get(id) ?? 0;
                      const subInfo = (live.subs ?? []).find((s) => s.side === squadSide && s.sec <= clockSec && (s.inId === id || s.outId === id));
                      const estCond = clamp(
                        Math.round(condition(p) * 100 - (clockSec / Math.max(1, fullEndSec)) * (p.line === "GK" ? 10 : 38)),
                        22,
                        100,
                      );
                      const isTiredStarter = isUserTeam && started && !atFullTime && !atHalfTime && st.onPitch.includes(id) && estCond < 65 && myMatchState.subsUsed < 5;

                      return (
                        <div key={id} className="flex items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 text-[11px]">
                          <span className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="num w-6 shrink-0 text-[9.5px] text-[#7e7e7e]">{p.pos}</span>
                            <span className={`truncate ${st.subbedOff.has(id) ? "text-[#7a7a7a] line-through" : "text-[#e6e6e6]"}`}>
                              {p.name}
                            </span>
                            {g > 0 && <span className="num shrink-0 bg-white/10 px-1 text-[9px] font-bold text-white">{g}G</span>}
                            {as > 0 && <span className="num shrink-0 bg-white/5 px-1 text-[9px] text-[#b4b4b4]">{as}A</span>}
                            {subInfo && (
                              <span className="num shrink-0 text-[9px] text-[#6ee7b7]">
                                {subInfo.inId === id ? `↑${subInfo.min}'` : `↓${subInfo.min}'`}
                              </span>
                            )}
                            {st.redCarded.has(id) && <span className="h-2.5 w-1.5 shrink-0 bg-[#ef4444]" title="Kırmızı kart" />}
                          </span>

                          <span className="flex shrink-0 items-center gap-1.5">
                            {isTiredStarter && (
                              <button
                                onClick={() => {
                                  setSubOutId(id);
                                  setPlaying(false);
                                  setSubDrawerOpen(true);
                                }}
                                className="border border-white/20 bg-white/5 px-1.5 py-0.5 text-[9px] text-white hover:bg-white/15"
                              >
                                Değiştir
                              </button>
                            )}
                            {atFullTime && ratings[id] !== undefined ? (
                              <RatingChip value={ratings[id]} />
                            ) : (
                              <span className="flex items-center gap-1" title={`Tahmini kondisyon %${estCond}`}>
                                <span className="h-1 w-7 overflow-hidden bg-white/10">
                                  <span
                                    className="block h-full"
                                    style={{
                                      width: `${estCond}%`,
                                      background: estCond > 78 ? "#e8e8e8" : estCond > 60 ? "#e0c15a" : "#ef4444",
                                    }}
                                  />
                                </span>
                                <span className="num w-7 text-right text-[9.5px] text-[#9a9a9a]">{estCond}%</span>
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}

                    {st.remainingBench.length > 0 && (
                      <div className="mt-2.5 border-t border-white/[0.06] pt-2">
                        <div className="mb-1 text-[9px] uppercase tracking-[0.12em] text-[#7e7e7e]">Yedekler</div>
                        <div className="space-y-1">
                          {st.remainingBench.map((id) => {
                            const p = career.players[id];
                            if (!p) return null;
                            return (
                              <div key={id} className="flex items-center justify-between text-[10.5px] text-[#9a9a9a]">
                                <span className="truncate">
                                  <span className="num mr-1.5 text-[9px] text-[#6e6e6e]">{p.pos}</span>
                                  {p.name}
                                </span>
                                <span className="num text-[10px] text-[#b8b8b8]">{p.ca}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

type MatchResultScorer = { playerId: string; assistId?: string; side: 0 | 1; min: number; sec?: number; penalty?: boolean };

function upperBound(sorted: number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function formatClockDetailed(sec: number, halfEndSec: number): string {
  const pad = (n: number) => String(Math.max(0, n)).padStart(2, "0");
  if (sec <= 2700) {
    return `${pad(Math.floor(sec / 60))}:${pad(Math.floor(sec % 60))}`;
  }
  if (sec <= halfEndSec) {
    const ex = sec - 2700;
    return `45+${pad(Math.floor(ex / 60))}:${pad(Math.floor(ex % 60))}`;
  }
  const p2 = sec - halfEndSec;
  if (p2 <= 2700) {
    return `${pad(45 + Math.floor(p2 / 60))}:${pad(Math.floor(p2 % 60))}`;
  }
  const ex = p2 - 2700;
  return `90+${pad(Math.floor(ex / 60))}:${pad(Math.floor(ex % 60))}`;
}

function formatClockShort(sec: number, halfEndSec: number): string {
  if (sec <= 2700) return `${Math.floor(sec / 60)}'`;
  if (sec <= halfEndSec) return `45+${Math.max(1, Math.ceil((sec - 2700) / 60))}'`;
  const p2 = sec - halfEndSec;
  if (p2 <= 2700) return `${45 + Math.ceil(p2 / 60)}'`;
  return `90+${Math.max(1, Math.ceil((p2 - 2700) / 60))}'`;
}

function formatEventMin(e: MatchEvent): string {
  return e.added ? `${e.min}+${e.added}'` : `${e.min}'`;
}

function calcProgress(sec: number, halfEndSec: number, fullEndSec: number): number {
  if (sec <= halfEndSec) return clamp((sec / Math.max(1, halfEndSec)) * 50, 0, 50);
  return clamp(50 + ((sec - halfEndSec) / Math.max(1, fullEndSec - halfEndSec)) * 50, 50, 100);
}

function shotOutcomeLabel(o: MatchShot["outcome"]): string {
  switch (o) {
    case "goal":
      return "Gol";
    case "save":
      return "Kurtarış";
    case "woodwork":
      return "Direk";
    case "blocked":
      return "Bloke";
    default:
      return "Aut";
  }
}

function RatingChip({ value }: { value: number }) {
  const color = value >= 7.5 ? "#34d399" : value >= 6.6 ? "#e8e8e8" : value >= 6 ? "#e0c15a" : "#9c9c9c";
  return (
    <span
      className="num inline-flex items-center justify-center px-1.5 text-[10px] font-bold"
      style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 34%, transparent)` }}
    >
      {value.toFixed(1)}
    </span>
  );
}

function pitchPlayers(lineup: string[], career: { players: Record<string, { name: string; pos: string }> }): PitchPlayer[] {
  const used = new Set<number>();
  return lineup.map((id, i) => {
    const p = career.players[id];
    let num = i + 1;
    if (p?.pos === "GK" && i === 0) num = 1;
    while (used.has(num)) num++;
    used.add(num);
    return { name: p?.name ?? "", num: String(num), role: p?.pos ?? "", line: p?.pos === "GK" ? "GK" : "OUT" };
  });
}

function eventTextClass(e: MatchEvent) {
  if (e.type === "goal") return "font-semibold text-white";
  if (e.type === "penalty") return "font-semibold text-[#e6e6e6]";
  if (e.type === "card") return e.red ? "font-semibold text-[#f87171]" : "text-[#fde047]";
  if (e.type === "woodwork") return "font-medium text-[#eab308]";
  return "text-[#cbd5e1]";
}
