import { useEffect, useRef } from "react";
import type { Slot } from "../game/formations";

export interface PitchProps {
  homeSlots: Slot[];
  awaySlots: Slot[];
  homeColor: string;
  awayColor: string;
  ball: { x: number; y: number };
  highlight: { x: number; y: number; color: string } | null;
  active: boolean;
}

interface Dot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  color: string;
  ring: boolean;
  num: string;
  trail: { x: number; y: number }[];
}

/** Animated 2D top-down pitch: 22 players and the ball. */
export default function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(props);
  stateRef.current = props;
  const dotsRef = useRef<Dot[] | null>(null);
  const ballRef = useRef({ x: 50, y: 50 });
  const ballTrail = useRef<{ x: number; y: number }[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;

    const ensureDots = (p: PitchProps) => {
      if (dotsRef.current) return dotsRef.current;
      const dots: Dot[] = [];
      const hc = readable(p.homeColor);
      const ac = readable(p.awayColor);
      const shirt = (s: Slot, i: number) => {
        if (s.line === "GK") return "1";
        if (s.role === "CB") return ["4", "5", "6"][i % 3];
        if (s.role === "LB" || s.role === "LWB") return "3";
        if (s.role === "RB" || s.role === "RWB") return "2";
        if (s.line === "MID") return ["6", "8", "10", "7", "11"][i % 5];
        return ["9", "10", "7", "11"][i % 4];
      };
      p.homeSlots.forEach((s, i) =>
        dots.push({ x: s.x, y: s.y, tx: s.x, ty: s.y, color: hc, ring: false, num: shirt(s, i), trail: [] }),
      );
      p.awaySlots.forEach((s, i) =>
        dots.push({ x: 100 - s.x, y: 100 - s.y, tx: 100 - s.x, ty: 100 - s.y, color: ac, ring: false, num: shirt(s, i), trail: [] }),
      );
      dotsRef.current = dots;
      return dots;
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
      ctx.clearRect(0, 0, w, h);

      // Keep a real 105 x 68 pitch ratio and letterbox it.
      const pad = 14;
      const availW = w - pad * 2;
      const availH = h - pad * 2;
      let pw = availW;
      let ph = pw / 1.545;
      if (ph > availH) {
        ph = availH;
        pw = ph * 1.545;
      }
      const padX = pad + (availW - pw) / 2;
      const padY = pad + (availH - ph) / 2;
      const X = (v: number) => padX + (v / 100) * pw;
      const Y = (v: number) => padY + (v / 100) * ph;

      // surround
      ctx.fillStyle = "#08120e";
      ctx.fillRect(0, 0, w, h);
      // turf
      const grad = ctx.createLinearGradient(0, padY, 0, padY + ph);
      grad.addColorStop(0, "#12412e");
      grad.addColorStop(0.5, "#0e3224");
      grad.addColorStop(1, "#0b291d");
      ctx.fillStyle = grad;
      ctx.fillRect(padX, padY, pw, ph);
      const stripes = 14;
      for (let i = 0; i < stripes; i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.022)";
          ctx.fillRect(padX + (i * pw) / stripes, padY, pw / stripes, ph);
        }
      }
      // crowd glow outside the pitch
      const crowd = ctx.createRadialGradient(w / 2, h / 2, Math.min(pw, ph) * 0.35, w / 2, h / 2, Math.max(pw, ph) * 0.78);
      crowd.addColorStop(0, "rgba(0,0,0,0)");
      crowd.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = crowd;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(190,235,210,0.32)";
      ctx.lineWidth = 1.3;
      ctx.strokeRect(padX, padY, pw, ph);
      ctx.beginPath();
      ctx.moveTo(X(50), Y(0));
      ctx.lineTo(X(50), Y(100));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(50), Y(50), Math.min(pw, ph) * 0.115, 0, Math.PI * 2);
      ctx.stroke();
      // centre spot
      ctx.beginPath();
      ctx.arc(X(50), Y(50), 1.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(190,235,210,0.5)";
      ctx.fill();

      // penalty and goal areas
      ctx.strokeRect(X(0), Y(50 - 21), pw * 0.16, ph * 0.42);
      ctx.strokeRect(X(100 - 16), Y(50 - 21), pw * 0.16, ph * 0.42);
      ctx.strokeRect(X(0), Y(50 - 9), pw * 0.055, ph * 0.18);
      ctx.strokeRect(X(100 - 5.5), Y(50 - 9), pw * 0.055, ph * 0.18);
      // penalty spots and arcs
      for (const gx of [11, 89]) {
        ctx.beginPath();
        ctx.arc(X(gx), Y(50), 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // goals with net hatch
      for (const side of [0, 1]) {
        const gx = side === 0 ? padX - 6 : padX + pw;
        ctx.fillStyle = "rgba(220,245,235,0.14)";
        ctx.fillRect(gx, Y(50 - 6.5), 6, ph * 0.13);
        ctx.strokeStyle = "rgba(220,245,235,0.4)";
        ctx.strokeRect(gx, Y(50 - 6.5), 6, ph * 0.13);
      }

      const dots = ensureDots(p);
      const bx = p.ball.x;
      const by = p.ball.y;

      dots.forEach((d, i) => {
        const isHome = i < p.homeSlots.length;
        const s = isHome ? p.homeSlots[i] : p.awaySlots[i - p.homeSlots.length];
        const baseX = isHome ? s.x : 100 - s.x;
        const baseY = isHome ? s.y : 100 - s.y;
        // drift with the ball
        d.tx = baseX + (bx - 50) * (isHome ? 0.22 : 0.3) + Math.sin(t / 1400 + i) * 0.7;
        d.ty = baseY + (by - 50) * 0.28 + Math.cos(t / 1700 + i * 1.7) * 0.7;
        d.x += (d.tx - d.x) * 0.05;
        d.y += (d.ty - d.y) * 0.05;
        d.trail.push({ x: d.x, y: d.y });
        if (d.trail.length > 7) d.trail.shift();

        const px = X(d.x);
        const py = Y(d.y);
        const dist = Math.hypot(d.x - bx, d.y - by);
        d.ring = dist < 9;

        // motion trail
        ctx.beginPath();
        for (let k = 0; k < d.trail.length; k++) {
          const pt = d.trail[k];
          const a = (k / d.trail.length) * 0.18;
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          ctx.beginPath();
          ctx.arc(X(pt.x), Y(pt.y), 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // shadow
        ctx.beginPath();
        ctx.ellipse(px + 1.5, py + 3, 7, 4, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.fill();

        if (d.ring) {
          ctx.beginPath();
          ctx.arc(px, py, 12.5, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(110,231,183,0.55)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        const body = ctx.createRadialGradient(px - 2, py - 2.5, 1, px, py, 8);
        body.addColorStop(0, lighten(d.color, 0.25));
        body.addColorStop(1, d.color);
        ctx.beginPath();
        ctx.arc(px, py, 7.4, 0, Math.PI * 2);
        ctx.fillStyle = body;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.stroke();
        // shirt number
        ctx.fillStyle = "rgba(0,0,0,0.72)";
        ctx.font = `bold ${Math.max(7, Math.round(w / 120))}px "Inter", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(d.num, px, py + 0.5);
      });

      ballRef.current.x += (bx - ballRef.current.x) * 0.1;
      ballRef.current.y += (by - ballRef.current.y) * 0.1;
      const bpx = X(ballRef.current.x);
      const bpy = Y(ballRef.current.y);
      ballTrail.current.push({ x: bx, y: by });
      if (ballTrail.current.length > 10) ballTrail.current.shift();

      if (p.highlight) {
        const g = ctx.createRadialGradient(X(p.highlight.x), Y(p.highlight.y), 1, X(p.highlight.x), Y(p.highlight.y), 30);
        g.addColorStop(0, `${p.highlight.color}66`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(X(p.highlight.x), Y(p.highlight.y), 30, 0, Math.PI * 2);
        ctx.fill();
      }

      // ball trail
      ballTrail.current.forEach((pt, i) => {
        ctx.beginPath();
        ctx.arc(X(pt.x), Y(pt.y), 1.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248,250,252,${(i / ballTrail.current.length) * 0.25})`;
        ctx.fill();
      });

      ctx.beginPath();
      ctx.arc(bpx, bpy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bpx, bpy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.lineWidth = 1;
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvasRef} className="h-full w-full" />;
}

/** Mix very dark club colours toward white so the dots stay visible on the pitch. */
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
