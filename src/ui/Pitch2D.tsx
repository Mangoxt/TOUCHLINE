import { useEffect, useRef } from "react";
import type { PitchReplay } from "../types";

export interface PitchPlayer {
  name: string;
  num: string;
  role: string;
  line: string;
}

export interface PitchProps {
  /** Real positions from the match engine. */
  replay: PitchReplay | null;
  /** Match clock in seconds, read every frame so the view stays smooth. */
  clockRef: { current: number };
  /** Goal minutes, for the pitch-side celebration. */
  goals: { side: 0 | 1; min: number }[];
  homePlayers?: PitchPlayer[];
  awayPlayers?: PitchPlayer[];
  homeColor: string;
  awayColor: string;
  homeAccent?: string;
  awayAccent?: string;
}

/** Pitch size in metres. */
const W = 105;
const H = 68;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function parseHex(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return [200, 200, 200] as [number, number, number];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
}

function lighten(hex: string, amount: number) {
  const [r, g, b] = parseHex(hex);
  const m = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

function darken(hex: string, amount: number) {
  const [r, g, b] = parseHex(hex);
  const m = (c: number) => Math.round(c * (1 - amount));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

function alpha(hex: string, a: number) {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

type Confetti = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; color: string };

/** The broadcast view: the whole pitch, a camera that follows the ball and
 * real players from the simulation. No invented action. */
export default function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ref = useRef<PitchProps>(props);
  ref.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;

    let vw = 1;
    let vh = 1;
    let dpr = 1;
    let scale = 8;
    let tilt = 0.82;

    const cam = { x: W / 2, y: H / 2, zoom: 1, shake: 0 };
    const target = { x: W / 2, y: H / 2, zoom: 1 };

    let confetti: Confetti[] = [];
    let flash = 0;
    let lastGoalKey = "";
    let ballTrail: { x: number; y: number }[] = [];
    let lastT = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = Math.max(1, Math.round(rect.width));
      vh = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // The pitch always fills the frame from side to side.
      scale = vw / (W + 6);
      tilt = clamp(vh / (H * scale * 1.06), 0.6, 1);
    };
    resize();
    window.addEventListener("resize", resize);

    const proj = (x: number, y: number, z = 0) => ({
      x: vw / 2 + (x - cam.x) * scale * cam.zoom,
      y: vh / 2 + (y - cam.y) * scale * cam.zoom * tilt - z * scale * cam.zoom * 0.55,
    });

    /** One frame of positions at a match second, interpolated between samples. */
    const sample = (clock: number) => {
      const rp = ref.current.replay;
      if (!rp) return null;
      const raw = (clock - rp.start) / rp.step;
      const f = clamp(raw, 0, rp.frames - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(rp.frames - 1, i0 + 1);
      const t = f - i0;
      const d = rp.data;
      const a = i0 * 47;
      const b = i1 * 47;
      const players: { x: number; y: number }[] = [];
      for (let i = 0; i < 22; i++) {
        players.push({
          x: lerp(d[a + i * 2], d[b + i * 2], t),
          y: lerp(d[a + i * 2 + 1], d[b + i * 2 + 1], t),
        });
      }
      return {
        players,
        ball: {
          x: lerp(d[a + 44], d[b + 44], t),
          y: lerp(d[a + 45], d[b + 45], t),
          v: lerp(d[a + 46], d[b + 46], t),
        },
      };
    };

    const drawStadium = () => {
      const g = ctx.createLinearGradient(0, 0, 0, vh);
      g.addColorStop(0, "#0b1310");
      g.addColorStop(1, "#050807");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
      // Crowd band around the pitch.
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 220; i++) {
        const x = (i * 137.5) % vw;
        const y = (i * 91.7) % vh;
        const near = y < vh * 0.08 || y > vh * 0.92 || x < vw * 0.04 || x > vw * 0.96;
        if (!near) continue;
        const c = i % 7 === 0 ? "#8a8f99" : i % 5 === 0 ? "#b9bcc4" : "#4d535c";
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 2.2, 1.6);
      }
      ctx.restore();
    };

    const drawPitch = () => {
      const tl = proj(0, 0);
      const br = proj(W, H);
      const w = br.x - tl.x;
      const h = br.y - tl.y;

      // Grass, cut in stripes.
      const stripes = 14;
      for (let i = 0; i < stripes; i++) {
        const y0 = tl.y + (h / stripes) * i;
        ctx.fillStyle = i % 2 === 0 ? "#1e4429" : "#1a3d24";
        ctx.fillRect(tl.x, y0, w, h / stripes + 1);
      }
      // Light falling from above.
      const light = ctx.createRadialGradient(vw / 2, vh * 0.2, 20, vw / 2, vh * 0.4, vw * 0.8);
      light.addColorStop(0, "rgba(255,255,255,0.10)");
      light.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = light;
      ctx.fillRect(tl.x, tl.y, w, h);

      const lw = Math.max(1, scale * cam.zoom * 0.16);
      const line = (pts: [number, number][]) => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => {
          const p = proj(x, y);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      };
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = lw;

      line([
        [0, 0],
        [W, 0],
        [W, H],
        [0, H],
        [0, 0],
      ]);
      line([
        [W / 2, 0],
        [W / 2, H],
      ]);
      const c = proj(W / 2, H / 2);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 9.15 * scale * cam.zoom, 9.15 * scale * cam.zoom * tilt, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, lw * 1.2, lw * 1.2 * tilt, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fill();

      for (const left of [true, false]) {
        const x0 = left ? 0 : W - 16.5;
        line([
          [x0, H / 2 - 20.16],
          [x0 + 16.5, H / 2 - 20.16],
          [x0 + 16.5, H / 2 + 20.16],
          [x0, H / 2 + 20.16],
        ]);
        const sx = left ? 0 : W - 5.5;
        line([
          [sx, H / 2 - 9.16],
          [sx + 5.5, H / 2 - 9.16],
          [sx + 5.5, H / 2 + 9.16],
          [sx, H / 2 + 9.16],
        ]);
        const spot = proj(left ? 11 : W - 11, H / 2);
        ctx.beginPath();
        ctx.ellipse(spot.x, spot.y, lw * 0.9, lw * 0.9 * tilt, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fill();
        // Goal, with the net behind the line.
        const goalLeft = proj(left ? -2.2 : W, H / 2 - 3.66, 0);
        const goalRight = proj(left ? -2.2 : W, H / 2 + 3.66, 0);
        const goalTopL = proj(left ? -2.2 : W, H / 2 - 3.66, 2.44);
        const goalTopR = proj(left ? -2.2 : W, H / 2 + 3.66, 2.44);
        ctx.fillStyle = "rgba(240,245,240,0.10)";
        ctx.beginPath();
        ctx.moveTo(goalLeft.x, goalLeft.y);
        ctx.lineTo(goalRight.x, goalRight.y);
        ctx.lineTo(goalTopR.x, goalTopR.y);
        ctx.lineTo(goalTopL.x, goalTopL.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = Math.max(1, lw * 0.5);
        for (let i = 1; i < 6; i++) {
          const y = H / 2 - 3.66 + (7.32 / 6) * i;
          const a = proj(left ? -2.2 : W, y, 0);
          const b = proj(left ? -2.2 : W, y, 2.44);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = Math.max(1.2, lw * 1.2);
        ctx.beginPath();
        ctx.moveTo(goalTopL.x, goalTopL.y);
        ctx.lineTo(goalTopR.x, goalTopR.y);
        ctx.lineTo(goalRight.x, goalRight.y);
        ctx.stroke();
      }
    };

    const drawPlayers = (frame: ReturnType<typeof sample>, st: PitchProps) => {
      if (!frame) return;
      const r = Math.max(4.2, scale * cam.zoom * 1.15);
      const order = frame.players
        .map((p, i) => ({ p, i }))
        .sort((a, b) => a.p.y - b.p.y);
      const owner = nearest(frame, frame.ball);
      for (const { p, i } of order) {
        const home = i < 11;
        const base = home ? st.homeColor : st.awayColor;
        const accent = home ? st.homeAccent ?? lighten(base, 0.35) : st.awayAccent ?? lighten(base, 0.35);
        const meta = (home ? st.homePlayers : st.awayPlayers)?.[home ? i : i - 11];
        const pos = proj(p.x, p.y, 0);
        // Shadow.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + r * 0.62, r * 0.8, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fill();
        // Legs.
        ctx.strokeStyle = darken(base, 0.55);
        ctx.lineWidth = Math.max(1.4, r * 0.26);
        ctx.beginPath();
        ctx.moveTo(pos.x - r * 0.22, pos.y + r * 0.15);
        ctx.lineTo(pos.x - r * 0.26, pos.y + r * 0.6);
        ctx.moveTo(pos.x + r * 0.22, pos.y + r * 0.15);
        ctx.lineTo(pos.x + r * 0.26, pos.y + r * 0.6);
        ctx.stroke();
        // Shirt.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y - r * 0.2, r * 0.52, r * 0.66, 0, 0, Math.PI * 2);
        ctx.fillStyle = base;
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.12);
        ctx.strokeStyle = darken(base, 0.5);
        ctx.stroke();
        // Shoulder band in the second colour.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y - r * 0.34, r * 0.44, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fillStyle = alpha(accent, 0.85);
        ctx.fill();
        // Head.
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.98, r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = "#e0b892";
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 1;
        ctx.stroke();
        // Number.
        ctx.font = `800 ${Math.round(r * 0.62)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(255,255,255,0.96)";
        ctx.fillText(meta?.num ?? String(i + 1), pos.x, pos.y - r * 0.16);

        if (i === owner) {
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y + r * 0.66, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,255,255,0.9)";
          ctx.lineWidth = Math.max(1.4, r * 0.14);
          ctx.stroke();
          // Name chip, once per side.
          const label = meta?.name ?? "";
          if (label) {
            ctx.font = `700 ${Math.round(Math.max(9, r * 0.62))}px Inter, system-ui, sans-serif`;
            const tw = ctx.measureText(label).width;
            const bw = tw + 8;
            const by = pos.y - r * 2.05;
            ctx.fillStyle = "rgba(6,10,8,0.78)";
            ctx.beginPath();
            ctx.roundRect(pos.x - bw / 2, by - Math.max(7, r * 0.55), bw, Math.max(13, r * 1.1), 4);
            ctx.fill();
            ctx.fillStyle = "#f2f2f2";
            ctx.fillText(label, pos.x, by);
          }
        }
      }
    };

    const drawBall = (frame: ReturnType<typeof sample>) => {
      if (!frame) return;
      const b = frame.ball;
      ballTrail.push({ x: b.x, y: b.y });
      if (ballTrail.length > 14) ballTrail.shift();
      const z = clamp((b.v - 12) * 0.05, 0, 2.4);
      for (let i = 0; i < ballTrail.length - 1; i++) {
        const t = i / ballTrail.length;
        const p = proj(ballTrail[i].x, ballTrail[i].y, 0);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.2, scale * cam.zoom * 0.22 * (0.4 + t)), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.05 + t * 0.14})`;
        ctx.fill();
      }
      const ground = proj(b.x, b.y, 0);
      const bp = proj(b.x, b.y, z);
      const br = Math.max(2.6, scale * cam.zoom * 0.4);
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y + 1, br * 1.2, br * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${0.42 - z * 0.1})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2);
      ctx.fillStyle = "#f8f8f5";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = Math.max(1, br * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bp.x - br * 0.25, bp.y - br * 0.2, br * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(20,26,22,0.55)";
      ctx.fill();
    };

    const drawFrame = (dt: number) => {
      const st = ref.current;
      ctx.clearRect(0, 0, vw, vh);
      drawStadium();
      floatCamera(st, dt);
      ctx.save();
      ctx.translate(cam.shake * (Math.random() - 0.5), cam.shake * (Math.random() - 0.5));
      drawPitch();
      const frame = sample(st.clockRef.current);
      drawPlayers(frame, st);
      drawBall(frame);
      ctx.restore();
      drawEffects(dt);
    };

    const floatCamera = (st: PitchProps, dt: number) => {
      const frame = sample(st.clockRef.current);
      const bx = frame?.ball.x ?? W / 2;
      const by = frame?.ball.y ?? H / 2;
      const nearGoal = Math.min(bx, W - bx);
      target.zoom = nearGoal < 22 ? 1.24 : nearGoal < 40 ? 1.1 : 1;
      target.x = W / 2 + (bx - W / 2) * 0.5;
      target.y = H / 2 + (by - H / 2) * 0.4;
      // Never show what is past the touchlines: the view stops at the pitch edge.
      // Let a little of the goal behind the line stay in view.
      const hw = W / 2 / target.zoom - 3;
      const hh = H / 2 / target.zoom;
      target.x = clamp(target.x, hw, W - hw);
      target.y = clamp(target.y, hh, H - hh);
      const k = 1 - Math.pow(0.001, dt);
      cam.x = lerp(cam.x, target.x, k);
      cam.y = lerp(cam.y, target.y, k);
      cam.zoom = lerp(cam.zoom, target.zoom, k * 0.8);
      cam.shake = Math.max(0, cam.shake - dt * 18);
    };

    const drawEffects = (dt: number) => {
      const st = ref.current;
      // A goal on the pitch: shake, flash and confetti at the goal mouth.
      const scored = st.goals.filter((g) => g.min * 60 <= st.clockRef.current && st.clockRef.current - g.min * 60 < 8);
      for (const g of scored) {
        const key = `${g.min}:${g.side}`;
        if (key === lastGoalKey) continue;
        lastGoalKey = key;
        cam.shake = 10;
        flash = 0.85;
        const gx = g.side === 0 ? W : 0;
        for (let i = 0; i < 40; i++) {
          confetti.push({
            x: gx,
            y: H / 2 + (Math.random() - 0.5) * 12,
            z: 1 + Math.random() * 3,
            vx: (Math.random() - 0.5) * 18,
            vy: (Math.random() - 0.5) * 14,
            vz: -2 - Math.random() * 5,
            life: 1 + Math.random() * 0.8,
            color: g.side === 0 ? st.homeColor : st.awayColor,
          });
        }
      }
      confetti = confetti.filter((c) => c.life > 0);
      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z = Math.max(0, c.z + c.vz * dt);
        c.vz -= 6 * dt;
        c.life -= dt * 0.5;
        const p = proj(c.x, c.y, c.z);
        ctx.fillStyle = alpha(c.color, Math.min(1, c.life));
        ctx.fillRect(p.x, p.y, 3, 3);
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 3);
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.16})`;
        ctx.fillRect(0, 0, vw, vh);
      }
    };

    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      drawFrame(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="h-full w-full" />;
}

/** Index of the player closest to the ball, 0-21. */
function nearest(frame: { players: { x: number; y: number }[]; ball: { x: number; y: number } }, ball: { x: number; y: number }) {
  let best = -1;
  let bd = 1e9;
  frame.players.forEach((p, i) => {
    const d = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}
