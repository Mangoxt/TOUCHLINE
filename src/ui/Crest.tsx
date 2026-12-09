import { useMemo } from "react";
import type { GClub } from "../types";

/**
 * A club badge drawn as SVG: a shield with the club colours, a stripe or hoop
 * pattern, the initial letter and a small ball mark. The shape and pattern are
 * picked from the club id, so a club always gets the same badge.
 */

const SHAPES = ["shield", "round", "crest", "hex"] as const;
const PATTERNS = ["plain", "stripe", "hoop", "sash", "half"] as const;

type Shape = (typeof SHAPES)[number];

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function initials(name: string) {
  const clean = name
    .replace(/\b(FC|CF|SC|AC|AFC|AS|SS|US|SV|CD|CA|RC|BK|IF|FF|FK|SK|NK|HC|KFC|Club|Futbol|Kulübü)\b/gi, "")
    .replace(/[^\p{L}\s]/gu, " ")
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function luminance(hex: string) {
  const h = hex.replace("#", "");
  if (h.length < 6) return 0.5;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const SHAPE_PATHS: Record<Shape, string> = {
  shield: "M50 4 H96 V48 C96 74 78 89 50 98 C22 89 4 74 4 48 V4 Z",
  round: "M50 4 A46 46 0 1 1 49.9 4 Z",
  crest: "M50 5 H94 V52 C94 70 76 84 50 96 C24 84 6 70 6 52 V5 Z",
  hex: "M50 4 L92 26 V74 L50 96 L8 74 V26 Z",
};

export default function Crest({
  club,
  size = 26,
  glow = false,
}: {
  club?: GClub;
  size?: number;
  glow?: boolean;
}) {
  const data = useMemo(() => {
    if (!club) return null;
    const seed = hash(club.id || club.name);
    const primary = club.colors[0] ?? "#2f6f5a";
    const secondary = club.colors[1] ?? "#ffffff";
    const shape = SHAPES[seed % SHAPES.length];
    const pattern = PATTERNS[Math.floor(seed / 7) % PATTERNS.length];
    const light = luminance(primary) > 0.62;
    const text = light ? "#0b1014" : "#ffffff";
    return {
      primary,
      secondary,
      shape,
      pattern,
      text,
      initials: initials(club.name),
      uid: `cr-${seed % 100000}`,
    };
  }, [club]);

  if (!club || !data) {
    return <span className="inline-block rounded-lg bg-white/5" style={{ width: size, height: size }} />;
  }

  const { primary, secondary, shape, pattern, text, initials: abbr, uid } = data;
  const path = SHAPE_PATHS[shape];
  const clip = `${uid}-clip`;

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{
        width: size,
        height: size,
        filter: glow ? `drop-shadow(0 6px 16px ${primary}88)` : `drop-shadow(0 3px 7px rgba(0,0,0,0.5))`,
      }}
      title={club.name}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} aria-label={club.name} role="img">
        <defs>
          <clipPath id={clip}>
            <path d={path} />
          </clipPath>
          <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor={primary} stopOpacity="1" />
            <stop offset="100%" stopColor={primary} stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id={`${uid}-s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={secondary} stopOpacity="0.95" />
            <stop offset="100%" stopColor={secondary} stopOpacity="0.7" />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${clip})`}>
          <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}-g)`} />
          {pattern === "stripe" && <rect x="34" y="-10" width="16" height="120" fill={`url(#${uid}-s)`} />}
          {pattern === "hoop" && <rect x="-10" y="40" width="120" height="18" fill={`url(#${uid}-s)`} />}
          {pattern === "sash" && (
            <rect x="-24" y="40" width="150" height="16" fill={`url(#${uid}-s)`} transform="rotate(-38 50 50)" />
          )}
          {pattern === "half" && <rect x="50" y="-10" width="60" height="130" fill={`url(#${uid}-s)`} opacity="0.85" />}
          <path d="M0 0 H100 V42 C72 30 34 30 0 44 Z" fill="#ffffff" opacity="0.14" />
        </g>

        <path d={path} fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="3" />
        <path d={path} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth="6" opacity="0.5" />

        <text
          x="50"
          y="56"
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={abbr.length > 2 ? 27 : 33}
          fontWeight="800"
          fontFamily="Sora, Inter, system-ui, sans-serif"
          fill={text}
          style={{ letterSpacing: "-0.03em" }}
        >
          {abbr}
        </text>
        <circle cx="50" cy="76" r="4.6" fill={text} opacity="0.9" />
        <path d="M50 72.6 L52.4 74.6 H47.6 Z" fill={primary} opacity="0.85" />
      </svg>
    </span>
  );
}
