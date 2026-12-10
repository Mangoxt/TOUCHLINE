import { useMemo, useState } from "react";
import { useGame } from "../game/store";
import { Bar, Crest, Panel, Pill, Ring } from "./components";
import { Icon } from "./icons";
import { caColor, moraleLabel, squadOf } from "../game/core";
import { TALK_OPTIONS, type TalkKind } from "../game/morale";
import { teamTalkReply } from "../game/talkLines";

export default function Morale() {
  const career = useGame((s) => s.career)!;
  const talkTo = useGame((s) => s.talkTo);
  const pressAnswer = useGame((s) => s.pressAnswer);
  const teamMoraleTalk = useGame((s) => s.teamMoraleTalk);
  const viewPlayer = useGame((s) => s.viewPlayer);

  const [selected, setSelected] = useState<string | null>(null);
  const [talk, setTalk] = useState<{
    name: string;
    said: string;
    quote: string;
    delta: number;
    kind: TalkKind;
    tone: "good" | "neutral" | "bad";
  } | null>(null);
  const [tab, setTab] = useState<"squad" | "press">("squad");

  const squad = useMemo(() => squadOf(career, career.clubId), [career]);
  const avg = squad.length ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length) : 0;
  const sorted = [...squad].sort((a, b) => a.morale - b.morale);
  const unhappy = sorted.filter((p) => p.morale < 55).length;
  const happy = [...squad].sort((a, b) => b.morale - a.morale).slice(0, 3);
  const fans = career.fans ?? 55;
  const press = career.press ?? { pending: [], history: [] };
  const talks = career.talks ?? [];
  const player = selected ? career.players[selected] : null;

  const handleTalk = (kind: TalkKind) => {
    if (!selected) return;
    const p = career.players[selected];
    const res = talkTo(selected, kind);
    if (!res) return;
    setTalk({ name: p?.name ?? "Oyuncu", said: res.said, quote: res.quote, delta: res.delta, kind, tone: res.reaction });
    setSelected(null);
  };

  const handleTeamTalk = (kind: "motivate" | "calm" | "demand") => {
    teamMoraleTalk(kind);
    const reply = teamTalkReply(career, kind);
    if (!reply) return;
    setTalk({
      name: reply.name,
      said:
        kind === "motivate"
          ? "Bugün sizinle gurur duymak istiyorum. Her topa basın, hep birlikte."
          : kind === "calm"
            ? "Sakin olun. Panik yok, oyunu biz kuruyoruz."
            : "Bu takım daha fazlasını verebilir. Bugün hesap vereceğiz.",
      quote: reply.quote,
      delta: 0,
      kind: kind === "demand" ? "demand" : kind === "calm" ? "encourage" : "praise",
      tone: "good",
    });
  };

  return (
    <div className="stagger space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <section className="panel relative overflow-hidden !rounded-[24px] p-5">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[#3ddc97]/10 blur-3xl" />
          <div className="relative flex items-center gap-5">
            <Ring value={avg} size={78} label="MORAL" />
            <div className="min-w-0 flex-1">
              <div className="label">Soyunma odası</div>
              <h2 className="display mt-0.5 text-[20px] font-semibold text-white">
                {avg >= 75 ? "Havalar iyi" : avg >= 55 ? "Dengeli" : "Moral düşük"}
              </h2>
              <p className="mt-1 text-[11.5px] leading-5 text-[#8b96a3]">
                {unhappy > 0
                  ? `${unhappy} oyuncu mutsuz. Tek tek konuşup morali yükseltebilirsin.`
                  : "Kadroda mutsuz oyuncu yok. Konuşmalarla formu yukarı çekebilirsin."}
              </p>
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap gap-2">
            <button className="btn btn-ghost !py-1.5 text-[11.5px]" onClick={() => handleTeamTalk("motivate")}>
              <Icon name="heart" size={12} /> Moral ver
            </button>
            <button className="btn btn-ghost !py-1.5 text-[11.5px]" onClick={() => handleTeamTalk("calm")}>
              <Icon name="check" size={12} /> Sakin
            </button>
            <button className="btn btn-ghost !py-1.5 text-[11.5px]" onClick={() => handleTeamTalk("demand")}>
              <Icon name="ball" size={12} /> Baskı kur
            </button>
          </div>

          <div className="relative mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label="Taraftar" value={`${fans}`} color={fans >= 60 ? "#6ee7b7" : fans >= 40 ? "#fcd34d" : "#fca5b5"} />
            <Mini label="Yönetim" value={`${career.boardConfidence}`} color={career.boardConfidence >= 55 ? "#6ee7b7" : "#fcd34d"} />
            <Mini label="Mutsuz" value={`${unhappy}`} color={unhappy > 0 ? "#fca5b5" : "#6ee7b7"} />
            <Mini label="Basın" value={press.pending.length ? `${press.pending.length} soru` : "—"} color={press.pending.length ? "#fcd34d" : "#93a0ad"} />
          </div>
        </section>

        <Panel title="En mutlu oyuncular" action={<Pill tone="mint">{happy.length}</Pill>}>
          <div className="divide-y divide-white/[0.04]">
            {happy.map((p) => (
              <button key={p.id} onClick={() => viewPlayer(p.id)} className="row-hover flex w-full items-center gap-2.5 px-4 py-2.5 text-left">
                <Crest club={career.clubs[career.clubId]} size={20} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] text-[#e8edf2]">{p.name}</span>
                  <span className="block text-[10px] text-[#6b7683]">
                    {moraleLabel(p.morale).label} · form {Math.round(p.form)}
                  </span>
                </span>
                <span className="num text-[11.5px] font-semibold text-[#6ee7b7]">{Math.round(p.morale)}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="flex items-center gap-2">
        <div className="seg">
          <button data-active={tab === "squad"} onClick={() => setTab("squad")} className="seg-item">
            Kadro morali
          </button>
          <button data-active={tab === "press"} onClick={() => setTab("press")} className="seg-item">
            Basın toplantısı{press.pending.length ? ` (${press.pending.length})` : ""}
          </button>
        </div>
        {talk && (
          <div
            className={`pop-in ml-auto max-w-[520px] rounded-[12px] border px-3 py-1.5 text-[11px] leading-4 ${
              talk.tone === "bad" ? "border-[#5b2733] bg-[#2a1418] text-[#fca5b5]" : "border-[#1c5442] bg-[#102b23] text-[#a7f3d0]"
            }`}
          >
            <span className="font-semibold">{talk.name}:</span> "{talk.quote}"
          </div>
        )}
      </div>

      {tab === "squad" ? (
        <Panel title="Oyuncu konuşmaları" action={<span className="text-[10px] text-[#6b7683]">Moral sırası: en düşük önce</span>}>
          <div className="max-h-[calc(100vh-430px)] overflow-auto">
            <table className="grid-table">
              <thead>
                <tr>
                  <th className="w-12">Poz</th>
                  <th>Oyuncu</th>
                  <th className="w-12">Güç</th>
                  <th className="w-[150px]">Moral</th>
                  <th className="w-14 text-right">Form</th>
                  <th className="w-20"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((p) => {
                  const mor = moraleLabel(p.morale);
                  return (
                    <tr key={p.id} className="row-hover">
                      <td className="num text-[11px] font-semibold text-[#8a9a96]">{p.pos}</td>
                      <td>
                        <button onClick={() => viewPlayer(p.id)} className="text-left">
                          <span className="block whitespace-nowrap text-[12.5px] font-medium text-[#e8edf2] hover:text-[#8ff3c6]">{p.name}</span>
                          <span className="block text-[10px] text-[#6b7683]">
                            {p.age} yaş{p.injury > 0 ? ` · sakat ${p.injury}h` : ""}
                          </span>
                        </button>
                      </td>
                      <td className="num text-[11.5px]" style={{ color: caColor(p.ca) }}>{p.ca}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="w-16">
                            <Bar value={p.morale} height={5} color={mor.color} />
                          </span>
                          <span className="w-8 text-[10.5px]" style={{ color: mor.color }}>{mor.label}</span>
                          <span className="num text-[10.5px] text-[#7c8794]">{Math.round(p.morale)}</span>
                        </div>
                      </td>
                      <td className="num text-right text-[11px] text-[#93a0ad]">{Math.round(p.form)}</td>
                      <td className="text-right">
                        <button className="btn btn-ghost !px-2.5 !py-1 text-[11px]" onClick={() => setSelected(p.id)}>
                          Konuş
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel
            title="Basın toplantısı"
            action={<Pill tone={press.pending.length ? "warn" : "neutral"}>{press.pending.length ? "Sorular hazır" : "Sorular bitti"}</Pill>}
          >
            <div className="space-y-3 p-4">
              {press.pending.length === 0 ? (
                <div className="rounded-[12px] border border-white/[0.06] bg-white/[0.02] p-4 text-[12px] leading-5 text-[#8b96a3]">
                  Şu an bekleyen soru yok. Maç oynandıktan sonra yeni basın toplantısı gelir. Cevapların moral,
                  taraftar ve yönetim güvenini etkiler.
                </div>
              ) : (
                press.pending.map((q, qi) => (
                  <div key={q.id} className="rounded-[14px] border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#12332a] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#6ee7b7]">
                        {q.topic}
                      </span>
                      <span className="text-[10px] text-[#5c6672]">Muhabir</span>
                    </div>
                    <p className="mt-2 text-[13px] font-medium leading-5 text-[#e8edf2]">{q.question}</p>
                    <div className="mt-2.5 space-y-1.5">
                      {q.answers.map((a, ai) => (
                        <button
                          key={a.label}
                          onClick={() => pressAnswer(qi, ai)}
                          className="group flex w-full items-start gap-2.5 rounded-[11px] border border-white/[0.06] bg-black/20 p-2.5 text-left transition hover:border-[#3ddc97]/40 hover:bg-[#10241d]"
                        >
                          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#93a0ad] group-hover:bg-[#3ddc97]/20 group-hover:text-[#8ff3c6]">
                            {a.label}
                          </span>
                          <span className="flex-1 text-[11.5px] leading-5 text-[#dbe3ea]">{a.text}</span>
                          <span className="num mt-0.5 shrink-0 text-[9.5px] text-[#6b7683]">
                            moral {a.morale > 0 ? `+${a.morale}` : a.morale} · yönetim {a.board > 0 ? `+${a.board}` : a.board}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>

          <div className="space-y-4">
            <Panel title="Son konuşmalar">
              {talks.length === 0 ? (
                <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Henüz oyuncu konuşması yok.</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {talks.slice(0, 6).map((t, i) => {
                    const p = career.players[t.playerId];
                    return (
                      <div key={`${t.date}-${i}`} className="px-4 py-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11.5px] font-medium text-[#dbe3ea]">{p?.name ?? "Oyuncu"}</span>
                          <span className={`num text-[10.5px] font-semibold ${t.delta >= 0 ? "text-[#6ee7b7]" : "text-[#fca5b5]"}`}>
                            {t.delta >= 0 ? "+" : ""}
                            {t.delta}
                          </span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-4 text-[#7c8794]">"{t.message}"</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            <Panel title="Basın geçmişi">
              {press.history.length === 0 ? (
                <div className="px-4 py-6 text-center text-[11.5px] text-[#6b7683]">Basın kaydı yok.</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {press.history.slice(0, 4).map((h, i) => (
                    <div key={i} className="px-4 py-2.5">
                      <div className="line-clamp-1 text-[11px] text-[#93a0ad]">{h.question}</div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-[#dbe3ea]">"{h.answer}"</div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {player && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="pop-in panel w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5">
              <Crest club={career.clubs[career.clubId]} size={30} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold text-white">{player.name}</div>
                <div className="text-[10.5px] text-[#7c8794]">
                  {player.pos} · {player.age} yaş · moral {Math.round(player.morale)} ({moraleLabel(player.morale).label})
                </div>
              </div>
              <button className="btn btn-quiet !px-2" onClick={() => setSelected(null)}>
                <Icon name="x" size={14} />
              </button>
            </div>

            <p className="mt-3 text-[11.5px] leading-5 text-[#8b96a3]">
              Nasıl konuşmak istersin? Doğru ton moral ve form kazandırır; yanlış ton oyuncuyu kaybettirir.
            </p>

            <div className="mt-3 grid gap-2">
              {TALK_OPTIONS.map((o) => (
                <button
                  key={o.kind}
                  onClick={() => handleTalk(o.kind)}
                  className="rounded-[12px] border border-white/[0.07] bg-white/[0.02] p-3 text-left transition hover:border-[#3ddc97]/50 hover:bg-[#102b23]"
                >
                  <div className="text-[12.5px] font-semibold text-[#e8edf2]">{o.label}</div>
                  <div className="text-[10.5px] leading-4 text-[#7c8794]">{o.hint}</div>
                </button>
              ))}
            </div>
            <button className="btn btn-quiet mt-2 w-full" onClick={() => setSelected(null)}>
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {talk && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setTalk(null)}>
          <div className="pop-in panel w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#2c3745] to-[#1a2129] text-[11px] font-semibold text-[#c6d1dc] ring-1 ring-white/10">
                {career.manager.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-white">Konuşma</div>
                <div className="text-[10.5px] text-[#7c8794]">
                  {career.manager} · {talk.name}
                </div>
              </div>
              <button className="btn btn-quiet !px-2" onClick={() => setTalk(null)}>
                <Icon name="x" size={14} />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="ml-auto max-w-[85%] rounded-[14px] rounded-br-[4px] border border-[#1c5442] bg-[#12332a] px-3.5 py-2.5">
                <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#6ee7b7]">Sen · {TALK_OPTIONS.find((o) => o.kind === talk.kind)?.label}</div>
                <div className="mt-0.5 text-[12.5px] leading-5 text-[#d7f7e9]">"{talk.said}"</div>
              </div>

              <div className="flex items-end gap-2">
                <Crest club={career.clubs[career.clubId]} size={26} />
                <div className="max-w-[85%] rounded-[14px] rounded-bl-[4px] border border-white/[0.08] bg-white/[0.035] px-3.5 py-2.5">
                  <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#8b96a3]">{talk.name}</div>
                  <div className="mt-0.5 text-[12.5px] leading-5 text-[#eef3f7]">"{talk.quote}"</div>
                </div>
              </div>
            </div>

            {talk.delta !== 0 && (
              <div
                className={`mt-3.5 flex items-center gap-2 rounded-[11px] border px-3 py-2 text-[11px] ${
                  talk.delta > 0 ? "border-[#1c5442] bg-[#102b23] text-[#a7f3d0]" : "border-[#5b2733] bg-[#2a1418] text-[#fca5b5]"
                }`}
              >
                <Icon name="heart" size={12} />
                Moral {talk.delta > 0 ? `+${talk.delta}` : talk.delta}
                <span className="text-[#7c8794]">
                  {talk.delta > 0 ? "· Oyuncu iyi karşıladı." : "· Oyuncu bundan hoşlanmadı."}
                </span>
              </div>
            )}

            <button className="btn btn-primary mt-3 w-full" onClick={() => setTalk(null)}>
              Devam
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-[10px] border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
      <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#6b7683]">{label}</div>
      <div className="num mt-0.5 truncate text-[13px] font-semibold" style={{ color: color ?? "#e8edf2" }}>
        {value}
      </div>
    </div>
  );
}
