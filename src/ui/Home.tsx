import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Bar, CountUp, Crest, FormDots, Ring } from "./components";
import { Icon } from "./icons";
import { caColor, fmtDate, fmtShort, money, sortTable, squadOf } from "../game/core";
import { nextUserFixture } from "../game/season";

export default function Home() {
  const career = useGame((s) => s.career)!;
  const go = useGame((s) => s.go);
  const talk = useGame((s) => s.talk);
  const continueGame = useGame((s) => s.continueGame);
  const multiplayer = useGame((s) => s.multiplayer);
  const viewPlayer = useGame((s) => s.viewPlayer);
  const [talking, setTalking] = useState(false);

  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const squad = useMemo(() => squadOf(career, career.clubId), [career]);
  const table = useMemo(() => sortTable(Object.values(career.tables[career.leagueId] ?? {})), [career]);
  const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;
  const row = table[pos - 1];
  const next = nextUserFixture(career);

  const myMatches = career.fixtures.filter((f) => f.played && (f.home === career.clubId || f.away === career.clubId));
  const results = myMatches
    .slice(-5)
    .map((f) => {
      const gf = f.home === career.clubId ? f.hg : f.ag;
      const ga = f.home === career.clubId ? f.ag : f.hg;
      return { f, res: gf > ga ? "W" : gf === ga ? "D" : ("L" as "W" | "D" | "L") };
    })
    .reverse();

  const leaders = [...squad]
    .filter((p) => p.stats.apps > 0)
    .sort((a, b) => b.stats.ratingSum / b.stats.apps - a.stats.ratingSum / a.stats.apps)
    .slice(0, 4);

  const injuries = squad.filter((p) => p.injury > 0).slice(0, 3);
  const unread = career.inbox.filter((m) => !m.read).slice(0, 3);
  const fin = career.finances[career.clubId];
  const avgCa = squad.length ? Math.round(squad.reduce((s, p) => s + p.ca, 0) / squad.length) : 0;
  const wageBill = squad.reduce((s, p) => s + p.wage, 0);
  const training = career.training ?? { focus: "balanced", intensity: 1 as const };
  const pressWaiting = (career.press?.pending ?? []).length;
  const form = results.slice(0, 5).map((r) => r.res as "W" | "D" | "L");
  const avgMorale = squad.length ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length) : 0;

  const totalMatches = career.fixtures.filter(
    (f) => f.leagueId === career.leagueId && (f.home === career.clubId || f.away === career.clubId),
  ).length;
  const played = myMatches.filter((f) => f.leagueId === career.leagueId).length;
  const progress = totalMatches ? Math.round((played / totalMatches) * 100) : 0;
  const daysAway = next
    ? Math.max(0, Math.round((new Date(next.date).getTime() - new Date(career.date).getTime()) / 86400000))
    : 0;

  return (
    <div className="stagger space-y-4">
      {/* ── headline: next match ── */}
      <section className="panel relative overflow-hidden">
        <div className="relative grid gap-0 lg:grid-cols-[1.55fr_1fr]">
          <div className="border-b border-white/[0.08] p-5 sm:p-6 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between">
              <span className="eyebrow">
                {next
                  ? daysAway === 0
                    ? "Maç günü"
                    : daysAway >= 7 && career.windowOpen
                      ? "Sezon öncesi · pencere açık"
                      : "Sıradaki maç"
                  : "Sezon bitti"}
              </span>
              <div className="flex items-center gap-2">
                {form.length > 0 && <FormDots form={form} size={15} />}
                <span className="text-[9px] uppercase tracking-[0.16em] text-white/35">{league.name}</span>
              </div>
            </div>

            {next ? (
              <>
                <div className="mt-5 flex items-center gap-4 sm:gap-7">
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                    <Crest club={career.clubs[next.home]} size={44} glow={next.home === career.clubId} />
                    <div className="min-w-0">
                      <div className="display truncate text-[17px] leading-tight text-white sm:text-[19px]">
                        {career.clubs[next.home].name}
                      </div>
                      <div className="text-[9px] uppercase tracking-[0.16em] text-white/35">
                        {next.home === career.clubId ? "Ev sahibi · sen" : "Ev sahibi"}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-center">
                    <div className="display num text-[13px] text-white/30">v</div>
                    <div className="num mt-1 border border-white/15 px-2 py-0.5 text-[9.5px] font-semibold text-white/80">
                      {next.round}. hafta
                    </div>
                    <div className="num mt-1 text-[10px] text-white/45">{fmtShort(next.date)}</div>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col items-end gap-2 text-right">
                    <Crest club={career.clubs[next.away]} size={44} glow={next.away === career.clubId} />
                    <div className="min-w-0">
                      <div className="display truncate text-[17px] leading-tight text-white sm:text-[19px]">
                        {career.clubs[next.away].name}
                      </div>
                      <div className="text-[9px] uppercase tracking-[0.16em] text-white/35">
                        {next.away === career.clubId ? "Deplasman · sen" : "Deplasman"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-px border border-white/10 bg-white/10 sm:grid-cols-4">
                  <Cell label="Rakip gücü" value={career.clubs[next.home === career.clubId ? next.away : next.home].reputation} />
                  <Cell label="Puan" value={row ? row.pts : "—"} />
                  <Cell label="Kalan gün" value={daysAway} />
                  <Cell label="Moral" value={avgMorale} />
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {multiplayer ? (
                    <span className="rounded border border-[#e0c15a]/40 px-2.5 py-1 text-[10.5px] text-[#e0c15a]">
                      Maçı hafta kartından oyna
                    </span>
                  ) : (
                    <button
                      className={`btn btn-primary ${daysAway === 0 ? "cta-pulse" : ""}`}
                      onClick={() => setTalking(true)}
                    >
                      <Icon name="play" size={11} /> {daysAway === 0 ? "Maça çık" : "Maça git"}
                    </button>
                  )}
                  <button className="btn btn-ghost" onClick={() => go("tactics")}>
                    <Icon name="tactics" size={12} /> Taktik
                  </button>
                  <button className="btn btn-ghost" onClick={() => go("training")}>
                    <Icon name="chart" size={12} /> Antrenman
                  </button>
                  <span className="num ml-auto hidden text-[10px] text-white/35 sm:block">
                    {played}/{totalMatches} maç · %{progress}
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-6 space-y-3">
                <p className="text-[12.5px] text-white/60">Bu sezon başka maç yok.</p>
                {multiplayer ? (
                  <span className="rounded border border-[#e0c15a]/40 px-2.5 py-1 text-[10.5px] text-[#e0c15a]">
                    Maçı hafta kartından oyna
                  </span>
                ) : (
                  <button className="btn btn-primary" onClick={() => continueGame()}>
                    Sezonu bitir
                  </button>
                )}
              </div>
            )}
          </div>

          {/* board + squad summary */}
          <div className="divide-y divide-white/[0.08]">
            <div className="p-5">
              <div className="flex items-center justify-between">
                <span className="eyebrow">Yönetim</span>
                <span className="text-[9.5px] uppercase tracking-[0.14em] text-white/50">
                  {career.boardConfidence > 55 ? "Memnun" : "İzliyor"}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-4">
                <Ring value={career.boardConfidence} size={54} />
                <div className="min-w-0">
                  <div className="text-[8.5px] uppercase tracking-[0.16em] text-white/35">Hedef</div>
                  <div className="mt-0.5 text-[12px] leading-5 text-white/90">{career.boardTarget}</div>
                  <div className="num mt-0.5 text-[10.5px] text-white/45">
                    {pos > 0 ? `${pos}. sıra · ${row?.pts ?? 0} puan` : "Sezon başlamadı"}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-px bg-white/10">
              <Mini label="Kadro" value={`${squad.length}`} />
              <Mini label="Güç" value={`${avgCa}`} color={caColor(avgCa)} />
              <Mini label="Ücret" value={`${(wageBill / 1_000_000).toFixed(0)}M`} />
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between">
                <span className="eyebrow">Soyunma odası</span>
                <span className="num text-[10px] text-white/45">{avgMorale}</span>
              </div>
              <div className="mt-2">
                <Bar value={avgMorale} color="#f4f4f4" />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button onClick={() => go("morale")} className="chip">
                  Moral & basın {pressWaiting > 0 ? `· ${pressWaiting} soru` : ""}
                </button>
                <button onClick={() => go("training")} className="chip">
                  {training.focus === "balanced"
                    ? "Dengeli"
                    : training.focus === "attack"
                      ? "Hücum"
                      : training.focus === "defence"
                        ? "Defans"
                        : training.focus === "fitness"
                          ? "Fizik"
                          : "Teknik"}{" "}
                  · {["hafif", "normal", "yoğun"][training.intensity]}
                </button>
              </div>
              {injuries.length > 0 && (
                <div className="mt-3 space-y-1">
                  {injuries.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-white/70">{p.name}</span>
                      <span className="num text-[9.5px] uppercase tracking-[0.1em] text-white/40">Sakat {p.injury}h</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── three columns ── */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.15fr_1fr_1fr]">
        <section className="panel">
          <Head title="Lig tablosu" action="Tümü" onClick={() => go("table")} />
          <div>
            {table.slice(0, 7).map((r, i) => (
              <div
                key={r.clubId}
                className={`flex items-center gap-2.5 border-b border-white/[0.05] px-3 py-[7px] text-[11.5px] last:border-0 ${
                  r.clubId === career.clubId ? "bg-white/[0.06]" : ""
                }`}
              >
                <span className="num w-4 text-[10px] text-white/35">{i + 1}</span>
                <Crest club={career.clubs[r.clubId]} size={16} />
                <span className={`min-w-0 flex-1 truncate ${r.clubId === career.clubId ? "font-semibold text-white" : "text-white/75"}`}>
                  {career.clubs[r.clubId].name}
                </span>
                <span className="num w-5 text-right text-[10.5px] text-white/40">{r.pl}</span>
                <span className="num w-6 text-right font-semibold text-white">{r.pts}</span>
              </div>
            ))}
            {pos > 7 && (
              <div className="flex items-center gap-2.5 bg-white/[0.06] px-3 py-[7px] text-[11.5px]">
                <span className="num w-4 text-[10px] text-white/35">{pos}</span>
                <Crest club={club} size={16} />
                <span className="min-w-0 flex-1 truncate font-semibold text-white">{club.name}</span>
                <span className="num w-5 text-right text-[10.5px] text-white/40">{row?.pl ?? 0}</span>
                <span className="num w-6 text-right font-semibold text-white">{row?.pts ?? 0}</span>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <Head title="En iyiler" action="Reyting" />
          {leaders.length === 0 ? (
            <div className="px-4 py-8 text-center text-[11px] text-white/40">Reyting için maç oyna.</div>
          ) : (
            leaders.map((p) => (
              <button
                key={p.id}
                onClick={() => viewPlayer(p.id)}
                className="row-hover flex w-full items-center gap-2.5 border-b border-white/[0.05] px-3 py-2 text-left last:border-0"
              >
                <span className="num w-8 text-[11px] font-semibold text-white">
                  {(p.stats.ratingSum / p.stats.apps / 100).toFixed(1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] text-white/90">{p.name}</div>
                  <div className="num text-[9.5px] uppercase tracking-[0.1em] text-white/35">
                    {p.pos} · {p.stats.goals}G {p.stats.assists}A
                  </div>
                </div>
                <span className="num text-[10.5px] font-semibold" style={{ color: caColor(p.ca) }}>
                  {p.ca}
                </span>
              </button>
            ))
          )}
        </section>

        <section className="panel">
          <Head title="Son maçlar" action="Fikstür" onClick={() => go("fixtures")} />
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-[11px] text-white/40">Henüz maç oynanmadı.</div>
          ) : (
            results.map(({ f, res }) => (
              <div key={f.id} className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-2 text-[11px] last:border-0">
                <span
                  className={`num grid h-4 w-4 place-items-center text-[8.5px] font-bold ${{
                    W: "bg-white text-black",
                    D: "border border-white/30 text-white/70",
                    L: "border border-white/10 text-white/30",
                  }[res]}`}
                >
                  {res === "W" ? "G" : res === "D" ? "B" : "M"}
                </span>
                <span className="num shrink-0 text-white/40">{fmtShort(f.date)}</span>
                <span className="min-w-0 flex-1 truncate text-right text-white/70">
                  {career.clubs[f.home].name.split(" ")[0]}{" "}
                  <span className="num font-semibold text-white">
                    {f.hg}-{f.ag}
                  </span>{" "}
                  {career.clubs[f.away].name.split(" ")[0]}
                </span>
              </div>
            ))
          )}
        </section>

        <section className="panel md:col-span-2 xl:col-span-2">
          <Head title="Mesajlar" action="Gelen kutusu" onClick={() => go("inbox")} />
          {unread.length === 0 ? (
            <div className="px-4 py-8 text-center text-[11px] text-white/40">Okunmamış mesaj yok.</div>
          ) : (
            unread.map((m) => (
              <button key={m.id} onClick={() => go("inbox")} className="row-hover block w-full border-b border-white/[0.05] px-4 py-2.5 text-left last:border-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-[11.5px] font-medium text-white">{m.subject}</span>
                  <span className="num shrink-0 text-[9.5px] text-white/35">{fmtShort(m.date)}</span>
                </div>
                <div className="mt-0.5 line-clamp-1 text-[11px] text-white/50">{m.body}</div>
              </button>
            ))
          )}
        </section>

        <section className="panel">
          <Head title="Kulüp" action={club.stadium || club.name} />
          <div className="grid grid-cols-2 gap-px bg-white/10">
            <Mini label="İtibar" value={`${club.reputation}`} />
            <Mini label="Ücret bütçesi" value={money(fin?.wageBudget ?? 0)} />
            <Mini label="Kadro değeri" value={money(squad.reduce((s, p) => s + p.value, 0))} />
            <Mini label="Tarih" value={fmtDate(career.date)} />
          </div>
        </section>
      </div>

      {talking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4" onClick={() => setTalking(false)}>
          <div className="fade-up panel w-full max-w-md border-white/20 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow">Maç öncesi</div>
            <h3 className="display mt-1 text-[22px] leading-tight text-white">Takım konuşması</h3>
            <p className="mt-1.5 text-[11.5px] leading-5 text-white/50">
              Oyuncuların moralini etkiler. Doğru ton maçı değiştirir.
            </p>
            <div className="mt-4 border-t border-white/10">
              {[
                { k: "motivate" as const, t: "Moral ver", d: "Motivasyon +7, herkes için güvenli." },
                { k: "calm" as const, t: "Sakin olun", d: "Küçük etki, risk yok." },
                { k: "demand" as const, t: "Kazanmak zorundasınız", d: "Baskı kurar, bazı oyuncular olumsuz etkilenir." },
              ].map((o) => (
                <button
                  key={o.k}
                  onClick={() => {
                    setTalking(false);
                    talk(o.k);
                  }}
                  className="group flex w-full items-center gap-3 border-b border-white/[0.07] py-3 text-left last:border-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-medium text-white/90 group-hover:text-white">{o.t}</span>
                    <span className="block text-[10.5px] text-white/40">{o.d}</span>
                  </span>
                  <Icon name="arrowRight" size={12} className="shrink-0 text-white/25 group-hover:text-white" />
                </button>
              ))}
            </div>
            <button className="btn btn-quiet mt-2 w-full" onClick={() => setTalking(false)}>
              Vazgeç
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Head({ title, action, onClick }: { title: string; action?: string; onClick?: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-white/[0.08] px-3 py-2.5">
      <span className="eyebrow">{title}</span>
      {action &&
        (onClick ? (
          <button onClick={onClick} className="group flex items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] text-white/40 transition hover:text-white">
            {action}
            <Icon name="arrowRight" size={10} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        ) : (
          <span className="num text-[9.5px] uppercase tracking-[0.14em] text-white/35">{action}</span>
        ))}
    </div>
  );
}

function Cell({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="bg-[#0b0b0b] px-3 py-2.5">
      <div className="text-[8.5px] uppercase tracking-[0.16em] text-white/35">{label}</div>
      <div className="display mt-0.5 text-[17px] leading-none text-white">
        {typeof value === "number" ? <CountUp value={value} /> : value}
      </div>
    </div>
  );
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-[#0b0b0b] px-3 py-2.5">
      <div className="truncate text-[8.5px] uppercase tracking-[0.14em] text-white/35">{label}</div>
      <div className="num mt-0.5 truncate text-[12px] font-semibold" style={{ color: color ?? "#f4f4f4" }}>
        {value}
      </div>
    </div>
  );
}
