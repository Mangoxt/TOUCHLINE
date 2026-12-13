import { useEffect, useRef } from "react";
import type { Slot } from "../game/formations";

export interface PitchAction {
  type: "kickoff" | "half" | "full" | "goal" | "shot" | "miss" | "save" | "card" | "sub" | "injury" | "info";
  side: 0 | 1;
  min: number;
  red?: boolean;
  /** Build-up points in metres: passes, then the shot. */
  path?: { x: number; y: number }[];
}

export interface PitchPlayer {
  name: string;
  num: string;
  role: string;
  line: string;
}

export interface PitchProps {
  homeSlots: Slot[];
  awaySlots: Slot[];
  homePlayers?: PitchPlayer[];
  awayPlayers?: PitchPlayer[];
  homeColor: string;
  awayColor: string;
  homeAccent?: string;
  awayAccent?: string;
  action: PitchAction | null;
  minute: number;
  speed: number;
  highlight: { x: number; y: number; color: string } | null;
  active: boolean;
  onReplay?: (on: boolean) => void;
  onShot?: (shot: { x: number; y: number; side: 0 | 1 }) => void;
}

/** Pitch size in metres. */
const W = 105;
const H = 68;

type Vec = { x: number; y: number };

type P = {
  home: boolean;
  slot: Slot;
  name: string;
  num: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  stride: number;
  lean: number;
};

type Shot = {
  from: Vec;
  to: Vec;
  side: 0 | 1;
  t: number;
  kind: "goal" | "save" | "miss";
};

