import { useEffect, useRef } from "react";
import type { Slot } from "../game/formations";

export interface PitchAction {
  type: "kickoff" | "half" | "full" | "goal" | "shot" | "miss" | "save" | "card" | "sub" | "injury" | "info";
  side: 0 | 1;
  min: number;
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
}

interface Seg {
  x: number;
  y: number;
  dur: number;
  sx: number;
  sy: number;
  shot?: boolean;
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
    let colors = "";
    let lastKey = "";
    let lastMinute = -1;
    let prevT = 0;

    let seq: Seg[] = [];
    let segIndex = 0;
    let segElapsed = 0;
    let segKind = "idle";
    let curAction: PitchAction | null = null;
    let idleNext = 0;
    let idleTeam: 0 | 1 = 0;
    let ripple = 0;
    let rippleSide: 0 | 1 = 0;
    let shake = 0;

    const ball: Vec = { x: 50, y: 50 };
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

    const shirt = (s: Slot, i: number) => {
      if (s.line === "GK") return "1";
      if (s.role === "CB") return ["4", "5", "6"][i % 3];
      if (s.role === "LB" || s.role === "LWB") return "3";
      if (s.role === "RB" || s.role === "RWB") return "2";
      if (s.line === "MID") return ["6", "8", "10", "7", "11"][i % 5];
      return ["9", "10", "7", "11"][i % 4];
    };

    const build = (p: PitchProps) => {
      const hc = readable(p.homeColor);
      const ac = readable(p.awayColor);
      players = [
        ...p.homeSlots.map((s, i) => {
          const px = 4 + (s.x / 100) * 92;
          const py = 5 + (s.y / 100) * 90;
          return {
            home: true,
            role: s.role,
            line: s.line,
            num: shirt(s, i),
            color: hc,
            accent: readable(p.homeAccent ?? p.homeColor),
            baseX: px,
            baseY: py,
            x: px,
            y: py,
            vx: 0,
            vy: 0,
            trail: [],
            kick: 0,
          } as P;
        }),
        ...p.awaySlots.map((s, i) => {
          const px = 96 - (s.x / 100) * 92;
          const py = 95 - (s.y / 100) * 90;
          return {
            home: false,
            role: s.role,
            line: s.line,
            num: shirt(s, i),
            color: ac,
            accent: readable(p.awayAccent ?? p.awayColor),
            baseX: px,
            baseY: py,
            x: px,
            y: py,
            vx: 0,
            vy: 0,
            trail: [],
            kick: 0,
          } as P;
        }),
      ];
      colors = p.homeColor + p.awayColor + (p.homeAccent ?? "") + (p.awayAccent ?? "");
      crowd = Array.from({ length: 240 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: 0.6 + Math.random() * 1.6,
        a: 0.05 + Math.random() * 0.15,
      }));
      ball.x = 50;
      ball.y = 50;
      history.length = 0;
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
      const dir = a.side === 0 ? 1 : -1;
      const speed = Math.max(1, stateRef.current.speed || 1);
      const budget = Math.min(760, (300 / speed) * 0.7);
      segKind = a.type;
      curAction = a;
      idleTeam = a.side === 0 ? 1 : 0;

