import { useGame } from "../game/store";
import { defById } from "../game/incidentText";
import { fillIncident } from "../game/incidents";
import { Icon } from "./icons";

/**
 * The open incidents of the club. The manager picks one answer per story.
 * `only` limits the list, so the match screen can show its own trouble.
 */
/** Talk to the press about another club. It lifts the fans, not the board. */
function RivalTalk() {
  const career = useGame((s) => s.career)!;
  const talkRival = useGame((s) => s.talkRival);
  const rivals = (career.leagues[career.leagueId]?.clubIds ?? []).filter((id) => id !== career.clubId).slice(0, 5);
  if (!rivals.length) return null;
  return (
    <div className="panel px-3 py-2.5">
      <div className="label mb-1.5">Rakip hakkında konuş</div>
      <div className="flex flex-wrap gap-1.5">
        {rivals.map((id) => (
          <button
            key={id}
            onClick={() => talkRival(id)}
            className="rounded-full border border-white/12 px-2.5 py-1 text-[10.5px] text-white/70 transition hover:border-white/45 hover:text-white"
          >
            {career.clubs[id]?.name ?? id}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-white/35">Taraftar sever, yönetim sevmez. Haberlerde yer alır.</p>
    </div>
  );
}

export default function IncidentPanel({ only, compact }: { only?: "match" | "club"; compact?: boolean }) {
  const career = useGame((s) => s.career)!;
  const decide = useGame((s) => s.decideIncident);
  const list = (career.incidents ?? []).filter((i) => !only || i.where === only);
  const log = (career.incidentLog ?? []).slice(-3).reverse();

  if (list.length === 0 && (only === "match" || !compact || log.length === 0)) return null;

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      {list.map((inc) => {
        const def = defById(inc.defId);
        if (!def) return null;
        return (
          <section key={inc.id} className="panel overflow-hidden">
            <div className="flex items-start gap-2.5 border-b border-white/[0.08] px-4 py-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/15 text-white/70">
                <Icon name="bell" size={12} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-white">{fillIncident(career, inc, def.title)}</h3>
                  <span className="num shrink-0 text-[9.5px] uppercase tracking-[0.12em] text-white/35">
                    {inc.where === "match" ? `Sahada · ${inc.min}'` : "Kulüp içi"}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-5 text-white/60">{fillIncident(career, inc, def.text)}</p>
              </div>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {def.options.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => decide(inc.id, opt.id)}
                  className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.04]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-medium text-white/90">
                      {fillIncident(career, inc, opt.label)}
                    </span>
                    <span className="block text-[10.5px] text-white/40">{fillIncident(career, inc, opt.hint)}</span>
                  </span>
                  <Icon name="arrowRight" size={12} className="shrink-0 text-white/20 group-hover:text-white" />
                </button>
              ))}
            </div>
          </section>
        );
      })}

      {only !== "match" && <RivalTalk />}

      {only !== "match" && log.length > 0 && (
        <div className="panel px-3 py-2">
          <div className="label mb-1">Son kararlar</div>
          {log.map((l, i) => (
            <div key={i} className="flex items-baseline gap-2 py-0.5 text-[10.5px]">
              <span className="min-w-0 flex-1 truncate text-white/55">{l.title}</span>
              <span className="shrink-0 text-white/80">{l.choice}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
