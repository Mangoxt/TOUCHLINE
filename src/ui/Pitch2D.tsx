import { memo, useEffect, useRef } from "react";
import type { MatchEvent, MatchSub, PitchReplay } from "../types";
import type { MatchKits } from "./kitColors";

export interface PitchPlayer {
  name: string;
  num: string;
  role: string;
  line: string;
}

export interface PitchCard {
  side: 0 | 1;
  slot: number;
  sec: number;
  red?: boolean;
}

export type BroadcastCamera = "broadcast" | "dynamic" | "tactical";

export interface PitchProps {
  replay: PitchReplay | null;
  clockRef: { current: number };
  events?: MatchEvent[];
  goals: { side: 0 | 1; sec: number }[];
  subs?: MatchSub[];
  cards?: PitchCard[];
  homePlayers?: PitchPlayer[];
  awayPlayers?: PitchPlayer[];
  allPlayers?: Record<string, { name: string; pos: string }>;
  kits: MatchKits;
  homeColor: string;
  awayColor: string;
  homeName?: string;
  awayName?: string;
  camera?: BroadcastCamera;
  showAllNames?: boolean;
  fastForwarding?: boolean;
  isGoalReplay?: boolean;
  paused?: boolean;
  halfSec?: number;
  onDangerChange?: (level: number) => void;
}

const W = 105;
const H = 68;

const SKIN_TONES = ["#f1c7a4", "#e3b28c", "#cc956c", "#9c6844", "#6e4326", "#f4d1b8"];
const HAIR_TONES = ["#181412", "#2b2019", "#5c3d24", "#8c6936", "#111111"];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return [200, 200, 200];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(hex: string, target: [number, number, number], ratio: number): string {
  const [r, g, b] = parseHex(hex);
  const ch = (a: number, c: number) => Math.round(a + (c - a) * ratio);
  return `rgb(${ch(r, target[0])},${ch(g, target[1])},${ch(b, target[2])})`;
}

const lighten = (hex: string, amount: number) => mixHex(hex, [255, 255, 255], clamp(amount, 0, 1));
const darken = (hex: string, amount: number) => mixHex(hex, [0, 0, 0], clamp(amount, 0, 1));