      if (a.type === "kickoff" || a.type === "half") {
        queue([{ x: 50, y: 50, dur: budget * 0.8, sx: ball.x, sy: ball.y }]);
        return;
      }
      if (a.type === "goal" || a.type === "save" || a.type === "miss" || a.type === "shot") {
        queue([
          { x: 50 + dir * 10, y: rand(32, 68), dur: budget * 0.22, sx: ball.x, sy: ball.y },
          { x: 50 + dir * 22, y: rand(26, 74), dur: budget * 0.24, sx: 0, sy: 0 },
          { x: 50 + dir * 33, y: rand(36, 64), dur: budget * 0.26, sx: 0, sy: 0 },
          { x: dir > 0 ? 101 : -1, y: rand(44, 56), dur: budget * 0.28, sx: 0, sy: 0, shot: true },
        ]);
        return;
      }
      // Info, cards and other notes become a simple pass on that side.
      queue([
        { x: 50 + dir * rand(6, 16), y: rand(24, 76), dur: budget * 0.5, sx: ball.x, sy: ball.y },
        { x: 50 + dir * rand(18, 28), y: rand(24, 76), dur: budget * 0.5, sx: 0, sy: 0 },
      ]);
    };

    const idlePass = (now: number) => {
      const from = nearest(idleTeam, ball.x, ball.y);
      if (from < 0) return;
      const src = players[from];
      // Receive the ball first if it is far away.
      if (Math.hypot(src.x - ball.x, src.y - ball.y) > 18) {
        queue([{ x: src.x, y: src.y, dur: 320, sx: ball.x, sy: ball.y }]);
        segKind = "info";
        idleNext = now + 620;
        return;
      }
      const to = nearest(idleTeam, src.x + (src.home ? 14 : -14), src.y + rand(-14, 14));
      if (to >= 0 && to !== from) {
        const t = players[to];
        const speed = Math.max(1, stateRef.current.speed || 1);
        queue([{ x: t.x, y: t.y, dur: Math.min(360, (300 / speed) * 0.8), sx: ball.x, sy: ball.y }]);
        segKind = "info";
      }
      idleNext = now + 320 / Math.max(1, stateRef.current.speed || 1);
    };

    const step = (dt: number, now: number) => {
      const p = stateRef.current;
      if (colors !== p.homeColor + p.awayColor + (p.homeAccent ?? "") + (p.awayAccent ?? "")) build(p);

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

      // Team shape follows the ball.
      const chase: [number, number] = [nearest(0, ballX, ballY), nearest(1, ballX, ballY)];
      players.forEach((pl, idx) => {
        const team: 0 | 1 = pl.home ? 0 : 1;
        const dir = pl.home ? 1 : -1;
        const push = ((ballX - 50) / 50) * (pl.home === (segKind === "goal" || segKind === "save" || segKind === "miss") ? 14 : 10);
        const squeeze = 1 - Math.min(14, Math.abs(ballX - 50) * 0.18) / 100;

        let tx = pl.baseX + push * dir;
        let ty = 50 + (pl.baseY - 50) * squeeze;

        const d = Math.hypot(pl.x - ballX, pl.y - ballY);
        const pressRange = pl.line === "GK" ? 8 : 24;
        if (d < pressRange) {
          const w = (1 - d / pressRange) * (pl.line === "GK" ? 0.3 : 0.8);
          tx += (ballX - tx) * w;
          ty += (ballY - ty) * w;
        }

        // The nearest teammate chases the ball.
        if (chase[team] === idx && pl.line !== "GK") {
          tx += (ballX - tx) * 0.55;
          ty += (ballY - ty) * 0.55;
        }

        tx = clamp(tx, 3, 97);
        ty = clamp(ty, 4, 96);

        const speed = pl.line === "GK" ? 16 : pl.role === "CB" ? 20 : 24;
        pl.vx += (tx - pl.x) * 0.03;
        pl.vy += (ty - pl.y) * 0.03;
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

        pl.trail.push({ x: pl.x, y: pl.y });
        if (pl.trail.length > 6) pl.trail.shift();
        if (pl.kick > 0) pl.kick = Math.max(0, pl.kick - dt * 2.4);
      });

      if (p.active) {
        if (segIndex < seq.length) {
          const seg = seq[segIndex];
          segElapsed += dt * 1000;
          const t = clamp(segElapsed / seg.dur, 0, 1);
          const e = ease(t);
          ball.x = seg.sx + (seg.x - seg.sx) * e;
          ball.y = seg.sy + (seg.y - seg.sy) * e;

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
            segIndex++;
            segElapsed = 0;
            const next = seq[segIndex];
            if (next) {
              next.sx = ball.x;
              next.sy = ball.y;
            } else {
              // Sequence complete.
              if (segKind === "goal") {
                const checks = ((window as unknown as { __pitchGoalChecks?: unknown[] }).__pitchGoalChecks ??= []);
                checks.push({
                  min: curAction?.min ?? p.minute,
                  side: curAction?.side ?? 0,
                  ballX: +ball.x.toFixed(1),
                  at: Math.round(now),
                });
                ripple = 1;
                rippleSide = curAction?.side ?? 0;
                shake = 1;
                ball.x = 50;
                ball.y = 50;
                idleNext = now + 600;
              } else if (segKind === "save" || segKind === "miss") {
                const gkIdx = players.findIndex(
                  (pl) => pl.line === "GK" && (pl.home ? 0 : 1) === (curAction && curAction.side === 0 ? 1 : 0),
                );
                if (gkIdx >= 0) {
                  ball.x = players[gkIdx].x;
                  ball.y = players[gkIdx].y;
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

      if (now - lastDebug > 250) {
        lastDebug = now;
        (window as unknown as { __pitchDebug?: unknown }).__pitchDebug = {
          x: +ball.x.toFixed(1),
          y: +ball.y.toFixed(1),
          minute: p.minute,
          kind: segKind,
          speed: stateRef.current.speed,
          seg: segIndex,
          segs: seq.length,
          action: p.action ? `${p.action.min}-${p.action.type}-${p.action.side}` : null,
          at: Math.round(performance.now()),
        };
      }

      history.push({ x: ball.x, y: ball.y });
      if (history.length > 14) history.shift();
      if (ripple > 0) ripple = Math.max(0, ripple - dt * 0.6);
      if (shake > 0) shake = Math.max(0, shake - dt * 1.6);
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
      step(dt, t);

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
      const ox = pad + (availW - fw) / 2;
      const oy = pad + (availH - fh) / 2;
      const X = (v: number) => ox + (v / 100) * fw;
      const Y = (v: number) => oy + (v / 100) * fh;

      const outer = ctx.createLinearGradient(0, 0, 0, h);
      outer.addColorStop(0, "#060a09");
      outer.addColorStop(1, "#040706");
      ctx.fillStyle = outer;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      if (shake > 0) ctx.translate(rand(-1, 1) * shake * 2, rand(-1, 1) * shake * 2);

      ctx.save();
      crowd.forEach((c) => {
        const cx = c.x * w;
        const cy = c.y * h;
        const inside = cx > ox - 6 && cx < ox + fw + 6 && cy > oy - 6 && cy < oy + fh + 6;
        if (inside) return;
        ctx.globalAlpha = c.a * (0.7 + 0.3 * Math.sin(t / 700 + c.x * 40));
        ctx.fillStyle = "#9fd8c0";
        ctx.fillRect(cx, cy, c.s, c.s);
      });
      ctx.restore();

      const grad = ctx.createLinearGradient(0, oy, 0, oy + fh);
      grad.addColorStop(0, "#154936");
      grad.addColorStop(0.45, "#103a29");
      grad.addColorStop(1, "#0c2e21");
      ctx.fillStyle = grad;
      ctx.fillRect(ox, oy, fw, fh);

      const stripes = 16;
      for (let i = 0; i < stripes; i++) {
        if (i % 2 === 0) continue;
        ctx.fillStyle = "rgba(255,255,255,0.022)";
        ctx.fillRect(ox + (i * fw) / stripes, oy, fw / stripes, fh);
      }

      const boardH = Math.max(3, fh * 0.022);
      for (let i = 0; i < 14; i++) {
        const bw = fw / 14;
        const tone = i % 3 === 0 ? "rgba(61,220,151,0.16)" : i % 3 === 1 ? "rgba(120,150,255,0.13)" : "rgba(255,255,255,0.07)";
        ctx.fillStyle = tone;
        ctx.fillRect(ox + i * bw + 1, oy - boardH - 3, bw - 2, boardH);
        ctx.fillRect(ox + i * bw + 1, oy + fh + 3, bw - 2, boardH);
      }

      const light = ctx.createRadialGradient(ox + fw / 2, oy, 10, ox + fw / 2, oy + fh / 2, Math.max(fw, fh) * 0.85);
      light.addColorStop(0, "rgba(255,255,255,0.05)");
      light.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = light;
      ctx.fillRect(ox, oy, fw, fh);

      const line = "rgba(222,246,236,0.34)";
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
      ctx.fillStyle = "rgba(226,248,238,0.55)";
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
      for (const side of [0, 1]) {
        const gx = side === 0 ? ox - 7 : ox + fw;
        ctx.fillStyle = "rgba(226,248,238,0.12)";
        ctx.fillRect(gx, Y(43.5), 7, fh * 0.13);
        ctx.strokeStyle = "rgba(226,248,238,0.42)";
        ctx.strokeRect(gx, Y(43.5), 7, fh * 0.13);
      }

      const r = Math.max(6.2, Math.min(12, fw / 58));
      players.forEach((pl, i) => {
        const x = X(pl.x);
        const y = Y(pl.y);
        const moving = Math.hypot(pl.vx, pl.vy) > 0.02;
        const carrier = Math.hypot(pl.x - ball.x, pl.y - ball.y) < 6;

        pl.trail.forEach((pt, k) => {
          ctx.beginPath();
          ctx.arc(X(pt.x), Y(pt.y), r * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${(k / pl.trail.length) * 0.1})`;
          ctx.fill();
        });

        ctx.beginPath();
        ctx.ellipse(x + r * 0.22, y + r * 0.42, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fill();

        if (carrier) {
          const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.4);
          glow.addColorStop(0, "rgba(143,243,198,0.28)");
          glow.addColorStop(1, "rgba(143,243,198,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        if (moving) {
          const dir = Math.atan2(pl.vy, pl.vx);
          const bob = Math.sin(t / 90 + i) * r * 0.4;
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          for (const side of [-1, 1]) {
            const off = side * r * 0.42 + bob * side;
            ctx.beginPath();
            ctx.ellipse(x + Math.cos(dir + Math.PI / 2) * off, y + Math.sin(dir + Math.PI / 2) * off, r * 0.19, r * 0.13, dir, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
        body.addColorStop(0, lighten(pl.color, 0.3));
        body.addColorStop(1, pl.color);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = body;
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = pl.accent;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x - r, y + r * 0.42, r * 2, r * 0.3);
        ctx.restore();

        ctx.lineWidth = Math.max(1.4, r * 0.24);
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.stroke();

        if (pl.kick > 0) {
          ctx.beginPath();
          ctx.arc(x, y, r * (1.3 + (1 - pl.kick) * 1.1), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,255,255,${pl.kick * 0.28})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        ctx.fillStyle = "rgba(6,12,9,0.8)";
        ctx.font = `700 ${Math.round(r * 1.02)}px "Inter", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pl.num, x, y + r * 0.06);
      });

      history.forEach((pt, i) => {
        const a = (i / history.length) * 0.22;
        ctx.beginPath();
        ctx.arc(X(pt.x), Y(pt.y), Math.max(1, r * 0.18), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248,250,252,${a})`;
        ctx.fill();
      });

      const bx = X(ball.x);
      const by = Y(ball.y);
      ctx.beginPath();
      ctx.ellipse(bx + 1, by + 2.5, r * 0.42, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.6, r * 0.42), 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (ripple > 0) {
        const gx = rippleSide === 0 ? ox + fw : ox;
        for (let k = 0; k < 2; k++) {
          const rr = (1 - ripple) * fw * (0.2 + k * 0.06) + 8;
          ctx.beginPath();
          ctx.arc(gx, Y(50), rr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(143,243,198,${ripple * (0.5 - k * 0.18)})`;
          ctx.lineWidth = 3 - k;
          ctx.stroke();
        }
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

/** Mix very dark club colours toward white so the shirts stay readable on the pitch. */
function readable(hex: string) {
  if (luminance(hex) >= 0.2) return hex;
  return lighten(hex, 0.55);
}

function lighten(hex: string, amount: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
