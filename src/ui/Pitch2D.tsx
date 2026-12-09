import { useEffect, useRef } from "react";
import type { Slot } from "../game/formations";

export interface PitchProps {
  homeSlots: Slot[];
  awaySlots: Slot[];
  homeColor: string;
  awayColor: string;
  homeAccent?: string;
  awayAccent?: string;
  ball: { x: number; y: number };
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

type Mode = "pass" | "shot" | "carry" | "reset";

interface Ball {
  x: number;
  y: number;
  mode: Mode;
  t: number;
  dur: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  curve: number;
  target: number | null;
  team: 0 | 1;
  spin: number;
  lastKick: number;
}

const PITCH_W = 105;
const PITCH_H = 68;

/**
 * Animated 2D match view. A small possession model decides passes, carries and
 * shots, so the ball and 22 players move like a real game rather than a loop.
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
    let nextAction = 0;
    let prevT = 0;
    let goalRipple = 0;
    let goalSide: 0 | 1 = 0;
    let crowd: { x: number; y: number; s: number; a: number }[] = [];

    const ball: Ball = {
      x: 50,
      y: 50,
      mode: "reset",
      t: 1,
      dur: 1,
      sx: 50,
      sy: 50,
      tx: 50,
      ty: 50,
      curve: 0,
      target: null,
      team: 0,
      spin: 0,
      lastKick: 0,
    };

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
      crowd = Array.from({ length: 260 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: 0.6 + Math.random() * 1.6,
        a: 0.05 + Math.random() * 0.16,
      }));
    };

    const nearest = (team: 0 | 1, x: number, y: number) => {
      let best = -1;
      let bd = Infinity;
      players.forEach((p, i) => {
        if ((p.home ? 0 : 1) !== team) return;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };

    const gkOf = (team: 0 | 1) => players.findIndex((p) => (p.home ? 0 : 1) === team && p.line === "GK");

    /** Pick the next pass target for the team in possession. */
    const pickPass = (from: number) => {
      const p = players[from];
      const team: 0 | 1 = p.home ? 0 : 1;
      const dir = p.home ? 1 : -1;
      const options = players
        .map((q, i) => ({ q, i }))
        .filter(({ q, i }) => i !== from && (q.home ? 0 : 1) === team)
        .map(({ q, i }) => {
          const dx = (q.x - p.x) * dir;
          const dy = Math.abs(q.y - p.y);
          if (dx < -12) return null;
          if (dx > 55) return null;
          let score = 1 + dx * 0.07 - dy * 0.02 + Math.random() * 1.5;
          if (q.line === "GK") score -= 2;
          if (q.role === "ST" || q.role === "CF") score += dx > 10 ? 0.8 : 0;
          return { i, score };
        })
        .filter(Boolean) as { i: number; score: number }[];
      if (!options.length) return null;
      options.sort((a, b) => b.score - a.score);
      const pick = options[Math.floor(Math.random() * Math.min(3, options.length))];
      return pick.i;
    };

    const startPass = (from: number, now: number) => {
      const p = players[from];
      const team: 0 | 1 = p.home ? 0 : 1;
      let target = pickPass(from);
      if (target == null) target = nearest(team, 50, 50);

      // Interception: sometimes the ball finds an opponent in the lane.
      if (Math.random() < 0.24) {
        const mid = target != null ? players[target] : p;
        const opp: 0 | 1 = team === 0 ? 1 : 0;
        const near = nearest(opp, (p.x + mid.x) / 2, (p.y + mid.y) / 2);
        if (near >= 0) target = near;
      }
      if (target == null) return;

      const t = players[target];
      const dist = Math.hypot(t.x - p.x, t.y - p.y);
      ball.mode = "pass";
      ball.sx = p.x;
      ball.sy = p.y;
      ball.tx = t.x;
      ball.ty = t.y;
      ball.t = 0;
      ball.dur = clamp(dist / 78, 0.15, 0.75);
      ball.curve = rand(-6, 6);
      ball.target = target;
      ball.team = team;
      ball.lastKick = from;
      ball.spin = 0;
      p.kick = 1;
      nextAction = now + rand(250, 700);
    };

