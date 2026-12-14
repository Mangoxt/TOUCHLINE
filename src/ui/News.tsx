import { useState } from "react";
import { useGame } from "../game/store";
import { fmtDate } from "../game/core";
import { Icon } from "./icons";
import type { NewsItem } from "../types";

type Filter = "all" | NewsItem["kind"];

const FILTERS: [Filter, string][] = [
  ["all", "Tümü"],
  ["mac", "Maçlar"],
  ["transfer", "Transferler"],
  ["lig", "Lig"],
  ["kulup", "Kulüp"],
];

const KIND_LABEL: Record<NewsItem["kind"], string> = {
  mac: "Maç",
  transfer: "Transfer",
  lig: "Lig",
  kulup: "Kulüp",
};

export default function News() {
  const career = useGame((s) => s.career)!;
  const [filter, setFilter] = useState<Filter>("all");
  const all = [...(career.news ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const items = filter === "all" ? all : all.filter((n) => n.kind === filter);

  return (
    <div className="space-y-3.5">
      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <div className="seg">
          {FILTERS.map(([id, label]) => (
            <button key={id} data-active={filter === id} onClick={() => setFilter(id)} className="seg-item">
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-[10.5px] text-[#8a8a8a]">{all.length} haber</span>
      </div>

      {items.length === 0 && (
        <div className="panel p-8 text-center text-[12px] text-[#8a8a8a]">
          Henüz haber yok. Maçlar oynandıkça ve kulüpler transfer yaptıkça burası dolar.
        </div>
      )}

      <div className="space-y-2">
        {items.map((n) => (
          <article key={n.id} className="panel p-3.5">
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.12em] ${
                  n.kind === "transfer"
                    ? "bg-[#1d2a22] text-[#8fd6a2]"
                    : n.kind === "mac"
                      ? "bg-[#1b1f26] text-[#a9c4e8]"
                      : "bg-[#26231a] text-[#e0c15a]"
                }`}
              >
                {KIND_LABEL[n.kind]}
              </span>
              <span className="num text-[10px] text-[#7e7e7e]">{fmtDate(n.date)}</span>
            </div>
            <h3 className="mt-1.5 text-[13px] font-semibold leading-5 text-[#f2f5f8]">{n.title}</h3>
            <p className="mt-0.5 text-[11.5px] leading-5 text-[#a8a8a8]">{n.body}</p>
          </article>
        ))}
      </div>

      {items.length > 0 && (
        <div className="flex items-center justify-center gap-2 pb-2 text-[10.5px] text-[#7e7e7e]">
          <Icon name="bell" size={11} /> Haberler her hafta güncellenir.
        </div>
      )}
    </div>
  );
}
