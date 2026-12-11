import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GClub } from "../types";
import { caColor } from "../game/core";
import { Icon } from "./icons";
import Badge from "./Crest";

export { default as Crest } from "./Crest";

/** Rising number. It animates from the old value to the new one. */
export function CountUp({
  value,
  decimals = 0,
  duration = 750,
  className = "",
}: {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const base = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(base + (value - base) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span className={`num ${className}`}>{shown.toFixed(decimals)}</span>;
}

export function CaBadge({ ca, size = 26 }: { ca: number; size?: number }) {
  const color = caColor(ca);
  return (
    <span
      className="num inline-flex items-center justify-center rounded-[8px] text-[11.5px] font-bold"
      style={{
        width: size,
        height: size,
        color,
        background: `color-mix(in srgb, ${color} 14%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 38%, transparent)`,
      }}
    >
      {ca}
    </span>
  );
}

export function Bar({
  value,
  max = 100,
  color = "#ffffff",
  height = 5,
}: {
  value: number;
  max?: number;
  color?: string;
  height?: number;
}) {
  const pct = Math.max(2, Math.min(100, (value / max) * 100));
  return (
    <span className="inline-block w-full overflow-hidden rounded-full bg-white/[0.08]" style={{ height }}>
      <span
        className="block h-full rounded-full"
        style={{
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}bb, ${color})`,
          transition: "width 700ms cubic-bezier(0.22,1,0.36,1)",
        }}
      />
    </span>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  padded = false,
  subtitle,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  subtitle?: ReactNode;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold tracking-tight text-white">{title}</div>
            {subtitle && <div className="truncate text-[10.5px] text-[#9a9a9a]">{subtitle}</div>}
          </div>
          {action}
        </header>
      )}
      <div className={padded ? "p-4" : undefined}>{children}</div>
    </section>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "bad" | "warn" | "mint";
}) {
  const tones: Record<string, string> = {
    neutral: "border-white/[0.09] bg-white/[0.055] text-[#a3aebb]",
    good: "border-[#2e2e2e] bg-[#1a1a1a] text-[#d0d0d0]",
    bad: "border-[#3a3a3a] bg-[#1a1a1a] text-[#9c9c9c]",
    warn: "border-[#2a2a2a] bg-[#1c1c1c] text-[#dcdcdc]",
    mint: "border-[#2a2a2a] bg-[#181818] text-[#e8e8e8]",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[10px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function TextButton({
  children,
  onClick,
  icon,
}: {
  children: ReactNode;
  onClick?: () => void;
  icon?: "arrowRight" | "chevron";
}) {
  return (
    <button
      onClick={onClick}
      className="group inline-flex items-center gap-1 text-[11px] font-medium text-[#9a9a9a] transition hover:text-[#e8e8e8]"
    >
      {children}
      {icon && (
        <Icon
          name={icon}
          size={12}
          className="transition-transform duration-300 group-hover:translate-x-0.5"
        />
      )}
    </button>
  );
}

export function Ring({
  value,
  size = 54,
  label,
  thickness,
}: {
  value: number;
  size?: number;
  label?: string;
  thickness?: number;
}) {
  const stroke = thickness ?? Math.max(3, size * 0.062);
  const r = (size - stroke - 2) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 66 ? "#ffffff" : value >= 40 ? "#c8c8c8" : "#8a8a8a";
  const id = `ring-${Math.round(value)}-${size}`;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <div
        className="pointer-events-none absolute inset-1 rounded-full blur-lg"
        style={{ background: `radial-gradient(circle, ${color}38, transparent 68%)` }}
      />
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.5" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`}
          style={{ transition: "stroke-dasharray 900ms cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-bold leading-none text-white" style={{ fontSize: Math.max(10, size * 0.2) }}>
          <CountUp value={Math.round(value)} />
        </div>
        {label && (
          <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.12em] text-[#8a8a8a]">{label}</div>
        )}
      </div>
    </div>
  );
}

export function FormDots({ form, size = 17 }: { form: ("W" | "D" | "L")[]; size?: number }) {
  return (
    <span className="inline-flex gap-[3px]">
      {form.slice(-5).map((f, i) => (
        <span
          key={i}
          className="num inline-flex items-center justify-center rounded-[5px] font-bold"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.5,
            background: f === "W" ? "rgba(255,255,255,0.16)" : f === "D" ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.08)",
            color: f === "W" ? "#d0d0d0" : f === "D" ? "#dcdcdc" : "#9c9c9c",
          }}
        >
          {f}
        </span>
      ))}
    </span>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <div className="px-4 py-8 text-center text-[12px] text-[#8a8a8a]">{text}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-end justify-between">
      <h2 className="display text-[15px] font-semibold text-white">{children}</h2>
      {action}
    </div>
  );
}

/** Small stat block used across screens. */
export function Stat({
  label,
  value,
  color,
  hint,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="tile px-3 py-2.5">
      <div className="truncate text-[9px] font-semibold uppercase tracking-[0.1em] text-[#8a8a8a]">{label}</div>
      <div className="num mt-0.5 truncate text-[14px] font-semibold" style={{ color: color ?? "#f2f5f8" }}>
        {value}
      </div>
      {hint && <div className="truncate text-[10px] text-[#8a8a8a]">{hint}</div>}
    </div>
  );
}

/** Club row with badge, name, and optional trailing content. */
export function ClubRow({
  club,
  name,
  trailing,
  onClick,
}: {
  club?: GClub;
  name: string;
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`row-hover flex w-full items-center gap-2.5 px-3 py-2 text-left ${onClick ? "cursor-pointer" : ""}`}
    >
      <Badge club={club} size={20} />
      <span className="min-w-0 flex-1 truncate text-[12px] text-[#e9e9e9]">{name}</span>
      {trailing}
    </Tag>
  );
}
