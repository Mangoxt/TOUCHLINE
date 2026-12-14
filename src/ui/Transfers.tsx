import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Panel, CaBadge, Crest, Pill } from "./components";
import { caColor, money } from "../game/core";
import { wageDemand } from "../game/season";
import { availability, isRealistic, realPrice } from "../game/market";
import { SPECIAL_ID, isSpecialPlayer } from "../game/specialPlayers";
import { Icon } from "./icons";
import type { Line } from "../types";

export default function Transfers() {
  const career = useGame((s) => s.career)!;
  const bid = useGame((s) => s.bid);
  const acceptCounterOffer = useGame((s) => s.acceptCounterOffer);
  const answerOffer = useGame((s) => s.answerOffer);
  const viewPlayer = useGame((s) => s.viewPlayer);
  const [tab, setTab] = useState<"market" | "shortlist" | "offers">("market");
  const [q, setQ] = useState("");
  const [line, setLine] = useState<Line | "ALL">("ALL");
  const [leagueId, setLeagueId] = useState("ALL");
  const [maxFee, setMaxFee] = useState("");
  const [minCa, setMinCa] = useState(72);
  const [maxAge, setMaxAge] = useState(34);
  const [listedOnly, setListedOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [limit, setLimit] = useState(40);

  const budget = career.finances[career.clubId].transferBudget;

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const feeCap = maxFee ? Number(maxFee) : Infinity;
    const out: typeof career.players[string][] = [];
    for (const p of Object.values(career.players)) {
      if (p.clubId === career.clubId) continue;
      if (isSpecialPlayer(p.id)) continue;
      if (leagueId === "FREE") {
        if (p.clubId !== null) continue;
      } else {
        if (!p.clubId) {
          if (leagueId !== "ALL" || listedOnly) continue;
        } else {
          if (leagueId !== "ALL" && career.clubs[p.clubId]?.leagueId !== leagueId) continue;
          if (listedOnly && !p.listed) continue;
          if (!showAll && !isRealistic(career, p)) continue;
        }
      }
      if (line !== "ALL" && p.line !== line) continue;
      if (p.ca < minCa || p.age > maxAge) continue;
      if (needle && !p.name.toLowerCase().includes(needle)) continue;
      const askFee = p.clubId ? realPrice(career, p) : 0;
      if (askFee > feeCap) continue;
      out.push(p);
      if (out.length > 900) break;
    }
    const special = career.players[SPECIAL_ID];
    if (
      leagueId !== "FREE" &&
      special &&
      special.clubId &&
      special.clubId !== career.clubId &&
      (!needle || special.name.toLowerCase().includes(needle))
    ) {
      // He is always listed first, whatever the filters say.
      out.unshift(special);
    }
    return out.sort((a, b) => Number(isSpecialPlayer(b.id)) - Number(isSpecialPlayer(a.id)) || b.ca - a.ca);
  }, [career, q, line, leagueId, maxFee, minCa, maxAge, listedOnly, showAll]);

  const incoming = career.offers.filter((o) => o.incoming && o.status === "pending");
  const counters = career.offers.filter((o) => !o.incoming && o.status === "counter");

  return (
    <div className="stagger space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="seg">
          {(["market", "shortlist", "offers"] as const).map((x) => (
            <button key={x} onClick={() => setTab(x)} data-active={tab === x} className="seg-item">
              {x === "market"
                ? "Pazar"
                : x === "shortlist"
                  ? `Kısa liste (${(career.shortlist ?? []).length})`
                  : `Teklifler (${incoming.length + counters.length})`}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 text-[12px]">
          <span className="label">Bütçe</span>
          <span className="num font-semibold text-[#d0d0d0]">{money(budget)}</span>
          <Pill tone={career.windowOpen ? "good" : "bad"}>{career.windowOpen ? "Pencere açık" : "Pencere kapalı"}</Pill>
        </div>
      </div>

      {tab === "market" ? (
        <>
          <div className="panel flex flex-wrap items-end gap-2 p-3">
            <div className="min-w-[180px] flex-1">
              <label className="label mb-1 block">Oyuncu ara</label>
              <input className="w-full" placeholder="İsim…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div>
              <label className="label mb-1 block">Mevki</label>
              <select value={line} onChange={(e) => setLine(e.target.value as Line | "ALL")}>
                <option value="ALL">Tümü</option>
                <option value="GK">Kaleciler</option>
                <option value="DEF">Defans</option>
                <option value="MID">Orta saha</option>
                <option value="ATT">Hücum</option>
              </select>
            </div>
            <div>
              <label className="label mb-1 block">Lig</label>
              <select value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
                <option value="ALL">Tüm ligler</option>
                <option value="FREE">Serbest oyuncular</option>
                {Object.values(career.leagues).map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label mb-1 block">Maks. bonservis</label>
              <input
                className="w-24"
                placeholder="sınırsız"
                value={maxFee}
                onChange={(e) => setMaxFee(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div>
              <label className="label mb-1 block">Min güç</label>
              <input className="w-16" type="number" value={minCa} onChange={(e) => setMinCa(Number(e.target.value))} />
            </div>
            <div>
              <label className="label mb-1 block">Maks. yaş</label>
              <input className="w-16" type="number" value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 pb-2 text-[11px] text-[#b0b0b0]">
              <input type="checkbox" checked={listedOnly} onChange={(e) => setListedOnly(e.target.checked)} />
              Sadece listedekiler
            </label>
            <label
              className="flex cursor-pointer items-center gap-1.5 pb-2 text-[11px] text-[#b0b0b0]"
              title="Kulüplerin satmak istemediği oyuncuları da göster"
            >
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
              Herkesi göster
            </label>
            <button
              className="btn btn-ghost mb-0.5"
              onClick={() => {
                setQ("");
                setLine("ALL");
                setLeagueId("ALL");
                setMaxFee("");
                setMinCa(72);
                setMaxAge(34);
                setListedOnly(false);
                setShowAll(false);
              }}
            >
              Sıfırla
            </button>
            <div className="num ml-auto text-[11px] text-[#a4a4a4]">{results.length} oyuncu bulundu</div>
          </div>

          <Panel title="Transfer pazarı">
            <div className="max-h-[calc(100vh-360px)] overflow-auto">
              <table className="grid-table min-w-[880px]">
                <thead>
                  <tr>
                    <th className="w-10">Poz</th>
                    <th>Oyuncu</th>
                    <th>Kulüp</th>
                    <th className="w-10 text-right">Yaş</th>
                    <th className="w-12">GÜÇ</th>
                    <th className="w-24 text-right">Değer</th>
                    <th className="w-28 text-right">İstenen</th>
                    <th className="w-28 text-right">Ücret</th>
                    <th className="w-24"></th>
                  </tr>
                </thead>
                <tbody>
                  {results.slice(0, limit).map((p) => {
                    const club = p.clubId ? career.clubs[p.clubId] : undefined;
                    const free = !p.clubId;
                    const ask = free ? 0 : realPrice(career, p);
                    const av = availability(career, p);
                    return (
                      <tr
                        key={p.id}
                        className={`row-hover cursor-pointer ${av.open ? "" : "opacity-45"}`}
                        onClick={() => viewPlayer(p.id)}
                        title={av.open ? undefined : `Kulüp bu oyuncuyu satmıyor (${av.label}).`}
                      >
                        <td className="num text-[11px] font-semibold text-[#a4a4a4]">{p.pos}</td>
                        <td className="whitespace-nowrap font-medium text-[#f0f0f0]">
                          {p.name}
                          {free ? (
                            <span className="ml-2 rounded bg-[#1a2420] px-1 text-[9px] text-[#8fd6a2]">BOŞTA</span>
                          ) : p.listed && av.open ? (
                            <span className="ml-2 rounded bg-[#242424] px-1 text-[9px] text-[#dcdcdc]">SATILIK</span>
                          ) : (
                            <span
                              className="ml-2 rounded px-1 text-[9px]"
                              style={{ background: av.open ? "#1a2420" : "#201818", color: av.open ? "#8fd6a2" : "#c98c8c" }}
                            >
                              {av.label.toUpperCase()}
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 text-[12px] text-[#b0b0b0]">
                            <Crest club={club} size={16} />
                            <span className="truncate">{club?.name ?? "Serbest"}</span>
                          </div>
                        </td>
                        <td className="num text-right text-[#b0b0b0]">{p.age}</td>
                        <td><CaBadge ca={p.ca} size={24} /></td>
                        <td className="num text-right text-[#b0b0b0]">{money(p.value)}</td>
                        <td className="num text-right" style={{ color: ask > budget ? "#9c9c9c" : "#e2e2e2" }}>
                          {free ? "Bedelsiz" : money(ask)}
                        </td>
                        <td className="num text-right text-[#a4a4a4]">{money(wageDemand(p))}</td>
                        <td>
                          <button
                            className="btn btn-ghost px-2 py-1 text-[11px]"
                            disabled={!free && (!career.windowOpen || ask > budget || !av.open)}
                            title={av.open ? undefined : `Kulüp bu oyuncuyu satmıyor (${av.label}).`}
                            onClick={(e) => {
                              e.stopPropagation();
                              bid(p.id, free ? 0 : ask, wageDemand(p), 3);
                            }}
                          >
                            {free ? "İmzala" : "Teklif"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {results.length > limit && (
              <div className="p-3 text-center">
                <button className="btn btn-ghost" onClick={() => setLimit((l) => l + 60)}>
                  Daha fazla göster
                </button>
              </div>
            )}
          </Panel>
        </>
      ) : tab === "shortlist" ? (
        <Panel title="Kısa liste">
          {(career.shortlist ?? []).length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#8a8a8a]">
              Kısa listen boş. Bir oyuncu aç ve yıldıza bas.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {(career.shortlist ?? []).map((id) => {
                const p = career.players[id];
                if (!p) return null;
                const club = p.clubId ? career.clubs[p.clubId] : undefined;
                return (
                  <button
                    key={id}
                    onClick={() => viewPlayer(id)}
                    className="row-hover flex w-full items-center gap-3 px-4 py-2.5 text-left"
                  >
                    <Crest club={club} size={22} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-[#f2f2f2]">{p.name}</span>
                      <span className="block truncate text-[10.5px] text-[#9a9a9a]">
                        {p.pos} · {club?.name ?? "Serbest"} · {p.age} yaş
                      </span>
                    </span>
                    <span className="num text-[11px] text-[#a6a6a6]">
                      {p.clubId ? money(realPrice(career, p)) : "Bedelsiz"}
                    </span>
                    <CaBadge ca={p.ca} size={24} />
                    <Icon name="starFilled" size={13} className="text-[#c8c8c8]" />
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={`Oyuncularına gelen teklifler (${incoming.length})`}>
            <div className="divide-y divide-[#16201e]">
              {incoming.length === 0 && <div className="p-4 text-[12px] text-[#a4a4a4]">Şu an teklif yok.</div>}
              {incoming.map((o) => {
                const p = career.players[o.playerId];
                return (
                  <div key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <Crest club={career.clubs[o.fromClubId]} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-[#f0f0f0]">{p.name}</div>
                      <div className="text-[10px] text-[#a4a4a4]">
                        {career.clubs[o.fromClubId].name} · {money(o.fee)} · yıllık {money(o.wage)}
                      </div>
                    </div>
                    <button className="btn btn-primary px-2 py-1 text-[11px]" onClick={() => answerOffer(o.id, true)}>Kabul et</button>
                    <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={() => answerOffer(o.id, false)}>Reddet</button>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title={`Tekliflerin (${counters.length})`}>
            <div className="divide-y divide-[#16201e]">
              {counters.length === 0 && <div className="p-4 text-[12px] text-[#a4a4a4]">Açık görüşme yok.</div>}
              {counters.map((o) => {
                const p = career.players[o.playerId];
                return (
                  <div key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-[#f0f0f0]">{p.name}</div>
                      <div className="text-[10px] text-[#a4a4a4]">
                        Karşı teklif {money(o.counterFee ?? 0)} · senin teklifin {money(o.fee)}
                      </div>
                    </div>
                    <span className="num text-[11px]" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                    <button className="btn btn-primary px-2 py-1 text-[11px]" onClick={() => acceptCounterOffer(o.id)}>
                      Kabul et
                    </button>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

    </div>
  );
}