function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1)})`;
}

function lightenAlpha(hex: string, amount: number, a: number): string {
  const [r, g, b] = parseHex(hex);
  const t = clamp(amount, 0, 1);
  return `rgba(${Math.round(r + (255 - r) * t)},${Math.round(g + (255 - g) * t)},${Math.round(b + (255 - b) * t)},${clamp(a, 0, 1)})`;
}

function lastName(full: string): string {
  const clean = (full || "").trim();
  if (!clean) return "";
  const parts = clean.split(/\s+/);
  return parts.length === 1 ? parts[0] : parts[parts.length - 1];
}

function buildArcFlat(cx: number, cy: number, r: number, a0: number, a1: number, steps: number): Float32Array {
  const out = new Float32Array((steps + 1) * 2);
  for (let i = 0; i <= steps; i++) {
    const ang = a0 + ((a1 - a0) * i) / steps;
    out[i * 2] = cx + Math.cos(ang) * r;
    out[i * 2 + 1] = cy + Math.sin(ang) * r;
  }
  return out;
}

const CENTER_CIRCLE = buildArcFlat(W / 2, H / 2, 9.15, 0, Math.PI * 2, 40);
const CORNER_ARC_TL = buildArcFlat(0, 0, 1.15, 0, Math.PI / 2, 8);
const CORNER_ARC_TR = buildArcFlat(W, 0, 1.15, Math.PI / 2, Math.PI, 8);
const CORNER_ARC_BR = buildArcFlat(W, H, 1.15, Math.PI, (Math.PI * 3) / 2, 8);
const CORNER_ARC_BL = buildArcFlat(0, H, 1.15, (Math.PI * 3) / 2, Math.PI * 2, 8);
const PEN_ARC_SPAN = Math.acos(5.5 / 9.15);
const PEN_ARC_L = buildArcFlat(11, H / 2, 9.15, -PEN_ARC_SPAN, PEN_ARC_SPAN, 14);
const PEN_ARC_R = buildArcFlat(W - 11, H / 2, 9.15, Math.PI - PEN_ARC_SPAN, Math.PI + PEN_ARC_SPAN, 14);

type SamplePlayer = { x: number; y: number; dx: number; dy: number; active: boolean };
type SampledFrame = {
  players: SamplePlayer[];
  ownerSlot: number;
  ballJump: boolean;
  ball: { x: number; y: number; v: number; z: number; isShot: boolean };
};

type ActorState = {
  prevX: number;
  prevY: number;
  facing: number;
  stridePhase: number;
  kickPulse: number;
  diveLat: number;
  initialized: boolean;
};

type Spectator = {
  x: number;
  y: number;
  z: number;
  phase: number;
  isHomeTint: boolean;
  hasFlag: boolean;
};

type TurfParticle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: string;
};

type RingPulse = {
  x: number;
  y: number;
  rMax: number;
  life: number;
  maxLife: number;
  color: string;
};

type CalloutFX = {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  bg: string;
  life: number;
  maxLife: number;
};

type FlightArcCache = {
  startIdx: number;
  endIdx: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  totalDist: number;
  maxH: number;
  swerve: number;
  hasBounce: boolean;
  isShot: boolean;
  isGoalShot: boolean;
};

type ProjPoint = { sx: number; sy: number; depth: number; scale: number };

type KitShades = {
  fill: string;
  trim92: string;
  text: string;
  light22: string;
  dark12: string;
  dark18: string;
  dark28: string;
  dark32: string;
  dark45: string;
  carrierRing: string;
};

function makeKitShades(k: MatchKits["home"]): KitShades {
  return {
    fill: k.fill,
    trim92: alpha(k.trim, 0.92),
    text: k.text,
    light22: lighten(k.fill, 0.22),
    dark12: darken(k.fill, 0.12),
    dark18: darken(k.fill, 0.18),
    dark28: darken(k.fill, 0.28),
    dark32: darken(k.fill, 0.32),
    dark45: darken(k.fill, 0.45),
    carrierRing: lightenAlpha(k.fill, 0.35, 0.94),
  };
}

type SlotMetaCache = {
  baseName: string;
  baseNum: string;
  subInId: string;
  subSec: number;
  name: string;
  fullName: string;
  num: string;
  skin: string;
  hair: string;
  isSub: boolean;
};

const TRAIL_CAP = 16;

/** True 3D perspective broadcast stadium renderer with dynamic gantry cameras, curved ball arcs, animated spectators & articulated players. */
function Pitch2D(props: PitchProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ref = useRef<PitchProps>(props);
  ref.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    const skyCanvas = document.createElement("canvas");
    const skyCtx = skyCanvas.getContext("2d")!;
    let raf = 0;

    let vw = 1;
    let vh = 1;
    let dpr = 1;
    let forceRedraw = true;

    // 3D Camera state: position, look-at, fov, spring shake & goal zoom
    const cam = {
      x: W / 2,
      y: H + 56,
      z: 39,
      lx: W / 2,
      ly: H * 0.49,
      lz: 0,
      fov: 33,
      shake: 0,
      goalZoom: 0,
      tx: W / 2,
      ty: H + 56,
      tz: 39,
    };

    const basis = {
      fx: 0,
      fy: 0,
      fz: 0,
      rx: 1,
      ry: 0,
      ux: 0,
      uy: 0,
      uz: 1,
      focal: 1,
      halfVw: 0.5,
      halfVh: 0.5,
      sxShake: 0,
      syShake: 0,
    };

    const _p0: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };
    const _p1: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };
    const _p2: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };
    const _p3: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };
    const _pA: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };
    const _pB: ProjPoint = { sx: 0, sy: 0, depth: 0, scale: 0 };

    const actors: ActorState[] = Array.from({ length: 22 }, () => ({
      prevX: 0,
      prevY: 0,
      facing: 0,
      stridePhase: 0,
      kickPulse: 0,
      diveLat: 0,
      initialized: false,
    }));

    const samplePlayers: SamplePlayer[] = Array.from({ length: 22 }, () => ({
      x: 0,
      y: 0,
      dx: 0,
      dy: 0,
      active: false,
    }));
    const sampleBall = { x: W / 2, y: H / 2, v: 0, z: 0.14, isShot: false };
    const sampleOut: SampledFrame = {
      players: samplePlayers,
      ownerSlot: -1,
      ballJump: false,
      ball: sampleBall,
    };

    // Fixed depth-sort queue (max 4 goal layers + 22 players + 1 ball = 27 items)
    const renderItems = Array.from({ length: 28 }, () => ({ kind: 0, slot: 0, depth: 0 }));

    const slotCache: SlotMetaCache[] = Array.from({ length: 22 }, (_, i) => ({
      baseName: "",
      baseNum: String(i < 11 ? i + 1 : i - 10),
      subInId: "",
      subSec: -1,
      name: "",
      fullName: `slot-${i}`,
      num: String(i < 11 ? i + 1 : i - 10),
      skin: SKIN_TONES[0],
      hair: HAIR_TONES[0],
      isSub: false,
    }));

    const textWidthCache = new Map<string, number>();

    // Deterministic spectators along North, West, and East stadium tiers
    const spectators: Spectator[] = [];
    {
      let s = 9001;
      const rand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let row = 0; row < 7; row++) {
        const wy = -6.8 - row * 2.25;
        const wz = 1.6 + row * 1.45;
        for (let i = 0; i < 40; i++) {
          const wx = -2 + (i / 39) * (W + 4) + (rand() - 0.5) * 1.1;
          spectators.push({
            x: wx,
            y: wy,
            z: wz,
            phase: rand() * Math.PI * 2,
            isHomeTint: wx < W * 0.52 ? rand() < 0.72 : rand() < 0.28,
            hasFlag: rand() < 0.08,
          });
        }
      }
      for (const isWest of [true, false]) {
        for (let row = 0; row < 5; row++) {
          const wx = isWest ? -7.2 - row * 2.3 : W + 7.2 + row * 2.3;
          const wz = 1.5 + row * 1.4;
          for (let j = 0; j < 20; j++) {
            const wy = 2 + (j / 19) * (H - 4) + (rand() - 0.5) * 1.2;
            spectators.push({
              x: wx,
              y: wy,
              z: wz,
              phase: rand() * Math.PI * 2,
              isHomeTint: isWest ? rand() < 0.85 : rand() < 0.15,
              hasFlag: rand() < 0.11,
            });
          }
        }
      }
    }

    const specSx = new Float32Array(spectators.length);
    const specSy = new Float32Array(spectators.length);
    const specSz = new Float32Array(spectators.length);
    const specVis = new Uint8Array(spectators.length);

    let cachedPaletteKey = "";
    let palette = {
      homeSpec: "rgba(200,200,200,0.72)",
      awaySpec: "rgba(200,200,200,0.72)",
      homeLed55: "rgba(200,200,200,0.55)",
      awayLed55: "rgba(200,200,200,0.55)",
      homeDugout: "rgba(200,200,200,0.8)",
      awayDugout: "rgba(200,200,200,0.8)",
      home: makeKitShades(ref.current.kits.home),
      away: makeKitShades(ref.current.kits.away),
      homeGk: makeKitShades(ref.current.kits.homeGk),
      awayGk: makeKitShades(ref.current.kits.awayGk),
    };

    const syncPalette = (st: PitchProps) => {
      const k = st.kits;
      const key = `${st.homeColor}|${st.awayColor}|${k.home.fill}|${k.home.trim}|${k.away.fill}|${k.away.trim}|${k.homeGk.fill}|${k.awayGk.fill}`;
      if (key === cachedPaletteKey) return;
      cachedPaletteKey = key;
      palette = {
        homeSpec: alpha(st.homeColor, 0.72),
        awaySpec: alpha(st.awayColor, 0.72),
        homeLed55: alpha(st.homeColor, 0.55),
        awayLed55: alpha(st.awayColor, 0.55),
        homeDugout: alpha(st.homeColor, 0.8),
        awayDugout: alpha(st.awayColor, 0.8),
        home: makeKitShades(k.home),
        away: makeKitShades(k.away),
        homeGk: makeKitShades(k.homeGk),
        awayGk: makeKitShades(k.awayGk),
      };
    };

    const netImpulses = [0, 0];
    const netPhase = [0, 0];
    const postSpark = [0, 0];
    let goalBannerTimer = 0;
    let goalBannerColorAlpha = "rgba(255,255,255,0.92)";
    let celebratingSide: -1 | 0 | 1 = -1;
    let celebrateTimer = 0;

    const particles: TurfParticle[] = [];
    const rings: RingPulse[] = [];
    const callouts: CalloutFX[] = [];

    const trailX = new Float32Array(TRAIL_CAP);
    const trailY = new Float32Array(TRAIL_CAP);
    const trailZ = new Float32Array(TRAIL_CAP);
    let trailHead = 0;
    let trailLen = 0;

    let ballDisplayX = W / 2;
    let ballDisplayY = H / 2;
    let ballSpin = 0;
    let prevOwner = -1;
    let flightCache: FlightArcCache | null = null;

    let lastClock = -1;
    let lastT = 0;
    let lastIdleDraw = 0;
    let realSec = 0;
    let lastGoalKey = "";
    let lastTriggeredEventIdx = -1;
    let prevReplayRef: PitchReplay | null = null;
    let lastDangerEmit = 0;
    let lastEmittedDanger = -1;
    let prevPropSig = "";

    const renderSkyCache = () => {
      skyCanvas.width = canvas.width;
      skyCanvas.height = canvas.height;
      skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = skyCtx.createLinearGradient(0, 0, 0, vh * 0.55);
      sky.addColorStop(0, "#04080f");
      sky.addColorStop(0.55, "#091521");
      sky.addColorStop(1, "#08120e");
      skyCtx.fillStyle = sky;
      skyCtx.fillRect(0, 0, vw, vh);

      for (const fx of [vw * 0.14, vw * 0.86]) {
        const cone = skyCtx.createRadialGradient(fx, vh * 0.04, 4, fx, vh * 0.25, vw * 0.58);
        cone.addColorStop(0, "rgba(235, 245, 255, 0.14)");
        cone.addColorStop(0.35, "rgba(200, 225, 255, 0.045)");
        cone.addColorStop(1, "rgba(0, 0, 0, 0)");
        skyCtx.fillStyle = cone;
        skyCtx.fillRect(0, 0, vw, vh);
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = Math.max(1, Math.round(rect.width));
      vh = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderSkyCache();
      forceRedraw = true;
    };
    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas.parentElement ?? canvas);
    window.addEventListener("resize", resize);

    const resolveFlightArc = (rp: PitchReplay, fFloat: number, speed: number): FlightArcCache | null => {
      const stride = rp.stride ?? 48;
      const maxFrame = rp.frames - 1;
      const i0 = clamp(Math.floor(fFloat), 0, maxFrame);
      const off0 = i0 * stride;
      const owner0 = stride >= 48 ? Math.round(rp.data[off0 + 47]) : -1;
      if (owner0 >= 0) {
        flightCache = null;
        return null;
      }
      if (flightCache && i0 >= flightCache.startIdx && i0 <= flightCache.endIdx) {
        return flightCache;
      }

      const data = rp.data;
      let startIdx = i0;
      let prevX = data[off0 + 44];
      let prevY = data[off0 + 45];
      for (let k = 1; k <= 36 && i0 - k >= 0; k++) {
        const idx = i0 - k;
        const off = idx * stride;
        if (stride >= 48 && Math.round(data[off + 47]) >= 0) break;
        const bx = data[off + 44];
        const by = data[off + 45];
        if ((bx - prevX) ** 2 + (by - prevY) ** 2 > 324) break;
        startIdx = idx;
        prevX = bx;
        prevY = by;
      }

      let endIdx = i0;
      let nextX = data[off0 + 44];
      let nextY = data[off0 + 45];
      for (let k = 1; k <= 36 && i0 + k < rp.frames; k++) {
        const idx = i0 + k;
        const off = idx * stride;
        if (stride >= 48 && Math.round(data[off + 47]) >= 0) break;
        const bx = data[off + 44];
        const by = data[off + 45];
        if ((bx - nextX) ** 2 + (by - nextY) ** 2 > 324) break;
        endIdx = idx;
        nextX = bx;
        nextY = by;
      }

      const sOff = startIdx * stride;
      const eOff = endIdx * stride;
      const sx = data[sOff + 44];
      const sy = data[sOff + 45];
      const ex = data[eOff + 44];
      const ey = data[eOff + 45];
      const totalDist = Math.hypot(ex - sx, ey - sy);
      const nearGoalEnd = (ex <= 4 || ex >= W - 4) && Math.abs(ey - H / 2) <= 9.5;
      const isGoalShot = (ex < -0.2 || ex > W + 0.2) && Math.abs(ey - H / 2) <= 4.2;
      const isShot = nearGoalEnd && speed > 13.5;

      let maxH = 0.22;
      let hasBounce = false;
      if (isShot) {
        maxH = clamp(totalDist * 0.065 + 0.85, 0.7, 2.35);
      } else if (totalDist > 21) {
        maxH = clamp(totalDist * 0.11, 1.4, 5.4);
        hasBounce = true;
      } else if (totalDist > 12 && speed > 11) {
        maxH = clamp(totalDist * 0.055, 0.35, 1.35);
      }

      const swerveDir = ((startIdx + endIdx) % 2 === 0 ? 1 : -1) * clamp(totalDist * 0.025, 0, 1.25);

      flightCache = {
        startIdx,
        endIdx,
        startX: sx,
        startY: sy,
        endX: ex,
        endY: ey,
        totalDist,
        maxH,
        swerve: isShot || totalDist > 18 ? swerveDir : 0,
        hasBounce,
        isShot,
        isGoalShot,
      };
      return flightCache;
    };

    const sample = (clock: number): SampledFrame | null => {
      const rp = ref.current.replay;
      if (!rp || rp.frames <= 0) return null;
      const data = rp.data;
      const stride = rp.stride ?? 48;
      const maxIdx = rp.frames - 1;
      const f = clamp((clock - rp.start) / rp.step, 0, maxIdx);
      const i0 = Math.floor(f);
      const i1 = i0 < maxIdx ? i0 + 1 : maxIdx;
      const iPrev = i0 > 0 ? i0 - 1 : 0;
      const iNext2 = i1 < maxIdx ? i1 + 1 : maxIdx;
      const t = f - i0;

      const off0 = i0 * stride;
      const off1 = i1 * stride;
      const offPrev = iPrev * stride;
      const offNext2 = iNext2 * stride;

      for (let s = 0; s < 22; s++) {
        const sp = samplePlayers[s];
        const col = s * 2;
        const p1x = data[off0 + col];
        const p1y = data[off0 + col + 1];
        if (!Number.isFinite(p1x) || !Number.isFinite(p1y)) {
          sp.active = false;
          continue;
        }
        sp.active = true;
        const p2x = data[off1 + col];
        const p2y = data[off1 + col + 1];
        if (!Number.isFinite(p2x) || !Number.isFinite(p2y)) {
          sp.x = p1x;
          sp.y = p1y;
          sp.dx = 0;
          sp.dy = 0;
          continue;
        }
        const dx = p2x - p1x;
        const dy = p2y - p1y;
        if (dx * dx + dy * dy > 196) {
          sp.x = p1x;
          sp.y = p1y;
          sp.dx = 0;
          sp.dy = 0;
          continue;
        }
        const p0Rx = data[offPrev + col];
        const p0Ry = data[offPrev + col + 1];
        const useP0 = Number.isFinite(p0Rx) && Number.isFinite(p0Ry) && (p1x - p0Rx) ** 2 + (p1y - p0Ry) ** 2 <= 196;
        const p0x = useP0 ? p0Rx : p1x - dx;
        const p0y = useP0 ? p0Ry : p1y - dy;

        const p3Rx = data[offNext2 + col];
        const p3Ry = data[offNext2 + col + 1];
        const useP3 = Number.isFinite(p3Rx) && Number.isFinite(p3Ry) && (p3Rx - p2x) ** 2 + (p3Ry - p2y) ** 2 <= 196;
        const p3x = useP3 ? p3Rx : p2x + dx;
        const p3y = useP3 ? p3Ry : p2y + dy;

        sp.x = clamp(catmullRom(p0x, p1x, p2x, p3x, t), -3, W + 3);
        sp.y = clamp(catmullRom(p0y, p1y, p2y, p3y, t), -3, H + 3);
        sp.dx = dx / rp.step;
        sp.dy = dy / rp.step;
      }

      const b1x = data[off0 + 44];
      const b1y = data[off0 + 45];
      const b1v = data[off0 + 46];
      const b1owner = stride >= 48 ? Math.round(data[off0 + 47]) : -1;

      const b2x = data[off1 + 44];
      const b2y = data[off1 + 45];
      const b2v = data[off1 + 46];

      const bdx = b2x - b1x;
      const bdy = b2y - b1y;
      const ballJump = bdx * bdx + bdy * bdy > 324;
      let bx = b1x;
      let by = b1y;
      let bv = b1v;

      if (!ballJump) {
        const b0x = data[offPrev + 44];
        const b0y = data[offPrev + 45];
        const b3x = data[offNext2 + 44];
        const b3y = data[offNext2 + 45];
        const useB0 = (b1x - b0x) ** 2 + (b1y - b0y) ** 2 <= 324;
        const useB3 = (b3x - b2x) ** 2 + (b3y - b2y) ** 2 <= 324;
        bx = clamp(catmullRom(useB0 ? b0x : b1x - bdx, b1x, b2x, useB3 ? b3x : b2x + bdx, t), -4.5, W + 4.5);
        by = clamp(catmullRom(useB0 ? b0y : b1y - bdy, b1y, b2y, useB3 ? b3y : b2y + bdy, t), -4.5, H + 4.5);
        bv = lerp(b1v, b2v, t);
      }

      const ownerSlot = b1owner;
      let bz = 0.14;
      let isShot = false;

      if (ownerSlot < 0 && !ballJump) {
        const arc = resolveFlightArc(rp, f, bv);
        if (arc && arc.endIdx > arc.startIdx) {
          isShot = arc.isShot;
          const u = clamp((f - arc.startIdx) / (arc.endIdx - arc.startIdx), 0, 1);

          if (Math.abs(arc.swerve) > 0.01 && arc.totalDist > 2) {
            const perpX = -(arc.endY - arc.startY) / arc.totalDist;
            const perpY = (arc.endX - arc.startX) / arc.totalDist;
            const sw = Math.sin(Math.PI * u) * arc.swerve;
            bx = clamp(bx + perpX * sw, -3.5, W + 3.5);
            by = clamp(by + perpY * sw, -3.5, H + 3.5);
          }

          if (arc.isGoalShot) {
            if (u < 0.72) {
              const gU = u / 0.72;
              bz = 0.16 + Math.sin(gU * Math.PI * 0.65) * arc.maxH;
            } else {
              const dropU = (u - 0.72) / 0.28;
              bz = Math.max(0.14, arc.maxH * 0.9 * (1 - dropU * dropU));
            }
          } else if (arc.hasBounce) {
            if (u < 0.76) {
              const bu = u / 0.76;
              bz = 0.14 + 4 * bu * (1 - bu) * arc.maxH;
            } else {
              const bu2 = (u - 0.76) / 0.24;
              bz = 0.14 + 4 * bu2 * (1 - bu2) * (arc.maxH * 0.22);
            }
          } else {
            bz = 0.14 + 4 * u * (1 - u) * arc.maxH;
          }
        } else {
          bz = clamp(0.14 + (bv - 11) * 0.05, 0.14, 1.5);
        }
      }

      sampleOut.ownerSlot = ownerSlot;
      sampleOut.ballJump = ballJump;
      sampleBall.x = bx;
      sampleBall.y = by;
      sampleBall.v = bv;
      sampleBall.z = bz;
      sampleBall.isShot = isShot;
      return sampleOut;
    };

    const resolvePlayerMetaCached = (slot: number, clock: number, st: PitchProps): { meta: SlotMetaCache; justSubbed: boolean } => {
      const home = slot < 11;
      const baseMeta = (home ? st.homePlayers : st.awayPlayers)?.[home ? slot : slot - 11];
      const baseName = baseMeta?.name ?? "";
      const baseNum = baseMeta?.num ?? String(home ? slot + 1 : slot - 10);

      let subSec = -1;
      let subInId = "";
      if (st.subs?.length) {
        for (let i = 0; i < st.subs.length; i++) {
          const s = st.subs[i];
          if (s.slot === slot && s.sec <= clock && s.sec >= subSec) {
            subSec = s.sec;
            subInId = s.inId;
          }
        }
      }

      const c = slotCache[slot];
      if (c.baseName !== baseName || c.baseNum !== baseNum || c.subInId !== subInId || c.subSec !== subSec) {
        c.baseName = baseName;
        c.baseNum = baseNum;
        c.subInId = subInId;
        c.subSec = subSec;
        const resolvedName = (subInId ? st.allPlayers?.[subInId]?.name : undefined) ?? baseName;
        c.fullName = resolvedName || `slot-${slot}`;
        c.name = lastName(resolvedName);
        c.num = baseNum;
        c.isSub = subSec >= 0;
        const ph = hashStr(c.fullName);
        c.skin = SKIN_TONES[ph % SKIN_TONES.length];
        c.hair = HAIR_TONES[(ph >>> 3) % HAIR_TONES.length];
      }

      return { meta: c, justSubbed: subSec >= 0 && clock - subSec <= 14 };
    };

    const measureCached = (font: string, label: string): number => {
      const key = `${font}|${label}`;
      let w = textWidthCache.get(key);
      if (w !== undefined) return w;
      w = ctx.measureText(label).width;
      if (textWidthCache.size > 256) textWidthCache.clear();
      textWidthCache.set(key, w);
      return w;
    };

    const updateCameraBasis = () => {
      let fx = cam.lx - cam.x;
      let fy = cam.ly - cam.y;
      let fz = cam.lz - cam.z;
      const fLen = Math.hypot(fx, fy, fz) || 1;
      fx /= fLen;
      fy /= fLen;
      fz /= fLen;

      let rx = -fy;
      let ry = fx;
      const rLen = Math.hypot(rx, ry) || 1;
      rx /= rLen;
      ry /= rLen;

      basis.fx = fx;
      basis.fy = fy;
      basis.fz = fz;
      basis.rx = rx;
      basis.ry = ry;
      basis.ux = -fz * ry;
      basis.uy = fz * rx;
      basis.uz = fx * ry - fy * rx;
      basis.focal = (vh * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
      basis.halfVw = vw * 0.5;
      basis.halfVh = vh * 0.5;
      basis.sxShake = cam.shake > 0.01 ? cam.shake * (Math.random() - 0.5) : 0;
      basis.syShake = cam.shake > 0.01 ? cam.shake * (Math.random() - 0.5) : 0;
    };

    const projectTo = (wx: number, wy: number, wz: number, out: ProjPoint): boolean => {
      const dx = wx - cam.x;
      const dy = wy - cam.y;
      const dz = wz - cam.z;
      const depth = dx * basis.fx + dy * basis.fy + dz * basis.fz;
      if (depth < 4) return false;
      const px = dx * basis.rx + dy * basis.ry;
      const py = dx * basis.ux + dy * basis.uy + dz * basis.uz;
      const scale = basis.focal / depth;
      out.sx = basis.halfVw + px * scale + basis.sxShake;
      out.sy = basis.halfVh - py * scale + basis.syShake;
      out.depth = depth;
      out.scale = scale;
      return true;
    };

    const drawQuad4 = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      x3: number, y3: number, z3: number,
      fill: string,
      stroke?: string,
      lw = 1,
    ) => {
      if (!projectTo(x0, y0, z0, _p0)) return;
      if (!projectTo(x1, y1, z1, _p1)) return;
      if (!projectTo(x2, y2, z2, _p2)) return;
      if (!projectTo(x3, y3, z3, _p3)) return;
      ctx.beginPath();
      ctx.moveTo(_p0.sx, _p0.sy);
      ctx.lineTo(_p1.sx, _p1.sy);
      ctx.lineTo(_p2.sx, _p2.sy);
      ctx.lineTo(_p3.sx, _p3.sy);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    const drawSeg2 = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      stroke: string,
      lw: number,
    ) => {
      if (!projectTo(x0, y0, z0, _p0) || !projectTo(x1, y1, z1, _p1)) return;
      ctx.beginPath();
      ctx.moveTo(_p0.sx, _p0.sy);
      ctx.lineTo(_p1.sx, _p1.sy);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    const drawLoop4 = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      x3: number, y3: number, z3: number,
      stroke: string,
      lw: number,
      closed = true,
    ) => {
      if (!projectTo(x0, y0, z0, _p0)) return;
      if (!projectTo(x1, y1, z1, _p1)) return;
      if (!projectTo(x2, y2, z2, _p2)) return;
      if (!projectTo(x3, y3, z3, _p3)) return;
      ctx.beginPath();
      ctx.moveTo(_p0.sx, _p0.sy);
      ctx.lineTo(_p1.sx, _p1.sy);
      ctx.lineTo(_p2.sx, _p2.sy);
      ctx.lineTo(_p3.sx, _p3.sy);
      if (closed) ctx.closePath();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    const drawFlatArc3D = (arr: Float32Array, stroke: string, lw: number) => {
      ctx.beginPath();
      let startedLine = false;
      for (let i = 0; i < arr.length; i += 2) {
        if (!projectTo(arr[i], arr[i + 1], 0, _p0)) continue;
        if (!startedLine) {
          ctx.moveTo(_p0.sx, _p0.sy);
          startedLine = true;
        } else {
          ctx.lineTo(_p0.sx, _p0.sy);
        }
      }
      if (!startedLine) return;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    const drawStadiumSkyAndStands = (st: PitchProps) => {
      // Cached sky gradient + upper stadium floodlights
      ctx.drawImage(skyCanvas, 0, 0, vw, vh);

      // West & East End Stands
      drawQuad4(-20, -2, 12, -5.2, 0, 1, -5.2, H, 1, -20, H + 4, 12, "#0d1216", "rgba(255,255,255,0.05)", 1);
      drawQuad4(W + 5.2, 0, 1, W + 20, -2, 12, W + 20, H + 4, 12, W + 5.2, H, 1, "#0d1216", "rgba(255,255,255,0.05)", 1);

      // North Main Grandstand + Tiered concrete steps + Roof canopy
      drawQuad4(-18, -23, 14.5, W + 18, -23, 14.5, W + 8, -5.2, 1.2, -8, -5.2, 1.2, "#0e1419", "rgba(255,255,255,0.06)", 1);
      for (let r = 1; r <= 6; r++) {
        const ty = -5.2 - r * 2.5;
        const tz = 1.2 + r * 1.9;
        drawSeg2(-8 - r * 1.4, ty, tz, W + 8 + r * 1.4, ty, tz, "rgba(255,255,255,0.045)", 1);
      }
      drawQuad4(-20, -26, 20.5, W + 20, -26, 20.5, W + 17, -14, 18.2, -17, -14, 18.2, "#060a0e", "rgba(255,255,255,0.12)", 1.2);
      drawSeg2(-17, -14, 18.2, W + 17, -14, 18.2, "rgba(220, 238, 255, 0.35)", 2);

      // Stadium Apron Surround
      drawQuad4(-5.2, -5.2, 0, W + 5.2, -5.2, 0, W + 5.2, H + 5.2, 0, -5.2, H + 5.2, 0, "#10321d");

      // Batched Animated 3D Spectators (frustum-culled + 4 batched draw passes)
      const celebrating = goalBannerTimer > 0;
      for (let i = 0; i < spectators.length; i++) {
        const sp = spectators[i];
        const jumpZ = celebrating ? Math.abs(Math.sin(realSec * 11 + sp.phase)) * 1.35 : Math.sin(realSec * 1.8 + sp.phase) * 0.08;
        if (!projectTo(sp.x, sp.y, sp.z + jumpZ, _p0) || _p0.sx < -8 || _p0.sx > vw + 8 || _p0.sy < -8 || _p0.sy > vh + 8) {
          specVis[i] = 0;
          continue;
        }
        specVis[i] = 1;
        specSx[i] = _p0.sx;
        specSy[i] = _p0.sy;
        specSz[i] = clamp(_p0.scale * 0.42, 1.4, 3.6);
      }

      if (celebrating) {
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.beginPath();
        for (let i = 0; i < spectators.length; i++) {
          if (specVis[i] && Math.sin(realSec * 29 + i * 7.3) > 0.988) {
            const sz = specSz[i];
            const sx = specSx[i];
            const sy = specSy[i] - sz;
            const r = sz * 1.8;
            ctx.moveTo(sx + r, sy);
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
          }
        }
        ctx.fill();
      }

      ctx.fillStyle = palette.homeSpec;
      for (let i = 0; i < spectators.length; i++) {
        if (specVis[i] && spectators[i].isHomeTint) {
          const sz = specSz[i];
          ctx.fillRect(specSx[i] - sz * 0.55, specSy[i] - sz, sz * 1.1, sz * 1.3);
        }
      }

      ctx.fillStyle = palette.awaySpec;
      for (let i = 0; i < spectators.length; i++) {
        if (specVis[i] && !spectators[i].isHomeTint) {
          const sz = specSz[i];
          ctx.fillRect(specSx[i] - sz * 0.55, specSy[i] - sz, sz * 1.1, sz * 1.3);
        }
      }

      ctx.fillStyle = "rgba(225, 200, 180, 0.55)";
      for (let i = 0; i < spectators.length; i++) {
        if (specVis[i]) {
          const sz = specSz[i];
          ctx.fillRect(specSx[i] - sz * 0.32, specSy[i] - sz * 1.45, sz * 0.64, sz * 0.45);
        }
      }

      // Batched waving supporter flags
      ctx.lineWidth = 1.4;
      for (const isHome of [true, false]) {
        ctx.strokeStyle = isHome ? st.homeColor : st.awayColor;
        ctx.beginPath();
        for (let i = 0; i < spectators.length; i++) {
          if (!specVis[i]) continue;
          const sp = spectators[i];
          if (sp.isHomeTint !== isHome || !sp.hasFlag) continue;
          if (!celebrating && Math.sin(realSec * 3 + sp.phase) <= 0.4) continue;
          const sx = specSx[i];
          const sy = specSy[i];
          const sz = specSz[i];
          ctx.moveTo(sx, sy - sz);
          ctx.lineTo(sx + Math.sin(realSec * 8 + sp.phase) * sz * 1.2, sy - sz * 3.1);
        }
        ctx.stroke();
      }

      // Illuminated Scrolling LED Perimeter Boards
      const ledFlashCol = celebrating && Math.floor(realSec * 6) % 2 === 0 ? goalBannerColorAlpha : null;
      const phaseTick = Math.floor(realSec * 2.5);
      const drawLedWall = (x0: number, y0: number, x1: number, y1: number, segs: number) => {
        drawQuad4(x0, y0, 1.15, x1, y1, 1.15, x1, y1, 0, x0, y0, 0, "#06090b");
        for (let k = 0; k < segs; k++) {
          const u0 = k / segs;
          const u1 = (k + 0.92) / segs;
          const ax = lerp(x0, x1, u0);
          const ay = lerp(y0, y1, u0);
          const bx = lerp(x0, x1, u1);
          const by = lerp(y0, y1, u1);
          const scrollPhase = (k + phaseTick) % 4;
          const col =
            ledFlashCol ??
            (scrollPhase === 0 ? palette.homeLed55 : scrollPhase === 2 ? palette.awayLed55 : "rgba(255,255,255,0.18)");
          drawQuad4(ax, ay, 0.95, bx, by, 0.95, bx, by, 0.16, ax, ay, 0.16, col);
        }
      };
      drawLedWall(-2, -4.6, W + 2, -4.6, 18);
      drawLedWall(-4.7, 0, -4.7, H, 10);
      drawLedWall(W + 4.7, 0, W + 4.7, H, 10);

      // Technical Areas & Glass Dugouts on North Touchline
      drawQuad4(W / 2 - 15, -3.7, 1.8, W / 2 - 4, -3.7, 1.8, W / 2 - 4, -2.5, 0, W / 2 - 15, -2.5, 0, "rgba(15, 22, 19, 0.88)", palette.homeDugout, 1.4);
      drawQuad4(W / 2 + 4, -3.7, 1.8, W / 2 + 15, -3.7, 1.8, W / 2 + 15, -2.5, 0, W / 2 + 4, -2.5, 0, "rgba(15, 22, 19, 0.88)", palette.awayDugout, 1.4);
    };

    const drawPitchTurfAndLines = (st: PitchProps) => {
      // 18 Converging 3D Mowed Emerald Grass Bands
      const stripes = 18;
      for (let i = 0; i < stripes; i++) {
        const x0 = (W / stripes) * i;
        const x1 = (W / stripes) * (i + 1) + (i < stripes - 1 ? 0.08 : 0);
        drawQuad4(x0, 0, 0, x1, 0, 0, x1, H, 0, x0, H, 0, i % 2 === 0 ? "#21713b" : "#1a5d30");
      }

      // Faint cross-mow sheen bands
      const hStripes = 10;
      for (let j = 0; j < hStripes; j += 2) {
        const y0 = (H / hStripes) * j;
        const y1 = (H / hStripes) * (j + 1);
        drawQuad4(0, y0, 0, W, y0, 0, W, y1, 0, 0, y1, 0, "rgba(255,255,255,0.024)");
      }

      // Localized stadium floodlight spotlight bloom over center
      if (projectTo(W * 0.5, H * 0.5, 0, _p0)) {
        const rad = _p0.scale * 48;
        const bloom = ctx.createRadialGradient(_p0.sx, _p0.sy, rad * 0.1, _p0.sx, _p0.sy, rad);
        bloom.addColorStop(0, "rgba(255, 255, 235, 0.09)");
        bloom.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bloom;
        ctx.fillRect(_p0.sx - rad, _p0.sy - rad, rad * 2, rad * 2);
      }

      const lineStroke = "rgba(248, 253, 250, 0.88)";
      const lw = projectTo(W * 0.5, H * 0.5, 0, _p0) ? clamp(_p0.scale * 0.14, 1.15, 2.2) : 1.5;

      const spot3D = (cx: number, cy: number, r = 0.25) => {
        if (!projectTo(cx, cy, 0, _p0)) return;
        ctx.fillStyle = "rgba(248, 253, 250, 0.92)";
        ctx.beginPath();
        ctx.ellipse(_p0.sx, _p0.sy, Math.max(1.5, r * _p0.scale), Math.max(1, r * _p0.scale * 0.65), 0, 0, Math.PI * 2);
        ctx.fill();
      };

      // Perimeter, Halfway, Center Circle, Corner Arcs
      drawLoop4(0, 0, 0, W, 0, 0, W, H, 0, 0, H, 0, lineStroke, lw, true);
      drawSeg2(W * 0.5, 0, 0, W * 0.5, H, 0, lineStroke, lw);
      drawFlatArc3D(CENTER_CIRCLE, lineStroke, lw);
      spot3D(W * 0.5, H * 0.5, 0.28);

      drawFlatArc3D(CORNER_ARC_TL, lineStroke, lw);
      drawFlatArc3D(CORNER_ARC_TR, lineStroke, lw);
      drawFlatArc3D(CORNER_ARC_BR, lineStroke, lw);
      drawFlatArc3D(CORNER_ARC_BL, lineStroke, lw);

      // Penalty areas, 6-yard boxes, penalty spots, penalty arcs
      for (const left of [true, false]) {
        const bx = left ? 0 : W - 16.5;
        drawLoop4(bx, H / 2 - 20.16, 0, bx + 16.5, H / 2 - 20.16, 0, bx + 16.5, H / 2 + 20.16, 0, bx, H / 2 + 20.16, 0, lineStroke, lw, false);
        const sx6 = left ? 0 : W - 5.5;
        drawLoop4(sx6, H / 2 - 9.16, 0, sx6 + 5.5, H / 2 - 9.16, 0, sx6 + 5.5, H / 2 + 9.16, 0, sx6, H / 2 + 9.16, 0, lineStroke, lw, false);
        spot3D(left ? 11 : W - 11, H / 2, 0.24);
        drawFlatArc3D(left ? PEN_ARC_L : PEN_ARC_R, lineStroke, lw);
      }

      // 4 Swaying 3D Corner Flags
      const corners: [number, number, string][] = [
        [0, 0, st.homeColor],
        [W, 0, st.awayColor],
        [0, H, st.homeColor],
        [W, H, st.awayColor],
      ];
      for (let i = 0; i < 4; i++) {
        const [fx, fy, col] = corners[i];
        if (!projectTo(fx, fy, 0, _p0) || !projectTo(fx, fy, 1.55, _p1)) continue;
        drawSeg2(fx, fy, 0, fx + 0.5, fy - 0.3, 0, "rgba(0,0,0,0.4)", Math.max(1, _p0.scale * 0.08));
        drawSeg2(fx, fy, 0, fx, fy, 1.55, "#ffffff", Math.max(1.2, _p0.scale * 0.1));
        const dir = fx === 0 ? 1 : -1;
        const flutter = Math.sin(realSec * 5 + i * 1.3) * 0.24;
        if (projectTo(fx + dir * 0.75, fy + flutter, 1.38, _p2) && projectTo(fx, fy, 1.15, _p3)) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(_p1.sx, _p1.sy);
          ctx.lineTo(_p2.sx, _p2.sy);
          ctx.lineTo(_p3.sx, _p3.sy);
          ctx.closePath();
          ctx.fill();
        }
      }
    };

    const drawGoal3DBack = (left: boolean) => {
      const idx = left ? 0 : 1;
      const wave = netImpulses[idx] > 0.01 ? Math.sin(netPhase[idx]) * netImpulses[idx] * 1.1 : 0;
      const gx = left ? 0 : W;
      const dir = left ? -1 : 1;
      const backX = gx + dir * (2.35 + Math.max(0, wave));
      const y1 = H / 2 - 3.66;
      const y2 = H / 2 + 3.66;
      const gh = 2.44;

      drawQuad4(gx, y1, 0, gx, y2, 0, backX, y2, 0, backX, y1, 0, "rgba(0,0,0,0.28)");
      drawQuad4(backX, y1, gh * 0.92, backX, y2, gh * 0.92, backX, y2, 0, backX, y1, 0, "rgba(240,250,245,0.1)");
      drawQuad4(gx, y1, gh, backX, y1, gh * 0.92, backX, y1, 0, gx, y1, 0, "rgba(240,250,245,0.08)");
      drawQuad4(gx, y2, gh, backX, y2, gh * 0.92, backX, y2, 0, gx, y2, 0, "rgba(240,250,245,0.08)");
      drawQuad4(gx, y1, gh, gx, y2, gh, backX, y2, gh * 0.92, backX, y1, gh * 0.92, "rgba(240,250,245,0.09)");

      const hasRef = projectTo(gx, H / 2, 0, _pA);
      const meshLw = hasRef ? Math.max(0.6, _pA.scale * 0.04) : 0.7;

      ctx.strokeStyle = "rgba(255,255,255,0.24)";
      ctx.lineWidth = meshLw;
      ctx.beginPath();
      for (let i = 1; i < 8; i++) {
        const y = y1 + ((y2 - y1) * i) / 8;
        const bxMid = backX + dir * Math.sin((i / 8) * Math.PI) * Math.max(0, wave) * 0.8;
        if (projectTo(bxMid, y, 0, _p0) && projectTo(bxMid, y, gh * 0.92, _p1) && projectTo(gx, y, gh, _p2)) {
          ctx.moveTo(_p0.sx, _p0.sy);
          ctx.lineTo(_p1.sx, _p1.sy);
          ctx.lineTo(_p2.sx, _p2.sy);
        }
      }
      for (let j = 1; j <= 3; j++) {
        const z = (gh * 0.92 * j) / 4;
        if (projectTo(backX, y1, z, _p0) && projectTo(backX, y2, z, _p1)) {
          ctx.moveTo(_p0.sx, _p0.sy);
          ctx.lineTo(_p1.sx, _p1.sy);
        }
      }
      ctx.stroke();

      const frameLw = hasRef ? Math.max(1, _pA.scale * 0.08) : 1.1;
      drawLoop4(gx, y1, 0, backX, y1, 0, backX, y2, 0, gx, y2, 0, "rgba(220,235,228,0.5)", frameLw, false);
      drawLoop4(backX, y1, 0, backX, y1, gh * 0.92, backX, y2, gh * 0.92, backX, y2, 0, "rgba(220,235,228,0.5)", frameLw, false);
      drawSeg2(gx, y1, gh, backX, y1, gh * 0.92, "rgba(220,235,228,0.5)", frameLw);
      drawSeg2(gx, y2, gh, backX, y2, gh * 0.92, "rgba(220,235,228,0.5)", frameLw);
    };

    const drawGoal3DFront = (left: boolean) => {
      const idx = left ? 0 : 1;
      const gx = left ? 0 : W;
      const y1 = H / 2 - 3.66;
      const y2 = H / 2 + 3.66;
      const gh = 2.44;
      const hasRef = projectTo(gx, H / 2, gh, _pA);
      const postLw = hasRef ? clamp(_pA.scale * 0.16, 1.8, 3.6) : 2.2;

      drawSeg2(gx, y1, 0, gx + 0.7, y1 - 0.5, 0, "rgba(0,0,0,0.42)", postLw);
      drawSeg2(gx, y2, 0, gx + 0.7, y2 - 0.5, 0, "rgba(0,0,0,0.42)", postLw);

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      drawLoop4(gx, y1, 0, gx, y1, gh, gx, y2, gh, gx, y2, 0, "rgba(255,255,255,0.96)", postLw, false);

      if (postSpark[idx] > 0.02 && hasRef) {
        const rad = _pA.scale * (0.4 + (1 - postSpark[idx]) * 2.2);
        ctx.strokeStyle = `rgba(250, 204, 21, ${postSpark[idx]})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(_pA.sx, _pA.sy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    const updateActorMotion = (frame: SampledFrame, clock: number, dt: number, st: PitchProps) => {
      const jump = frame.ballJump || Math.abs(clock - lastClock) > 4 || st.fastForwarding;
      for (let i = 0; i < 22; i++) {
        const p = frame.players[i];
        const a = actors[i];
        if (!p.active) {
          a.initialized = false;
          continue;
        }
        if (!a.initialized || jump) {
          a.prevX = p.x;
          a.prevY = p.y;
          const bAngle = Math.atan2(frame.ball.y - p.y, frame.ball.x - p.x);
          a.facing = p.dx * p.dx + p.dy * p.dy > 0.36 ? Math.atan2(p.dy, p.dx) : bAngle;
          a.diveLat *= 0.25;
          a.kickPulse = 0;
          a.initialized = true;
          continue;
        }
        const mx = p.x - a.prevX;
        const my = p.y - a.prevY;
        const dist = Math.hypot(mx, my);
        const speed = dt > 0.001 ? dist / dt : 0;

        a.stridePhase = (a.stridePhase + dist * 1.85) % (Math.PI * 200);
        a.kickPulse = Math.max(0, a.kickPulse - dt * 3.8);

        const desiredAngle =
          speed > 0.65 && dist > 0.015
            ? Math.atan2(my, mx)
            : p.dx * p.dx + p.dy * p.dy > 0.6
              ? Math.atan2(p.dy, p.dx)
              : Math.atan2(frame.ball.y - p.y, frame.ball.x - p.x);

        a.facing = lerpAngle(a.facing, desiredAngle, clamp(dt * 13, 0, 1));

        if (i === 0 || i === 11) {
          const nearHomeGoal = p.x < 15;
          const nearOwnGoal = nearHomeGoal ? frame.ball.x < 24 : frame.ball.x > W - 24;
          const incomingShot = frame.ownerSlot === -1 && frame.ball.v > 14 && nearOwnGoal;
          if (incomingShot) {
            const targetLat = clamp(frame.ball.y - p.y, -2.0, 2.0);
            a.diveLat = lerp(a.diveLat, targetLat, clamp(dt * 12, 0, 1));
          } else {
            a.diveLat *= Math.exp(-dt * 5.2);
          }
        }

        a.prevX = p.x;
        a.prevY = p.y;
      }

      if (!jump && prevOwner >= 0 && frame.ownerSlot < 0 && frame.ball.v > 12) {
        if (actors[prevOwner]) actors[prevOwner].kickPulse = 1.0;
        rings.push({
          x: frame.ball.x,
          y: frame.ball.y,
          rMax: clamp(frame.ball.v * 0.09, 1.1, 2.4),
          life: 0.36,
          maxLife: 0.36,
          color: "rgba(255,255,255,0.65)",
        });
        for (let k = 0; k < 5; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.5 + Math.random() * 3.2;
          particles.push({
            x: frame.ball.x,
            y: frame.ball.y,
            z: 0.08,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            vz: 1.5 + Math.random() * 2.2,
            life: 0.35 + Math.random() * 0.2,
            color: k % 2 === 0 ? "#4ade80" : "#15803d",
          });
        }
      }
      prevOwner = frame.ownerSlot;

      let targetBx = frame.ball.x;
      let targetBy = frame.ball.y;
      if (frame.ownerSlot >= 0 && frame.ownerSlot < 22 && frame.players[frame.ownerSlot].active) {
        const ownP = frame.players[frame.ownerSlot];
        const ownA = actors[frame.ownerSlot];
        const reach = 0.62 + Math.abs(Math.sin(ownA.stridePhase)) * 0.42;
        targetBx = clamp(ownP.x + Math.cos(ownA.facing) * reach, 0, W);
        targetBy = clamp(ownP.y + Math.sin(ownA.facing) * reach, 0, H);
      }

      if (jump) {
        ballDisplayX = targetBx;
        ballDisplayY = targetBy;
        trailLen = 0;
        trailHead = 0;
      } else {
        const bk = clamp(dt * 24, 0, 1);
        const nextBx = lerp(ballDisplayX, targetBx, bk);
        const nextBy = lerp(ballDisplayY, targetBy, bk);
        const bMoved = Math.hypot(nextBx - ballDisplayX, nextBy - ballDisplayY);
        ballSpin = (ballSpin + bMoved * 2.4) % (Math.PI * 200);
        ballDisplayX = nextBx;
        ballDisplayY = nextBy;
        trailX[trailHead] = ballDisplayX;
        trailY[trailHead] = ballDisplayY;
        trailZ[trailHead] = frame.ball.z;
        trailHead = (trailHead + 1) % TRAIL_CAP;
        if (trailLen < TRAIL_CAP) trailLen++;
      }
    };

    const drawArticulatedPlayer3D = (
      i: number,
      p: SamplePlayer,
      isCarrier: boolean,
      frame: SampledFrame,
      st: PitchProps,
      clock: number,
      yellowCardMask: number,
    ) => {
      const home = i < 11;
      const isGk = i === 0 || i === 11;
      const a = actors[i];
      const shades = isGk ? (home ? palette.homeGk : palette.awayGk) : home ? palette.home : palette.away;
      const { meta, justSubbed } = resolvePlayerMetaCached(i, clock, st);

      const wy = p.y + (isGk ? a.diveLat * 0.5 : 0);
      if (!projectTo(p.x, wy, 0, _p0) || !projectTo(p.x, wy, 1.85, _p1)) return;

      const s = _p0.scale;
      const footSx = _p0.sx;
      const footSy = _p0.sy;
      const headSx = _p1.sx;
      const headSy = _p1.sy;
      const hPx = clamp(footSy - headSy, 11, 46);
      const speedSq = p.dx * p.dx + p.dy * p.dy;
      const isMoving = speedSq > 0.35 && !st.fastForwarding;
      const isDiving = isGk && Math.abs(a.diveLat) > 0.22;
      const isCelebrating = celebratingSide === (home ? 0 : 1) && celebrateTimer > 0 && !st.fastForwarding;

      // Ground drop shadow
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(footSx + hPx * 0.12, footSy + 1, hPx * 0.3, hPx * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Carrier indicator ring + forward dot
      if (isCarrier) {
        const pulse = 1 + Math.sin(realSec * 7) * 0.1;
        const rRx = hPx * 0.44 * pulse;
        const rRy = hPx * 0.2 * pulse;
        ctx.strokeStyle = shades.carrierRing;
        ctx.lineWidth = Math.max(1.5, hPx * 0.08);
        ctx.beginPath();
        ctx.ellipse(footSx, footSy, rRx, rRy, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (projectTo(p.x + Math.cos(a.facing) * 1.15, wy + Math.sin(a.facing) * 1.15, 0, _p2)) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(_p2.sx, _p2.sy, clamp(hPx * 0.08, 1.8, 3.2), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (justSubbed) {
        const pr = hPx * (0.45 + (realSec % 1) * 0.35);
        ctx.strokeStyle = `rgba(110, 231, 183, ${1 - (realSec % 1)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(footSx, footSy, pr, pr * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(footSx, footSy);
      const leanAngle = isDiving
        ? (a.diveLat > 0 ? 1 : -1) * 1.05
        : clamp(Math.cos(a.facing) * (isMoving ? 0.14 : 0), -0.18, 0.18);
      if (Math.abs(leanAngle) > 0.005) ctx.rotate(leanAngle);

      const torsoW = hPx * 0.38;
      const torsoH = hPx * 0.38;
      const hipY = -hPx * 0.38;
      const shoulderY = hipY - torsoH;
      const headR = clamp(hPx * 0.125, 1.9, 5.2);
      const legLen = hPx * 0.38;
      const dirX = Math.cos(a.facing);
      const strideSwing = isMoving ? Math.sin(a.stridePhase) * hPx * 0.16 : 0;
      const kickExtra = a.kickPulse > 0.05 ? Math.sin(a.kickPulse * Math.PI) * hPx * 0.22 * (dirX >= 0 ? 1 : -1) : 0;

      // Back Leg & Boot
      ctx.lineCap = "round";
      ctx.strokeStyle = shades.dark45;
      ctx.lineWidth = Math.max(1.6, hPx * 0.1);
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.18, hipY);
      ctx.lineTo(-torsoW * 0.18 - strideSwing * 0.85, hipY + legLen * 0.94);
      ctx.stroke();
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(-torsoW * 0.18 - strideSwing * 0.85, hipY + legLen, Math.max(1.2, hPx * 0.055), 0, Math.PI * 2);
      ctx.fill();

      // Front Leg & Boot
      ctx.strokeStyle = shades.dark18;
      ctx.beginPath();
      ctx.moveTo(torsoW * 0.18, hipY);
      ctx.lineTo(torsoW * 0.18 + strideSwing + kickExtra, hipY + legLen * 0.94 - Math.abs(kickExtra) * 0.35);
      ctx.stroke();
      ctx.fillStyle = "#080808";
      ctx.beginPath();
      ctx.arc(torsoW * 0.18 + strideSwing + kickExtra, hipY + legLen - Math.abs(kickExtra) * 0.35, Math.max(1.2, hPx * 0.055), 0, Math.PI * 2);
      ctx.fill();

      // Shorts
      ctx.fillStyle = shades.dark32;
      ctx.beginPath();
      ctx.roundRect(-torsoW * 0.42, hipY - hPx * 0.06, torsoW * 0.84, hPx * 0.15, 2);
      ctx.fill();

      // Far Arm
      const armW = Math.max(1.3, hPx * 0.08);
      ctx.strokeStyle = shades.dark12;
      ctx.lineWidth = armW;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.44, shoulderY + hPx * 0.05);
      if (isCelebrating) {
        ctx.lineTo(-torsoW * 0.8, shoulderY - hPx * 0.28 - Math.sin(realSec * 14 + i) * 2);
      } else if (isDiving) {
        ctx.lineTo(-torsoW * 1.15, shoulderY - hPx * 0.12);
      } else {
        ctx.lineTo(-torsoW * 0.58 - strideSwing * 0.45, shoulderY + hPx * 0.24);
      }
      ctx.stroke();

      // 3D Shaded Tapered Jersey Torso (precomputed multi-tone facets — zero per-player gradient allocs)
      ctx.fillStyle = shades.fill;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.52, shoulderY);
      ctx.lineTo(torsoW * 0.52, shoulderY);
      ctx.lineTo(torsoW * 0.4, hipY);
      ctx.lineTo(-torsoW * 0.4, hipY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = shades.light22;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.52, shoulderY);
      ctx.lineTo(-torsoW * 0.14, shoulderY);
      ctx.lineTo(-torsoW * 0.11, hipY);
      ctx.lineTo(-torsoW * 0.4, hipY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = shades.dark28;
      ctx.beginPath();
      ctx.moveTo(torsoW * 0.22, shoulderY);
      ctx.lineTo(torsoW * 0.52, shoulderY);
      ctx.lineTo(torsoW * 0.4, hipY);
      ctx.lineTo(torsoW * 0.17, hipY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(4, 8, 6, 0.85)";
      ctx.lineWidth = Math.max(0.8, hPx * 0.045);
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.52, shoulderY);
      ctx.lineTo(torsoW * 0.52, shoulderY);
      ctx.lineTo(torsoW * 0.4, hipY);
      ctx.lineTo(-torsoW * 0.4, hipY);
      ctx.closePath();
      ctx.stroke();

      // Trim collar / chest sash
      ctx.fillStyle = shades.trim92;
      ctx.fillRect(-torsoW * 0.38, shoulderY + 0.5, torsoW * 0.76, Math.max(1.5, hPx * 0.075));

      // Near Arm
      ctx.strokeStyle = shades.fill;
      ctx.lineWidth = armW;
      ctx.beginPath();
      ctx.moveTo(torsoW * 0.44, shoulderY + hPx * 0.05);
      if (isCelebrating) {
        ctx.lineTo(torsoW * 0.8, shoulderY - hPx * 0.28 + Math.sin(realSec * 14 + i) * 2);
      } else if (isDiving) {
        ctx.lineTo(torsoW * 1.15, shoulderY - hPx * 0.12);
      } else {
        ctx.lineTo(torsoW * 0.58 + strideSwing * 0.45, shoulderY + hPx * 0.24);
      }
      ctx.stroke();

      // Bright GK Gloves
      if (isGk) {
        const gx1 = isDiving ? -torsoW * 1.18 : -torsoW * 0.6;
        const gy1 = isDiving ? shoulderY - hPx * 0.12 : shoulderY + hPx * 0.26;
        const gx2 = isDiving ? torsoW * 1.18 : torsoW * 0.6;
        const gy2 = isDiving ? shoulderY - hPx * 0.12 : shoulderY + hPx * 0.26;
        const gr = Math.max(1.4, hPx * 0.085);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(gx1, gy1, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(gx2, gy2, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Jersey Number
      if (hPx >= 13) {
        ctx.font = `800 ${clamp(Math.round(hPx * 0.28), 7, 12)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = shades.text;
        ctx.fillText(meta.num, 0, shoulderY + torsoH * 0.56);
      }

      // Head & deterministic skin/hair variation
      const headY = shoulderY - headR * 1.05;
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.fillStyle = meta.skin;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.15, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fillStyle = meta.hair;
      ctx.fill();

      // Booked yellow card badge via O(1) bitmask
      if ((yellowCardMask & (1 << i)) !== 0) {
        ctx.fillStyle = "#facc15";
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.lineWidth = 0.8;
        ctx.fillRect(torsoW * 0.45, shoulderY - headR * 1.2, 4, 5.5);
        ctx.strokeRect(torsoW * 0.45, shoulderY - headR * 1.2, 4, 5.5);
      }

      ctx.restore();

      // Floating dark-glass Nameplate
      const showLabel = isCarrier || st.showAllNames || (frame.ball.isShot && isGk);
      if (showLabel && meta.name) {
        const label = meta.isSub && isCarrier ? `↑ ${meta.name}` : meta.name;
        const fs = isCarrier ? clamp(Math.round(s * 0.9), 10, 12.5) : clamp(Math.round(s * 0.72), 8, 10);
        const fontStr = `${isCarrier ? 700 : 600} ${fs}px Inter, system-ui, sans-serif`;
        ctx.font = fontStr;
        const tw = measureCached(fontStr, label);
        const bw = tw + (isCarrier ? 13 : 8);
        const bh = isCarrier ? fs + 5 : fs + 3;
        const bx = headSx - bw / 2;
        const by = headSy - hPx * 0.25 - bh;

        ctx.fillStyle = isCarrier ? "rgba(6, 10, 8, 0.9)" : "rgba(6, 10, 8, 0.65)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 3);
        ctx.fill();
        if (isCarrier) {
          ctx.strokeStyle = "rgba(255,255,255,0.2)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = shades.fill;
          ctx.fillRect(bx + 1, by + 2, 2.5, bh - 4);
        }
        ctx.fillStyle = isCarrier ? "#ffffff" : "rgba(240, 245, 242, 0.85)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, headSx + (isCarrier ? 1 : 0), by + bh / 2 + 0.5);
      }
    };

    const drawBall3D = (frame: SampledFrame, st: PitchProps) => {
      if (!projectTo(ballDisplayX, ballDisplayY, 0, _p0) || !projectTo(ballDisplayX, ballDisplayY, frame.ball.z, _p1)) return;

      const br = clamp(_p1.scale * 0.36, 3.4, 7.5);
      const airSx = _p1.sx;
      const airSy = _p1.sy;

      // Glowing 3D Comet Trail behind fast passes & driven shots (circular ring buffer)
      if (!st.fastForwarding && frame.ball.v > 12.5 && trailLen > 2) {
        const startSlot = (trailHead - trailLen + TRAIL_CAP) % TRAIL_CAP;
        let hasPrev = projectTo(trailX[startSlot], trailY[startSlot], trailZ[startSlot], _pA);
        ctx.lineCap = "round";
        for (let i = 1; i < trailLen; i++) {
          const idx = (startSlot + i) % TRAIL_CAP;
          const curOk = projectTo(trailX[idx], trailY[idx], trailZ[idx], _pB);
          if (hasPrev && curOk) {
            const u = i / trailLen;
            ctx.strokeStyle = frame.ball.isShot
              ? `rgba(255, 235, 165, ${u * 0.45})`
              : `rgba(255, 255, 255, ${u * 0.3})`;
            ctx.lineWidth = Math.max(0.9, br * 1.45 * u);
            ctx.beginPath();
            ctx.moveTo(_pA.sx, _pA.sy);
            ctx.lineTo(_pB.sx, _pB.sy);
            ctx.stroke();
          }
          _pA.sx = _pB.sx;
          _pA.sy = _pB.sy;
          hasPrev = curOk;
        }
      }

      // Detached turf ground shadow
      const zNorm = clamp(frame.ball.z, 0, 5.5);
      const sScale = clamp(1 - zNorm * 0.11, 0.45, 1);
      ctx.fillStyle = `rgba(0,0,0,${clamp(0.48 - zNorm * 0.07, 0.14, 0.48)})`;
      ctx.beginPath();
      ctx.ellipse(
        _p0.sx + zNorm * _p0.scale * 0.18,
        _p0.sy + 1,
        br * 1.2 * sScale,
        br * 0.68 * sScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // 3D Spherical Shaded Soccer Ball
      const g = ctx.createRadialGradient(airSx - br * 0.3, airSy - br * 0.3, br * 0.1, airSx, airSy, br);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.7, "#eef2f6");
      g.addColorStop(1, "#94a3b8");

      ctx.beginPath();
      ctx.arc(airSx, airSy, br, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(8, 12, 10, 0.9)";
      ctx.lineWidth = Math.max(0.9, br * 0.18);
      ctx.stroke();

      // Spinning pentagon seams
      ctx.save();
      ctx.translate(airSx, airSy);
      ctx.beginPath();
      ctx.arc(0, 0, br * 0.88, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(18, 24, 21, 0.78)";
      const px = Math.cos(ballSpin) * br * 0.36;
      const py = Math.sin(ballSpin) * br * 0.36;
      ctx.beginPath();
      ctx.arc(px, py, br * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-px * 1.3, -py * 1.3, br * 0.23, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const floatCamera3D = (st: PitchProps, frame: SampledFrame | null, dt: number, clock: number) => {
      const mode = st.camera ?? "broadcast";
      const bx = frame ? ballDisplayX : W / 2;
      const by = frame ? ballDisplayY : H / 2;
      const nearGoal = Math.min(bx, W - bx);

      let tx = W / 2;
      let ty = H + 56;
      let tz = 39;
      let tlx = W / 2;
      let tly = H * 0.49;
      let tlz = 0;
      let tfov = 33;

      if (st.isGoalReplay) {
        tx = W / 2 + (bx - W / 2) * 0.88;
        ty = H + 28;
        tz = 15.5;
        tlx = clamp(bx, 6, W - 6);
        tly = clamp(by, 12, H - 12);
        tlz = 1.0;
        tfov = 25;
      } else if (mode === "tactical") {
        tx = W / 2;
        ty = H + 68;
        tz = 62;
        tlx = W / 2;
        tly = H * 0.49;
        tfov = 34;
      } else if (mode === "dynamic") {
        const vxLead = frame ? clamp(bx - frame.ball.x, -4, 4) * -0.5 : 0;
        tlx = clamp(bx + vxLead, 16, W - 16);
        tly = clamp(H * 0.48 + (by - H / 2) * 0.55, 16, H - 14);
        tx = lerp(W / 2, tlx, 0.88);
        ty = H + 34;
        tz = nearGoal < 24 ? 17 : 20.5;
        tfov = nearGoal < 20 ? 28 : 32;
      } else {
        const lead = frame && !frame.ballJump ? clamp((ballDisplayX - frame.ball.x) * -2, -5, 5) : 0;
        tlx = clamp(W / 2 + (bx + lead - W / 2) * 0.68, 22, W - 22);
        tly = clamp(H * 0.48 + (by - H / 2) * 0.36, 20, H - 16);
        tx = lerp(W / 2, tlx, 0.72);
        ty = nearGoal < 22 ? H + 47 : nearGoal < 36 ? H + 52 : H + 58;
        tz = nearGoal < 22 ? 32 : nearGoal < 36 ? 35 : 39;
        tfov = (nearGoal < 20 ? 26.5 : nearGoal < 35 ? 29.5 : 33) - cam.goalZoom;
      }

      cam.tx = tx;
      cam.ty = ty;
      cam.tz = tz;

      if (frame?.ballJump || lastClock < 0 || Math.abs(clock - lastClock) > 8) {
        cam.x = tx;
        cam.y = ty;
        cam.z = tz;
        cam.lx = tlx;
        cam.ly = tly;
        cam.lz = tlz;
        cam.fov = tfov;
      } else {
        const k = 1 - Math.pow(st.fastForwarding ? 0.015 : 0.0025, dt);
        cam.x = lerp(cam.x, tx, k);
        cam.y = lerp(cam.y, ty, k);
        cam.z = lerp(cam.z, tz, k);
        cam.lx = lerp(cam.lx, tlx, k * 1.15);
        cam.ly = lerp(cam.ly, tly, k * 1.15);
        cam.lz = lerp(cam.lz, tlz, k);
        cam.fov = lerp(cam.fov, tfov, k);
      }

      cam.shake = Math.max(0, cam.shake - dt * 15);
      cam.goalZoom = Math.max(0, cam.goalZoom - dt * 1.8);
    };

    const triggerMatchFX = (dt: number, st: PitchProps, frame: SampledFrame | null, clock: number) => {
      if (st.replay !== prevReplayRef) {
        prevReplayRef = st.replay;
        lastTriggeredEventIdx = -1;
        lastGoalKey = "";
      }

      goalBannerTimer = Math.max(0, goalBannerTimer - dt);
      celebrateTimer = Math.max(0, celebrateTimer - dt);
      if (celebrateTimer <= 0) celebratingSide = -1;

      for (let idx = 0; idx < 2; idx++) {
        if (netImpulses[idx] > 0.001) {
          netImpulses[idx] = Math.max(0, netImpulses[idx] * Math.exp(-dt * 2.2));
          netPhase[idx] += dt * 24;
        } else {
          netImpulses[idx] = 0;
        }
        postSpark[idx] = Math.max(0, postSpark[idx] - dt * 1.3);
      }

      const halfSec = st.halfSec ?? st.replay?.halfSec ?? 2760;

      for (let i = 0; i < st.goals.length; i++) {
        const g = st.goals[i];
        if (g.sec > clock || clock - g.sec >= 5) continue;
        const key = `${g.sec}:${g.side}`;
        if (key === lastGoalKey) continue;
        lastGoalKey = key;
        if (st.fastForwarding) continue;

        const isSecondHalf = g.sec > halfSec;
        const leftGoalScored = isSecondHalf ? g.side === 0 : g.side === 1;
        const goalIdx = leftGoalScored ? 0 : 1;
        netImpulses[goalIdx] = 1.0;
        netPhase[goalIdx] = 0;
        cam.shake = 7.5;
        cam.goalZoom = 2.6;

        const col = g.side === 0 ? st.kits.home.fill : st.kits.away.fill;
        goalBannerTimer = 3.2;
        goalBannerColorAlpha = alpha(col, 0.92);
        celebratingSide = g.side;
        celebrateTimer = 3.5;

        const gx = leftGoalScored ? 0 : W;
        const inward = leftGoalScored ? 1 : -1;
        for (let p = 0; p < 24; p++) {
          const ang = (Math.random() - 0.5) * 1.5 + (inward > 0 ? 0 : Math.PI);
          const spd = 6 + Math.random() * 14;
          particles.push({
            x: gx,
            y: H / 2 + (Math.random() - 0.5) * 7,
            z: 1.1 + Math.random() * 1.4,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            vz: 2 + Math.random() * 5,
            life: 0.75 + Math.random() * 0.4,
            color: p % 3 === 0 ? "#ffffff" : col,
          });
        }
      }

      if (st.events?.length && !st.fastForwarding) {
        if (clock < lastClock - 1.5) lastTriggeredEventIdx = -1;
        for (let idx = Math.max(0, lastTriggeredEventIdx + 1); idx < st.events.length; idx++) {
          const ev = st.events[idx];
          const es = ev.sec ?? ev.min * 60;
          if (es > clock) break;
          lastTriggeredEventIdx = idx;
          if (clock - es > 2.2) continue;

          const teamCol = ev.side === 0 ? st.kits.home.fill : st.kits.away.fill;
          const bx = ballDisplayX;
          const by = ballDisplayY;

          if (ev.type === "woodwork") {
            const leftPost = bx < W / 2;
            postSpark[leftPost ? 0 : 1] = 1.0;
            cam.shake = 5;
            callouts.push({ x: leftPost ? 2.5 : W - 2.5, y: H / 2 - 4, z: 2.6, text: "DİREK!", color: "#fef08a", bg: "rgba(35,24,4,0.92)", life: 1.7, maxLife: 1.7 });
          } else if (ev.type === "save") {
            callouts.push({ x: bx, y: clamp(by - 2, 6, H - 6), z: 2.2, text: "KURTARIŞ!", color: "#f8fafc", bg: "rgba(10,18,14,0.9)", life: 1.4, maxLife: 1.4 });
          } else if (ev.type === "card") {
            callouts.push({
              x: bx,
              y: clamp(by - 2, 6, H - 6),
              z: 2.3,
              text: ev.red ? "KIRMIZI KART" : "SARI KART",
              color: ev.red ? "#fecaca" : "#fef08a",
              bg: ev.red ? "rgba(95,12,12,0.94)" : "rgba(45,35,4,0.94)",
              life: 1.7,
              maxLife: 1.7,
            });
          } else if (ev.type === "penalty" && ev.outcome === "awarded") {
            callouts.push({ x: bx, y: clamp(by - 2, 6, H - 6), z: 2.4, text: "PENALTI!", color: "#ffffff", bg: alpha(teamCol, 0.94), life: 1.8, maxLife: 1.8 });
          } else if (ev.type === "offside") {
            callouts.push({ x: bx, y: clamp(by - 2, 6, H - 6), z: 2.0, text: "OFSAYT", color: "#e2e8f0", bg: "rgba(15,23,42,0.88)", life: 1.2, maxLife: 1.2 });
          }
        }
      }

      if (st.onDangerChange && realSec - lastDangerEmit > 0.18) {
        lastDangerEmit = realSec;
        let danger = 0;
        if (frame && !st.fastForwarding) {
          const nearGoal = Math.min(ballDisplayX, W - ballDisplayX);
          const inChannel = Math.abs(ballDisplayY - H / 2) < 25;
          if (nearGoal < 18 && inChannel) danger = 0.85;
          else if (nearGoal < 30 && inChannel) danger = 0.45;
          if (frame.ball.isShot) danger = 1.0;
        }
        if (goalBannerTimer > 0) danger = 1.0;
        if (Math.abs(danger - lastEmittedDanger) > 0.08) {
          lastEmittedDanger = danger;
          st.onDangerChange(danger);
        }
      }

      // In-place swap-and-pop updates for FX pools (zero array allocations)
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          rings[i] = rings[rings.length - 1];
          rings.pop();
        }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z = Math.max(0, pt.z + pt.vz * dt);
        pt.vz -= 12 * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          particles[i] = particles[particles.length - 1];
          particles.pop();
        }
      }
      for (let i = callouts.length - 1; i >= 0; i--) {
        const c = callouts[i];
        c.z += dt * 1.4;
        c.life -= dt;
        if (c.life <= 0) {
          callouts[i] = callouts[callouts.length - 1];
          callouts.pop();
        }
      }
    };

    const drawFX3D = () => {
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        if (!projectTo(r.x, r.y, 0.05, _p0)) continue;
        const u = 1 - r.life / r.maxLife;
        const rad = r.rMax * u * _p0.scale;
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = clamp(1 - u, 0, 1);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(_p0.sx, _p0.sy, rad, rad * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (!projectTo(pt.x, pt.y, pt.z, _p0)) continue;
        const sz = clamp(_p0.scale * 0.16, 1.5, 4);
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = clamp(pt.life * 1.8, 0, 1);
        ctx.fillRect(_p0.sx - sz * 0.5, _p0.sy - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1;

      for (let i = 0; i < callouts.length; i++) {
        const c = callouts[i];
        if (!projectTo(c.x, c.y, c.z, _p0)) continue;
        const op = clamp(c.life / 0.35, 0, 1);
        ctx.save();
        ctx.globalAlpha = op;
        const fontStr = `800 ${clamp(Math.round(_p0.scale * 0.82), 9, 12.5)}px Inter, system-ui, sans-serif`;
        ctx.font = fontStr;
        const tw = measureCached(fontStr, c.text);
        const bw = tw + 14;
        const bh = 19;
        ctx.fillStyle = c.bg;
        ctx.beginPath();
        ctx.roundRect(_p0.sx - bw / 2, _p0.sy - bh / 2, bw, bh, 3);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = c.color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(c.text, _p0.sx, _p0.sy + 0.5);
        ctx.restore();
      }
    };

    const drawFrame = (dt: number) => {
      const st = ref.current;
      const clock = st.clockRef.current;
      syncPalette(st);
      const frame = sample(clock);

      floatCamera3D(st, frame, dt, clock);
      if (frame) updateActorMotion(frame, clock, dt, st);
      triggerMatchFX(dt, st, frame, clock);

      updateCameraBasis();
      drawStadiumSkyAndStands(st);
      drawPitchTurfAndLines(st);

      let yellowCardMask = 0;
      if (st.cards?.length) {
        for (let c = 0; c < st.cards.length; c++) {
          const card = st.cards[c];
          if (!card.red && card.sec <= clock && card.slot >= 0 && card.slot < 22) {
            yellowCardMask |= 1 << card.slot;
          }
        }
      }

      let itemCount = 0;
      if (projectTo(-1.2, H / 2, 0.5, _p0)) {
        const it = renderItems[itemCount++];
        it.kind = 0;
        it.slot = 0;
        it.depth = _p0.depth + 2;
      }
      if (projectTo(W + 1.2, H / 2, 0.5, _p0)) {
        const it = renderItems[itemCount++];
        it.kind = 1;
        it.slot = 0;
        it.depth = _p0.depth + 2;
      }
      if (projectTo(0, H / 2, 1.2, _p0)) {
        const it = renderItems[itemCount++];
        it.kind = 2;
        it.slot = 0;
        it.depth = _p0.depth - 0.5;
      }
      if (projectTo(W, H / 2, 1.2, _p0)) {
        const it = renderItems[itemCount++];
        it.kind = 3;
        it.slot = 0;
        it.depth = _p0.depth - 0.5;
      }

      let owner = -1;
      if (frame) {
        owner =
          frame.ownerSlot >= 0 && frame.ownerSlot < 22 && frame.players[frame.ownerSlot].active
            ? frame.ownerSlot
            : (() => {
                const nr = nearest(frame.players, frame.ball);
                if (nr >= 0) {
                  const np = frame.players[nr];
                  if (Math.hypot(np.x - frame.ball.x, np.y - frame.ball.y) < 3.2) return nr;
                }
                return -1;
              })();

        for (let i = 0; i < 22; i++) {
          const p = frame.players[i];
          if (!p.active) continue;
          if (!projectTo(p.x, p.y, 0.8, _p0)) continue;
          const it = renderItems[itemCount++];
          it.kind = 4;
          it.slot = i;
          it.depth = _p0.depth;
        }

        if (projectTo(ballDisplayX, ballDisplayY, frame.ball.z, _p0)) {
          const it = renderItems[itemCount++];
          it.kind = 5;
          it.slot = 0;
          it.depth = _p0.depth - 0.25;
        }
      }

      // Fast in-place insertion sort back-to-front on <= 27 fixed slots
      for (let i = 1; i < itemCount; i++) {
        const cur = renderItems[i];
        const curDepth = cur.depth;
        let j = i - 1;
        while (j >= 0 && renderItems[j].depth < curDepth) {
          renderItems[j + 1] = renderItems[j];
          j--;
        }
        renderItems[j + 1] = cur;
      }

      for (let i = 0; i < itemCount; i++) {
        const it = renderItems[i];
        if (it.kind === 0) drawGoal3DBack(true);
        else if (it.kind === 1) drawGoal3DBack(false);
        else if (it.kind === 2) drawGoal3DFront(true);
        else if (it.kind === 3) drawGoal3DFront(false);
        else if (it.kind === 4 && frame) {
          const slot = it.slot;
          drawArticulatedPlayer3D(slot, frame.players[slot], slot === owner, frame, st, clock, yellowCardMask);
        } else if (it.kind === 5 && frame) {
          drawBall3D(frame, st);
        }
      }

      drawFX3D();
      lastClock = clock;
    };

    const loop = (t: number) => {
      if (document.hidden) {
        lastT = t;
        raf = requestAnimationFrame(loop);
        return;
      }

      const st = ref.current;
      const clock = st.clockRef.current;
      const propSig = `${st.camera ?? "broadcast"}|${st.showAllNames ? 1 : 0}|${st.isGoalReplay ? 1 : 0}|${st.paused ? 1 : 0}|${st.homeColor}|${st.awayColor}`;
      if (propSig !== prevPropSig || Math.abs(clock - lastClock) > 0.001) {
        prevPropSig = propSig;
        forceRedraw = true;
      }

      const isIdleSettled =
        !!st.paused &&
        !forceRedraw &&
        Math.abs(cam.x - cam.tx) < 0.05 &&
        Math.abs(cam.y - cam.ty) < 0.05 &&
        Math.abs(cam.z - cam.tz) < 0.05 &&
        cam.shake < 0.02 &&
        goalBannerTimer <= 0 &&
        netImpulses[0] <= 0.001 &&
        netImpulses[1] <= 0.001 &&
        particles.length === 0 &&
        rings.length === 0 &&
        callouts.length === 0;

      if (isIdleSettled && t - lastIdleDraw < 85) {
        raf = requestAnimationFrame(loop);
        return;
      }

      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      lastIdleDraw = t;
      forceRedraw = false;
      realSec += dt;
      drawFrame(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

export default memo(Pitch2D);

function nearest(players: SamplePlayer[], ball: { x: number; y: number }) {
  let best = -1;
  let bd = 1e9;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.active) continue;
    const d = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}
