import { useEffect, useRef } from "react";
import type { Slot } from "../game/formations";

export interface PitchAction {
  type: "kickoff" | "half" | "full" | "goal" | "shot" | "miss" | "save" | "card" | "sub" | "injury" | "info";
  side: 0 | 1;
  min: number;
  /** A red card makes the referee hold up red. */
  red?: boolean;
}

export interface PitchProps {
  homeSlots: Slot[];
  awaySlots: Slot[];
  homeColor: string;
  awayColor: string;
  homeAccent?: string;
  awayAccent?: string;
  action: PitchAction | null;
  minute: number;
  speed: number;
  highlight: { x: number; y: number; color: string } | null;
  active: boolean;
  /** True while the goal replay runs. */
  onReplay?: (on: boolean) => void;
  /** Called once when a shot ends, with the spot on the pitch (0-100). */
  onShot?: (shot: { x: number; y: number; side: 0 | 1 }) => void;
}

interface Vec {
  x: number;
  y: number;
}

interface P {
  home: boolean;
  role: string;
  line: string;
  num: string;
  color: string;
  accent: string;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  trail: Vec[];
  kick: number;
  /** Facing direction on the pitch, 1 = to the right. */
  dir: number;
  /** Run cycle clock. */
  stride: number;
}

interface Seg {
  x: number;
  y: number;
  dur: number;
  sx: number;
  sy: number;
  shot?: boolean;
  /** Pass target: the ball follows this player until it arrives. */
  to?: number;
  /** This player dribbles the ball to x,y. */
  carry?: number;
  /** Loft of the ball on this segment, 0-1. */
  loft?: number;
}

const PITCH_W = 105;
const PITCH_H = 68;

/**
 * Match view driven by the real match events. Each event plays a short move:
 * a pass, a run into the box and a shot. A goal makes the net ripple.
 */
