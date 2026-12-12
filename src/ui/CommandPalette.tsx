import { useEffect, useMemo, useRef, useState } from "react";
import { useGame, type Screen } from "../game/store";
import { Crest } from "./components";
import { Icon, type IconName } from "./icons";
import { caColor } from "../game/core";

const ACTIONS: { id: Screen; label: string; icon: IconName; hint: string }[] = [
  { id: "home", label: "Genel Bakış", icon: "home", hint: "Panel" },
  { id: "inbox", label: "Gelen Kutusu", icon: "inbox", hint: "Mesajlar" },
  { id: "news", label: "Haberler", icon: "bell", hint: "Dünya" },
  { id: "squad", label: "Kadro", icon: "squad", hint: "Oyuncular" },
  { id: "tactics", label: "Taktik", icon: "tactics", hint: "Diziliş" },
  { id: "training", label: "Antrenman", icon: "chart", hint: "Gelişim" },
  { id: "morale", label: "Moral & Basın", icon: "user", hint: "Konuşmalar" },
  { id: "transfers", label: "Transfer", icon: "transfers", hint: "Pazar" },
  { id: "fixtures", label: "Fikstür", icon: "fixtures", hint: "Program" },
  { id: "table", label: "Lig", icon: "table", hint: "Puan tablosu" },
  { id: "club", label: "Kulüp", icon: "club", hint: "Finans" },
];

export default function CommandPalette() {
  const career = useGame((s) => s.career)!;
  const open = useGame((s) => s.paletteOpen);
  const toggle = useGame((s) => s.togglePalette);
  const go = useGame((s) => s.go);
  const viewPlayer = useGame((s) => s.viewPlayer);
  const continueGame = useGame((s) => s.continueGame);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const actions = ACTIONS.filter((a) => !needle || a.label.toLowerCase().includes(needle)).map((a) => ({
      kind: "screen" as const,
      key: a.id,
      label: a.label,
      hint: a.hint,
      icon: a.icon,
    }));
    const players = needle
      ? Object.values(career.players)
          .filter((p) => p.name.toLowerCase().includes(needle))
          .sort((a, b) => b.ca - a.ca)
          .slice(0, 6)
          .map((p) => ({
            kind: "player" as const,
            key: p.id,
            label: p.name,
            hint: `${p.pos} · ${p.clubId ? career.clubs[p.clubId].name : "Serbest"} · ${p.ca}`,
            icon: "user" as IconName,
            ca: p.ca,
          }))
      : [];
    const quick = !needle
      ? [{ kind: "continue" as const, key: "continue", label: "Sonraki maça geç", hint: "Boşluk", icon: "skip" as IconName }]
      : [];
    return [...quick, ...actions, ...players];
  }, [q, career]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndex((i) => Math.min(results.length - 1, i + 1));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === "Enter") {
        const item = results[index];
        if (!item) return;
        if (item.kind === "screen") go(item.key as Screen);
        else if (item.kind === "player") viewPlayer(item.key);
        else continueGame();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, results, index, go, viewPlayer, continueGame, toggle]);

  useEffect(() => setIndex(0), [q]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm" onClick={toggle}>
      <div className="fade-up h-fit w-full max-w-[560px] overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#0c1013] shadow-[0_40px_100px_-30px_rgba(0,0,0,1)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-3">
          <Icon name="search" size={16} className="text-[#8a8a8a]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Oyuncu veya sayfa ara…"
            className="w-full border-0 bg-transparent p-0 text-[13.5px] focus:shadow-none"
          />
          <span className="rounded border border-white/10 px-1.5 py-0.5 text-[9.5px] text-[#8a8a8a]">ESC</span>
        </div>
        <div className="max-h-[52vh] overflow-y-auto py-1">
          {results.length === 0 && <div className="px-4 py-6 text-center text-[12px] text-[#8a8a8a]">Sonuç yok.</div>}
          {results.map((r, i) => (
            <button
              key={`${r.kind}-${r.key}`}
              onMouseEnter={() => setIndex(i)}
              onClick={() => {
                if (r.kind === "screen") go(r.key as Screen);
                else if (r.kind === "player") viewPlayer(r.key);
                else continueGame();
                toggle();
              }}
              className={`flex w-full items-center gap-3 px-4 py-2 text-left ${
                i === index ? "bg-white/[0.06]" : ""
              }`}
            >
              {r.kind === "player" ? (
                <Crest club={career.players[r.key]?.clubId ? career.clubs[career.players[r.key].clubId!] : undefined} size={20} />
              ) : (
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/[0.05] text-[#ababab]">
                  <Icon name={r.icon} size={13} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] text-[#f2f2f2]">{r.label}</span>
                <span className="block truncate text-[10px] text-[#8a8a8a]">{r.hint}</span>
              </span>
              {"ca" in r && r.ca ? (
                <span className="num text-[11px] font-semibold" style={{ color: caColor(r.ca as number) }}>
                  {r.ca}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 border-t border-white/[0.07] px-4 py-2 text-[9.5px] text-[#7e7e7e]">
          <span>↑↓ gez</span>
          <span>↵ aç</span>
          <span className="ml-auto">Touchline</span>
        </div>
      </div>
    </div>
  );
}
