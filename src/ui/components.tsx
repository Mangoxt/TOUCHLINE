import type { ReactNode } from "react";
import type { GClub } from "../types";
import { caColor, shortName } from "../game/core";
import { Icon } from "./icons";

export function Crest({ club, size = 26 }: { club?: GClub; size?: number }) {
  if (!club) return <span className="inline-block rounded-md bg-white/5" style={{ width: size, height: size }} />;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[8px] font-bold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.33,
        background: `linear-gradient(145deg, ${club.colors[0]} 0%, ${club.colors[0]}dd 52%, ${club.colors[1]}88 100%)`,
        border: "1px solid rgba(255,255,255,0.16)",
        color: "#fff",
        textShadow: "0 1px 3px rgba(0,0,0,.65)",
        boxShadow: `0 6px 16px -10px ${club.colors[0]}`,
      }}
      title={club.name}
    >
      {shortName(club.name)}
    </span>
  );
}

export function CaBadge({ ca, size = 26 }: { ca: number; size?: number }) {
  return (
    <span
      className="num inline-flex items-center justify-center rounded-[7px] text-[11.5px] font-bold"
      style={{
        width: size,
        height: size,
        background: `${caColor(ca)}14`,
        border: `1px solid ${caColor(ca)}44`,
        color: caColor(ca),
      }}
    >
      {ca}
    </span>
  );
}

export function Bar({ value, max = 100, color, height = 5 }: { value: number; max?: number; color?: string; height?: number }) {
  return (
    <span className="inline-block w-full overflow-hidden rounded-full bg-white/[0.07]" style={{ height }}>
      <span
        className="block h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.max(2, Math.min(100, (value / max) * 100))}%`, background: color ?? "#3ddc97" }}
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
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-2.5">
          <div className="text-[12px] font-semibold tracking-wide text-[#dbe3ea]">{title}</div>
          {action}
        </header>
      )}
      <div className={padded ? "p-4" : undefined}>{children}</div>
    </section>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "warn" | "mint" }) {
  const tones: Record<string, string> = {
    neutral: "bg-white/[0.05] text-[#9aa6b3] border-white/[0.08]",
    good: "bg-[#123a2b] text-[#6ee7b7] border-[#1c5442]",
    bad: "bg-[#3a1a20] text-[#fca5b5] border-[#5b2733]",
    warn: "bg-[#382f16] text-[#fcd34d] border-[#5a4a1e]",
    mint: "bg-[#0f2a22] text-[#3ddc97] border-[#1b5140]",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[10px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function TextButton({ children, onClick, icon }: { children: ReactNode; onClick?: () => void; icon?: "arrowRight" | "chevron" }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7c8794] transition hover:text-[#3ddc97]">
      {children}
      {icon && <Icon name={icon} size={12} />}
    </button>
  );
}

export function Ring({ value, size = 54, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 66 ? "#3ddc97" : value >= 40 ? "#f5b757" : "#f2708a";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="4" fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`}
        />
      </svg>
      <div className="absolute text-center">
        <div className="num text-[12px] font-bold text-white">{Math.round(value)}</div>
        {label && <div className="text-[8px] uppercase tracking-wide text-[#6b7683]">{label}</div>}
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
          className="num inline-flex items-center justify-center rounded-[4px] font-bold"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.52,
            background: f === "W" ? "rgba(61,220,151,0.16)" : f === "D" ? "rgba(245,183,87,0.16)" : "rgba(242,112,138,0.16)",
            color: f === "W" ? "#6ee7b7" : f === "D" ? "#fcd34d" : "#fca5b5",
          }}
        >
          {f}
        </span>
      ))}
    </span>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <div className="px-4 py-8 text-center text-[12px] text-[#6b7683]">{text}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-end justify-between">
      <h2 className="display text-[15px] font-semibold text-white">{children}</h2>
      {action}
    </div>
  );
}
