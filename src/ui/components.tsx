import type { ReactNode } from "react";
import type { GClub } from "../types";
import { caColor, shortName } from "../game/core";

export function Crest({ club, size = 26 }: { club?: GClub; size?: number }) {
  if (!club) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[6px] font-bold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: `linear-gradient(150deg, ${club.colors[0]}, ${club.colors[0]}cc 55%, ${club.colors[1]}55)`,
        border: `1px solid ${club.colors[1]}66`,
        color: "#fff",
        textShadow: "0 1px 2px rgba(0,0,0,.6)",
      }}
      title={club.name}
    >
      {shortName(club.name)}
    </span>
  );
}

export function Bar({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  return (
    <span className="inline-block h-[5px] w-full overflow-hidden rounded-full bg-[#1c2725]">
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(2, Math.min(100, (value / max) * 100))}%`, background: color ?? "#34d399" }}
      />
    </span>
  );
}

export function CaBadge({ ca, size = 26 }: { ca: number; size?: number }) {
  return (
    <span
      className="num inline-flex items-center justify-center rounded-[6px] font-bold"
      style={{ width: size, height: size, background: "#0e1514", border: `1px solid ${caColor(ca)}55`, color: caColor(ca) }}
    >
      {ca}
    </span>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between border-b border-[#1e2a28] px-4 py-3">
          {title && <h2 className="text-[13px] font-semibold tracking-wide text-[#dbe6e3]">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="panel px-4 py-3">
      <div className="label">{label}</div>
      <div className="num mt-1 text-lg font-semibold text-[#eaf2ef]">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-[#7f918d]">{hint}</div>}
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "warn" | "mint" }) {
  const tones: Record<string, string> = {
    neutral: "bg-[#182120] text-[#9fb0ac] border-[#26332f]",
    good: "bg-[#12332a] text-[#6ee7b7] border-[#1c5442]",
    bad: "bg-[#331b1b] text-[#fca5a5] border-[#5b2626]",
    warn: "bg-[#322a14] text-[#fcd34d] border-[#5a4a1e]",
    mint: "bg-[#0f2a22] text-[#34d399] border-[#1b5140]",
  };
  return <span className={`inline-flex items-center rounded-full border px-2 py-[2px] text-[10px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Modal({ onClose, children, width = 720 }: { onClose: () => void; children: ReactNode; width?: number }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="fade-up panel my-6 w-full overflow-hidden" style={{ maxWidth: width }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function FormDots({ form }: { form: ("W" | "D" | "L")[] }) {
  return (
    <span className="inline-flex gap-[3px]">
      {form.slice(-5).map((f, i) => (
        <span
          key={i}
          className="num inline-flex h-4 w-4 items-center justify-center rounded-[4px] text-[9px] font-bold"
          style={{
            background: f === "W" ? "#14532d" : f === "D" ? "#3f3f26" : "#4c1d1d",
            color: f === "W" ? "#86efac" : f === "D" ? "#fde68a" : "#fca5a5",
          }}
        >
          {f}
        </span>
      ))}
    </span>
  );
}