    const startShot = (from: number, now: number) => {
      const p = players[from];
      const team: 0 | 1 = p.home ? 0 : 1;
      const gx = p.home ? 100 : 0;
      const gy = rand(43, 57);
      ball.mode = "shot";
      ball.sx = p.x;
      ball.sy = p.y;
      ball.tx = gx;
      ball.ty = gy;
      ball.t = 0;
      ball.dur = clamp(Math.hypot(gx - p.x, 50 - p.y) / 190, 0.22, 0.6);
      ball.curve = rand(-4, 4);
      ball.target = null;
      ball.team = team;
      ball.lastKick = from;
      p.kick = 1;
      nextAction = now + 1400;
    };

    const resolve = (now: number) => {
      if (ball.mode === "shot") {
        const team = ball.team;
        // Keeper saves most shots; the score line is decided by the engine.
        const saved = Math.random() < 0.62;
        if (saved) {
          const gk = gkOf(team === 0 ? 1 : 0);
          if (gk >= 0) {
            players[gk].x += (ball.tx - players[gk].x) * 0.2;
            ball.mode = "carry";
            ball.target = gk;
          }
        } else {
          goalRipple = 1;
          goalSide = team;
          ball.mode = "reset";
          ball.x = 50;
          ball.y = 50;
          ball.t = 1;
          ball.dur = 1;
          ball.sx = 50;
          ball.sy = 50;
          ball.tx = 50;
          ball.ty = 50;
          nextAction = now + 900;
          ball.team = team === 0 ? 1 : 0;
          ball.target = null;
          return;
        }
      } else if (ball.mode === "pass" && ball.target != null) {
        const t = players[ball.target];
        if (t) {
          ball.mode = "carry";
          ball.team = t.home ? 0 : 1;
        }
      }
      ball.target = null;
      nextAction = now + rand(200, 800);
    };

    const chooseAction = (now: number) => {
      const carrierIdx = ball.target;
      const carrier =
        carrierIdx != null && players[carrierIdx]
          ? carrierIdx
          : nearest(ball.team, ball.x, ball.y);
      if (carrier < 0) return;
      const p = players[carrier];
      ball.target = carrier;
      ball.mode = "carry";
      const inFinalThird = p.home ? p.x > 74 : p.x < 26;
      const roll = Math.random();
      if (inFinalThird && roll < 0.42) startShot(carrier, now);
      else if (roll < 0.96) startPass(carrier, now);
      else nextAction = now + 500;
    };

