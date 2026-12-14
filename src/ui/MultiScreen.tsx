import { useEffect, useRef, useState, type ReactNode } from "react";
import Peer from "peerjs";
import { useGame } from "../game/store";
import { playSecondHalf, simulateMatch } from "../game/match";
import { autoLineup, sortTable } from "../game/core";
import { FORMATIONS, MENTALITIES, formationById } from "../game/formations";
import type { Career, GPlayer, MatchDecision, MatchShout, TableRow, Tactics } from "../types";
import { Icon } from "./icons";
import Shell from "./Shell";
import Home from "./Home";
import Squad from "./Squad";
import TacticsScreen from "./Tactics";
import Training from "./Training";
import Morale from "./Morale";
import Transfers from "./Transfers";
import Fixtures from "./Fixtures";
import Club from "./Club";
import Inbox from "./Inbox";
import News from "./News";
import MatchScreen from "./MatchScreen";

type Player = { peer: string; manager: string; clubId: string; host?: boolean };
type WeekResult = { home: string; away: string; hg: number; ag: number };
/** A player's own club as he sees it: squad, tactics and formation. */
type ClubState = { clubId: string; tactics: Tactics; players: GPlayer[] };
type HalfPlan = { outId?: string | null; inId?: string | null; shout?: MatchShout | null; mentality?: number; pressing?: number; tempo?: number };

/** A paused multiplayer league, kept in the browser. */
type SavedSession = {
  leagueId: string;
  round: number;
  lastRound: number;
  rows: Record<string, TableRow>;
  weekResults: WeekResult[];
  players: { manager: string; clubId: string }[];
  savedAt: string;
};

const SESSION_KEY = "touchline.mp.session";

function readSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SavedSession) : null;
  } catch {
    return null;
  }
}

function writeSession(s: SavedSession | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage is optional */
  }
}
type GoalNote = { min: number; side: 0 | 1; text: string };
type MatchNote = { fixtureId: string; hg: number; ag: number; goals: GoalNote[] };

type LiveEntry = {
  clubId: string;
  manager: string;
  fixtureId: string | null;
  opponent: string;
  home: boolean;
  hg: number | null;
  ag: number | null;
  played: boolean;
};

type Msg =
  | { type: "pick"; leagueId: string }
  | { type: "club"; clubId: string; manager: string }
  | { type: "roster"; players: Player[]; leagueId: string }
  | { type: "start"; round: number }
  | { type: "result"; fixtureId: string; hg: number; ag: number; goals: GoalNote[]; state?: ClubState; half?: HalfPlan; decisions?: MatchDecision[] }
  | { type: "week"; round: number; results: WeekResult[]; table: Record<string, TableRow> }
  | { type: "ready"; fixtureId: string; clubId: string; tactics: { formation: string; mentality: number } | null; state?: ClubState }
  | { type: "match"; fixtureId: string; hg: number; ag: number; goals: GoalNote[] }
  | { type: "reset"; table: Record<string, TableRow> }
  | { type: "live"; round: number; entries: LiveEntry[] }
  | { type: "final" }
  | { type: "info"; text: string };

const MAX_PLAYERS = 4;

const emptyRow = (clubId: string): TableRow => ({ clubId, pl: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });

function applyRow(t: TableRow, gf: number, ga: number) {
  t.pl++;
  t.gf += gf;
  t.ga += ga;
  if (gf > ga) { t.w++; t.pts += 3; t.form.push("W"); }
  else if (gf === ga) { t.d++; t.pts += 1; t.form.push("D"); }
  else { t.l++; t.form.push("L"); }
  t.form = t.form.slice(-5);
}

/** The lobby page frame. It has no in-game menu: multiplayer is not a club screen. */
function Lobby({ children, onExit }: { children: ReactNode; onExit: () => void }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#e8e8e8]/10 blur-[120px]" />
      <div className="relative mx-auto max-w-[980px] px-4 py-8 sm:px-6">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="display text-[20px] leading-none text-white">Touchline</span>
            <span className="text-[8.5px] font-semibold uppercase tracking-[0.22em] text-white/35">Multiplayer</span>
          </div>
          <button className="btn btn-ghost !px-3 !py-1 text-[11px]" onClick={onExit}>
            <Icon name="arrowRight" size={11} className="rotate-180" /> Lobiye dön
          </button>
        </header>
        {children}
        <p className="mt-3 text-center text-[10px] text-[#7e7e7e]">
          Bu lobi kariyer kaydına dokunmaz. Multiplayer açıkken hile komutları çalışmaz.
        </p>
      </div>
    </div>
  );
}

