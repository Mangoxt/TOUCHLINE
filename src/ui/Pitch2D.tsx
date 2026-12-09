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
}

/** Animated 2D top-down pitch: 22 players and the ball. */
export default function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(props);
  stateRef.current = props;
  const dotsRef = useRef<Dot[] | null>(null);
  const ballRef = useRef({ x: 50, y: 50 });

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
      for (const s of p.homeSlots) dots.push({ x: s.x, y: s.y, tx: s.x, ty: s.y, color: hc, ring: false });
      for (const s of p.awaySlots) dots.push({ x: 100 - s.x, y: 100 - s.y, tx: 100 - s.x, ty: 100 - s.y, color: ac, ring: false });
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

      const pad = 14;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      const X = (v: number) => pad + (v / 100) * pw;
      const Y = (v: number) => pad + (v / 100) * ph;

      // turf
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#0e2c20");
      grad.addColorStop(1, "#0a231a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const stripes = 10;
      for (let i = 0; i < stripes; i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.018)";
          ctx.fillRect(pad + (i * pw) / stripes, pad, pw / stripes, ph);
        }
      }

      ctx.strokeStyle = "rgba(160,220,190,0.28)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(pad, pad, pw, ph);
      ctx.beginPath();
      ctx.moveTo(X(50), Y(0));
      ctx.lineTo(X(50), Y(100));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(50), Y(50), Math.min(pw, ph) * 0.115, 0, Math.PI * 2);
      ctx.stroke();
      // boxes
      ctx.strokeRect(X(0), Y(50 - 21), pw * 0.16, ph * 0.42);
      ctx.strokeRect(X(100 - 16), Y(50 - 21), pw * 0.16, ph * 0.42);
      ctx.strokeRect(X(0), Y(50 - 9), pw * 0.055, ph * 0.18);
      ctx.strokeRect(X(100 - 5.5), Y(50 - 9), pw * 0.055, ph * 0.18);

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
        const px = X(d.x);
        const py = Y(d.y);
        const dist = Math.hypot(d.x - bx, d.y - by);
        d.ring = dist < 9;
        if (d.ring) {
          ctx.beginPath();
          ctx.arc(px, py, 11, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(110,231,183,0.55)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(px, py, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = luminance(d.color) < 0.28 ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)";
        ctx.stroke();
        // small direction notch
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fill();
      });

      ballRef.current.x += (bx - ballRef.current.x) * 0.12;
      ballRef.current.y += (by - ballRef.current.y) * 0.12;
      const bpx = X(ballRef.current.x);
      const bpy = Y(ballRef.current.y);

      if (p.highlight) {
        const g = ctx.createRadialGradient(X(p.highlight.x), Y(p.highlight.y), 1, X(p.highlight.x), Y(p.highlight.y), 26);
        g.addColorStop(0, `${p.highlight.color}66`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(X(p.highlight.x), Y(p.highlight.y), 26, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(bpx, bpy, 3.4, 0, Math.PI * 2);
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
  if (luminance(hex) >= 0.3) return hex;
  const n = parseInt(hex.replace("#", ""), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.55);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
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
