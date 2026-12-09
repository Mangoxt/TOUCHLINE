import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Panel, CaBadge, Crest, Pill } from "./components";
import { caColor, money } from "../game/core";
import { askingPrice, wageDemand } from "../game/season";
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
  const [limit, setLimit] = useState(40);

  const budget = career.finances[career.clubId].transferBudget;

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const feeCap = maxFee ? Number(maxFee) : Infinity;
    const out: typeof career.players[string][] = [];
    for (const p of Object.values(career.players)) {
      if (!p.clubId || p.clubId === career.clubId) continue;
      if (line !== "ALL" && p.line !== line) continue;
      if (career.clubs[p.clubId].leagueId !== leagueId && leagueId !== "ALL") continue;
      if (p.ca < minCa || p.age > maxAge) continue;
      if (listedOnly && !p.listed) continue;
      if (needle && !p.name.toLowerCase().includes(needle)) continue;
      if (askingPrice(p) > feeCap) continue;
      out.push(p);
      if (out.length > 900) break;
    }
    return out.sort((a, b) => b.ca - a.ca);
  }, [career, q, line, leagueId, maxFee, minCa, maxAge, listedOnly]);

  const incoming = career.offers.filter((o) => o.incoming && o.status === "pending");
  const counters = career.offers.filter((o) => !o.incoming && o.status === "counter");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl border border-[#1e2a28] bg-[#0e1514] p-1">
          {(["market", "shortlist", "offers"] as const).map((x) => (
            <button
              key={x}
              onClick={() => setTab(x)}
              className={`rounded-lg px-3 py-1.5 text-[12px] capitalize transition ${
                tab === x ? "bg-white/[0.07] font-semibold text-white" : "text-[#8a9a96] hover:text-white"
              }`}
            >
              {x === "market"
                ? "Transfer market"
                : x === "shortlist"
                  ? `Shortlist (${(career.shortlist ?? []).length})`
                  : `Offers (${incoming.length + counters.length})`}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 text-[12px]">
          <span className="label">Budget</span>
          <span className="num font-semibold text-[#6ee7b7]">{money(budget)}</span>
          <Pill tone={career.windowOpen ? "good" : "bad"}>{career.windowOpen ? "Window open" : "Window closed"}</Pill>
        </div>
      </div>

      {tab === "market" ? (
        <>
          <div className="panel flex flex-wrap items-end gap-2 p-3">
            <div className="min-w-[180px] flex-1">
              <label className="label mb-1 block">Search player</label>
              <input className="w-full" placeholder="Name…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div>
              <label className="label mb-1 block">Line</label>
              <select value={line} onChange={(e) => setLine(e.target.value as Line | "ALL")}>
                <option value="ALL">All</option>
                <option value="GK">Goalkeepers</option>
                <option value="DEF">Defenders</option>
                <option value="MID">Midfielders</option>
                <option value="ATT">Attackers</option>
              </select>
            </div>
            <div>
              <label className="label mb-1 block">League</label>
              <select value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
                <option value="ALL">All leagues</option>
                {Object.values(career.leagues).map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label mb-1 block">Max fee</label>
              <input
                className="w-24"
                placeholder="any"
                value={maxFee}
                onChange={(e) => setMaxFee(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div>
              <label className="label mb-1 block">Min rating</label>
              <input className="w-16" type="number" value={minCa} onChange={(e) => setMinCa(Number(e.target.value))} />
            </div>
            <div>
              <label className="label mb-1 block">Max age</label>
              <input className="w-16" type="number" value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 pb-2 text-[11px] text-[#a2b1ad]">
              <input type="checkbox" checked={listedOnly} onChange={(e) => setListedOnly(e.target.checked)} />
              Listed only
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
              }}
            >
              Reset
            </button>
            <div className="num ml-auto text-[11px] text-[#7f918d]">{results.length} players found</div>
          </div>

          <Panel title="Market">
            <div className="max-h-[calc(100vh-360px)] overflow-auto">
              <table className="grid-table">
                <thead>
                  <tr>
                    <th className="w-10">Pos</th>
                    <th>Player</th>
                    <th>Club</th>
                    <th className="w-10 text-right">Age</th>
                    <th className="w-12">CA</th>
                    <th className="w-24 text-right">Value</th>
                    <th className="w-28 text-right">Asking</th>
                    <th className="w-28 text-right">Wage</th>
                    <th className="w-24"></th>
                  </tr>
                </thead>
                <tbody>
                  {results.slice(0, limit).map((p) => {
                    const club = career.clubs[p.clubId!];
                    const ask = askingPrice(p);
                    return (
                      <tr key={p.id} className="row-hover cursor-pointer" onClick={() => viewPlayer(p.id)}>
                        <td className="num text-[11px] font-semibold text-[#8a9a96]">{p.pos}</td>
                        <td className="font-medium text-[#eaf2ef]">
                          {p.name}
                          {p.listed && <span className="ml-2 rounded bg-[#332a14] px-1 text-[9px] text-[#fcd34d]">LISTED</span>}
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 text-[12px] text-[#a2b1ad]">
                            <Crest club={club} size={16} />
                            <span className="truncate">{club.name}</span>
                          </div>
                        </td>
                        <td className="num text-right text-[#a2b1ad]">{p.age}</td>
                        <td><CaBadge ca={p.ca} size={24} /></td>
                        <td className="num text-right text-[#a2b1ad]">{money(p.value)}</td>
                        <td className="num text-right" style={{ color: ask > budget ? "#fca5a5" : "#dbe6e3" }}>{money(ask)}</td>
                        <td className="num text-right text-[#7f918d]">{money(wageDemand(p))}</td>
                        <td>
                          <button
                            className="btn btn-ghost px-2 py-1 text-[11px]"
                            disabled={!career.windowOpen || ask > budget}
                            onClick={(e) => {
                              e.stopPropagation();
                              bid(p.id, ask, wageDemand(p), 3);
                            }}
                          >
                            Bid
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
                  Show more
                </button>
              </div>
            )}
          </Panel>
        </>
      ) : tab === "shortlist" ? (
        <Panel title="Shortlist">
          {(career.shortlist ?? []).length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#6b7683]">
              Your shortlist is empty. Open a player and press the star to track him.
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
                      <span className="block truncate text-[12.5px] text-[#e8edf2]">{p.name}</span>
                      <span className="block truncate text-[10.5px] text-[#7c8794]">
                        {p.pos} · {club?.name ?? "Free agent"} · {p.age} yrs
                      </span>
                    </span>
                    <span className="num text-[11px] text-[#93a0ad]">{money(askingPrice(p))}</span>
                    <CaBadge ca={p.ca} size={24} />
                    <Icon name="starFilled" size={13} className="text-[#f5b757]" />
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={`Bids for your players (${incoming.length})`}>
            <div className="divide-y divide-[#16201e]">
              {incoming.length === 0 && <div className="p-4 text-[12px] text-[#7f918d]">No bids right now.</div>}
              {incoming.map((o) => {
                const p = career.players[o.playerId];
                return (
                  <div key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <Crest club={career.clubs[o.fromClubId]} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-[#eaf2ef]">{p.name}</div>
                      <div className="text-[10px] text-[#7f918d]">
                        {career.clubs[o.fromClubId].name} · {money(o.fee)} · {money(o.wage)}/yr
                      </div>
                    </div>
                    <button className="btn btn-primary px-2 py-1 text-[11px]" onClick={() => answerOffer(o.id, true)}>Accept</button>
                    <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={() => answerOffer(o.id, false)}>Reject</button>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title={`Your offers (${counters.length})`}>
            <div className="divide-y divide-[#16201e]">
              {counters.length === 0 && <div className="p-4 text-[12px] text-[#7f918d]">No open negotiations.</div>}
              {counters.map((o) => {
                const p = career.players[o.playerId];
                return (
                  <div key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-[#eaf2ef]">{p.name}</div>
                      <div className="text-[10px] text-[#7f918d]">
                        Counter offer {money(o.counterFee ?? 0)} · you bid {money(o.fee)}
                      </div>
                    </div>
                    <span className="num text-[11px]" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                    <button className="btn btn-primary px-2 py-1 text-[11px]" onClick={() => acceptCounterOffer(o.id)}>
                      Accept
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