export default function MultiScreen() {
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const live = useGame((s) => s.live);
  const exitMultiplayer = useGame((s) => s.exitMultiplayer);
  const setMultiplayer = useGame((s) => s.setMultiplayer);
  const setMpSend = useGame((s) => s.setMpSend);

  const [role, setRole] = useState<"idle" | "host" | "join">("idle");
  const [code, setCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState("");
  const [connected, setConnected] = useState(false);
  const [phase, setPhase] = useState<"lobby" | "leagues" | "pick" | "league" | "final">("lobby");
  const [leagueId, setLeagueId] = useState("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [myClub, setMyClub] = useState("");
  const [round, setRound] = useState(1);
  const [rows, setRows] = useState<Record<string, TableRow>>({});
  const [myResult, setMyResult] = useState<MatchNote | null>(null);
  const [weekResults, setWeekResults] = useState<WeekResult[]>([]);
  const [lastRound, setLastRound] = useState(0);
  const [tacticsOpen, setTacticsOpen] = useState(false);
  const [waitingHost, setWaitingHost] = useState(false);
  const [liveEntries, setLiveEntries] = useState<LiveEntry[]>([]);
  const [saved, setSaved] = useState<SavedSession | null>(() => readSession());

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<ReturnType<Peer["connect"]> | null>(null);
  const connsRef = useRef<Map<string, ReturnType<Peer["connect"]>>>(new Map());
  const roleRef = useRef<"idle" | "host" | "join">("idle");
  const leagueRef = useRef("");
  const myClubRef = useRef("");
  const playersRef = useRef<Player[]>([]);
  const roundRef = useRef(1);
  const rowsRef = useRef<Record<string, TableRow>>({});
  const resultsRef = useRef<Map<string, MatchNote>>(new Map());
  /** Clubs that pressed "play" for the current round. */
  const readyRef = useRef<Set<string>>(new Set());
  /** Tactics sent by guests, used by the host for player-vs-player matches. */
  const guestTacticsRef = useRef<Map<string, { formation: string; mentality: number }>>(new Map());
  /** Fixture this player is already playing. Stops a second match in the same week. */
  const playingRef = useRef<string | null>(null);
  /** Squad and tactics of each guest, as the guest sees them. */
  const guestStatesRef = useRef<Map<string, ClubState>>(new Map());
  /** The player's club before kick-off, used by the host to check a score. */
  const preHalfRef = useRef<ClubState | null>(null);
  /** Waits for a slow player, then plays his match for him. */
  const idleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A saved league that the host reopened. */
  const resumeRef = useRef<SavedSession | null>(null);
  /** Fixture the player is watching now, reported to the room when the match ends. */
  const watchFxRef = useRef<string | null>(null);
  const lastLiveRef = useRef<ReturnType<typeof useGame.getState>["live"]>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    return () => {
      if (idleRef.current) clearTimeout(idleRef.current);
      peerRef.current?.destroy();
      setMultiplayer(false, false);
      setMpSend(null);
    };
  }, []);

  const setPlayersBoth = (list: Player[]) => {
    playersRef.current = list;
    setPlayers(list);
  };

  const sendToAll = (msg: Msg) => {
    for (const conn of connsRef.current.values()) conn.send(msg);
  };

  const send = (msg: Msg) => {
    if (roleRef.current === "host") sendToAll(msg);
    else connRef.current?.send(msg);
  };

  const leave = () => {
    if (idleRef.current) clearTimeout(idleRef.current);
    idleRef.current = null;
    resumeRef.current = null;
    try {
      connRef.current?.close();
    } catch {
      // already closed
    }
    for (const conn of connsRef.current.values()) {
      try {
        conn.close();
      } catch {
        // already closed
      }
    }
    connsRef.current.clear();
    peerRef.current?.destroy();
    peerRef.current = null;
    connRef.current = null;
    setRole("idle");
    setPhase("lobby");
    setConnected(false);
    setCode("");
    setJoinCode("");
    setStatus("");
    setLeagueId("");
    setRows({});
    setPlayers([]);
    setMyClub("");
    setRound(1);
    setMyResult(null);
    setWeekResults([]);
    setTacticsOpen(false);
    exitMultiplayer();
  };

  const startHost = (session?: SavedSession) => {
    if (!career) return;
    setRole("host");
    roleRef.current = "host";
    resumeRef.current = session ?? null;
    setMultiplayer(true, true);
    const peer = new Peer();
    peerRef.current = peer;
    peer.on("open", (id) => {
      setCode(id);
      if (session) {
        // Reopen a paused league: same table, same week.
        leagueRef.current = session.leagueId;
        setLeagueId(session.leagueId);
        rowsRef.current = session.rows;
        setRows(session.rows);
        setWeekResults(session.weekResults);
        setLastRound(session.lastRound);
        roundRef.current = session.round;
        setRound(session.round);
        syncTableToCareer(session.rows);
        setPhase("pick");
        setStatus(`Kayıtlı lig açıldı: ${session.round}. hafta. Kulübünü yeniden seç.`);
      } else {
        setPhase("leagues");
        setStatus("Oda hazır. Kodu arkadaşlarına ver.");
      }
    });
    peer.on("connection", (conn) => {
      connsRef.current.set(conn.peer, conn);
      conn.on("data", (raw) => handleMsg(raw as Msg, conn.peer));
      conn.on("open", () => {
        setConnected(true);
        setStatus("Bağlandı. Oda kodunu arkadaşlarına ver.");
        // Late joiners need the room state.
        conn.send({ type: "roster", players: playersRef.current, leagueId: leagueRef.current });
        if (leagueRef.current) conn.send({ type: "pick", leagueId: leagueRef.current });
      });
      conn.on("close", () => {
        connsRef.current.delete(conn.peer);
        const left = playersRef.current.find((p) => p.peer === conn.peer);
        setPlayersBoth(playersRef.current.filter((p) => p.peer !== conn.peer));
        if (left) {
          setStatus(`${left.manager} odadan çıktı.`);
          sendToAll({ type: "info", text: `${left.manager} odadan çıktı.` });
          sendToAll({ type: "roster", players: playersRef.current, leagueId: leagueRef.current });
          // Do not leave his match unplayed forever.
          const fx = fixtureFor(leagueRef.current, roundRef.current, left.clubId);
          if (fx && phaseRef.current !== "lobby") {
            simulateLeftover(fx);
            maybeFinalize();
          }
        }
      });
    });
  };

  const startJoin = () => {
    if (!career || !joinCode.trim()) return;
    setRole("join");
    roleRef.current = "join";
    setMultiplayer(true, false);
    const peer = new Peer();
    peerRef.current = peer;
    peer.on("open", () => {
      const conn = peer.connect(joinCode.trim());
      connRef.current = conn;
      conn.on("data", (raw) => handleMsg(raw as Msg, "host"));
      conn.on("open", () => {
        setConnected(true);
        setStatus("Bağlandı. Ev sahibi ligi seçecek.");
        conn.send({ type: "club", clubId: "", manager: career.manager });
      });
      conn.on("close", () => setStatus("Bağlantı kapandı."));
      conn.on("error", () => setStatus("Bağlantı hatası. Oda kodunu kontrol et."));
    });
    peer.on("error", (err) => setStatus("Bağlantı hatası: " + err.message));
  };

  // Read the live state: handlers keep the closure of the first render.
  const now = () => useGame.getState().career;

  const fixtureFor = (lid: string, r: number, club: string) => {
    const c = now();
    if (!c || !lid || !club) return undefined;
    return c.fixtures.find((f) => f.leagueId === lid && f.round === r && (f.home === club || f.away === club));
  };

  const fixturesOfRound = (lid: string, r: number) => {
    const c = now();
    if (!c) return [];
    return c.fixtures.filter((f) => f.leagueId === lid && f.round === r);
  };

  const roundsOf = (lid: string) => {
    const c = now();
    if (!c || !lid) return 0;
    return c.fixtures.reduce((m, f) => (f.leagueId === lid ? Math.max(m, f.round) : m), 0);
  };

  const totalRounds = roundsOf(leagueId);

  const fillRows = (lid: string): Record<string, TableRow> => {
    const r: Record<string, TableRow> = {};
    const lg = now()?.leagues[lid];
    if (lg) for (const id of lg.clubIds) r[id] = emptyRow(id);
    return r;
  };

  /** Host: play a club's match without an owner result (left the room or did not play). */
  const simulateLeftover = (fx: { id: string; home: string; away: string }) => {
    if (resultsRef.current.has(fx.id)) return;
    const c = now();
    const full = c?.fixtures.find((f) => f.id === fx.id);
    if (!c || !full) return;
    const res = simulateMatch(c, full, { detailed: true });
    resultsRef.current.set(fx.id, { fixtureId: fx.id, hg: res.hg, ag: res.ag, goals: goalNotes(res) });
  };

  /** Host: play the matches of everyone who has not played yet. */
  const playLeftovers = () => {
    if (roleRef.current !== "host") return;
    const lid = leagueRef.current;
    const r = roundRef.current;
    for (const p of playersRef.current) {
      const fx = fixtureFor(lid, r, p.clubId);
      if (fx && !resultsRef.current.has(fx.id)) simulateLeftover(fx);
    }
    broadcastLive();
    maybeFinalize();
  };

  /** A player who is idle too long does not block the group. */
  const armIdle = () => {
    if (idleRef.current) clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => playLeftovers(), 180000);
  };

  /** The club as this player sees it: squad, tactics and formation. */
  const myClubState = (): ClubState | null => {
    const c = now();
    const club = myClubRef.current;
    if (!c || !club) return null;
    const t = c.tactics[club];
    if (!t) return null;
    return {
      clubId: club,
      tactics: structuredClone(t),
      players: Object.values(c.players).filter((p) => p.clubId === club),
    };
  };

  /** Host: use the sender's own squad and tactics for his club. */
  const applyClubState = (career: Career, st: ClubState) => {
    for (const p of st.players) career.players[p.id] = p;
    const t = career.tactics[st.clubId];
    if (t) Object.assign(t, structuredClone(st.tactics));
  };

  /** Keep the game table equal to the multiplayer table. */
  const syncTableToCareer = (table: Record<string, TableRow>) => {
    const lid = leagueRef.current;
    if (!lid) return;
    useGame.getState().updateMpCareer((c) => {
      c.tables[lid] = structuredClone(table);
    });
  };

  const saveSession = (opts: { round: number; lastRound: number; weekResults: WeekResult[] }) => {
    const lid = leagueRef.current;
    if (!lid) return;
    const s: SavedSession = {
      leagueId: lid,
      round: opts.round,
      lastRound: opts.lastRound,
      rows: rowsRef.current,
      weekResults: opts.weekResults,
      players: playersRef.current.map((p) => ({ manager: p.manager, clubId: p.clubId })),
      savedAt: new Date().toISOString(),
    };
    writeSession(s);
    setSaved(s);
  };

  /** Keep the temporary career in sync: the fixture list shows the week's scores. */
  const markWeekPlayed = (r: number, results: WeekResult[]) => {
    const lid = leagueRef.current;
    useGame.getState().updateMpCareer((c) => {
      for (const x of results) {
        const f = c.fixtures.find(
          (y) => y.leagueId === lid && y.round === r && y.home === x.home && y.away === x.away,
        );
        if (f) {
          f.played = true;
          f.hg = x.hg;
          f.ag = x.ag;
        }
      }
    });
  };

  const finishWeek = () => {
    const c0 = now();
    if (!c0) return;
    const lid = leagueRef.current;
    const played = roundRef.current;
    const fixtures = fixturesOfRound(lid, played);
    const next: Record<string, TableRow> = { ...rowsRef.current };
    const results: WeekResult[] = [];
    for (const fx of fixtures) {
      let hg: number;
      let ag: number;
      const mine = resultsRef.current.get(fx.id);
      if (mine) {
        hg = mine.hg;
        ag = mine.ag;
      } else {
        // The other matches run through the same engine as a watched match.
        const sim = simulateMatch(c0, fx);
        hg = sim.hg;
        ag = sim.ag;
      }
      if (!next[fx.home]) next[fx.home] = emptyRow(fx.home);
      if (!next[fx.away]) next[fx.away] = emptyRow(fx.away);
      applyRow(next[fx.home], hg, ag);
      applyRow(next[fx.away], ag, hg);
      results.push({ home: fx.home, away: fx.away, hg, ag });
    }
    rowsRef.current = next;
    resultsRef.current = new Map();
    readyRef.current = new Set();
    guestTacticsRef.current = new Map();
    guestStatesRef.current = new Map();
    playingRef.current = null;
    setWaitingHost(false);
    setRows(next);
    setWeekResults(results);
    setLastRound(played);
    setMyResult(null);
    const upcoming = played + 1;
    roundRef.current = upcoming;
    setRound(upcoming);
    send({ type: "week", round: played, results, table: next });
    markWeekPlayed(played, results);
    syncTableToCareer(next);
    if (fixtures.length === 0 || upcoming > roundsOf(lid)) {
      setPhase("final");
      send({ type: "final" });
    } else {
      broadcastLive();
      armIdle();
    }
    saveSession({ round: upcoming, lastRound: played, weekResults: results });
  };

  /** Two players in the same fixture: only the host plays it out. */
  const isPvp = (fx: { home: string; away: string }) =>
    playersRef.current.filter((p) => p.clubId === fx.home || p.clubId === fx.away).length >= 2;

  const goalNotes = (res: { events: { type: string; text: string; min: number; side: 0 | 1 }[] }) =>
    res.events
      .filter((e) => e.type === "goal")
      .map((e) => ({ min: e.min, side: e.side, text: e.text }));

  useEffect(() => {
    if (live) lastLiveRef.current = live;
  }, [live]);

  /** After a watched match, report its score to the room. */
  useEffect(() => {
    if (screen === "match") return;
    const fixtureId = watchFxRef.current;
    if (!fixtureId) return;
    watchFxRef.current = null;
    const l = lastLiveRef.current;
    if (!l) return;
    const note: MatchNote = { fixtureId, hg: l.hg, ag: l.ag, goals: goalNotes(l) };
    resultsRef.current.set(fixtureId, note);
    setMyResult(note);
    if (roleRef.current === "join") {
      // The host checks the score with the same squad and the same live/half decisions.
      const state = preHalfRef.current ?? undefined;
      const half = useGame.getState().mpHalfGuest ?? undefined;
      const decisions = useGame.getState().mpDecisions;
      send({ type: "result", ...note, state, half, decisions });
      setStatus("Sonucun gönderildi. Diğer oyuncular bekleniyor…");
    } else {
      const fx = now()?.fixtures.find((f) => f.id === fixtureId);
      // A match between two players must reach both sides with the same score.
      if (fx && isPvp(fx)) sendToAll({ type: "match", ...note });
      broadcastLive();
      maybeFinalize();
    }
  }, [screen]);

  /** Host: build the week board (who played, who waits) and send it to everyone. */
  const broadcastLive = () => {
    if (roleRef.current !== "host") return;
    const lid = leagueRef.current;
    const r = roundRef.current;
    const entries: LiveEntry[] = playersRef.current.map((p) => {
      const fx = fixtureFor(lid, r, p.clubId);
      const res = fx ? resultsRef.current.get(fx.id) : undefined;
      return {
        clubId: p.clubId,
        manager: p.manager,
        fixtureId: fx?.id ?? null,
        opponent: fx ? (fx.home === p.clubId ? fx.away : fx.home) : "",
        home: fx ? fx.home === p.clubId : false,
        hg: res ? res.hg : null,
        ag: res ? res.ag : null,
        played: !!res,
      };
    });
    setLiveEntries(entries);
    sendToAll({ type: "live", round: r, entries });
  };

  /** Host only: the host watches a player-vs-player fixture and shares the score. */
  const resolvePvp = (fixtureId: string) => {
    if (roleRef.current !== "host" || resultsRef.current.has(fixtureId)) return;
    const c = now();
    const fx = c?.fixtures.find((f) => f.id === fixtureId);
    if (!c || !fx) return;
    if (watchFxRef.current === fixtureId) return;
    const owners = playersRef.current.filter((p) => p.clubId === fx.home || p.clubId === fx.away);
    if (owners.length < 2) return;
    if (!owners.every((o) => readyRef.current.has(o.clubId))) return;

    // Both guests play with their own squad and tactics, not the host's copy.
    useGame.getState().updateMpCareer((next) => {
      for (const st of guestStatesRef.current.values()) applyClubState(next, st);
      for (const [club, t] of guestTacticsRef.current) {
        if (guestStatesRef.current.has(club)) continue;
        const tc = next.tactics[club];
        if (!tc) continue;
        if (t.formation && t.formation !== tc.formation) {
          tc.formation = t.formation;
          const { lineup, bench } = autoLineup(next, club, t.formation);
          tc.lineup = lineup;
          tc.bench = bench;
        }
        tc.mentality = t.mentality;
      }
    });

    const res = simulateMatch(useGame.getState().career!, fx, { detailed: true });
    watchFxRef.current = fixtureId;
    lastLiveRef.current = res;
    setWaitingHost(true);
    useGame.setState({ live: res, liveFixture: fx, screen: "match", mpDecisions: [] });
  };

  const maybeFinalize = () => {
    if (roleRef.current !== "host") return;
    const lid = leagueRef.current;
    const r = roundRef.current;
    const fixtures = fixturesOfRound(lid, r);
    const owners = playersRef.current;
    if (!fixtures.length) {
      finishWeek();
      return;
    }
    const need = fixtures.filter((fx) => owners.some((p) => p.clubId === fx.home || p.clubId === fx.away));
    if (need.every((fx) => resultsRef.current.has(fx.id))) {
      finishWeek();
      return;
    }
    const ready = owners.filter((p) => {
      const mine = fixtureFor(lid, r, p.clubId);
      return !mine || resultsRef.current.has(mine.id);
    });
    setStatus(`${ready.length}/${owners.length} oyuncu maçını oynadı.`);
  };

  const handleMsg = (msg: Msg, from: string) => {
    if (msg.type === "pick") {
      leagueRef.current = msg.leagueId;
      setLeagueId(msg.leagueId);
      rowsRef.current = fillRows(msg.leagueId);
      setRows(rowsRef.current);
      setPhase("pick");
      setStatus("Ev sahibi ligi seçti. Bir kulüp seç.");
    } else if (msg.type === "club") {
      if (roleRef.current !== "host") return;
      if (!msg.clubId) {
        connsRef.current.get(from)?.send({ type: "roster", players: playersRef.current, leagueId: leagueRef.current });
        return;
      }
      const taken = playersRef.current.some((p) => p.clubId === msg.clubId);
      if (taken || playersRef.current.length >= MAX_PLAYERS) {
        connsRef.current.get(from)?.send({ type: "info", text: taken ? "Bu kulüp alındı." : "Oda dolu." });
        connsRef.current.get(from)?.send({ type: "roster", players: playersRef.current, leagueId: leagueRef.current });
        return;
      }
      const list = [...playersRef.current, { peer: from, manager: msg.manager || "Misafir", clubId: msg.clubId }];
      setPlayersBoth(list);
      sendToAll({ type: "roster", players: list, leagueId: leagueRef.current });
    } else if (msg.type === "roster") {
      setPlayersBoth(msg.players);
      if (msg.leagueId && msg.leagueId !== leagueRef.current) {
        leagueRef.current = msg.leagueId;
        setLeagueId(msg.leagueId);
      }
      if (roleRef.current === "join" && msg.leagueId) setPhase("pick");
    } else if (msg.type === "start") {
      roundRef.current = msg.round;
      setRound(msg.round);
      rowsRef.current = fillRows(leagueRef.current);
      setRows(rowsRef.current);
      setPhase("league");
      setStatus("");
      useGame.getState().go("home");
    } else if (msg.type === "result") {
      if (roleRef.current !== "host") return;
      const c = now();
      const fx = c?.fixtures.find((f) => f.id === msg.fixtureId);
      // Player-vs-player scores come from the host only.
      if (fx && isPvp(fx)) return;
      if (resultsRef.current.has(msg.fixtureId)) return;
      let note: MatchNote = { fixtureId: msg.fixtureId, hg: msg.hg, ag: msg.ag, goals: msg.goals };
      // The host plays the same match with the sender's own squad. A faked
      // score does not match and the host's score is used.
      if (c && fx && msg.state) {
        const clone = structuredClone(c);
        clone.clubId = msg.state.clubId;
        applyClubState(clone, msg.state);
        let check = simulateMatch(clone, fx, {
          detailed: true,
          decisions: msg.decisions,
          autoSubHome: fx.home !== msg.state.clubId,
          autoSubAway: fx.away !== msg.state.clubId,
        });
        if (msg.half && !msg.decisions?.some((d) => d.atHalfTime)) {
          check = playSecondHalf(clone, check, fx, msg.half, msg.state.clubId);
        }
        if (check.hg !== msg.hg || check.ag !== msg.ag) {
          note = { fixtureId: msg.fixtureId, hg: check.hg, ag: check.ag, goals: goalNotes(check) };
          sendToAll({ type: "match", ...note });
          sendToAll({ type: "info", text: "Skor doğrulanamadı. Maç ev sahibi tarafından yeniden oynatıldı." });
        }
        useGame.getState().updateMpCareer((next) => applyClubState(next, msg.state!));
      }
      resultsRef.current.set(msg.fixtureId, note);
      broadcastLive();
      maybeFinalize();
    } else if (msg.type === "ready") {
      if (roleRef.current !== "host") return;
      if (msg.state) guestStatesRef.current.set(msg.clubId, msg.state);
      if (msg.tactics) guestTacticsRef.current.set(msg.clubId, msg.tactics);
      readyRef.current.add(msg.clubId);
      resolvePvp(msg.fixtureId);
      broadcastLive();
    } else if (msg.type === "match") {
      const fx = now()?.fixtures.find((f) => f.id === msg.fixtureId);
      if (fx && (fx.home === myClubRef.current || fx.away === myClubRef.current)) {
        setMyResult({ fixtureId: msg.fixtureId, hg: msg.hg, ag: msg.ag, goals: msg.goals });
        setStatus("");
      }
      setWaitingHost(false);
    } else if (msg.type === "live") {
      setLiveEntries(msg.entries);
    } else if (msg.type === "week") {
      rowsRef.current = msg.table;
      setRows(msg.table);
      setWeekResults(msg.results);
      setLastRound(msg.round);
      setMyResult(null);
      playingRef.current = null;
      roundRef.current = msg.round + 1;
      setRound(msg.round + 1);
      setStatus("");
      setWaitingHost(false);
      setPhase("league");
      // Store the scores in the game career so the fixture list shows them.
      markWeekPlayed(msg.round, msg.results);
      syncTableToCareer(msg.table);
    } else if (msg.type === "reset") {
      const lid = leagueRef.current;
      useGame.getState().updateMpCareer((next) => {
        for (const f of next.fixtures) {
          if (f.leagueId !== lid) continue;
          f.played = false;
          f.hg = 0;
          f.ag = 0;
        }
        next.tables[lid] = structuredClone(msg.table);
      });
      rowsRef.current = msg.table;
      setRows(msg.table);
      setWeekResults([]);
      setLastRound(0);
      setMyResult(null);
      playingRef.current = null;
      roundRef.current = 1;
      setRound(1);
      setStatus("");
      setWaitingHost(false);
      setPhase("league");
      useGame.getState().go("home");
    } else if (msg.type === "final") {
      setPhase("final");
    } else if (msg.type === "info") {
      setStatus(msg.text);
    }
  };

  const pickLeague = (lid: string) => {
    leagueRef.current = lid;
    setLeagueId(lid);
    rowsRef.current = fillRows(lid);
    setRows(rowsRef.current);
    setPhase("pick");
    sendToAll({ type: "pick", leagueId: lid });
  };

  /** The multiplayer club is the club the player manages in every screen. */
  const bindClub = (club: string) => {
    useGame.getState().updateMpCareer((c) => {
      c.clubId = club;
      c.leagueId = c.clubs[club]?.leagueId ?? c.leagueId;
    });
  };

  const pickHostClub = (club: string) => {
    myClubRef.current = club;
    setMyClub(club);
    bindClub(club);
    const list = [...playersRef.current.filter((p) => p.peer !== "host"), { peer: "host", manager: career?.manager ?? "Ev sahibi", clubId: club, host: true }];
    setPlayersBoth(list);
    sendToAll({ type: "roster", players: list, leagueId: leagueRef.current });
  };

  const pickGuestClub = (club: string) => {
    myClubRef.current = club;
    setMyClub(club);
    bindClub(club);
    connRef.current?.send({ type: "club", clubId: club, manager: career?.manager ?? "Misafir" });
  };

  const startLeague = () => {
    const s = resumeRef.current;
    const startRound = s?.round ?? 1;
    rowsRef.current = s ? { ...s.rows } : fillRows(leagueRef.current);
    setRows(rowsRef.current);
    setWeekResults(s?.weekResults ?? []);
    setLastRound(s?.lastRound ?? 0);
    playingRef.current = null;
    setMyResult(null);
    readyRef.current = new Set();
    guestTacticsRef.current = new Map();
    guestStatesRef.current = new Map();
    setWaitingHost(false);
    setPhase("league");
    setStatus("");
    roundRef.current = startRound;
    setRound(startRound);
    if (s) sendToAll({ type: "week", round: startRound - 1, results: s.weekResults, table: rowsRef.current });
    else sendToAll({ type: "start", round: 1 });
    broadcastLive();
    armIdle();
    saveSession({ round: startRound, lastRound: s?.lastRound ?? 0, weekResults: s?.weekResults ?? [] });
    useGame.getState().go("home");
  };

  /** Start the league again from week 1 with the same fixture list. */
  const restartLeague = () => {
    if (roleRef.current !== "host") return;
    const lid = leagueRef.current;
    const table = fillRows(lid);
    useGame.getState().updateMpCareer((next) => {
      for (const f of next.fixtures) {
        if (f.leagueId !== lid) continue;
        f.played = false;
        f.hg = 0;
        f.ag = 0;
      }
      next.tables[lid] = structuredClone(table);
    });
    rowsRef.current = table;
    setRows(table);
    setWeekResults([]);
    setLastRound(0);
    setMyResult(null);
    playingRef.current = null;
    readyRef.current = new Set();
    guestTacticsRef.current = new Map();
    guestStatesRef.current = new Map();
    roundRef.current = 1;
    setRound(1);
    setStatus("");
    setWaitingHost(false);
    setPhase("league");
    sendToAll({ type: "reset", table });
    broadcastLive();
    armIdle();
    saveSession({ round: 1, lastRound: 0, weekResults: [] });
    useGame.getState().go("home");
  };

  const playMyMatch = () => {
    const cur = now();
    if (!cur || !myClubRef.current) return;
    const fx = fixtureFor(leagueRef.current, roundRef.current, myClubRef.current);
    if (!fx) {
      setStatus("Bu hafta maçın yok.");
      return;
    }
    // One match per week: no second try for the same fixture.
    if (resultsRef.current.has(fx.id) || playingRef.current === fx.id || myResult?.fixtureId === fx.id) {
      setStatus("Bu haftaki maçını oynadın. Sonraki hafta için bekle.");
      return;
    }
    playingRef.current = fx.id;
    // A match with two players in it is decided by the host, for both sides.
    if (isPvp(fx)) {
      const t = cur.tactics[myClubRef.current];
      const tactics = t ? { formation: t.formation, mentality: t.mentality } : null;
      if (roleRef.current === "host") {
        readyRef.current.add(myClubRef.current);
        setWaitingHost(true);
        setStatus("Bu maçta rakibin de oyuncu. Ortak skor hesaplanıyor…");
        resolvePvp(fx.id);
      } else {
        readyRef.current.add(myClubRef.current);
        setWaitingHost(true);
        setStatus("Bu maçta rakibin de oyuncu. Skoru ev sahibi belirleyecek…");
        send({ type: "ready", fixtureId: fx.id, clubId: myClubRef.current, tactics, state: myClubState() ?? undefined });
      }
      return;
    }

    // Watch the match on the pitch. The score goes to the room when it ends.
    const res = simulateMatch(cur, fx, { detailed: true });
    watchFxRef.current = fx.id;
    lastLiveRef.current = res;
    preHalfRef.current = myClubState();
    setStatus("");
    useGame.setState({ live: res, liveFixture: fx, screen: "match", mpHalfGuest: null, mpDecisions: [] });
  };

  const patchTactics = (patch: Partial<Tactics>) => {
    const update = useGame.getState().updateMpCareer;
    const club = myClubRef.current;
    if (!club) return;
    update((c) => {
      const t = c.tactics[club];
      if (!t) return;
      Object.assign(t, patch);
      if (patch.formation) {
        const { lineup, bench } = autoLineup(c, club, patch.formation);
        t.lineup = lineup;
        t.bench = bench;
      }
    });
  };

  const applyBestEleven = () => {
    const update = useGame.getState().updateMpCareer;
    const club = myClubRef.current;
    if (!club) return;
    update((c) => {
      const t = c.tactics[club];
      if (!t) return;
      const { lineup, bench } = autoLineup(c, club, t.formation);
      t.lineup = lineup;
      t.bench = bench;
    });
  };

  const league = leagueId ? career?.leagues[leagueId] : undefined;
  const table = sortTable(Object.values(rows));
  const myRow = table.find((r) => r.clubId === myClub);
  const myPos = myRow ? table.indexOf(myRow) + 1 : 0;
  const myTactics = myClub ? career?.tactics[myClub] : undefined;
  const myFixture = phase === "league" ? fixtureFor(leagueRef.current, round, myClub) : undefined;
  const myOpponent = myFixture ? (myFixture.home === myClub ? myFixture.away : myFixture.home) : "";
  const clubName = (id: string) => career?.clubs[id]?.name ?? id;

  // ── lobby ──
  if (phase === "lobby" && role === "idle") {
    return (
      <Lobby onExit={leave}>
        <div className="panel p-5">
          <div className="label">Multiplayer · Ortak lig</div>
          <h2 className="display mt-1 text-xl font-bold text-white">Arkadaşlarınla aynı ligde yarış</h2>
          <p className="mt-2 text-[12px] leading-5 text-[#a0a0a0]">
            3 veya 4 kişi aynı ligi seçer, herkes farklı bir kulüp yönetir. Bir kişi oda kurar, diğerleri kodu girer.
            Her hafta kendi maçını oynarsın, diğer maçları ev sahibi oynatır.
          </p>
          {!career && <div className="mt-3 text-[12px] text-[#d9603f]">Önce bir kulüp seç.</div>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" disabled={!career} onClick={() => startHost()}>Oda kur</button>
            <input className="w-56" placeholder="Oda kodu" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
            <button className="btn" disabled={!career || !joinCode.trim()} onClick={startJoin}>Katıl</button>
          </div>

          {saved && (
            <div className="mt-4 rounded-[10px] border border-white/12 bg-black/30 px-3 py-2.5">
              <div className="label">Kayıtlı lig</div>
              <div className="mt-0.5 text-[12px] text-white">
                {career?.leagues[saved.leagueId]?.name ?? saved.leagueId} · {saved.round}. hafta
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button className="btn btn-primary !px-3 !py-1 text-[11px]" disabled={!career} onClick={() => startHost(saved)}>
                  Devam et
                </button>
                <button
                  className="btn btn-ghost !px-3 !py-1 text-[11px]"
                  onClick={() => {
                    writeSession(null);
                    setSaved(null);
                  }}
                >
                  Kaydı sil
                </button>
                <span className="text-[10.5px] text-[#8a8a8a]">Oda kurulur, herkes kulübünü yeniden seçer.</span>
              </div>
            </div>
          )}
        </div>
      </Lobby>
    );
  }

  // ── host: pick the shared league ──
  if (role === "host" && phase === "leagues" && !leagueId) {
    const all = career ? Object.values(career.leagues) : [];
    const countries = [...new Set(all.map((l) => l.country))].sort((a, b) => a.localeCompare(b, "tr"));
    return (
      <Lobby onExit={leave}>
        <div className="panel p-5">
          <div className="label">Multiplayer · Lig seç</div>
          <h2 className="display mt-1 text-lg font-bold text-white">Hangi ligde yarışacaksınız?</h2>
          <p className="mt-1 text-[11.5px] text-[#a0a0a0]">
            Seçtiğin lig herkes için ortak lig olur. Sonra her oyuncu farklı bir kulüp seçer.
          </p>
          <div className="mt-2 rounded-[10px] border border-white/[0.08] bg-black/25 px-3 py-2 text-[11px] text-[#a0a0a0]">
            Oda kodu: <span className="num font-bold text-white">{code || "..."}</span>
            <span className="ml-2 text-[#7e7e7e]">({players.length}/{MAX_PLAYERS} oyuncu)</span>
          </div>
          <div className="mt-3 max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {countries.map((c) => (
              <div key={c}>
                <div className="mb-1 text-[9px] uppercase tracking-[0.14em] text-[#7a7a7a]">{c}</div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {all
                    .filter((l) => l.country === c)
                    .sort((a, b) => a.tier - b.tier)
                    .map((l) => (
                      <button key={l.id} className="btn justify-between" onClick={() => pickLeague(l.id)}>
                        <span className="truncate">{l.name}</span>
                        <span className="ml-2 shrink-0 text-[9.5px] text-[#8a8a8a]">{l.clubIds.length} takım</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[11px] text-[#a0a0a0]">{status}</div>
        </div>
      </Lobby>
    );
  }

  // ── pick a club ──
  if (phase === "pick" && league) {
    const taken = players.map((p) => p.clubId);
    const isHost = role === "host";
    const start = career?.clubId;
    const clubs = league.clubIds.filter((id) => !taken.includes(id) || id === myClub);
    return (
      <Lobby onExit={leave}>
        <div className="panel p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="label">Kulüp seç · {league.name}</div>
              <p className="mt-1 text-[11.5px] text-[#a0a0a0]">
                Her oyuncu farklı bir kulüp alır. Seçtiğin kulübü lobide yönetirsin.
              </p>
            </div>
            <span className="num shrink-0 text-[10.5px] text-[#8a8a8a]">{players.length}/{MAX_PLAYERS} oyuncu</span>
          </div>

          {players.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {players.map((p) => (
                <span key={p.peer} className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] text-[#cfcfcf]">
                  {p.manager}: <span className="text-white">{clubName(p.clubId)}</span>
                </span>
              ))}
            </div>
          )}

          {status && <div className="mt-3 text-[11px] text-[#e0c15a]">{status}</div>}

          <div className="mt-3 grid max-h-[360px] gap-1.5 overflow-y-auto sm:grid-cols-2">
            {clubs.map((id) => {
              const mine = id === myClub;
              const mineStart = id === start && isHost;
              return (
                <button
                  key={id}
                  className={`btn justify-start ${mine ? "border-[#7fd98a]/50 text-white" : ""}`}
                  disabled={!!myClub && !mine}
                  onClick={() => (isHost ? pickHostClub(id) : pickGuestClub(id))}
                >
                  {clubName(id)}
                  {mine && <span className="ml-1 text-[9px] text-[#7fd98a]">sen</span>}
                  {!mine && mineStart && <span className="ml-1 text-[9px] text-[#8a8a8a]">kendi kulübün</span>}
                </button>
              );
            })}
          </div>

          {isHost && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="btn btn-primary" disabled={players.length < 2 || !myClub} onClick={startLeague}>
                Ligi başlat
              </button>
              <span className="text-[11px] text-[#8a8a8a]">
                {players.length < 2 ? "En az 2 oyuncu gerekli." : !myClub ? "Önce kendi kulübünü seç." : `${players.length} oyuncu hazır.`}
              </span>
            </div>
          )}
          {!isHost && <div className="mt-3 text-[11px] text-[#a0a0a0]">Ev sahibi ligi başlatacak…</div>}
        </div>
      </Lobby>
    );
  }

  // A watched multiplayer match opens the same match screen as single player.
  if (screen === "match" && live) {
    return (
      <Shell>
        <MatchScreen />
      </Shell>
    );
  }

  // ── league: the full game, with a multiplayer week card on top ──
  if (phase === "league") {
    const isHost = role === "host";
    // The week card is full on the hub screens and a thin line everywhere else.
    const fullCard = screen === "home" || screen === "table";
    return (
      <Shell>
        <div className="space-y-3">
          {fullCard ? (
          <div className="panel p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="label">{league?.name ?? "Lig"} · Multiplayer</div>
                <h2 className="display mt-0.5 text-lg font-bold text-white">
                  {clubName(myClub)}
                  {myPos > 0 && <span className="ml-2 text-[11px] font-normal text-[#8a8a8a]">{myPos}. sıra · {myRow?.pts ?? 0} puan</span>}
                </h2>
              </div>
              <div className="flex items-center gap-2 text-right">
                <span className="num text-[11px] text-[#a0a0a0]">Hafta {round}/{totalRounds}</span>
                <button className="btn btn-ghost !px-2 !py-1 text-[10.5px]" onClick={leave}>
                  <Icon name="x" size={10} /> Çık
                </button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {players.map((p) => (
                <span key={p.peer} className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] text-[#cfcfcf]">
                  {p.manager}: <span className="text-white">{clubName(p.clubId)}</span>
                </span>
              ))}
            </div>

            <div className="mt-3 rounded-[12px] border border-white/[0.08] bg-black/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="label">Bu haftaki maçın</div>
                  <div className="mt-0.5 text-[13px] font-semibold text-white">
                    {myFixture ? `${clubName(myFixture.home)} - ${clubName(myFixture.away)}` : "Maçın yok"}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[#8a8a8a]">
                    {myTactics ? `${myTactics.formation} · ${MENTALITIES[myTactics.mentality]}` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn btn-ghost !px-3 !py-1 text-[11px]" onClick={() => setTacticsOpen(true)}>
                    <Icon name="tactics" size={12} /> Takımı yönet
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={!myFixture || !!myResult || waitingHost}
                    onClick={playMyMatch}
                    title={myFixture ? "Maçı oyna" : "Bu hafta maçın yok"}
                  >
                    <Icon name="play" size={12} /> {myResult ? "Oynandı" : waitingHost ? "Bekleniyor…" : "Maçı oyna"}
                  </button>
                </div>
              </div>

              {myResult && (
                <div className="mt-2 border-t border-white/[0.07] pt-2">
                  <div className="num text-[15px] font-bold text-white">
                    {clubName(myFixture?.home ?? myClub)} {myResult.hg} - {myResult.ag} {clubName(myFixture?.away ?? myOpponent)}
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {myResult.goals.length === 0 && <div className="text-[11px] text-[#8a8a8a]">Gol yok.</div>}
                    {myResult.goals.map((g, i) => (
                      <div key={i} className="text-[11px] text-[#c8c8c8]">
                        <span className="num text-[#8a8a8a]">{g.min}'</span> {g.text}
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 text-[10.5px] text-[#e0c15a]">
                    {isHost ? "Diğer oyuncuların maçları bekleniyor…" : "Sonucun gönderildi. Diğer oyuncular bekleniyor…"}
                  </div>
                </div>
              )}
              {!myResult && status && <div className="mt-2 text-[10.5px] text-[#8a8a8a]">{status}</div>}
            </div>
          </div>
          ) : (
            <div className="panel flex items-center gap-2 overflow-x-auto px-3 py-1.5 no-scrollbar">
              <span className="num shrink-0 text-[10px] text-[#a0a0a0]">Hafta {round}/{totalRounds}</span>
              <span className="h-3 w-px shrink-0 bg-white/12" />
              <span className="num shrink-0 text-[10px] text-[#8a8a8a]">{myRow?.pts ?? 0} puan</span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-[#e6e6e6]">
                {myFixture ? `${clubName(myFixture.home)} - ${clubName(myFixture.away)}` : "Bu hafta maçın yok"}
              </span>
              {myResult ? (
                <span className="num shrink-0 text-[11px] font-bold text-white">
                  {myResult.hg}-{myResult.ag}
                </span>
              ) : waitingHost ? (
                <span className="shrink-0 text-[10px] text-[#e0c15a]">Bekleniyor…</span>
              ) : null}
              <button
                className="btn btn-ghost shrink-0 !px-2 !py-0.5 text-[10px]"
                onClick={() => setTacticsOpen(true)}
                title="Takımı yönet"
              >
                <Icon name="tactics" size={11} /> Taktik
              </button>
              <button
                className="btn btn-primary shrink-0 !px-2 !py-0.5 text-[10px]"
                disabled={!myFixture || !!myResult || waitingHost}
                onClick={playMyMatch}
                title={myFixture ? "Maçı oyna" : "Bu hafta maçın yok"}
              >
                <Icon name="play" size={10} /> {myResult ? "Oynandı" : waitingHost ? "Bekleniyor…" : "Maçı oyna"}
              </button>
            </div>
          )}

          {screen === "home" && liveEntries.length > 0 && (
            <div className="panel p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="label">Bu hafta · {liveEntries.filter((e) => e.played).length}/{liveEntries.length} oynadı</div>
                <div className="flex items-center gap-2">
                  <span className="num text-[10px] text-[#7e7e7e]">Hafta {round}</span>
                  {isHost && liveEntries.some((e) => !e.played) && (
                    <button className="btn btn-ghost !px-2 !py-0.5 text-[10px]" onClick={playLeftovers}>
                      Bekleyenleri oynat
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 space-y-1">
                {liveEntries.map((e) => (
                  <div
                    key={e.clubId}
                    className={`flex items-center gap-2 rounded px-2 py-1.5 text-[11px] ${e.clubId === myClub ? "bg-white/[0.05]" : ""}`}
                  >
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${e.played ? "bg-[#1d2a22] text-[#8fd6a2]" : "bg-white/[0.06] text-[#7e7e7e]"}`}>
                      {e.played ? <Icon name="check" size={9} /> : <span className="h-1 w-1 rounded-full bg-current" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[#e6e6e6]">
                      {e.manager} <span className="text-[#7e7e7e]">·</span> {clubName(e.clubId)}
                    </span>
                    {!e.fixtureId ? (
                      <span className="shrink-0 text-[10px] text-[#7e7e7e]">maçı yok</span>
                    ) : e.played ? (
                      <span className="num shrink-0 font-bold text-white">
                        {e.home ? `${e.hg}-${e.ag}` : `${e.ag}-${e.hg}`}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] text-[#e0c15a]">bekliyor</span>
                    )}
                    <span className="w-[120px] shrink-0 truncate text-right text-[10px] text-[#8a8a8a]">
                      {e.opponent ? `vs ${clubName(e.opponent)}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {screen === "home" && lastRound > 0 && (
            <div className="panel p-4">
              <div className="label mb-2">Hafta {lastRound} sonuçları</div>
              <div className="grid gap-1 sm:grid-cols-2">
                {weekResults.map((r, i) => {
                  const mine = r.home === myClub || r.away === myClub;
                  return (
                    <div key={i} className={`flex items-center gap-2 rounded px-1.5 py-1 text-[11px] ${mine ? "bg-white/[0.05]" : ""}`}>
                      <span className={`min-w-0 flex-1 truncate text-right ${r.home === myClub ? "text-white" : "text-[#b0b0b0]"}`}>{clubName(r.home)}</span>
                      <span className="num shrink-0 font-bold text-white">{r.hg}-{r.ag}</span>
                      <span className={`min-w-0 flex-1 truncate ${r.away === myClub ? "text-white" : "text-[#b0b0b0]"}`}>{clubName(r.away)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {screen === "table" && (
          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="bg-white/[0.04] text-left text-[9px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                    <th className="px-2 py-1.5">#</th>
                    <th className="px-2 py-1.5">Takım</th>
                    <th className="num px-1 py-1.5 text-right">O</th>
                    <th className="num px-1 py-1.5 text-right">G</th>
                    <th className="num px-1 py-1.5 text-right">B</th>
                    <th className="num px-1 py-1.5 text-right">M</th>
                    <th className="num px-1 py-1.5 text-right">AV</th>
                    <th className="num px-2 py-1.5 text-right">P</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r, i) => {
                    const owner = players.find((p) => p.clubId === r.clubId);
                    return (
                      <tr key={r.clubId} className={r.clubId === myClub ? "bg-white/[0.06] text-white" : "text-[#b8b8b8]"}>
                        <td className="num px-2 py-1.5">{i + 1}</td>
                        <td className="px-2 py-1.5">
                          {clubName(r.clubId)}
                          {r.clubId === myClub && <span className="ml-1 text-[9px] text-[#7fd98a]">sen</span>}
                          {owner && r.clubId !== myClub && <span className="ml-1 text-[9px] text-[#e0c15a]">{owner.manager}</span>}
                        </td>
                        <td className="num px-1 py-1.5 text-right">{r.pl}</td>
                        <td className="num px-1 py-1.5 text-right">{r.w}</td>
                        <td className="num px-1 py-1.5 text-right">{r.d}</td>
                        <td className="num px-1 py-1.5 text-right">{r.l}</td>
                        <td className="num px-1 py-1.5 text-right">{r.gf - r.ga}</td>
                        <td className="num px-2 py-1.5 text-right font-bold">{r.pts}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* The rest of the game works as in single player. */}
          <div className="space-y-3.5">
            {screen === "home" && <Home />}
            {screen === "squad" && <Squad />}
            {screen === "tactics" && <TacticsScreen />}
            {screen === "training" && <Training />}
            {screen === "morale" && <Morale />}
            {screen === "transfers" && <Transfers />}
            {screen === "fixtures" && <Fixtures />}
            {screen === "club" && <Club />}
            {screen === "inbox" && <Inbox />}
            {screen === "news" && <News />}
          </div>
        </div>

        {tacticsOpen && myTactics && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setTacticsOpen(false)}>
            <div className="panel w-full max-w-[520px] p-5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="label">Takımı yönet</div>
                  <h3 className="display mt-0.5 text-lg font-bold text-white">{clubName(myClub)}</h3>
                </div>
                <button className="btn btn-ghost !px-2" onClick={() => setTacticsOpen(false)}>
                  <Icon name="x" size={12} />
                </button>
              </div>

              <label className="label mt-3 block">Diziliş</label>
              <select className="mt-1 w-full" value={myTactics.formation} onChange={(e) => patchTactics({ formation: e.target.value })}>
                {FORMATIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.id}
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[10px] text-[#8a8a8a]">{formationById(myTactics.formation).slots.length} oyuncu sahada</div>

              <label className="label mt-3 block">Zihniyet</label>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {MENTALITIES.map((m, i) => (
                  <button
                    key={m}
                    onClick={() => patchTactics({ mentality: i })}
                    className={`rounded-[8px] border px-1 py-1.5 text-[9.5px] ${
                      myTactics.mentality === i ? "border-white/60 bg-white/10 text-white" : "border-white/10 text-[#a8a8a8]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button className="btn btn-ghost !px-3 text-[11px]" onClick={applyBestEleven}>
                  <Icon name="squad" size={12} /> En iyi 11
                </button>
                <button className="btn btn-primary ml-auto" onClick={() => setTacticsOpen(false)}>
                  Tamam
                </button>
              </div>
            </div>
          </div>
        )}
      </Shell>
    );
  }

  // ── final ──
  if (phase === "final") {
    const champion = table[0];
    return (
      <Lobby onExit={leave}>
        <div className="panel p-6 text-center">
          <div className="label">Multiplayer · Sezon bitti</div>
          <h2 className="display mt-2 text-2xl font-bold text-white">{champion ? clubName(champion.clubId) : "—"} şampiyon</h2>
          <p className="mt-1 text-[12px] text-[#a0a0a0]">
            Sen {myPos ? `${myPos}. sırada` : "tabloda"} bitirdin.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {role === "host" ? (
              <button className="btn btn-primary" onClick={restartLeague}>
                Yeni sezon
              </button>
            ) : (
              <span className="text-[11px] text-[#8a8a8a]">Yeni sezonu ev sahibi başlatır.</span>
            )}
            <button className="btn btn-ghost" onClick={leave}>
              Lobiye dön
            </button>
          </div>
          <p className="mt-2 text-[10.5px] text-[#7e7e7e]">
            Yeni sezon aynı fikstür listesiyle başlar.
          </p>
        </div>
      </Lobby>
    );
  }

  // ── connecting / waiting ──
  return (
    <Lobby onExit={leave}>
      <div className="panel p-5">
        <div className="label">Multiplayer · Lobi</div>
        {role === "host" && !connected && (
          <div className="mt-2 text-[12px] text-[#a0a0a0]">
            Oda kodu: <span className="num font-bold text-white">{code || "..."}</span>
            <br />Arkadaşların bu kodu girsin. En fazla {MAX_PLAYERS} oyuncu.
          </div>
        )}
        {role === "join" && !connected && <div className="mt-2 text-[12px] text-[#a0a0a0]">Bağlanılıyor…</div>}
        {connected && role === "host" && (
          <div className="mt-2 text-[12px] text-[#7fd98a]">
            Bağlı oyuncu: {players.length ? players.map((p) => p.manager).join(", ") : "yok"}
          </div>
        )}
        {status && <div className="mt-2 text-[11px] text-[#a0a0a0]">{status}</div>}
        {role === "idle" && (
          <button className="btn btn-primary mt-3" onClick={() => startHost()}>
            Oda kur
          </button>
        )}
        <button className="btn mt-3" onClick={leave}>
          Odadan çık
        </button>
      </div>
    </Lobby>
  );
}