    const step = (dt: number, now: number) => {
      const p = stateRef.current;
      if (colors !== p.homeColor + p.awayColor + (p.homeAccent ?? "") + (p.awayAccent ?? "")) build(p);

      const ballX = ball.x;
      const ballY = ball.y;

      // Shape: teams push up with the ball and fall back without it.
      players.forEach((pl, i) => {
        const team: 0 | 1 = pl.home ? 0 : 1;
        const hasBall = ball.team === team;
        const dir = pl.home ? 1 : -1;
        const push = hasBall ? ((ballX - 50) / 50) * 13 : ((ballX - 50) / 50) * 8;
        const squeeze = 1 - Math.min(14, Math.abs(ballX - 50) * 0.18) / 100;
        const homeAdvance = hasBall ? 3 : -2;

        let tx = pl.baseX + push * dir + homeAdvance * dir;
        let ty = 50 + (pl.baseY - 50) * squeeze;

        // Nearest players close down the ball.
        const d = Math.hypot(pl.x - ballX, pl.y - ballY);
        const pressRange = pl.line === "GK" ? 8 : pl.home === (ball.team === 0) ? 16 : 26;
        if (d < pressRange) {
          const w = (1 - d / pressRange) * (pl.line === "GK" ? 0.35 : 0.85);
          tx += (ballX - tx) * w;
          ty += (ballY - ty) * w;
        }

        // Move to receive the pass, or for keepers, move to the shot.
        if (i === ball.target && ball.mode === "pass") {
          tx += (ball.tx - tx) * 0.5;
          ty += (ball.ty - ty) * 0.5;
        }
        if (ball.mode === "shot" && pl.line === "GK") {
          const gkTeam: 0 | 1 = pl.home ? 0 : 1;
          if (gkTeam !== ball.team) {
            tx += (ball.tx - tx) * 0.6;
            ty += (ball.ty - ty) * 0.95;
          }
        }

        tx = clamp(tx, 3, 97);
        ty = clamp(ty, 4, 96);

        const speed = pl.line === "GK" ? 15 : pl.role === "CB" ? 19 : 23;
        pl.vx += (tx - pl.x) * 0.55 * dt * 60 * 0.018;
        pl.vy += (ty - pl.y) * 0.55 * dt * 60 * 0.018;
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

      // Ball behaviour
      if (p.active) {
        if (ball.mode === "carry") {
          const carrier = ball.target != null ? players[ball.target] : null;
          if (carrier) {
            ball.x = carrier.x + carrier.vx * 2.2;
            ball.y = carrier.y + carrier.vy * 2.2;
            ball.spin += dt * 6;
            // Carry the ball toward goal.
            carrier.x += (carrier.home ? 1 : -1) * dt * 1.6;
          }
          if (now > nextAction) chooseAction(now);
        } else if (ball.mode === "pass" || ball.mode === "shot") {
          ball.t += dt / ball.dur;
          const t = Math.min(1, ball.t);
          const s = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const mx = (ball.sx + ball.tx) / 2;
          const my = (ball.sy + ball.ty) / 2 - ball.curve * Math.sin(t * Math.PI);
          const q = 1 - s;
          ball.x = q * q * ball.sx + 2 * q * s * mx + s * s * ball.tx;
          ball.y = q * q * ball.sy + 2 * q * s * my + s * s * ball.ty;
          ball.spin += dt * 22;
          if (ball.t >= 1) resolve(now);
        } else if (ball.mode === "reset") {
          if (now > nextAction) {
            const gk = gkOf(ball.team);
            if (gk >= 0) {
              ball.mode = "carry";
              ball.target = gk;
              nextAction = now + 500;
            } else chooseAction(now);
          }
        }
      }

      if (goalRipple > 0) goalRipple = Math.max(0, goalRipple - dt * 0.55);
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

      ctx.clearRect(0, 0, w, h);

      // Field rect keeps the real 105 x 68 ratio.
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

      // stadium surround
      const outer = ctx.createLinearGradient(0, 0, 0, h);
      outer.addColorStop(0, "#060a09");
      outer.addColorStop(1, "#040706");
      ctx.fillStyle = outer;
      ctx.fillRect(0, 0, w, h);

      // crowd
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

      // turf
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

      // advertising boards around the pitch
      const boardH = Math.max(3, fh * 0.022);
      for (let i = 0; i < 14; i++) {
        const bw = fw / 14;
        const tone = i % 3 === 0 ? "rgba(61,220,151,0.16)" : i % 3 === 1 ? "rgba(120,150,255,0.13)" : "rgba(255,255,255,0.07)";
        ctx.fillStyle = tone;
        ctx.fillRect(ox + i * bw + 1, oy - boardH - 3, bw - 2, boardH);
        ctx.fillRect(ox + i * bw + 1, oy + fh + 3, bw - 2, boardH);
      }

      // light falloff
      const light = ctx.createRadialGradient(ox + fw / 2, oy, 10, ox + fw / 2, oy + fh / 2, Math.max(fw, fh) * 0.85);
      light.addColorStop(0, "rgba(255,255,255,0.05)");
      light.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = light;
      ctx.fillRect(ox, oy, fw, fh);

      // markings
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
      // goal nets
      for (const side of [0, 1]) {
        const gx = side === 0 ? ox - 7 : ox + fw;
        ctx.fillStyle = "rgba(226,248,238,0.12)";
        ctx.fillRect(gx, Y(43.5), 7, fh * 0.13);
        ctx.strokeStyle = "rgba(226,248,238,0.42)";
        ctx.strokeRect(gx, Y(43.5), 7, fh * 0.13);
      }

      // pass / shot line
      if (ball.mode === "pass" || ball.mode === "shot") {
        ctx.beginPath();
        ctx.moveTo(X(ball.sx), Y(ball.sy));
        ctx.lineTo(X(ball.tx), Y(ball.ty));
        ctx.strokeStyle = ball.mode === "shot" ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.09)";
        ctx.lineWidth = ball.mode === "shot" ? 2 : 1;
        ctx.stroke();
      }

      // players
      const r = Math.max(6.2, Math.min(12, fw / 58));
      players.forEach((pl, i) => {
        const x = X(pl.x);
        const y = Y(pl.y);
        const moving = Math.hypot(pl.vx, pl.vy) > 0.02;
        const carrier = ball.target === i && ball.mode === "carry";

        // trail
        pl.trail.forEach((pt, k) => {
          ctx.beginPath();
          ctx.arc(X(pt.x), Y(pt.y), r * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${(k / pl.trail.length) * 0.1})`;
          ctx.fill();
        });

        // shadow
        ctx.beginPath();
        ctx.ellipse(x + r * 0.22, y + r * 0.42, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fill();

        if (carrier) {
          const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.6);
          glow.addColorStop(0, "rgba(143,243,198,0.32)");
          glow.addColorStop(1, "rgba(143,243,198,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // feet when running
        if (moving) {
          const dir = Math.atan2(pl.vy, pl.vx);
          const bob = Math.sin(t / 90 + i) * r * 0.4;
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          for (const side of [-1, 1]) {
            const off = side * r * 0.42 + bob * side;
            ctx.beginPath();
            ctx.ellipse(
              x + Math.cos(dir + Math.PI / 2) * off,
              y + Math.sin(dir + Math.PI / 2) * off,
              r * 0.19,
              r * 0.13,
              dir,
              0,
              Math.PI * 2,
            );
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
        // kit trim band keeps near-white or near-black kits apart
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

        // kick puff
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

      // ball trail
      if (ball.mode === "pass" || ball.mode === "shot") {
        const steps = ball.mode === "shot" ? 7 : 4;
        for (let i = steps; i > 0; i--) {
          const back = clamp(ball.t - i * 0.035, 0, 1);
          const s = back < 0.5 ? 2 * back * back : 1 - Math.pow(-2 * back + 2, 2) / 2;
          const mx = (ball.sx + ball.tx) / 2;
          const my = (ball.sy + ball.ty) / 2 - ball.curve * Math.sin(back * Math.PI);
          const q = 1 - s;
          const bx = q * q * ball.sx + 2 * q * s * mx + s * s * ball.tx;
          const by = q * q * ball.sy + 2 * q * s * my + s * s * ball.ty;
          ctx.beginPath();
          ctx.arc(X(bx), Y(by), r * (0.16 + 0.12 * (1 - i / steps)), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(248,250,252,${0.3 * (1 - i / steps)})`;
          ctx.fill();
        }
      }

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
      // spin detail
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(1.1, r * 0.17), ball.spin, ball.spin + 2.2);
      ctx.strokeStyle = "rgba(20,30,26,0.7)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // goal ripple
      if (goalRipple > 0) {
        const gx = goalSide === 0 ? ox + fw : ox;
        const rr = (1 - goalRipple) * fw * 0.22 + 8;
        ctx.beginPath();
        ctx.arc(gx, Y(50), rr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(143,243,198,${goalRipple * 0.55})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // highlight from the match events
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
