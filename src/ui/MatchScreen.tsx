import { useEffect, useMemo, useRef, useState } from "react";
import { useGame } from "../game/store";
import { Crest } from "./components";
import Pitch2D from "./Pitch2D";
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
  const feedRef = useRef<HTMLDivElement>(null);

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

  // Restart the second half automatically.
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

  if (!live) {
    return (
      <div className="panel p-6 text-[13px] text-[#9fb0ac]">
        No match loaded. Press Continue to play the next fixture.
      </div>
    );
  }

  const home = career.clubs[live.home];
  const away = career.clubs[live.away];
  const visible = live.events.filter((e) => e.min <= minute);
  const last = visible[visible.length - 1];
  const userHome = live.home === career.clubId;
  const awayColor = similarColor(home.colors[0], away.colors[0]) ? away.colors[1] : away.colors[0];

  const ball = ballPosition(minute, last);
  const highlight = last && (last.type === "goal" || last.type === "save" || last.type === "miss")
    ? { ...ball, color: last.side === 0 ? home.colors[0] : away.colors[0] }
    : null;

  const homeT = career.tactics[live.home];
  const awayT = career.tactics[live.away];

  return (
    <div className="space-y-4">
      <div className="panel overflow-hidden">
        <div className="flex items-center gap-4 px-5 py-3">
          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="text-right">
              <div className="text-[15px] font-semibold text-white">{home.name}</div>
              <div className="text-[10px] text-[#7f918d]">Home</div>
            </div>
            <Crest club={home} size={38} />
          </div>
          <div className="min-w-[150px] text-center">
            <div className="num text-3xl font-black text-white">
              {score[0]} <span className="text-[#3f4f4b]">:</span> {score[1]}
            </div>
            <div className="num text-[11px] font-semibold text-[#6ee7b7]">
              {minute >= 90 ? "FULL TIME" : minute === 45 ? "HALF TIME" : `${minute}'`}
            </div>
          </div>
          <div className="flex flex-1 items-center gap-3">
            <Crest club={away} size={38} />
            <div>
              <div className="text-[15px] font-semibold text-white">{away.name}</div>
              <div className="text-[10px] text-[#7f918d]">Away</div>
            </div>
          </div>
        </div>

        <div className="relative border-t border-[#1e2a28] bg-[#08120f]" style={{ height: "min(52vh, 460px)" }}>
          <Pitch2D
            homeSlots={formationById(homeT.formation).slots}
            awaySlots={formationById(awayT.formation).slots}
            homeColor={home.colors[0]}
            awayColor={awayColor}
            ball={ball}
            highlight={highlight}
            active={playing}
          />
          {minute === 45 && (
            <div className="absolute inset-0 grid place-items-center bg-black/55">
              <div className="panel px-6 py-4 text-center">
                <div className="label">Half time</div>
                <div className="num text-2xl font-bold text-white">{score[0]} - {score[1]}</div>
                <div className="mt-1 text-[11px] text-[#9fb0ac]">Second half starts soon</div>
              </div>
            </div>
          )}
          {minute >= 90 && (
            <div className="absolute inset-0 grid place-items-center bg-black/60">
              <div className="panel px-8 py-5 text-center">
                <div className="label">Full time</div>
                <div className="num text-3xl font-bold text-white">{score[0]} - {score[1]}</div>
                <div className="mt-1 text-[11px] text-[#9fb0ac]">
                  {userHome ? (score[0] > score[1] ? "You win" : score[0] === score[1] ? "You draw" : "You lose") : score[1] > score[0] ? "You win" : score[1] === score[0] ? "You draw" : "You lose"}
                </div>
                <button className="btn btn-primary mt-3" onClick={endMatch}>Continue</button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-[#1e2a28] px-4 py-2">
          <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={() => setPlaying((p) => !p)} disabled={minute >= 90}>
            {playing ? "Pause" : "Play"}
          </button>
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded-md px-2 py-1 text-[11px] ${speed === s ? "bg-[#16302a] text-[#6ee7b7]" : "text-[#7f918d] hover:text-white"}`}
            >
              {s}x
            </button>
          ))}
          <button
            className="btn btn-ghost ml-auto px-2 py-1 text-[11px]"
            onClick={() => {
              setMinute(90);
              setPlaying(false);
            }}
          >
            Skip to result
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="flex gap-1 border-b border-[#1e2a28] px-3 py-2">
          {(["commentary", "stats", "lineups"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 text-[12px] capitalize ${
                tab === t ? "bg-[#16302a] text-[#6ee7b7]" : "text-[#7f918d] hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
          <span className="label ml-auto self-center">Attendance {attendance(home.reputation)}</span>
        </div>

        {tab === "commentary" && (
          <div ref={feedRef} className="max-h-[280px] min-h-[160px] overflow-y-auto p-3">
            {visible.length === 0 && <div className="p-3 text-[12px] text-[#7f918d]">Kick off soon…</div>}
            {[...visible].reverse().map((e, i) => (
              <div
                key={`${e.min}-${i}`}
                className={`flex gap-3 rounded-lg px-2 py-1.5 text-[12px] ${
                  e.type === "goal" ? "bg-[#12332a]/60" : ""
                }`}
              >
                <span className="num w-8 shrink-0 text-right text-[#5d6d69]">{e.min}'</span>
                <span className="w-2 shrink-0">
                  <span
                    className="mt-1 block h-1.5 w-1.5 rounded-full"
                    style={{ background: e.side === 0 ? home.colors[0] : away.colors[0] }}
                  />
                </span>
                <span className={e.type === "goal" ? "font-semibold text-[#6ee7b7]" : "text-[#cfdad7]"}>{e.text}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "stats" && (
          <div className="space-y-2 p-4">
            {[
              ["Possession", `${live.stats[0].possession}%`, `${live.stats[1].possession}%`, live.stats[0].possession, live.stats[1].possession],
              ["Shots", live.stats[0].shots, live.stats[1].shots, live.stats[0].shots, live.stats[1].shots],
              ["On target", live.stats[0].onTarget, live.stats[1].onTarget, live.stats[0].onTarget, live.stats[1].onTarget],
              ["Expected goals", live.stats[0].xg, live.stats[1].xg, live.stats[0].xg, live.stats[1].xg],
              ["Fouls", live.stats[0].fouls, live.stats[1].fouls, live.stats[0].fouls, live.stats[1].fouls],
              ["Cards", live.stats[0].cards, live.stats[1].cards, live.stats[0].cards, live.stats[1].cards],
            ].map(([label, a, b, na, nb]) => (
              <div key={label as string} className="flex items-center gap-3">
                <span className="num w-10 text-right text-[12px] font-semibold text-[#eaf2ef]">{a as string}</span>
                <div className="flex flex-1 items-center gap-1">
                  <div className="flex flex-1 justify-end">
                    <div className="h-1.5 rounded-full bg-[#34d399]" style={{ width: `${(Number(na) / Math.max(1, Number(na) + Number(nb))) * 100}%` }} />
                  </div>
                  <div className="flex flex-1">
                    <div className="h-1.5 rounded-full bg-[#64748b]" style={{ width: `${(Number(nb) / Math.max(1, Number(na) + Number(nb))) * 100}%` }} />
                  </div>
                </div>
                <span className="num w-10 text-[12px] font-semibold text-[#eaf2ef]">{b as string}</span>
                <span className="w-28 text-right text-[10px] uppercase tracking-wide text-[#7f918d]">{label as string}</span>
              </div>
            ))}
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
                  <span className="label ml-auto">{t.formation}</span>
                </div>
                {t.lineup.map((id) => {
                  const p = career.players[id];
                  if (!p) return null;
                  return (
                    <div key={id} className="flex items-center justify-between border-b border-[#141e1c] py-1 text-[11px]">
                      <span className="text-[#dbe6e3]">{p.name}</span>
                      <span className="num text-[#7f918d]">{p.pos}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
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

function attendance(rep: number) {
  return (Math.round((rep * rep) / 12) * 100).toLocaleString("en-GB");
}
