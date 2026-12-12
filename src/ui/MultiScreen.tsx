import { useEffect, useRef, useState, type ReactNode } from "react";
import Peer from "peerjs";
import { useGame } from "../game/store";
import { quickScore } from "../game/match";
import { makeRng, hashSeed } from "../game/rng";
import { sortTable } from "../game/core";
import { Icon } from "./icons";
import type { TableRow } from "../types";

type Msg =
  | { type: "hostleague"; leagueId: string; manager: string }
  | { type: "hostpick"; clubId: string; manager: string }
  | { type: "guestpick"; clubId: string; manager: string }
  | { type: "start"; dates: string[] }
  | { type: "day"; date: string; results: { id: string; hg: number; ag: number }[] };

/** The lobby page frame. It has no in-game menu: multiplayer is not a club screen. */
function Lobby({ children, onExit }: { children: ReactNode; onExit: () => void }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#e8e8e8]/10 blur-[120px]" />
      <div className="relative mx-auto max-w-[900px] px-4 py-8 sm:px-6">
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
  const exitMultiplayer = useGame((s) => s.exitMultiplayer);
  const setMultiplayer = useGame((s) => s.setMultiplayer);
  const setMpSend = useGame((s) => s.setMpSend);

  const [role, setRole] = useState<"idle" | "host" | "join">("idle");
  const [code, setCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState("");
  const [connected, setConnected] = useState(false);
  const [phase, setPhase] = useState<"lobby" | "leagues" | "pick" | "league">("lobby");
  const [hostPicked, setHostPicked] = useState(false);
  const [leagueId, setLeagueId] = useState("");
  const [myClub, setMyClub] = useState("");
  const [theirClub, setTheirClub] = useState("");
  const [rows, setRows] = useState<Record<string, TableRow>>({});
  const [weekIdx, setWeekIdx] = useState(0);
  const [dates, setDates] = useState<string[]>([]);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<ReturnType<Peer["connect"]> | null>(null);
  const myClubRef = useRef("");
  const theirClubRef = useRef("");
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

  /** Close the room and go back to the start screen. */
  const leave = () => {
    try {
      connRef.current?.close();
    } catch {
      // The connection may already be gone.
    }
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
    setDates([]);
    exitMultiplayer();
  };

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
        setPhase("leagues");
        setStatus("Bağlandı. Ortak ligi seç.");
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
        setStatus("Bağlandı. Ev sahibi ligi seçecek.");
      });
      conn.on("close", () => setStatus("Bağlantı kapandı."));
    });
  };

  const leagueDates = (lid: string) => {
    if (!career) return [];
    const dl = career.fixtures.filter((f) => f.leagueId === lid).map((f) => f.date).sort();
    return [...new Set(dl)];
  };

  const initLeague = (lid: string, hostClub: string, guestClub: string, dl: string[]) => {
    if (!career) return;
    const league = career.leagues[lid];
    if (!league) return;
    const r: Record<string, TableRow> = {};
    for (const id of league.clubIds) r[id] = emptyRow(id);
    setRows(r);
    setDates(dl);
    setWeekIdx(0);
    setLeagueId(lid);
    leagueRef.current = lid;
    const host = roleRef.current === "host";
    setMyClub(host ? hostClub : guestClub);
    setTheirClub(host ? guestClub : hostClub);
    myClubRef.current = host ? hostClub : guestClub;
    theirClubRef.current = host ? guestClub : hostClub;
    setPhase("league");
    setStatus("");
  };

  const handleMsg = (msg: Msg) => {
    if (msg.type === "hostleague") {
      setLeagueId(msg.leagueId);
      leagueRef.current = msg.leagueId;
      setPhase("pick");
      setHostPicked(false);
      setStatus(`Ev sahibi ${career?.leagues[msg.leagueId]?.name ?? ""} ligini seçti. Kulüp seçiyor...`);
    } else if (msg.type === "hostpick") {
      setTheirClub(msg.clubId);
      theirClubRef.current = msg.clubId;
      setHostPicked(true);
      setPhase("pick");
      setStatus(
        `Ev sahibi ${career?.leagues[leagueRef.current]?.name ?? ""} liginde ${career?.clubs[msg.clubId]?.name ?? msg.clubId} kulübünü seçti. Sen de bu ligden başka bir kulüp seç.`,
      );
    } else if (msg.type === "guestpick") {
      setTheirClub(msg.clubId);
      theirClubRef.current = msg.clubId;
      const dl = leagueDates(leagueRef.current);
      initLeague(leagueRef.current, myClubRef.current, msg.clubId, dl);
      send({ type: "start", dates: dl });
      setStatus("Lig başladı. Haftayı sen oynatırsın.");
    } else if (msg.type === "start") {
      initLeague(leagueRef.current, theirClubRef.current, myClubRef.current, msg.dates);
      setStatus("Lig başladı. Haftayı ev sahibi oynatır.");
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

  const pickLeague = (lid: string) => {
    if (!career) return;
    setLeagueId(lid);
    leagueRef.current = lid;
    setPhase("pick");
    setHostPicked(false);
    send({ type: "hostleague", leagueId: lid, manager: career.manager });
  };

  const pickHostClub = (club: string) => {
    if (!career) return;
    myClubRef.current = club;
    setMyClub(club);
    send({ type: "hostpick", clubId: club, manager: career.manager });
    setStatus("Kulüp seçildi. Rakibin kulübünü seçmesini bekle.");
  };

  const pickGuestClub = (clubId: string) => {
    myClubRef.current = clubId;
    setMyClub(clubId);
    send({ type: "guestpick", clubId, manager: career?.manager ?? "" });
    setStatus("Kulüp seçildi. Lig başlıyor...");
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
  const myRow = table.find((r) => r.clubId === myClub);
  const theirRow = table.find((r) => r.clubId === theirClub);
  const myPos = myRow ? table.indexOf(myRow) + 1 : 0;
  const theirPos = theirRow ? table.indexOf(theirRow) + 1 : 0;

  // ── lobby ──
  if (phase === "lobby" && role === "idle") {
    return (
      <Lobby onExit={leave}>
      <div className="panel p-5">
        <div className="label">Multiplayer · Lig</div>
        <h2 className="display mt-1 text-xl font-bold text-white">Arkadaşla aynı ligde yarış</h2>
        <p className="mt-2 text-[12px] text-[#a0a0a0]">
          İkiniz de aynı ligi seçer ve farklı kulüpleri yönetirsiniz. Bir kişi oda kurar, diğeri kodu girer. Haftaları ev sahibi oynatır.
        </p>
        {!career && <div className="mt-3 text-[12px] text-[#d9603f]">Önce bir kariyer başlat.</div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" disabled={!career} onClick={startHost}>Oda kur</button>
          <input className="w-48" placeholder="Oda kodu" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
          <button className="btn" disabled={!career || !joinCode.trim()} onClick={startJoin}>Katıl</button>
        </div>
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
        <p className="mt-1 text-[11.5px] text-[#a0a0a0]">Seçtiğin lig ikiniz için ortak lig olur. Sonra farklı kulüpleri seçersiniz.</p>
        <div className="mt-3 max-h-[400px] space-y-3 overflow-y-auto pr-1">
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

  // ── host: pick a club in the shared league ──
  if (role === "host" && phase === "pick" && leagueId) {
    const clubs = league ? league.clubIds : [];
    return (
      <Lobby onExit={leave}>
      <div className="panel p-5">
        <div className="label">Multiplayer · Kulüp seç · {league?.name ?? ""}</div>
        <p className="mt-1 text-[11.5px] text-[#a0a0a0]">
          {hostPicked ? status : "Bu ligden kendi kulübünü seç. Rakibin başka bir kulüp alacak."}
        </p>
        <div className="mt-3 grid max-h-[380px] gap-1.5 overflow-y-auto sm:grid-cols-2">
          {clubs.map((id) => {
            const mine = id === myClub;
            const off = hostPicked && !mine;
            return (
              <button
                key={id}
                className={`btn justify-start ${mine ? "border-[#7fd98a]/50 text-white" : ""} ${off ? "opacity-40" : ""}`}
                disabled={hostPicked}
                onClick={() => pickHostClub(id)}
              >
                {career?.clubs[id]?.name ?? id}
                {mine && <span className="ml-1 text-[9px] text-[#7fd98a]">sen</span>}
              </button>
            );
          })}
        </div>
        {hostPicked && <div className="mt-3 text-[11px] text-[#e0c15a]">Rakibin kulüp seçmesini bekliyorsun...</div>}
      </div>
      </Lobby>
    );
  }

  // ── guest: pick a club in the host's league ──
  if (role === "join" && phase === "pick" && leagueId) {
    const clubs = league ? league.clubIds.filter((id) => id !== theirClub) : [];
    return (
      <Lobby onExit={leave}>
      <div className="panel p-5">
        <div className="label">Multiplayer · Kulüp seç · {league?.name ?? ""}</div>
        <p className="mt-2 text-[12px] text-[#a0a0a0]">{status || "Ev sahibi kulübünü seçecek."}</p>
        <div className="mt-3 grid max-h-[360px] gap-1.5 overflow-y-auto sm:grid-cols-2">
          {clubs.map((id) => (
            <button key={id} className="btn justify-start" disabled={!hostPicked} onClick={() => pickGuestClub(id)}>
              {career?.clubs[id]?.name ?? id}
            </button>
          ))}
        </div>
        {!hostPicked && <div className="mt-3 text-[11px] text-[#e0c15a]">Ev sahibinin kulübünü seçmesini bekle...</div>}
      </div>
      </Lobby>
    );
  }

  // ── league ──
  if (phase === "league") {
    const isHost = role === "host";
    return (
      <Lobby onExit={leave}>
      <div className="panel p-5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="label">{league?.name ?? "Lig"} · Multiplayer</div>
            <h2 className="display mt-1 text-lg font-bold text-white">
              {career?.clubs[myClub]?.name ?? myClub} <span className="text-[#808080]">vs</span>{" "}
              {career?.clubs[theirClub]?.name ?? theirClub}
            </h2>
          </div>
          <div className="text-right text-[11px] text-[#a0a0a0]">
            Hafta {weekIdx}/{dates.length}
          </div>
        </div>
        <div className="mt-2 flex gap-4 text-[11px]">
          <span className="text-[#7fd98a]">
            Sen: {myPos || "—"}. sıra · {myRow?.pts ?? 0} puan
          </span>
          <span className="text-[#e0c15a]">
            Rakip: {theirPos || "—"}. sıra · {theirRow?.pts ?? 0} puan
          </span>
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
      </Lobby>
    );
  }

  // ── connecting ──
  return (
    <Lobby onExit={leave}>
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
      <button className="btn mt-4" onClick={leave}>
        Odadan çık
      </button>
    </div>
    </Lobby>
  );
}