export default function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(props);
  stateRef.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;

    let players: P[] = [];
    let lastKey = "";
    let lastMinute = -1;
    let prevT = 0;

    let seq: Seg[] = [];
    let segIndex = 0;
    let segElapsed = 0;
    let segKind = "idle";
    /** Player who has the ball. The ball sits at his feet. */
    let owner: number | null = null;
    let curAction: PitchAction | null = null;
    let idleNext = 0;
    let idleTeam: 0 | 1 = 0;
    let ripple = 0;
    let rippleSide: 0 | 1 = 0;
    let shake = 0;
    /** Net moment and white flash, both fall back to 0 after a goal. */
    let netPulse = 0;
    let flash = 0;
    /** Celebrating scorer and the length of his run. */
    let scorerIdx: number | null = null;
    let celeb = 0;
    let confetti: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; color: string; w: number; h: number }[] = [];

    /** Position snapshots for the goal replay. */
    type Frame = { t: number; bx: number; by: number; ps: Vec[] };
    let record: Frame[] = [];
    let replayFrames: Frame[] = [];
    let replaying = false;
    let replayClock = 0;

    /** The referee drifts behind the play, like a real official. */
    const ref = { x: 50, y: 34 };
    let cardFlash: { side: 0 | 1; red: boolean; life: number; x: number; y: number } | null = null;
    /** Smoothed camera. zoom 1 = whole pitch. */
    const cam = { x: 50, y: 50, zoom: 1 };
    let camMode: "wide" | "follow" | "goal" = "wide";
    let modeTimer = 0;

    const ball: Vec = { x: 50, y: 50 };
    /** Ball height 0-1. A shot lifts the ball, so its shadow moves away. */
    let ballZ = 0;
    let ballSpin = 0;
    const history: Vec[] = [];

    let crowd: { x: number; y: number; s: number; a: number }[] = [];
    let frames = 0;
    let frameSum = 0;
    let frameMax = 0;
    let statStart = 0;
    let lastDebug = 0;

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const ease = (t: number) => t * t * (3 - 2 * t);

    /** Each team gets the numbers 1 to 11 with no duplicates. */
    const shirtNumbers = (slots: Slot[]) => {
      const used = new Set<string>();
      const next = (pref: string[]) => pref.find((n) => !used.has(n));
      return slots.map((s, i) => {
        let n: string | undefined;
        if (s.line === "GK") n = next(["1"]);
        else if (s.role === "CB") n = next(["4", "5", "6"]);
        else if (s.role === "LB" || s.role === "LWB") n = next(["3"]);
        else if (s.role === "RB" || s.role === "RWB") n = next(["2"]);
        else if (s.line === "MID") n = next(["8", "6", "10", "7", "11"]);
        else n = next(["9", "10", "11", "7"]);
        if (!n) n = next(["12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23"]);
        if (!n) n = String(i + 1);
        used.add(n);
        return n;
      });
    };

    const build = (p: PitchProps) => {
      // Real club kits. If a shirt is too dark for the turf, the accent
      // stripe and the outline keep it readable.
      const hc = p.homeColor;
      const ac = p.awayColor;
      const hAccent = lum(hc) > 0.55 ? shade(hc, -0.6) : shade(hc, 0.4);
      const aAccent = lum(ac) > 0.55 ? shade(ac, -0.6) : shade(ac, 0.4);
      const hn = shirtNumbers(p.homeSlots);
      const an = shirtNumbers(p.awaySlots);
      players = [
        ...p.homeSlots.map((s, i) => {
          const px = 4 + (s.x / 100) * 92;
          const py = 5 + (s.y / 100) * 90;
          return {
            home: true,
            role: s.role,
            line: s.line,
            num: hn[i],
            color: hc,
            accent: hAccent,
            baseX: px,
            baseY: py,
            x: px,
            y: py,
            vx: 0,
            vy: 0,
            trail: [],
            kick: 0,
            dir: 1,
            stride: Math.random() * 6,
          } as P;
        }),
        ...p.awaySlots.map((s, i) => {
          const px = 96 - (s.x / 100) * 92;
          const py = 95 - (s.y / 100) * 90;
          return {
            home: false,
            role: s.role,
            line: s.line,
            num: an[i],
            color: ac,
            accent: aAccent,
            baseX: px,
            baseY: py,
            x: px,
            y: py,
            vx: 0,
            vy: 0,
            trail: [],
            kick: 0,
            dir: -1,
            stride: Math.random() * 6,
          } as P;
        }),
      ];
      crowd = Array.from({ length: 240 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: 0.6 + Math.random() * 1.6,
        a: 0.05 + Math.random() * 0.15,
      }));
      ball.x = 50;
      ball.y = 50;
      ballZ = 0;
      owner = null;
      history.length = 0;
      cam.x = 50;
      cam.y = 50;
      cam.zoom = 1;
      ref.x = 50;
      ref.y = 34;
    };

    const nearest = (team: 0 | 1, x: number, y: number) => {
      let best = -1;
      let bd = Infinity;
      players.forEach((pl, i) => {
        if ((pl.home ? 0 : 1) !== team || pl.line === "GK") return;
        const d = Math.hypot(pl.x - x, pl.y - y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };

    const queue = (segs: Seg[]) => {
      seq = segs;
      segIndex = 0;
      segElapsed = 0;
      if (segs[0]) {
        segs[0].sx = ball.x;
        segs[0].sy = ball.y;
      }
    };

    /** Turn one match event into a short ball move that fits inside one minute. */
    const startAction = (a: PitchAction) => {
      const speed = Math.max(1, stateRef.current.speed || 1);
      // A move keeps a real length even at 4x, so the eye can follow it.
      const budget = clamp(2100 / speed, 1150, 2200);
      segKind = a.type;
      curAction = a;
      idleTeam = a.side === 0 ? 1 : 0;
      const log = ((window as unknown as { __pitchStarts?: unknown[] }).__pitchStarts ??= []);
      log.push({ min: a.min, type: a.type, side: a.side });
      if (log.length > 200) log.shift();
      const dir = a.side === 0 ? 1 : -1;
      const goalX = a.side === 0 ? 101 : -1;

      if (a.type === "kickoff" || a.type === "half" || a.type === "full") {
        camMode = "wide";
        modeTimer = 2.2 / speed;
        queue([{ x: 50, y: 50, dur: budget * 0.7, sx: ball.x, sy: ball.y }]);
        owner = null;
        return;
      }

      // A card stops the play: the referee steps in and shows the card.
      if (a.type === "card") {
        const who = nearest(a.side, ball.x, ball.y);
        const pl = who >= 0 ? players[who] : null;
        if (pl) {
          cardFlash = { side: a.side, red: !!a.red, life: 1, x: pl.x, y: pl.y };
          camMode = "follow";
          modeTimer = 1.8 / speed;
        }
        segKind = "card";
        queue([{ x: ball.x, y: ball.y, dur: budget * 0.4, sx: ball.x, sy: ball.y }]);
        return;
      }

      const mates = players
        .map((pl, i) => ({ pl, i }))
        .filter((o) => o.pl.home === (a.side === 0) && o.pl.line !== "GK");
      if (mates.length === 0) return;

      const distTo = (o: { pl: P }, x: number, y: number) => Math.hypot(o.pl.x - x, o.pl.y - y);
      // The man closest to the goal takes the shot, a central man carries the ball.
      const shooter = mates.slice().sort((p, q) => distTo(p, goalX, 50) - distTo(q, goalX, 50))[0];
      const carrier =
        mates
          .filter((o) => o.i !== shooter.i)
          .sort((p, q) => distTo(p, 50, 50) - distTo(q, 50, 50))[0] ?? shooter;

      if (a.type === "goal" || a.type === "save" || a.type === "miss" || a.type === "shot") {
        // Real football build-up: two passes, one dribble, then the shot.
        const aimY = clamp(shooter.pl.baseY + rand(-6, 6), 34, 66);
        const boxX = clamp(goalX - dir * (11 + rand(0, 9)), 8, 92);
        const pivot =
          mates.filter((o) => o.i !== shooter.i && o.i !== carrier.i).sort((p, q) => distTo(p, 50, 50) - distTo(q, 50, 50))[0] ??
          carrier;
        owner = carrier.i;
        camMode = "follow";
        modeTimer = 2.6 / speed;
        queue([
          { x: carrier.pl.x, y: carrier.pl.y, dur: budget * 0.16, sx: ball.x, sy: ball.y, to: carrier.i },
          { x: pivot.pl.x, y: pivot.pl.y, dur: budget * 0.18, sx: 0, sy: 0, to: pivot.i },
          { x: shooter.pl.x, y: shooter.pl.y, dur: budget * 0.18, sx: 0, sy: 0, to: shooter.i },
          { x: boxX, y: aimY, dur: budget * 0.24, sx: 0, sy: 0, carry: shooter.i },
          { x: dir > 0 ? 101 : -1, y: aimY, dur: budget * 0.24, sx: 0, sy: 0, shot: true, loft: rand(0.1, 0.45) },
        ]);
        return;
      }

      // Info, cards and other notes become a pass between two real teammates.
      const other = mates.find((o) => o.i !== carrier.i) ?? carrier;
      queue([
        { x: other.pl.x, y: other.pl.y, dur: budget * 0.6, sx: ball.x, sy: ball.y, to: other.i },
      ]);
      owner = carrier.i;
    };

    const idlePass = (now: number) => {
      const speed = Math.max(1, stateRef.current.speed || 1);
      if (owner === null || owner < 0 || (players[owner] && (players[owner].home ? 0 : 1) !== idleTeam)) {
        owner = nearest(idleTeam, ball.x, ball.y);
      }
      if (owner === null || owner < 0) return;
      const src = players[owner];
      // Give the ball to a teammate who stands ahead of the carrier.
      const mates = players
        .map((pl, i) => ({ pl, i }))
        .filter((o) => o.pl.home === src.home && o.pl.line !== "GK" && o.i !== owner);
      if (mates.length === 0) {
        idleNext = now + 900 / speed;
        return;
      }
      const dir = src.home ? 1 : -1;
      const ahead = mates.filter((o) => (o.pl.x - src.x) * dir > 3);
      const target = (ahead.length > 0 ? ahead : mates).sort(
        (p, q) => Math.abs(p.pl.y - src.y) - Math.abs(q.pl.y - src.y),
      )[0];
      queue([{ x: target.pl.x, y: target.pl.y, dur: clamp(520 / speed, 150, 520), sx: ball.x, sy: ball.y, to: target.i }]);
      segKind = "info";
      owner = target.i;
      idleNext = now + clamp(760 / speed, 220, 760);
    };

    const stepConfetti = (dt: number) => {
      if (confetti.length === 0) return;
      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= 1 - dt * 1.1;
        c.vy += 18 * dt;
        c.vy *= 1 - dt * 0.9;
        c.rot += c.vr * dt;
        c.life -= dt;
      }
      confetti = confetti.filter((c) => c.life > 0);
    };

    const step = (dt: number, now: number) => {
      const p = stateRef.current;
      if (players.length === 0) build(p);

      // ── goal replay ──
      if (replaying && replayFrames.length > 1) {
        const first = replayFrames[0].t;
        const last = replayFrames[replayFrames.length - 1].t;
        replayClock += dt * 1000;
        const at = first + replayClock;
        if (at >= last) {
          replaying = false;
          replayFrames = [];
          p.onReplay?.(false);
          ball.x = 50;
          ball.y = 50;
          ballZ = 0;
          return;
        }
        let i = 0;
        while (i < replayFrames.length - 2 && replayFrames[i + 1].t < at) i++;
        const a = replayFrames[i];
        const b = replayFrames[i + 1] ?? a;
        const k = b.t === a.t ? 0 : (at - a.t) / (b.t - a.t);
        ball.x = a.bx + (b.bx - a.bx) * k;
        ball.y = a.by + (b.by - a.by) * k;
        ballZ = 0.06;
        players.forEach((pl, idx) => {
          const pa = a.ps[idx];
          const pb = b.ps[idx] ?? pa;
          if (!pa) return;
          pl.x = pa.x + (pb.x - pa.x) * k;
          pl.y = pa.y + (pb.y - pa.y) * k;
        });
        stepConfetti(dt);
        return;
      }

      // React to the event for this minute.
      if (p.action) {
        const key = `${p.action.min}-${p.action.type}-${p.action.side}`;
        if (key !== lastKey) {
          lastKey = key;
          // A goal must finish before the next note takes the ball.
          const goalPlaying = segKind === "goal" && segIndex < seq.length;
          if (!(goalPlaying && p.action.type !== "goal")) startAction(p.action);
        }
      }
      if (p.minute < lastMinute - 2) {
        lastKey = "";
        seq = [];
        ball.x = 50;
        ball.y = 50;
      }
      lastMinute = p.minute;

      const ballX = ball.x;
      const ballY = ball.y;

      const activeSeg = segIndex < seq.length ? seq[segIndex] : null;
      const attackingHome = curAction ? curAction.side === 0 : true;
      const attack = curAction && (segKind === "goal" || segKind === "save" || segKind === "miss" || segKind === "shot");

      // Team shape follows the ball.
      const chase: [number, number] = [nearest(0, ballX, ballY), nearest(1, ballX, ballY)];
      players.forEach((pl, idx) => {
        const team: 0 | 1 = pl.home ? 0 : 1;
        const dir = pl.home ? 1 : -1;
        const push = ((ballX - 50) / 50) * (attack ? 16 : 10);
        const squeeze = 1 - Math.min(14, Math.abs(ballX - 50) * 0.18) / 100;

        let tx = pl.baseX + push * dir;
        let ty = 50 + (pl.baseY - 50) * squeeze;

        // A man close to the ball steps in to press, but only a little.
        const d = Math.hypot(pl.x - ballX, pl.y - ballY);
        const pressRange = pl.line === "GK" ? 7 : 15;
        if (d < pressRange) {
          const w = (1 - d / pressRange) * (pl.line === "GK" ? 0.25 : 0.32);
          tx += (ballX - tx) * w;
          ty += (ballY - ty) * w;
        }

        // Only the nearest teammate runs at the ball; the rest hold shape.
        if (chase[team] === idx && pl.line !== "GK") {
          tx += (ballX - tx) * 0.62;
          ty += (ballY - ty) * 0.62;
        }

        // During an attack the forwards run at the box and the carrier drives the ball.
        if (attack && (pl.home ? 0 : 1) === (attackingHome ? 0 : 1)) {
          if (pl.line === "ATT") {
            tx += (pl.home ? 1 : -1) * 9;
            ty = 50 + (pl.baseY - 50) * 0.62;
          } else if (pl.line === "MID") {
            tx += (pl.home ? 1 : -1) * 5;
          }
        }
        if (activeSeg?.carry === idx) {
          tx = activeSeg.x;
          ty = activeSeg.y;
        }

        // The scorer runs to the corner with his team behind him.
        if (celeb > 0.15 && scorerIdx === idx) {
          tx = pl.home ? 86 : 14;
          ty = pl.home ? 13 : 87;
        } else if (celeb > 0.15 && scorerIdx !== null && players[scorerIdx] && pl.home === players[scorerIdx].home && pl.line !== "GK") {
          tx += (players[scorerIdx].x - tx) * 0.35;
          ty += (players[scorerIdx].y - ty) * 0.35;
        }

        tx = clamp(tx, 3, 97);
        ty = clamp(ty, 4, 96);

        const speed = pl.line === "GK" ? 16 : pl.role === "CB" ? 20 : 24;
        const drive = activeSeg?.carry === idx ? 2.2 : 1;
        pl.vx += (tx - pl.x) * 0.03 * drive;
        pl.vy += (ty - pl.y) * 0.03 * drive;
        const v = Math.hypot(pl.vx, pl.vy);
        const cap = speed * dt;
        if (v > cap) {
          pl.vx = (pl.vx / v) * cap;
          pl.vy = (pl.vy / v) * cap;
        }
        pl.vx *= 0.9;
        pl.vy *= 0.9;
        pl.x += pl.vx;
        pl.y += pl.vy;

        // Run cycle: the stride speeds up with the movement.
        const moveSpeed = Math.hypot(pl.vx, pl.vy);
        pl.stride += moveSpeed * dt * 5.2 + dt * 0.6;
        if (Math.abs(pl.vx) + Math.abs(pl.vy) > 0.06) pl.dir = pl.vx >= 0 ? 1 : -1;

        pl.trail.push({ x: pl.x, y: pl.y });
        if (pl.trail.length > 6) pl.trail.shift();
        if (pl.kick > 0) pl.kick = Math.max(0, pl.kick - dt * 2.4);
      });

      // Keep players apart: two men never stand in the same spot.
      // Three passes settle a crowd without any visible jump.
      const MIN_GAP = 6.2;
      for (let pass = 0; pass < 3; pass++) {
        for (let a = 0; a < players.length; a++) {
          for (let b = a + 1; b < players.length; b++) {
            const pa = players[a];
            const pb = players[b];
            const dx = pb.x - pa.x;
            const dy = pb.y - pa.y;
            const dist = Math.hypot(dx, dy) || 0.01;
            if (dist >= MIN_GAP) continue;
            const pushAway = (MIN_GAP - dist) * 0.5;
            const ux = dx / dist;
            const uy = dy / dist;
            const gk = pa.line === "GK" || pb.line === "GK";
            const aShare = gk ? (pa.line === "GK" ? 0.1 : 0.9) : 0.5;
            pa.x -= ux * pushAway * 2 * aShare;
            pa.y -= uy * pushAway * 2 * aShare;
            pb.x += ux * pushAway * 2 * (1 - aShare);
            pb.y += uy * pushAway * 2 * (1 - aShare);
            pa.x = clamp(pa.x, 3, 97);
            pa.y = clamp(pa.y, 4, 96);
            pb.x = clamp(pb.x, 3, 97);
            pb.y = clamp(pb.y, 4, 96);
          }
        }
      }

      if (p.active) {
        if (segIndex < seq.length) {
          const seg = seq[segIndex];
          segElapsed += dt * 1000;
          const t = clamp(segElapsed / seg.dur, 0, 1);
          const e = ease(t);
          let tgX = seg.x;
          let tgY = seg.y;
          if (seg.carry !== undefined && players[seg.carry]) {
            tgX = players[seg.carry].x;
            tgY = players[seg.carry].y;
          } else if (seg.to !== undefined && players[seg.to]) {
            tgX = players[seg.to].x;
            tgY = players[seg.to].y;
          }
          ball.x = seg.sx + (tgX - seg.sx) * e;
          ball.y = seg.sy + (tgY - seg.sy) * e;

          // A lofted ball rises in an arc on the way to the goal.
          ballZ = seg.loft ? Math.sin(t * Math.PI) * seg.loft : 0;
          ballSpin += dt * (seg.shot ? 26 : 9);

          if (seg.shot) {
            const defTeam: 0 | 1 = curAction && curAction.side === 0 ? 1 : 0;
            players.forEach((pl) => {
              if (pl.line !== "GK") return;
              if ((pl.home ? 0 : 1) !== defTeam) return;
              const targetY = clamp(ball.y, 40, 60);
              pl.y += (targetY - pl.y) * 0.06;
              pl.x += pl.home ? -0.05 : 0.05;
            });
          }

          if (t >= 1) {
            // A shot always ends at the goal line of the attacking side.
            if (seg.shot) {
              const checks = ((window as unknown as { __pitchGoalChecks?: unknown[] }).__pitchGoalChecks ??= []);
              checks.push({
                min: curAction?.min ?? p.minute,
                side: curAction?.side ?? 0,
                kind: curAction?.type ?? "shot",
                ballX: +ball.x.toFixed(1),
                at: Math.round(now),
              });
            }
            segIndex++;
            segElapsed = 0;
            const next = seq[segIndex];
            if (next) {
              next.sx = ball.x;
              next.sy = ball.y;
              // Log the shot where it was struck, not at the goal line.
              if (next.shot) stateRef.current.onShot?.({ x: ball.x, y: ball.y, side: curAction?.side ?? 0 });
            } else {
              // Sequence complete.
              if (segKind === "goal") {
                ripple = 1;
                rippleSide = curAction?.side ?? 0;
                shake = 1;
                netPulse = 1;
                flash = 1;
                celeb = 1;
                scorerIdx = nearest(curAction?.side ?? 0, ball.x, ball.y);
                // Confetti bursts from the goal mouth.
                const gx = (curAction?.side ?? 0) === 0 ? 99 : 1;
                const teamColor = "#8a8a8a";
                for (let k = 0; k < 46; k++) {
                  confetti.push({
                    x: gx + rand(-3, 3),
                    y: rand(38, 62),
                    vx: ((curAction?.side ?? 0) === 0 ? -1 : 1) * rand(8, 40),
                    vy: rand(-26, 26),
                    rot: rand(0, Math.PI * 2),
                    vr: rand(-8, 8),
                    life: rand(0.9, 1.9),
                    color: k % 3 === 0 ? "#ffffff" : k % 3 === 1 ? teamColor : "#ededed",
                    w: rand(0.5, 1.3),
                    h: rand(0.35, 0.9),
                  });
                }
                ball.x = 50;
                ball.y = 50;
                owner = nearest(curAction && curAction.side === 0 ? 1 : 0, 50, 50);
                idleNext = now + 600;
                // Play the last move once more, in slow motion.
                // The last 1.4 seconds of play, whatever the frame rate.
                const lastT = record.length ? record[record.length - 1].t : 0;
                const tail = record.filter((f) => f.t >= lastT - 1400).slice(-400);
                if (tail.length > 12) {
                  replayFrames = tail;
                  replaying = true;
                  replayClock = 0;
                  record = [];
                  history.length = 0;
                  players.forEach((pl) => (pl.trail.length = 0));
                  stateRef.current.onReplay?.(true);
                }
              } else if (segKind === "save" || segKind === "miss") {
                const gkIdx = players.findIndex(
                  (pl) => pl.line === "GK" && (pl.home ? 0 : 1) === (curAction && curAction.side === 0 ? 1 : 0),
                );
                if (gkIdx >= 0) {
                  ball.x = players[gkIdx].x;
                  ball.y = players[gkIdx].y;
                  owner = gkIdx;
                }
                idleTeam = curAction && curAction.side === 0 ? 1 : 0;
                idleNext = now + 700;
              } else {
                idleNext = now + 600;
              }
            }
          }
        } else if (now > idleNext) {
          idlePass(now);
        }
      }

      // Between moves the ball stays at the feet of the man who has it.
      if (segIndex >= seq.length && owner !== null && players[owner]) {
        const o = players[owner];
        const k = Math.min(1, dt * 12);
        ball.x += (o.x - ball.x) * k;
        ball.y += (o.y - ball.y) * k;
      }

      if (now - lastDebug > 250) {
        lastDebug = now;
        let nearestGap = 999;
        for (const pl of players) nearestGap = Math.min(nearestGap, Math.hypot(pl.x - ball.x, pl.y - ball.y));
        (window as unknown as { __pitchDebug?: unknown }).__pitchDebug = {
          x: +ball.x.toFixed(1),
          y: +ball.y.toFixed(1),
          nearest: +nearestGap.toFixed(2),
          minute: p.minute,
          kind: segKind,
          speed: stateRef.current.speed,
          seg: segIndex,
          segs: seq.length,
          zoom: +cam.zoom.toFixed(2),
          celeb: +celeb.toFixed(2),
          action: p.action ? `${p.action.min}-${p.action.type}-${p.action.side}` : null,
          at: Math.round(performance.now()),
        };
      }

      if (stateRef.current.active) {
        record.push({ t: now, bx: ball.x, by: ball.y, ps: players.map((pl) => ({ x: pl.x, y: pl.y })) });
        if (record.length > 150) record.shift();
      }

      history.push({ x: ball.x, y: ball.y });
      if (history.length > 14) history.shift();
      if (ripple > 0) ripple = Math.max(0, ripple - dt * 0.6);
      if (shake > 0) shake = Math.max(0, shake - dt * 1.6);
      if (netPulse > 0) netPulse = Math.max(0, netPulse - dt * 0.7);
      if (flash > 0) flash = Math.max(0, flash - dt * 1.1);
      if (celeb > 0) {
        celeb = Math.max(0, celeb - dt * 0.34);
        if (celeb === 0) scorerIdx = null;
      }
      stepConfetti(dt);
    };

    const draw = (t: number) => {
      const p = stateRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const dt = prevT ? clamp((t - prevT) / 1000, 0.001, 0.05) : 0.016;
      prevT = t;
      // Slow motion on the last shot and while the scorer celebrates.
      const slow = (segKind === "goal" && segIndex >= seq.length - 1) || celeb > 0.5 ? 0.5 : 1;
      step(dt * slow, t);

      // Frame-rate sample for the dev measure.
      frames++;
      frameSum += dt * 1000;
      frameMax = Math.max(frameMax, dt * 1000);
      if (!statStart) statStart = t;
      if (t - statStart >= 1000) {
        const stats = { fps: Math.round((frames * 1000) / Math.max(1, t - statStart)), avg: +(frameSum / frames).toFixed(2), max: +frameMax.toFixed(1), frames };
        (window as unknown as { __pitchStats?: unknown }).__pitchStats = stats;
        frames = 0;
        frameSum = 0;
        frameMax = 0;
        statStart = t;
      }

      ctx.clearRect(0, 0, w, h);

      const pad = 16;
      const availW = w - pad * 2;
      const availH = h - pad * 2;
      let fw = availW;
      let fh = (fw * PITCH_H) / PITCH_W;
      if (fh > availH) {
        fh = availH;
        fw = (fh * PITCH_W) / PITCH_H;
      }
      // ── camera ──
      // Wide when play is quiet, closer on an attack, and a slow push into the
      // goal mouth while a goal runs. The move is smoothed, never a jump.
      if (modeTimer > 0) modeTimer = Math.max(0, modeTimer - dt);
      // The pitch always fills the canvas: no black frame around the grass.
      const fill = Math.max(1, w / fw, h / fh);
      let tX = 50;
      let tY = 50;
      let tZoom = 1;
      if (replaying) {
        tX = clamp(ball.x, 34, 66);
        tY = clamp(ball.y, 34, 66);
        tZoom = 1.75;
      } else if (celeb > 0.2) {
        tX = rippleSide === 0 ? 84 : 16;
        tY = clamp(ball.y, 40, 60);
        tZoom = 1.95;
      } else if ((segKind === "goal" || segKind === "save" || segKind === "miss") && segIndex >= 3) {
        // Shoot cam: the camera pushes in on the goal mouth for the finish.
        tX = curAction && curAction.side === 0 ? 84 : 16;
        tY = clamp(ball.y, 40, 60);
        tZoom = 1.7;
      } else if (camMode === "follow" || (segIndex < seq.length && segKind !== "idle")) {
        // Look ahead of the ball, so the camera leads the play.
        const aheadX = history.length > 4 ? ball.x - history[history.length - 5].x : 0;
        const aheadY = history.length > 4 ? ball.y - history[history.length - 5].y : 0;
        tX = clamp(ball.x + aheadX * 2.6, 30, 70);
        tY = clamp(ball.y + aheadY * 2.6, 30, 70);
        tZoom = 1.45;
      }
      if (modeTimer === 0 && segKind !== "goal") camMode = segIndex < seq.length ? camMode : "wide";
      const camK = Math.min(1, dt * (celeb > 0.2 ? 3.4 : 5.5));
      cam.x += (tX - cam.x) * camK;
      cam.y += (tY - cam.y) * camK;
      cam.zoom += (tZoom - cam.zoom) * Math.min(1, dt * 4.5);

      fw *= fill * cam.zoom;
      fh *= fill * cam.zoom;
      // Keep the view inside the pitch, so the grass never leaves the frame.
      const halfX = Math.min(50, (w * 100) / (2 * fw));
      const halfY = Math.min(50, (h * 100) / (2 * fh));
      cam.x = clamp(cam.x, halfX, 100 - halfX);
      cam.y = clamp(cam.y, halfY, 100 - halfY);
      const ox = w / 2 - (cam.x / 100) * fw;
      const oy = h / 2 - (cam.y / 100) * fh;

      const X = (v: number) => ox + (v / 100) * fw;
      const Y = (v: number) => oy + (v / 100) * fh;

      const outer = ctx.createLinearGradient(0, 0, 0, h);
      outer.addColorStop(0, "#0a1410");
      outer.addColorStop(1, "#050908");
      ctx.fillStyle = outer;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      if (shake > 0) ctx.translate(rand(-1, 1) * shake * 2, rand(-1, 1) * shake * 2);

      const homeKit = stateRef.current.homeColor;
      const awayKit = stateRef.current.awayColor;
      ctx.save();
      crowd.forEach((c) => {
        const cx = c.x * w;
        const cy = c.y * h;
        const inside = cx > ox - 6 && cx < ox + fw + 6 && cy > oy - 6 && cy < oy + fh + 6;
        if (inside) return;
        ctx.globalAlpha = c.a * (0.7 + 0.3 * Math.sin(t / 700 + c.x * 40));
        ctx.fillStyle = c.x < 0.5 ? homeKit : awayKit;
        ctx.fillRect(cx, cy, c.s, c.s);
      });
      ctx.restore();

      const grad = ctx.createLinearGradient(0, oy, 0, oy + fh);
      grad.addColorStop(0, "#1f8049");
      grad.addColorStop(0.5, "#1a6f3f");
      grad.addColorStop(1, "#145a33");
      ctx.fillStyle = grad;
      ctx.fillRect(ox, oy, fw, fh);

      // Mowing stripes, cut across the pitch like a real ground staff does.
      const stripes = 14;
      for (let i = 0; i < stripes; i++) {
        if (i % 2 === 0) continue;
        ctx.fillStyle = "rgba(255,255,255,0.055)";
        ctx.fillRect(ox + (i * fw) / stripes, oy, fw / stripes, fh);
      }
      // Faint turf texture.
      for (let i = 0; i < 900; i++) {
        const tx = ox + ((i * 37.3) % fw);
        const ty = oy + ((i * 71.7) % fh);
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.035)";
        ctx.fillRect(tx, ty, 2, 2);
      }

      const boardH = Math.max(3, fh * 0.022);
      for (let i = 0; i < 14; i++) {
        const bw = fw / 14;
        const tone = i % 3 === 0 ? "rgba(255,255,255,0.14)" : i % 3 === 1 ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.05)";
        ctx.fillStyle = tone;
        ctx.fillRect(ox + i * bw + 1, oy - boardH - 3, bw - 2, boardH);
        ctx.fillRect(ox + i * bw + 1, oy + fh + 3, bw - 2, boardH);
      }

      const light = ctx.createRadialGradient(ox + fw / 2, oy, 10, ox + fw / 2, oy + fh / 2, Math.max(fw, fh) * 0.85);
      light.addColorStop(0, "rgba(255,255,255,0.1)");
      light.addColorStop(0.6, "rgba(0,0,0,0.12)");
      light.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.fillStyle = light;
      ctx.fillRect(ox, oy, fw, fh);

      const line = "rgba(255,255,255,0.7)";
      ctx.strokeStyle = line;
      ctx.lineWidth = Math.max(1, fw / 620);
      ctx.strokeRect(ox, oy, fw, fh);
      ctx.beginPath();
      ctx.moveTo(X(50), oy);
      ctx.lineTo(X(50), oy + fh);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(50), Y(50), (fw / 100) * 9.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(50), Y(50), 1.4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fill();

      const boxW = fw * 0.157;
      const boxH = fh * 0.49;
      const sixW = fw * 0.05;
      const sixH = fh * 0.24;
      ctx.strokeRect(ox, Y(50) - boxH / 2, boxW, boxH);
      ctx.strokeRect(ox + fw - boxW, Y(50) - boxH / 2, boxW, boxH);
      ctx.strokeRect(ox, Y(50) - sixH / 2, sixW, sixH);
      ctx.strokeRect(ox + fw - sixW, Y(50) - sixH / 2, sixW, sixH);
      for (const gx of [11.5, 88.5]) {
        ctx.beginPath();
        ctx.arc(X(gx), Y(50), 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Penalty arcs (the D) and the corner arcs.
      ctx.beginPath();
      ctx.arc(X(11.5), Y(50), (fw / 100) * 9.15, -0.92, 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(88.5), Y(50), (fw / 100) * 9.15, Math.PI - 0.92, Math.PI + 0.92);
      ctx.stroke();
      for (const cxx of [0, 100]) {
        for (const cyy of [0, 100]) {
          ctx.beginPath();
          ctx.arc(X(cxx), Y(cyy), (fw / 100) * 1.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      const goalTop = Y(43.5);
      const goalH = fh * 0.13;
      for (const side of [0, 1]) {
        const gx = side === 0 ? ox - 8 : ox + fw;
        const bulge = netPulse > 0 && rippleSide === side ? Math.sin(netPulse * Math.PI) * 5 : 0;
        ctx.fillStyle = "rgba(6,16,11,0.6)";
        ctx.fillRect(side === 0 ? gx - bulge : gx, goalTop, 8 + bulge, goalH);
        // Net mesh, pushed outward when the ball hits it.
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          const x = (side === 0 ? gx - bulge : gx) + (8 + bulge) * t;
          ctx.beginPath();
          ctx.moveTo(x, goalTop);
          ctx.lineTo(x, goalTop + goalH);
          ctx.stroke();
        }
        for (let j = 1; j < 5; j++) {
          const y = goalTop + (goalH * j) / 5;
          ctx.beginPath();
          ctx.moveTo(side === 0 ? gx - bulge : gx, y);
          ctx.lineTo((side === 0 ? gx - bulge : gx) + 8 + bulge, y);
          ctx.stroke();
        }
        ctx.strokeStyle = netPulse > 0 && rippleSide === side ? "#ffffff" : "rgba(255,255,255,0.65)";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(side === 0 ? gx - bulge : gx, goalTop, 8 + bulge, goalH);
      }

      const r = Math.max(8, Math.min(17, fw / 48));

      // The referee: black kit with white stripes, always a step behind the ball.
      {
        ref.x += (clamp(ball.x - 11, 9, 91) - ref.x) * Math.min(1, dt * 1.25);
        ref.y += (clamp(ball.y + 15, 12, 88) - ref.y) * Math.min(1, dt * 1.25);
        const rx = X(ref.x);
        const ry = Y(ref.y);
        ctx.beginPath();
        ctx.ellipse(rx + 1.5, ry + 3, r * 0.9, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.32)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rx, ry, r * 0.82, 0, Math.PI * 2);
        ctx.fillStyle = "#1b1f24";
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.arc(rx, ry, r * 0.82, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = "rgba(245,248,250,0.92)";
        for (let s = -1; s <= 1; s++) ctx.fillRect(rx - r * 0.9 + ((s + 1) * r * 0.7), ry - r, r * 0.26, r * 2);
        ctx.restore();
        ctx.strokeStyle = "rgba(0,0,0,0.6)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx + r * 0.1, ry - r * 0.14, r * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = "#c9c9c9";
        ctx.fill();
      }

      // Draw the lowest men last, so bodies overlap with depth.
      [...players]
        .sort((a, b) => a.y - b.y)
        .forEach((pl) => {
        const x = X(pl.x);
        const y = Y(pl.y);
        const moving = Math.hypot(pl.vx, pl.vy) > 0.02;
        const carrier = Math.hypot(pl.x - ball.x, pl.y - ball.y) < 6;

        if (!replaying) {
          pl.trail.forEach((pt, k) => {
            ctx.beginPath();
            ctx.arc(X(pt.x), Y(pt.y), r * 0.42, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${(k / pl.trail.length) * 0.1})`;
            ctx.fill();
          });
        }

        ctx.beginPath();
        ctx.ellipse(x + r * 0.22, y + r * 0.42, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fill();

        if (carrier) {
          const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.4);
          glow.addColorStop(0, "rgba(255,255,255,0.28)");
          glow.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Kit token: a clean disc in the club colour with a bright rim.
        const ang = moving ? Math.atan2(pl.vy, pl.vx) : pl.dir > 0 ? 0 : Math.PI;
        const lightShirt = lum(pl.color) > 0.58;
        const disc = r * 0.86;

        // Facing wedge, so you can see which way a man looks and runs.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(r * 1.1, 0);
        ctx.lineTo(r * 0.52, -r * 0.46);
        ctx.lineTo(r * 0.52, r * 0.46);
        ctx.closePath();
        ctx.fillStyle = withAlpha(pl.color, 0.8);
        ctx.fill();
        ctx.restore();

        // Shirt disc, lit from the top left.
        const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 1.1);
        body.addColorStop(0, lighten(pl.color, 0.34));
        body.addColorStop(1, pl.color);
        ctx.beginPath();
        ctx.arc(x, y, disc, 0, Math.PI * 2);
        ctx.fillStyle = body;
        ctx.fill();

        // Sleeve band in the second club colour.
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, disc, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = pl.accent;
        ctx.fillRect(x - r, y + disc * 0.5, r * 2, disc * 0.34);
        ctx.restore();

        // Rim: bright outside, a thin dark edge inside.
        ctx.beginPath();
        ctx.arc(x, y, disc, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = Math.max(1.6, r * 0.16);
        ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = Math.max(0.7, r * 0.05);
        ctx.stroke();

        if (pl.kick > 0) {
          ctx.beginPath();
          ctx.arc(x, y, r * (1.3 + (1 - pl.kick) * 1.1), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,255,255,${pl.kick * 0.28})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // The number sits right on the shirt, with a thin outline.
        ctx.font = `800 ${Math.round(r * 0.85)}px "Inter", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(1.6, r * 0.24);
        ctx.strokeStyle = lightShirt ? "rgba(8,8,8,0.55)" : "rgba(255,255,255,0.6)";
        ctx.strokeText(pl.num, x, y + 0.5);
        ctx.fillStyle = lightShirt ? "#0a0a0a" : "#ffffff";
        ctx.fillText(pl.num, x, y + 0.5);
      });

      // A card goes up over the player, then fades.
      if (cardFlash && cardFlash.life > 0) {
        cardFlash.life = Math.max(0, cardFlash.life - dt * 0.6);
        const cxp = X(cardFlash.x);
        const cyp = Y(cardFlash.y) - r * 1.9 - (1 - cardFlash.life) * r * 0.8;
        ctx.save();
        ctx.globalAlpha = Math.min(1, cardFlash.life * 2.2);
        ctx.fillStyle = cardFlash.red ? "#7c7c7c" : "#ededed";
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        const cw = r * 0.62;
        const ch = r * 0.9;
        ctx.roundRect(cxp - cw / 2, cyp - ch / 2, cw, ch, r * 0.08);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Ball trail. It only shows when the ball moves fast.
      const tailFrom = history[Math.max(0, history.length - 8)];
      const ballSpeed = tailFrom ? Math.hypot(ball.x - tailFrom.x, ball.y - tailFrom.y) : 0;
      const trailA = replaying ? 0 : Math.min(0.55, ballSpeed * 0.05);
      if (trailA > 0.04) {
        history.slice(-8).forEach((pt, i, arr) => {
          const k = (i + 1) / arr.length;
          ctx.beginPath();
          ctx.arc(X(pt.x), Y(pt.y), Math.max(1, r * 0.34 * k), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${trailA * k})`;
          ctx.fill();
        });
      }

      // The ball grows with height, and its shadow stays on the grass.
      const lift = ballZ * r * 2.6;
      const bx = X(ball.x);
      const by = Y(ball.y) - lift;
      const br = Math.max(3, r * (0.5 + ballZ * 0.32));
      ctx.beginPath();
      ctx.ellipse(bx + 1.5, by + lift + 2.5, br * 1.05, br * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${0.42 - ballZ * 0.2})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      // Panels of the ball, turned by the spin.
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(20,26,24,0.85)";
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const a = ballSpin + (sIdx * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(bx + Math.cos(a) * br * 0.55, by + Math.sin(a) * br * 0.55, br * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
      ctx.lineWidth = Math.max(1, br * 0.22);
      ctx.stroke();

      if (ripple > 0) {
        const gx = rippleSide === 0 ? ox + fw : ox;
        for (let k = 0; k < 2; k++) {
          const rr = (1 - ripple) * fw * (0.2 + k * 0.06) + 8;
          ctx.beginPath();
          ctx.arc(gx, Y(50), rr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,255,255,${ripple * (0.5 - k * 0.18)})`;
          ctx.lineWidth = 3 - k;
          ctx.stroke();
        }
      }

      // The scorer glows while he celebrates.
      if (celeb > 0 && scorerIdx !== null && players[scorerIdx]) {
        const s = players[scorerIdx];
        const sx = X(s.x);
        const sy = Y(s.y);
        const aura = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 3.4);
        aura.addColorStop(0, withAlpha(s.color, 0.55 * celeb));
        aura.addColorStop(1, withAlpha(s.color, 0));
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, r * (1.4 + (1 - celeb) * 2.2), 0, Math.PI * 2);
        ctx.strokeStyle = withAlpha(s.color, 0.8 * celeb);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Confetti from the goal mouth.
      for (const c of confetti) {
        const cx = X(c.x);
        const cy = Y(c.y);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(c.rot);
        ctx.globalAlpha = Math.min(1, c.life);
        ctx.fillStyle = c.color;
        ctx.fillRect((-c.w * r) / 2, (-c.h * r) / 2, c.w * r, c.h * r);
        ctx.restore();
      }

      // Whole-pitch flash on the goal.
      if (flash > 0) {
        const g = ctx.createRadialGradient(X(50), Y(50), 4, X(50), Y(50), Math.max(fw, fh) * 0.7);
        g.addColorStop(0, withAlpha(stateRef.current.homeColor ?? "#ffffff", 0.2 * flash));
        g.addColorStop(0.55, `rgba(255,255,255,${0.08 * flash})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(ox, oy, fw, fh);
      }

      if (p.highlight) {
        const hx = X(p.highlight.x);
        const hy = Y(p.highlight.y);
        const g = ctx.createRadialGradient(hx, hy, 1, hx, hy, fw * 0.05);
        g.addColorStop(0, `${p.highlight.color}66`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, fw * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvasRef} className="h-full w-full" />;
}

function parseHex(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
}

function lighten(hex: string, amount: number) {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(rgb[0])},${mix(rgb[1])},${mix(rgb[2])})`;
}

/** amount < 0 darkens, amount > 0 lightens. */
function shade(hex: string, amount: number) {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const mix = (c: number) =>
    amount >= 0 ? Math.round(c + (255 - c) * amount) : Math.round(c * (1 + amount));
  return `rgb(${mix(rgb[0])},${mix(rgb[1])},${mix(rgb[2])})`;
}

function withAlpha(hex: string, alpha: number) {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

/** Perceived brightness, 0 = black, 1 = white. */
function lum(hex: string) {
  const rgb = parseHex(hex);
  if (!rgb) return 0.5;
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
}

