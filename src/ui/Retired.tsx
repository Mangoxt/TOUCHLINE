import { useGame } from "../game/store";
import { Crest } from "./components";
import { fmtDate, money, sortTable } from "../game/core";

export default function Retired() {
  const career = useGame((s) => s.career)!;
  const unretire = useGame((s) => s.unretire);
  const reset = useGame((s) => s.reset);
  const club = career.clubs[career.clubId];

  const mine = career.fixtures.filter(
    (f) => f.played && (f.home === career.clubId || f.away === career.clubId),
  );
  let w = 0;
  let d = 0;
  let l = 0;
  for (const f of mine) {
    const home = f.home === career.clubId;
    const gf = home ? f.hg : f.ag;
    const ga = home ? f.ag : f.hg;
    if (gf > ga) w++;
    else if (gf === ga) d++;
    else l++;
  }
  const seasons = Math.max(1, career.season - 2026 + 1);
  const table = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
  const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="panel pop-in w-full max-w-[640px] overflow-hidden !rounded-[26px] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Crest club={club} size={54} glow />
          <div>
            <div className="label">Kariyer bitti</div>
            <h1 className="display text-[24px] font-bold tracking-tight text-white">Emekli oldun</h1>
          </div>
        </div>

        <p className="mt-3 text-[12.5px] leading-6 text-[#a8a8a8]">
          {career.manager}, {fmtDate(career.date)} tarihinde {club.name} ile vedalaştı ve sahadan ayrıldı.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label="Sezon" value={`${seasons}`} />
          <Stat label="Maç" value={`${mine.length}`} />
          <Stat label="Galibiyet" value={`${w}`} />
          <Stat label="Beraberlik" value={`${d}`} />
          <Stat label="Yenilgi" value={`${l}`} />
          <Stat label="Lig sırası" value={pos > 0 ? `${pos}.` : "—"} />
          <Stat label="Kasa" value={money(career.finances[career.clubId].balance)} />
          <Stat label="Taraftar" value={`${career.fans ?? 55}`} />
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={unretire}>
            Emekliliği geri al
          </button>
          <button className="btn btn-ghost" onClick={() => void reset()}>
            Yeni kariyer
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-[#8a8a8a]">
          "Yeni kariyer" kaydı siler ve başlangıç ekranına döner.
        </p>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile px-3 py-2.5">
      <div className="label">{label}</div>
      <div className="num mt-0.5 truncate text-[16px] font-semibold text-white">{value}</div>
    </div>
  );
}
