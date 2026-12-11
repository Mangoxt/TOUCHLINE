import { useEffect, useMemo, useState } from "react";
import type { GClub } from "../types";
import { useGame } from "../game/store";

/**
 * Club badge. The real crest comes from the ESPN logo map in
 * data/logos.json and is drawn in black and white. If the logo is missing
 * or blocked, a simple monogram badge is drawn instead.
 */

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

export default function Crest({
  club,
  size = 26,
  glow = false,
}: {
  club?: GClub;
  size?: number;
  glow?: boolean;
}) {
  const logos = useGame((s) => s.logos);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [club?.id]);

  const abbr = useMemo(() => (club ? initials(club.name) : ""), [club]);
  const url = club && !failed ? logos?.[club.id] : undefined;

  if (!club) {
    return <span className="inline-block bg-white/5" style={{ width: size, height: size }} />;
  }

  if (url) {
    return (
      <span
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size, filter: glow ? "drop-shadow(0 0 10px rgba(255,255,255,0.35))" : "none" }}
        title={club.name}
      >
        <img
          src={url}
          alt={club.name}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="crest-img"
          style={{ width: size, height: size }}
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center border border-white/25 bg-[#101010] text-white"
      style={{
        width: size,
        height: size,
        filter: glow ? "drop-shadow(0 0 10px rgba(255,255,255,0.3))" : "none",
      }}
      title={club.name}
    >
      <span
        className="display num leading-none"
        style={{ fontSize: Math.max(8, size * 0.44), letterSpacing: "0.02em" }}
      >
        {abbr}
      </span>
    </span>
  );
}
