import { useEffect, useRef, useState } from "react";
import Peer from "peerjs";
import { useGame } from "../game/store";
import { quickScore } from "../game/match";
import { makeRng, hashSeed } from "../game/rng";
import { sortTable } from "../game/core";
import type { TableRow } from "../types";

type Msg =
  | { type: "hostpick"; leagueId: string; clubId: string; manager: string }
  | { type: "guestpick"; clubId: string; manager: string }
  | { type: "day"; date: string; results: { id: string; hg: number; ag: number }[] }
  | { type: "hello" }
  | { type: "half"; side: 0 | 1; outId?: string; inId?: string; shout?: "push" | "calm" | "hold" | null }
  | { type: "match-update"; result: unknown };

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

export default function MultiScreen() {
  const career = useGame((s) => s.career);
  const go = useGame((s) => s.go);
  const setMultiplayer = useGame((s) => s.setMultiplayer);
  const setMpSend = useGame((s) => s.setMpSend);

  const [role, setRole] = useState<"idle" | "host" | "join">("idle");
  const [code, setCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState("");
  const [connected, setConnected] = useState(false);
  const [phase, setPhase] = useState<"lobby" | "pick" | "league">("lobby");
  const [leagueId, setLeagueId] = useState("");
  const [myClub, setMyClub] = useState("");
  const [theirClub, setTheirClub] = useState("");
  const [rows, setRows] = useState<Record<string, TableRow>>({});
  const [weekIdx, setWeekIdx] = useState(0);
  const [dates, setDates] = useState<string[]>([]);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<ReturnType<Peer["connect"]> | null>(null);
  const myClubRef = useRef("");
  const leagueRef = useRef("");
  const roleRef = useRef<"idle" | "host" | "join">("idle");

  useEffect(() => {
    return () => {
      peerRef.current?.destroy();
      setMultiplayer(false, false);
      setMpSend(null);
    };
  }, []);

  const send = (msg: Msg) => connRef.current?.send(msg);

  const startHost = () => {
    if (!career) return;
    setRole("host");
    roleRef.current = "host";
    setMultiplayer(true, true);
    const peer = new Peer();
    peerRef.current = peer;
    peer.on("open", (id) => setCode(id));
    peer.on("connection", (conn) => {
      connRef.current = conn;
      conn.on("data", (raw) => handleMsg(raw as Msg));
      conn.on("open", () => {
        setConnected(true);
        setPhase("pick");
        setStatus("Bağlandı. Lig ve kulüp seç.");
      });
      conn.on("close", () => setStatus("Bağlantı kapandı."));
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
      conn.on("data", (raw) => handleMsg(raw as Msg));
      conn.on("open", () => {
        setConnected(true);
        setStatus("Bağlandı. Ev sahibi lig seçecek.");
      });
      conn.on("close", () => setStatus("Bağlantı kapandı."));
    });
  };

  const initLeague = (lid: string, hostClub: string, guestClub: string) => {
    if (!career) return;
    const league = career.leagues[lid];
    if (!league) return;
    const r: Record<string, TableRow> = {};
    for (const id of league.clubIds) r[id] = emptyRow(id);
    const dl = career.fixtures
      .filter((f) => f.leagueId === lid)
      .map((f) => f.date)
      .sort();
    const uniq = [...new Set(dl)];
    setRows(r);
    setDates(uniq);
    setWeekIdx(0);
    setLeagueId(lid);
    leagueRef.current = lid;
    void hostClub;
    void guestClub;
    setPhase("league");
  };

  const handleMsg = (msg: Msg) => {
    if (msg.type === "hostpick") {
      setLeagueId(msg.leagueId);
      leagueRef.current = msg.leagueId;
      setMyClub(career?.clubId ?? "");
      setTheirClub(msg.clubId);
      setPhase("pick");
      setStatus(`Ev sahibi ${career?.leagues[msg.leagueId]?.name ?? ""} liginde ${career?.clubs[msg.clubId]?.name ?? msg.clubId} kulübünü seçti. Sen de farklı bir kulüp seç.`);
    } else if (msg.type === "guestpick") {
      setTheirClub(msg.clubId);
      initLeague(leagueRef.current, myClubRef.current, msg.clubId);
      setStatus("Lig başladı.");
    } else if (msg.type === "day") {
      setRows((prev) => {
        const next = { ...prev };
        for (const res of msg.results) {
          const fx = career?.fixtures.find((f) => f.id === res.id);
          if (!fx) continue;
          if (!next[fx.home]) next[fx.home] = emptyRow(fx.home);
          if (!next[fx.away]) next[fx.away] = emptyRow(fx.away);
          applyRow(next[fx.home], res.hg, res.ag);
          applyRow(next[fx.away], res.ag, res.hg);
        }
        return next;
      });
      setWeekIdx((w) => w + 1);
    }
  };

  const pickLeague = (lid: string, club: string) => {
    if (!career) return;
    setLeagueId(lid);
    leagueRef.current = lid;
    myClubRef.current = club;
    setMyClub(club);
    setPhase("pick");
    send({ type: "hostpick", leagueId: lid, clubId: club, manager: career.manager });
  };

  const pickGuestClub = (clubId: string) => {
    setMyClub(clubId);
    myClubRef.current = clubId;
    send({ type: "guestpick", clubId, manager: career?.manager ?? "" });
    initLeague(leagueRef.current, theirClub, clubId);
  };

  const advanceWeek = () => {
    if (!career) return;
    const date = dates[weekIdx];
    if (!date) return;
    const fixtures = career.fixtures.filter((f) => f.leagueId === leagueRef.current && f.date === date);
    const rng = makeRng(hashSeed(date + "mp"));
    const results: { id: string; hg: number; ag: number }[] = [];
    const next = { ...rows };
    for (const fx of fixtures) {
      const [hg, ag] = quickScore(career, fx, rng);
      results.push({ id: fx.id, hg, ag });
      if (!next[fx.home]) next[fx.home] = emptyRow(fx.home);
      if (!next[fx.away]) next[fx.away] = emptyRow(fx.away);
      applyRow(next[fx.home], hg, ag);
      applyRow(next[fx.away], ag, hg);
    }
    setRows(next);
    setWeekIdx((w) => w + 1);
    send({ type: "day", date, results });
  };

  const league = leagueId ? career?.leagues[leagueId] : undefined;
  const table = sortTable(Object.values(rows));

  // ── lobby ──
  if (phase === "lobby" && role === "idle") {
    return (
      <div className="panel p-5">
        <div className="label">Multiplayer · Lig</div>
        <h2 className="display mt-1 text-xl font-bold text-white">Arkadaşla ligde yarış</h2>
        <p className="mt-2 text-[12px] text-[#a0a0a0]">
          Aynı ligde iki farklı takımı yönetin. Bir kişi oda kurar, diğeri kodu girer. Haftaları ev sahibi oynatır.
        </p>
        {!career && <div className="mt-3 text-[12px] text-[#d9603f]">Önce bir kariyer başlat.</div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" disabled={!career} onClick={startHost}>Oda kur</button>
          <input className="w-48" placeholder="Oda kodu" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
          <button className="btn" disabled={!career || !joinCode.trim()} onClick={startJoin}>Katıl</button>
        </div>
      </div>
    );
  }

  // ── host: pick a club in its own league ──
  if (role === "host" && phase === "pick" && !leagueId) {
    const lg = career ? career.leagues[career.leagueId] : undefined;
    const clubs = lg ? lg.clubIds : [];
    return (
      <div className="panel p-5">
        <div className="label">Multiplayer · Kulüp seç · {lg?.name ?? ""}</div>
        <div className="mt-3 grid max-h-[380px] gap-1.5 overflow-y-auto sm:grid-cols-2">
          {clubs.map((id) => (
            <button key={id} className="btn justify-start" onClick={() => pickLeague(career!.leagueId, id)}>
              {career?.clubs[id]?.name ?? id}
            </button>
          ))}
        </div>
        <div className="mt-3 text-[11px] text-[#a0a0a0]">{status}</div>
      </div>
    );
  }

  // ── guest: pick club ──
  if (role === "join" && phase === "pick" && leagueId) {
    const lg = career?.leagues[leagueId];
    const clubs = lg ? lg.clubIds.filter((id) => id !== theirClub) : [];
    return (
      <div className="panel p-5">
        <div className="label">Multiplayer · Kulüp seç</div>
        <p className="mt-2 text-[12px] text-[#a0a0a0]">{status}</p>
        <div className="mt-3 grid max-h-[360px] gap-1.5 overflow-y-auto sm:grid-cols-2">
          {clubs.map((id) => (
            <button key={id} className="btn justify-start" onClick={() => pickGuestClub(id)}>{career?.clubs[id]?.name ?? id}</button>
          ))}
        </div>
      </div>
    );
  }

  // ── league ──
  if (phase === "league") {
    const isHost = role === "host";
    return (
      <div className="panel p-5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="label">{league?.name ?? "Lig"} · Multiplayer</div>
            <h2 className="display mt-1 text-lg font-bold text-white">
              {career?.clubs[myClub]?.name ?? myClub} <span className="text-[#808080]">vs</span> {career?.clubs[theirClub]?.name ?? theirClub}
            </h2>
          </div>
          <div className="text-right text-[11px] text-[#a0a0a0]">
            Hafta {weekIdx}/{dates.length}
          </div>
        </div>
        <div className="mt-4 overflow-hidden rounded-[10px] border border-white/10">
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
              {table.map((r, i) => (
                <tr key={r.clubId} className={r.clubId === myClub ? "bg-white/[0.06] text-white" : "text-[#b8b8b8]"}>
                  <td className="num px-2 py-1.5">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    {career?.clubs[r.clubId]?.name ?? r.clubId}
                    {r.clubId === myClub && <span className="ml-1 text-[9px] text-[#7fd98a]">sen</span>}
                    {r.clubId === theirClub && <span className="ml-1 text-[9px] text-[#e0c15a]">rakip</span>}
                  </td>
                  <td className="num px-1 py-1.5 text-right">{r.pl}</td>
                  <td className="num px-1 py-1.5 text-right">{r.w}</td>
                  <td className="num px-1 py-1.5 text-right">{r.d}</td>
                  <td className="num px-1 py-1.5 text-right">{r.l}</td>
                  <td className="num px-1 py-1.5 text-right">{r.gf - r.ga}</td>
                  <td className="num px-2 py-1.5 text-right font-bold">{r.pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center gap-2">
          {isHost ? (
            <button className="btn btn-primary" disabled={weekIdx >= dates.length} onClick={advanceWeek}>
              Sonraki hafta
            </button>
          ) : (
            <div className="text-[11px] text-[#a0a0a0]">Ev sahibi haftayı oynatacak...</div>
          )}
          <span className="text-[11px] text-[#8a8a8a]">{status}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="panel p-5">
      <div className="label">Multiplayer · Lig</div>
      {role === "host" && !connected && (
        <div className="mt-2 text-[12px] text-[#a0a0a0]">
          Oda kodu: <span className="num font-bold text-white">{code || "..."}</span>
          <br />Arkadaşın bu kodu girsin.
        </div>
      )}
      {role === "join" && !connected && <div className="mt-2 text-[12px] text-[#a0a0a0]">Bağlanılıyor...</div>}
      {connected && <div className="mt-2 text-[12px] text-[#7fd98a]">Bağlandı.</div>}
      {status && <div className="mt-2 text-[11px] text-[#a0a0a0]">{status}</div>}
      <button
        className="btn mt-4"
        onClick={() => {
          peerRef.current?.destroy();
          setRole("idle");
          setPhase("lobby");
          setConnected(false);
          setMultiplayer(false, false);
          setMpSend(null);
          go("home");
        }}
      >
        Çık
      </button>
    </div>
  );
}