/** Player spots on the pitch for one side, in metres, from formation slots. */
function toPitch(slots: Slot[], home: boolean): { x: number; y: number }[] {
  return slots.map((s) => {
    const depth = 4 + (s.x / 100) * 78;
    const wide = 8 + (s.y / 100) * 84;
    return home ? { x: depth, y: wide } : { x: W - depth, y: H - wide };
  });
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function parseHex(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [200, 200, 200] as [number, number, number];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
}

function lighten(hex: string, amount: number) {
  const [r, g, b] = parseHex(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function darken(hex: string, amount: number) {
  const [r, g, b] = parseHex(hex);
  const mix = (c: number) => Math.round(c * (1 - amount));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function alpha(hex: string, a: number) {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * A tilted camera above the pitch. It follows the ball and zooms in on a
 * chance. The view keeps north at the top, so it never spins.
 */
type Cam = { x: number; y: number; zoom: number; shake: number; height: number };

export default function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<PitchProps>(props);
  stateRef.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;

    let players: P[] = [];
    let builtKey = "";
    let lastActionMin = -1;
    let lastActionType = "";
    let lastMinute = -1;

    const cam: Cam = { x: W / 2, y: H / 2, zoom: 1, shake: 0, height: 30 };
    const camTarget: Cam = { x: W / 2, y: H / 2, zoom: 1, shake: 0, height: 30 };

    const ball: Vec & { z: number } = { x: W / 2, y: H / 2, z: 0 };
    let ballVel: Vec = { x: 0, y: 0 };
    let ballOwner: number | null = null;
    let shot: Shot | null = null;
    /** A passing move that runs before the shot. */
    let route: {
      pts: { x: number; y: number }[];
      i: number;
      kind: Shot["kind"];
      side: 0 | 1;
      hold: number;
    } | null = null;
    let celebrate: { x: number; y: number; life: number } | null = null;
    let flash = 0;
    let card: { x: number; y: number; red: boolean; life: number } | null = null;
    let confetti: { x: number; y: number; vx: number; vy: number; v: number; life: number; color: string }[] = [];
    let lastT = 0;
    let idleSwap = 2;

    const shotsFor = (): PitchPlayer[] => {
      const st = stateRef.current;
      const list = st.homePlayers ?? [];
      return list;
    };

    const build = () => {
      const st = stateRef.current;
      const key = `${st.homeSlots.map((s) => s.role).join("")}|${st.awaySlots.map((s) => s.role).join("")}|${
        st.homePlayers?.map((p) => p.name).join("") ?? ""
      }|${st.awayPlayers?.map((p) => p.name).join("") ?? ""}`;
      if (key === builtKey) return;
      builtKey = key;
      const hp = toPitch(st.homeSlots, true);
      const ap = toPitch(st.awaySlots, false);
      const mk = (home: boolean, slots: Slot[], pos: { x: number; y: number }[], meta: PitchPlayer[]) =>
        slots.map((s, i) => {
          const m = meta[i];
          return {
            home,
            slot: s,
            name: m?.name ?? s.role,
            num: m?.num ?? String(i + 1),
            x: pos[i].x,
            y: pos[i].y,
            tx: pos[i].x,
            ty: pos[i].y,
            speed: rand(0.85, 1.15),
            stride: rand(0, 6),
            lean: 0,
          } as P;
        });
      players = [
        ...mk(true, st.homeSlots, hp, st.homePlayers ?? []),
        ...mk(false, st.awaySlots, ap, st.awayPlayers ?? []),
      ];
      ballOwner = null;
      ball.x = W / 2;
      ball.y = H / 2;
      ball.z = 0;
      shotsFor();
    };

    build();

    // ── camera projection ──
    let scale = 1;
    let ox = 0;
    let oy = 0;
    let tilt = 0.78;

    const setupView = (w: number, h: number) => {
      // Fill the frame from side to side. The camera tilt is then chosen so the
      // pitch fits top to bottom, so no empty band shows.
      scale = w / (W * 1.02);
      tilt = clamp(h / (H * scale), 0.55, 1.0);
      ox = w / 2;
      oy = h / 2;
    };

    const proj = (x: number, y: number, z = 0) => {
      const dx = x - cam.x;
      const dy = y - cam.y;
      const px = ox + dx * scale * cam.zoom;
      const py = oy + dy * scale * cam.zoom * tilt - z * scale * cam.zoom * 0.8;
      return { x: px, y: py, d: dy };
    };

    let vw = 0;
    let vh = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = Math.max(1, Math.round(rect.width));
      vh = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      setupView(vw, vh);
    };
    resize();
    const onResize = () => resize();
    window.addEventListener("resize", onResize);

    // ── pitch ──
    const drawPitch = () => {
      ctx.save();
      ctx.translate(cam.shake * rand(-1, 1), cam.shake * rand(-1, 1));
      const tl = proj(0, 0);
      const br = proj(W, H);
      const w = br.x - tl.x;
      const h = br.y - tl.y;

      // Grass with mown stripes.
      const stripes = 12;
      for (let i = 0; i < stripes; i++) {
        const y0 = tl.y + (h / stripes) * i;
        ctx.fillStyle = i % 2 === 0 ? "#1d3a26" : "#1a3523";
        ctx.fillRect(tl.x, y0, w, h / stripes + 1);
      }
      // Soft outside.
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      ctx.strokeRect(tl.x, tl.y, w, h);

      ctx.strokeStyle = "rgba(255,255,255,0.32)";
      ctx.lineWidth = Math.max(1, scale * 0.22);
      // Halfway line and circle.
      const m1 = proj(W / 2, 0);
      const m2 = proj(W / 2, H);
      ctx.beginPath();
      ctx.moveTo(m1.x, m1.y);
      ctx.lineTo(m2.x, m2.y);
      ctx.stroke();
      const c = proj(W / 2, H / 2);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 9.15 * scale * cam.zoom, 9.15 * scale * cam.zoom * tilt, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Penalty boxes and goals.
      const box = (left: boolean) => {
        const x0 = left ? 0 : W - 16.5;
        const p1 = proj(x0, H / 2 - 20.16);
        const p2 = proj(x0, H / 2 + 20.16);
        const p3 = proj(x0 + 16.5, H / 2 + 20.16);
        const p4 = proj(x0 + 16.5, H / 2 - 20.16);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.stroke();
        const s1 = proj(x0, H / 2 - 9.16);
        const s2 = proj(x0, H / 2 + 9.16);
        const s3 = proj(x0 + 5.5, H / 2 + 9.16);
        const s4 = proj(x0 + 5.5, H / 2 - 9.16);
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.lineTo(s3.x, s3.y);
        ctx.lineTo(s4.x, s4.y);
        ctx.closePath();
        ctx.stroke();
        // Goal mouth.
        const g1 = proj(left ? 0 : W, H / 2 - 3.66, 0);
        const g2 = proj(left ? 0 : W, H / 2 + 3.66, 0);
        const g3 = proj(left ? 0 : W, H / 2 + 3.66, 2.44);
        const g4 = proj(left ? 0 : W, H / 2 - 3.66, 2.44);
        ctx.fillStyle = "rgba(235,240,235,0.16)";
        ctx.beginPath();
        ctx.moveTo(g1.x, g1.y);
        ctx.lineTo(g2.x, g2.y);
        ctx.lineTo(g3.x, g3.y);
        ctx.lineTo(g4.x, g4.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.stroke();
      };
      box(true);
      box(false);

      // Corner arcs.
      const corners: [number, number][] = [
        [0, 0],
        [0, H],
        [W, 0],
        [W, H],
      ];
      for (const [cx, cy] of corners) {
        const p = proj(cx, cy);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, scale * cam.zoom, scale * cam.zoom * tilt, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    // ── one frame ──
    const step = (dt: number) => {
      const st = stateRef.current;
      stepLogic(st, dt);
    };

    /** Move the players and the ball, and pick the camera. */
    const stepLogic = (st: PitchProps, dt: number) => {
      build();
      const a = st.action;
      const key = a ? `${a.min}:${a.type}:${a.side}` : "";
      const isNew = !!a && (a.min !== lastActionMin || a.type !== lastActionType);
      if (isNew) {
        lastActionMin = a!.min;
        lastActionType = a!.type;
        startMove(a!);
      }

      // When nobody has the ball, the nearest player picks it up.
      if (key === "" && st.minute !== lastMinute) lastMinute = st.minute;

      // Ball physics: an owner keeps it at his feet, a shot flies to its target.
      if (route) {
        const target = route.pts[route.i];
        const dx = target.x - ball.x;
        const dy = target.y - ball.y;
        const d = Math.hypot(dx, dy);
        if (d > 1.2) {
          const pace = 34 * dt;
          ball.x += (dx / d) * Math.min(d, pace);
          ball.y += (dy / d) * Math.min(d, pace);
          ballOwner = null;
        } else if (route.hold > 0) {
          route.hold -= dt;
        } else {
          route.i++;
          route.hold = 0.12;
        }
        if (route.i >= route.pts.length) {
          const last = route.pts[route.pts.length - 1];
          const home = route.side === 0;
          const kind = route.kind;
          const goal: Vec = { x: home ? W - 0.6 : 0.6, y: H / 2 + rand(-3.2, 3.2) };
          const to: Vec =
            kind === "goal"
              ? goal
              : kind === "save"
                ? { x: home ? W - 3 : 3, y: H / 2 + rand(-6, 6) }
                : { x: home ? W + 1 : -1, y: H / 2 + rand(-11, 11) };
          shot = { from: { ...last }, to, side: route.side, t: 0, kind };
          route = null;
        }
      } else if (shot) {
        shot.t = Math.min(1, shot.t + dt * 1.9);
        const e = 1 - Math.pow(1 - shot.t, 2);
        ball.x = lerp(shot.from.x, shot.to.x, e);
        ball.y = lerp(shot.from.y, shot.to.y, e);
        ball.z = shot.kind === "goal" ? Math.sin(shot.t * Math.PI) * 1.4 : Math.sin(shot.t * Math.PI) * 2.1;
        if (shot.t >= 1) {
          const s = shot;
          shot = null;
          ball.z = 0;
          if (s.kind === "goal") {
            celebrate = { x: s.to.x, y: s.to.y, life: 1 };
            flash = 1;
            camTarget.shake = 9;
            camTarget.zoom = 1.16;
            for (let i = 0; i < 26; i++) {
              confetti.push({
                x: s.to.x,
                y: s.to.y,
                vx: rand(-14, 14),
                vy: rand(-9, 9),
                v: rand(0.3, 1),
                life: 1,
                color: s.side === 0 ? st.homeColor : st.awayColor,
              });
            }
          }
        }
      } else if (ballOwner !== null && players[ballOwner]) {
        const o = players[ballOwner];
        ball.x = lerp(ball.x, o.x + 0.8, 0.35);
        ball.y = lerp(ball.y, o.y + 0.4, 0.35);
        ball.z = 0;
      } else {
        ball.x += ballVel.x * dt;
        ball.y += ballVel.y * dt;
        ballVel.x *= 0.94;
        ballVel.y *= 0.94;
        ball.x = clamp(ball.x, 0, W);
        ball.y = clamp(ball.y, 0, H);
      }

      // The player nearest the ball moves to it. The rest hold a shape and
      // drift with the ball. No random goal ever comes from the view: every
      // move starts from a real match event.
      let nearest = -1;
      let best = 1e9;
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < best) {
          best = d;
          nearest = i;
        }
      }
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const home = p.home;
        const base = toPitch(home ? st.homeSlots : st.awaySlots, home)[i % (home ? st.homeSlots : st.awaySlots).length];
        const shift = home ? -6 : 6;
        const follow = home
          ? clamp((ball.x - W / 2) * 0.16, -14, 14)
          : clamp((ball.x - W / 2) * 0.16, -14, 14);
        let tx = base.x + shift * 0 + follow;
        let ty = base.y + (ball.y - H / 2) * 0.22;
        if (i === ballOwner) {
          tx = ball.x;
          ty = ball.y;
        } else if (i === nearest && shot === null && ballOwner === null) {
          tx = ball.x;
          ty = ball.y;
        }
        p.tx = clamp(tx, 1, W - 1);
        p.ty = clamp(ty, 3, H - 3);
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(d, 26 * p.speed * dt * (i === ballOwner ? 1.15 : 1));
        p.x += (dx / d) * sp;
        p.y += (dy / d) * sp;
        p.stride += sp * 0.9;
        p.lean = lerp(p.lean, clamp(dx * 0.25, -0.5, 0.5), 0.1);
      }

      if (celebrate) {
        celebrate.life = Math.max(0, celebrate.life - dt * 0.45);
        camTarget.zoom = lerp(camTarget.zoom, 1.14, 0.05);
        camTarget.x = celebrate.x;
        camTarget.y = celebrate.y;
        if (celebrate.life === 0) celebrate = null;
      } else if (shot) {
        camTarget.zoom = lerp(camTarget.zoom, 1.12, 0.06);
        camTarget.x = lerp(camTarget.x, ball.x, 0.06);
        camTarget.y = lerp(camTarget.y, ball.y, 0.06);
      } else {
        // A calm follow camera: it only moves a little with the ball.
        camTarget.zoom = lerp(camTarget.zoom, 1.0, 0.04);
        camTarget.x = lerp(camTarget.x, W / 2 + (ball.x - W / 2) * 0.16, 0.03);
        camTarget.y = lerp(camTarget.y, H / 2 + (ball.y - H / 2) * 0.16, 0.03);
      }

      // Keep the pitch in the frame: no empty band at the sides when zoomed.
      const hw = Math.min(W / 2, W / (2 * camTarget.zoom));
      const hh = Math.min(H / 2, H / (2 * camTarget.zoom));
      camTarget.x = clamp(camTarget.x, hw, W - hw);
      camTarget.y = clamp(camTarget.y, hh, H - hh);
      cam.x = lerp(cam.x, camTarget.x, 0.09);
      cam.y = lerp(cam.y, camTarget.y, 0.09);
      cam.zoom = lerp(cam.zoom, camTarget.zoom, 0.06);
      cam.shake = Math.max(0, cam.shake - dt * 22);
      camTarget.shake = Math.max(0, camTarget.shake - dt * 14);
      if (camTarget.shake > cam.shake) cam.shake = camTarget.shake;

      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy -= 4 * dt;
        c.life -= dt * 0.5;
      }
      confetti = confetti.filter((c) => c.life > 0);
      if (flash > 0) flash = Math.max(0, flash - dt * 1.4);
      if (card) {
        card.life -= dt * 0.5;
        if (card.life <= 0) card = null;
      }

      // Ambient play: the ball moves between players between the events.
      if (!shot && !celebrate) {
        idleSwap -= dt;
        if (idleSwap <= 0) {
          idleSwap = rand(1.1, 2.4);
          const pool = players.filter((p) => p.home === (Math.random() < 0.5));
          if (pool.length) {
            const pick = pool[Math.floor(Math.random() * pool.length)];
            ballOwner = players.indexOf(pick);
            ballVel = { x: 0, y: 0 };
          }
        }
      }
    };

    /** Turn one match event into a short, readable move. */
    const startMove = (a: PitchAction) => {
      const st = stateRef.current;
      const home = a.side === 0;
      const list: number[] = [];
      players.forEach((p, i) => {
        if (p.home === home) list.push(i);
      });
      if (!list.length) return;
      const pickIdx = list[Math.floor(Math.random() * list.length)];
      const actor = players[pickIdx];
      const goal: Vec = { x: home ? W - 0.6 : 0.6, y: H / 2 + rand(-3.2, 3.2) };

      if (a.type === "goal" || a.type === "shot" || a.type === "save" || a.type === "miss") {
        const from: Vec = { x: home ? W * rand(0.62, 0.84) : W * rand(0.16, 0.38), y: rand(14, H - 14) };
        actor.x = from.x - (home ? 1.4 : -1.4);
        actor.y = from.y;
        ballOwner = pickIdx;
        ball.x = from.x;
        ball.y = from.y;
        const kind: Shot["kind"] = a.type === "goal" ? "goal" : a.type === "save" ? "save" : "miss";
        const to: Vec =
          kind === "goal"
            ? goal
            : kind === "save"
              ? { x: home ? W - 3 : 3, y: H / 2 + rand(-6, 6) }
              : { x: home ? W + 1 : -1, y: H / 2 + rand(-11, 11) };
        if (a.path && a.path.length > 1 && kind !== "goal") {
          // A save or a miss plays its passes first.
          route = { pts: a.path, i: 1, kind, side: a.side, hold: 0 };
          ball.x = a.path[0].x;
          ball.y = a.path[0].y;
          shot = null;
          ballOwner = null;
          camTarget.zoom = 1.12;
          camTarget.x = ball.x;
          camTarget.y = ball.y;
          void from;
          void to;
          return;
        }
        shot = { from, to, side: a.side, t: 0, kind };
        ballOwner = null;
        if (a.type === "save" || a.type === "miss") {
          camTarget.zoom = 1.3;
          camTarget.x = ball.x;
          camTarget.y = ball.y;
        } else if (a.type === "shot") {
          camTarget.zoom = 1.25;
        }
        void st;
        return;
      }

      if (a.type === "card") {
        const p = players[Math.floor(Math.random() * players.length)];
        card = { x: p.x, y: p.y, red: !!a.red, life: 1 };
        camTarget.zoom = 1.3;
        camTarget.x = p.x;
        camTarget.y = p.y;
        return;
      }

      if (a.type === "kickoff" || a.type === "half" || a.type === "full") {
        camTarget.zoom = 1.0;
        camTarget.x = W / 2;
        camTarget.y = H / 2;
        if (a.type === "kickoff") {
          ball.x = W / 2;
          ball.y = H / 2;
        }
        return;
      }

      // Corner, offside, foul, ambient: a short pass with no goal.
      const from: Vec = { x: actor.x, y: actor.y };
      const to: Vec = { x: clamp(actor.x + rand(-16, 16), 3, W - 3), y: clamp(actor.y + rand(-16, 16), 4, H - 4) };
      ballOwner = null;
      shot = { from, to, side: a.side, t: 0, kind: "miss" };
      camTarget.zoom = 1.08;
    };

    const draw = () => {
      const st = stateRef.current;
      ctx.clearRect(0, 0, vw, vh);
      drawPitch();

      const r = Math.max(4, scale * cam.zoom * 1.15);

      // Players, far side first, so the near row covers the far row.
      const order = [...players].sort((a, b) => a.y - b.y);
      for (const p of order) {
        const pos = proj(p.x, p.y, 0);
        const base = p.home ? st.homeColor : st.awayColor;
        const accent = p.home ? st.homeAccent ?? lighten(base, 0.3) : st.awayAccent ?? lighten(base, 0.3);
        // Shadow.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + r * 0.55, r * 0.85, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fill();
        // Shirt, a little taller than wide.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y - r * 0.15, r * 0.62, r * 0.82, p.lean, 0, Math.PI * 2);
        ctx.fillStyle = base;
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.14);
        ctx.strokeStyle = darken(base, 0.45);
        ctx.stroke();
        // Accent band across the chest.
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + r * 0.12, r * 0.5, r * 0.2, p.lean, 0, Math.PI * 2);
        ctx.fillStyle = alpha(accent, 0.75);
        ctx.fill();
        // Head.
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.95, r * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = "#d9b48f";
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
        // Number.
        ctx.font = `800 ${Math.round(r * 0.72)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.fillText(p.num, pos.x, pos.y - r * 0.12);
        if (ballOwner !== null && players[ballOwner] === p) {
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y + r * 0.55, r * 1.15, r * 0.45, 0, 0, Math.PI * 2);
          ctx.strokeStyle = alpha(accent, 0.9);
          ctx.lineWidth = Math.max(1.2, r * 0.16);
          ctx.stroke();
        }
      }

      // Ball with height and a moving shadow.
      const bp = proj(ball.x, ball.y, ball.z);
      const ground = proj(ball.x, ball.y, 0);
      const br = Math.max(2.6, scale * cam.zoom * 0.42);
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y + 1, br * 1.1, br * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${0.38 - ball.z * 0.1})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2);
      ctx.fillStyle = "#f7f7f4";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.lineWidth = Math.max(1, br * 0.22);
      ctx.stroke();

      // Card.
      if (card) {
        const p = proj(card.x, card.y, 2.4);
        ctx.fillStyle = card.red ? "#d05050" : "#f0d34a";
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath();
        ctx.roundRect(p.x - r * 0.3, p.y - r * 0.4, r * 0.6, r * 0.85, r * 0.08);
        ctx.fill();
        ctx.stroke();
      }

      // Confetti.
      for (const c of confetti) {
        const p = proj(c.x, c.y, 1 + c.v * 2);
        ctx.fillStyle = alpha(c.color, Math.min(1, c.life));
        ctx.fillRect(p.x, p.y, 3, 3);
      }

      // Goal flash.
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.1})`;
        ctx.fillRect(0, 0, vw, vh);
      }
    };

    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="h-full w-full" />;
}
