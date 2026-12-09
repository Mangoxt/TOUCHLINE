import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Bar, Crest, FormDots, Panel, Pill, Ring, TextButton } from "./components";
import { Icon } from "./icons";
import { caColor, fmtDate, fmtShort, money, sortTable, squadOf } from "../game/core";
import { nextUserFixture } from "../game/season";

export default function Home() {
  const career = useGame((s) => s.career)!;
  const go = useGame((s) => s.go);
  const talk = useGame((s) => s.talk);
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
      return { f, res: gf > ga ? "W" : gf === ga ? "D" : "L" };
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
  const training = career.training ?? { focus: "balanced", intensity: 1 };
  const pressWaiting = (career.press?.pending ?? []).length;
  const form = results.slice(0, 5).map((r) => r.res as "W" | "D" | "L");
  const avgMorale = squad.length ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length) : 0;

  const totalMatches = career.fixtures.filter((f) => f.leagueId === career.leagueId && (f.home === career.clubId || f.away === career.clubId)).length;
  const played = myMatches.filter((f) => f.leagueId === career.leagueId).length;
  const progress = totalMatches ? Math.round((played / totalMatches) * 100) : 0;
  const daysAway = next ? Math.max(0, Math.round((new Date(next.date).getTime() - new Date(career.date).getTime()) / 86400000)) : 0;

  return (
    <div className="stagger space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="panel lift relative overflow-hidden !rounded-[26px]">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-70"
            style={{ background: `radial-gradient(700px 180px at 16% -10%, ${club.colors[0]}55, transparent 72%)` }}
          />
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#3ddc97]/10 blur-3xl" />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div className="label">{next ? "Sıradaki maç" : "Sezon bitti"}</div>
              <div className="flex items-center gap-2">
                {form.length > 0 && <FormDots form={form} size={16} />}
                <Pill tone="mint">{league.name}</Pill>
              </div>
            </div>

            {next ? (
              <>
                <div className="mt-5 rounded-[20px] border border-white/[0.07] bg-black/25 p-4 shadow-[0_1px_0_rgba(255,255,255,0.05)_inset] sm:p-5">
                  <div className="flex items-center gap-3 sm:gap-5">
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
                      <Crest club={career.clubs[next.home]} size={58} glow={next.home === career.clubId} />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold tracking-tight text-white sm:text-[15px]">
                          {career.clubs[next.home].name}
                        </div>
                        <div className="text-[10px] uppercase tracking-[0.12em] text-[#7b8794]">
                          {next.home === career.clubId ? "Ev sahibi · sen" : "Ev sahibi"}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-center">
                      <div className="display text-[13px] font-bold text-[#4a5460]">VS</div>
                      <div className="num mt-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-[#dde5ed]">
                        {next.round}. hafta
                      </div>
                      <div className="num mt-1 text-[10px] text-[#6ee7b7]">{fmtShort(next.date)}</div>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
                      <Crest club={career.clubs[next.away]} size={58} glow={next.away === career.clubId} />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold tracking-tight text-white sm:text-[15px]">
                          {career.clubs[next.away].name}
                        </div>
                        <div className="text-[10px] uppercase tracking-[0.12em] text-[#7b8794]">
                          {next.away === career.clubId ? "Deplasman · sen" : "Deplasman"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Mini label="Rakip gücü" value={`${career.clubs[next.home === career.clubId ? next.away : next.home].reputation}`} />
                  <Mini label="Puanın" value={row ? `${row.pts}` : "—"} />
                  <Mini label="Kalan gün" value={`${daysAway}`} />
                  <Mini label="Moral" value={`${avgMorale}`} color={avgMorale >= 70 ? "#6ee7b7" : avgMorale >= 50 ? "#fcd34d" : "#fca5b5"} />
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <button
                    className="group relative flex-1 overflow-hidden rounded-[13px] bg-gradient-to-b from-[#4be7a6] to-[#27c386] px-4 py-2.5 text-[12.5px] font-semibold text-[#04140d] shadow-[0_1px_0_rgba(255,255,255,0.4)_inset,0_12px_30px_-14px_rgba(52,211,153,0.9)] transition-transform duration-200 hover:-translate-y-[1px] active:scale-[0.985]"
                    onClick={() => setTalking(true)}
                  >
                    <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 sheen" />
                    <span className="relative flex items-center justify-center gap-2 whitespace-nowrap">
                      <Icon name="play" size={12} /> {daysAway === 0 ? "Maça çık" : "Maça git"}
                    </span>
                  </button>
                  <button className="btn btn-ghost" onClick={() => go("tactics")} title="Taktik">
                    <Icon name="tactics" size={13} /> <span className="hidden sm:inline">Taktik</span>
                  </button>
                  <button className="btn btn-ghost" onClick={() => go("training")} title="Antrenman">
                    <Icon name="chart" size={13} /> <span className="hidden sm:inline">Antrenman</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-6 space-y-3">
                <p className="text-[13px] text-[#93a0ad]">Bu sezon başka maç yok.</p>
                <button className="btn btn-primary" onClick={() => setTalking(true)}>Sezonu bitir</button>
              </div>
            )}
          </div>
        </section>

        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Panel title="Yönetim" action={<Pill tone={career.boardConfidence > 55 ? "good" : "warn"}>{career.boardConfidence > 55 ? "Memnun" : "İzliyor"}</Pill>}>
            <div className="p-4">
              <div className="flex items-center gap-4">
                <Ring value={career.boardConfidence} size={62} label="Güven" />
                <div className="min-w-0">
                  <div className="text-[9px] uppercase tracking-[0.12em] text-[#6b7683]">Hedef</div>
                  <div className="mt-0.5 text-[13px] font-medium leading-5 text-[#e8edf2]">{career.boardTarget}</div>
                  <div className="mt-1 text-[11px] text-[#7c8794]">
                    {pos > 0 ? `Şu an ${pos}. sıradasın · ${row?.pts ?? 0} puan` : "Sezon başlamadı"}
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Mini label="Taraftar" value={`${career.fans ?? 55}`} />
                <Mini label="Basın" value={pressWaiting ? `${pressWaiting} soru` : "Hazır"} color={pressWaiting ? "#fcd34d" : undefined} />
              </div>
              <button onClick={() => go("morale")} className="chip mt-2 w-full justify-between">
                <span>Soyunma odası · moral {avgMorale}</span>
                <Icon name="chevron" size={12} />
              </button>
            </div>
          </Panel>

          <Panel title="Kadro durumu" action={<TextButton onClick={() => go("squad")} icon="arrowRight">Aç</TextButton>}>
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-3 gap-2">
                <Mini label="Kadro" value={`${squad.length}`} />
                <Mini label="Güç" value={`${avgCa}`} color={caColor(avgCa)} />
                <Mini label="Ücret" value={`${(wageBill / 1_000_000).toFixed(0)}M`} />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[10.5px] text-[#7c8794]">
                  <span>Sezon ilerlemesi</span>
                  <span className="num">{played}/{totalMatches}</span>
                </div>
                <Bar value={progress} />
              </div>
              {injuries.length > 0 ? (
                <div className="space-y-1">
                  {injuries.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-[11.5px]">
                      <span className="truncate text-[#dbe3ea]">{p.name}</span>
                      <span className="rounded bg-[#3a1a20] px-1.5 text-[9.5px] font-semibold text-[#fca5b5]">SAKAT {p.injury} hf</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-[#6b7683]">Sakat yok. Kadro hazır.</div>
              )}
              <button onClick={() => go("training")} className="chip w-full justify-between">
                <span>Antrenman: {training.focus === "balanced" ? "dengeli" : training.focus === "attack" ? "hücum" : training.focus === "defence" ? "defans" : training.focus === "fitness" ? "fizik" : "teknik"} · {["hafif", "normal", "yoğun"][training.intensity]}</span>
                <Icon name="chevron" size={12} />
              </button>
            </div>
          </Panel>
        </div>
      </div>

      {pressWaiting > 0 && (
        <button
          onClick={() => go("morale")}
          className="panel lift flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-[#3ddc97]/15 text-[#6ee7b7]">
            <Icon name="inbox" size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-semibold text-white">Basın toplantısı hazır</span>
            <span className="block text-[10.5px] text-[#8b96a3]">
              {pressWaiting} soru bekliyor. Cevapların moral, taraftar ve yönetim güvenini etkiler.
            </span>
          </span>
          <span className="btn btn-ghost !px-3 !py-1.5 text-[11px]">Cevapla</span>
        </button>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr]">
        <Panel title="Lig tablosu" action={<TextButton onClick={() => go("table")} icon="arrowRight">Tümü</TextButton>}>
          <div className="pt-1">
            {table.slice(0, 6).map((r, i) => {
              const isMe = r.clubId === career.clubId;
              return (
                <div key={r.clubId} className={`flex items-center gap-2 px-3 py-[7px] text-[12px] ${isMe ? "bg-[#12332a]/60" : ""}`}>
                  <span className="num w-4 text-[10.5px] text-[#6b7683]">{i + 1}</span>
                  <Crest club={career.clubs[r.clubId]} size={18} />
                  <span className={`min-w-0 flex-1 truncate ${isMe ? "font-semibold text-[#6ee7b7]" : "text-[#dbe3ea]"}`}>{career.clubs[r.clubId].name}</span>
                  <span className="num w-6 text-right text-[11px] text-[#93a0ad]">{r.pl}</span>
                  <span className="num w-7 text-right text-[11.5px] font-semibold text-white">{r.pts}</span>
                </div>
              );
            })}
            {pos > 6 && (
              <div className="mt-1 flex items-center gap-2 border-t border-white/[0.06] bg-[#12332a]/60 px-3 py-2 text-[12px]">
                <span className="num w-4 text-[10.5px] text-[#6b7683]">{pos}</span>
                <Crest club={club} size={18} />
                <span className="flex-1 truncate font-semibold text-[#6ee7b7]">{club.name}</span>
                <span className="num text-[11.5px] font-semibold text-white">{row?.pts ?? 0}</span>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="En iyiler" action={<Pill>Ort. reyting</Pill>}>
          {leaders.length === 0 ? (
            <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Reyting için maç oyna.</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {leaders.map((p) => (
                <button key={p.id} onClick={() => viewPlayer(p.id)} className="row-hover flex w-full items-center gap-2.5 px-3 py-2 text-left">
                  <span className="num w-7 rounded bg-white/[0.05] py-0.5 text-center text-[10.5px] font-bold text-[#3ddc97]">
                    {(p.stats.ratingSum / p.stats.apps / 100).toFixed(1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] text-[#e8edf2]">{p.name}</div>
                    <div className="text-[10px] text-[#7c8794]">{p.pos} · {p.stats.goals}G {p.stats.assists}A</div>
                  </div>
                  <span className="num text-[11px] font-semibold" style={{ color: caColor(p.ca) }}>{p.ca}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Son maçlar" action={<TextButton onClick={() => go("fixtures")} icon="arrowRight">Tümü</TextButton>}>
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Henüz maç oynanmadı.</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {results.map(({ f, res }) => (
                <div key={f.id} className="flex items-center gap-2 px-3 py-2 text-[11.5px]">
                  <span
                    className="num grid h-5 w-5 place-items-center rounded text-[10px] font-bold"
                    style={{
                      background: res === "W" ? "rgba(61,220,151,0.15)" : res === "D" ? "rgba(245,183,87,0.15)" : "rgba(242,112,138,0.15)",
                      color: res === "W" ? "#6ee7b7" : res === "D" ? "#fcd34d" : "#fca5b5",
                    }}
                  >
                    {res === "W" ? "G" : res === "D" ? "B" : "M"}
                  </span>
                  <span className="truncate text-[#dbe3ea]">
                    {career.clubs[f.home].name} <span className="num font-semibold text-white">{f.hg}-{f.ag}</span> {career.clubs[f.away].name}
                  </span>
                  <span className="num ml-auto text-[10px] text-[#6b7683]">{fmtShort(f.date)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-white/[0.06] px-3 py-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#7c8794]">Transfer bütçesi</span>
              <span className="num font-semibold text-[#6ee7b7]">{money(fin.transferBudget)}</span>
            </div>
          </div>
        </Panel>

        <Panel className="md:col-span-2" title="Gelen Kutusu" action={<TextButton onClick={() => go("inbox")} icon="arrowRight">Gelen kutusu</TextButton>}>
          {unread.length === 0 ? (
            <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Okunmamış mesaj yok.</div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {unread.map((m) => (
                <button key={m.id} onClick={() => go("inbox")} className="row-hover block w-full px-3 py-2.5 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-white">{m.subject}</span>
                    <span className="num text-[10px] text-[#6b7683]">{fmtShort(m.date)}</span>
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-5 text-[#8b96a3]">{m.body}</div>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Kulüp bilgileri">
          <div className="grid grid-cols-2 gap-2.5 p-4">
            <Mini label="Stadyum" value={club.stadium || club.name} />
            <Mini label="İtibar" value={`${club.reputation}`} />
            <Mini label="Yönetim hedefi" value={career.boardTarget} />
            <Mini label="Ücret bütçesi" value={money(fin.wageBudget)} />
            <Mini label="Kadro değeri" value={money(squad.reduce((s, p) => s + p.value, 0))} />
            <Mini label="Tarih" value={fmtDate(career.date)} />
          </div>
        </Panel>
      </div>

      {talking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setTalking(false)}>
          <div className="fade-up panel w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="label">Maç öncesi</div>
            <h3 className="display mt-1 text-[18px] font-semibold text-white">Takım konuşması</h3>
            <p className="mt-1 text-[12px] text-[#8b96a3]">Oyuncuların moralini etkiler. Doğru ton maçı değiştirir.</p>
            <div className="mt-4 space-y-2">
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
                  className="w-full rounded-[12px] border border-white/[0.07] bg-white/[0.02] p-3 text-left transition hover:border-[#3ddc97]/50 hover:bg-[#102b23]"
                >
                  <div className="text-[12.5px] font-semibold text-[#e8edf2]">{o.t}</div>
                  <div className="text-[10.5px] text-[#7c8794]">{o.d}</div>
                </button>
              ))}
            </div>
            <button className="btn btn-quiet mt-2 w-full" onClick={() => setTalking(false)}>Vazgeç</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="tile px-2.5 py-2">
      <div className="truncate text-[9px] font-semibold uppercase tracking-[0.1em] text-[#6b7686]">{label}</div>
      <div className="num mt-0.5 truncate text-[13px] font-semibold" style={{ color: color ?? "#f2f5f8" }}>
        {value}
      </div>
    </div>
  );
}
