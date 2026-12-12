import { useMemo, useState } from "react";
import type { World } from "../types";
import { useGame } from "../game/store";
import { Crest } from "./components";
import { money, squadOf } from "../game/core";
import { newCareer } from "../game/newCareer";
import { Icon } from "./icons";

export default function StartScreen({ world }: { world: World }) {
  const startCareer = useGame((s) => s.startCareer);
  const startMultiplayer = useGame((s) => s.startMultiplayer);
  const [leagueId, setLeagueId] = useState("eng1");
  const [clubId, setClubId] = useState<string | null>(null);
  const [manager, setManager] = useState("");

  const league = world.leagues.find((l) => l.id === leagueId)!;
  const clubs = world.clubs.filter((c) => c.leagueId === leagueId).sort((a, b) => b.reputation - a.reputation);

  const preview = useMemo(() => {
    if (!clubId) return null;
    const c = newCareer(world, clubId, "x");
    const squad = squadOf(c, clubId);
    const avg = squad.length ? Math.round(squad.reduce((s, p) => s + p.ca, 0) / squad.length) : 0;
    return { avg, count: squad.length, best: [...squad].sort((a, b) => b.ca - a.ca).slice(0, 3), budget: c.finances[clubId].transferBudget };
  }, [clubId, world]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#e8e8e8]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 top-10 h-[460px] w-[460px] rounded-full bg-[#f0f0f0]/10 blur-[120px]" />

      <div className="relative mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <header className="fade-up flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="label mb-2">Futbol menajerliği · 2026/27</div>
            <h1 className="display text-[44px] font-extrabold leading-none tracking-tight text-white sm:text-[56px]">
              TOUCH<span className="text-[#e8e8e8]">LINE</span>
            </h1>
            <p className="mt-3 max-w-lg text-[13.5px] leading-6 text-[#a8a8a8]">
              Gerçek ligler, gerçek kulüpler ve gerçek oyuncular. Bir takımın başına geç, kadroyu kur,
              her maçı sahadan izle.
            </p>
          </div>
          <div className="flex gap-7">
            {[
              [world.leagues.length, "Lig"],
              [world.clubs.length, "Kulüp"],
              [world.players.length.toLocaleString("tr-TR"), "Oyuncu"],
            ].map(([v, l]) => (
              <div key={l as string} className="tile px-3.5 py-2">
                <div className="display num text-[22px] font-bold text-white">{v}</div>
                <div className="label">{l}</div>
              </div>
            ))}
          </div>
        </header>

        <div className="mt-8 flex gap-1.5 overflow-x-auto pb-2 no-scrollbar">
          {world.leagues.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                setLeagueId(l.id);
                setClubId(null);
              }}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] transition ${
                l.id === leagueId
                  ? "border-[#ffffff]/60 bg-[#1c1c1c] font-semibold text-[#d0d0d0] shadow-[0_0_0_1px_rgba(255,255,255,0.2)_inset]"
                  : "border-white/[0.09] bg-white/[0.03] text-[#a8a8a8] hover:border-white/25 hover:text-white"
              }`}
            >
              {l.name}
            </button>
          ))}
        </div>
        <div className="mt-1 text-[11px] text-[#8a8a8a]">{league.country} · {league.tier}. kademe · İtibar {league.reputation}</div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="display text-[16px] font-semibold text-white">{league.name}</h2>
              <span className="label">{clubs.length} kulüp</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {clubs.map((c, i) => {
                const active = clubId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setClubId(c.id)}
                    style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}
                    data-on={active}
                    className="fade-up tile group flex items-center gap-2.5 p-2.5 text-left"
                  >
                    <Crest club={c} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-[#f2f5f8]">{c.name}</span>
                      <span className="num block text-[10px] text-[#9a9a9a]">İtibar {c.reputation}</span>
                    </span>
                    {active && <Icon name="check" size={14} className="text-[#e8e8e8]" />}
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="panel h-fit p-4 lg:sticky lg:top-6">
            <div className="label">Görevin</div>
            <div className="mt-2 flex items-center gap-2.5">
              {clubId ? <Crest club={world.clubs.find((c) => c.id === clubId)} size={38} /> : <div className="h-[38px] w-[38px] rounded-lg bg-white/[0.05]" />}
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-white">
                  {clubId ? world.clubs.find((c) => c.id === clubId)?.name : "Bir kulüp seç"}
                </div>
                <div className="truncate text-[11px] text-[#9a9a9a]">{league.name} · {league.country}</div>
              </div>
            </div>

            {preview && (
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Box label="Kadro" value={`${preview.count}`} />
                  <Box label="Ort. güç" value={`${preview.avg}`} />
                  <Box label="Transfer bütçesi" value={money(preview.budget)} />
                  <Box label="Lig" value={`${league.clubIds.length} kulüp`} />
                </div>
                <div className="rounded-[12px] border border-white/[0.06] bg-black/25 p-2.5">
                  <div className="text-[9.5px] uppercase tracking-wider text-[#8a8a8a]">Kilit oyuncular</div>
                  <div className="mt-1 space-y-0.5">
                    {preview.best.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-[11.5px]">
                        <span className="truncate text-[#e6e6e6]">{p.name}</span>
                        <span className="num text-[#9a9a9a]">{p.ca}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <label className="label mt-4 block">Teknik direktör adı</label>
            <input
              value={manager}
              onChange={(e) => setManager(e.target.value)}
              placeholder="Adın"
              maxLength={28}
              className="mt-1 w-full"
            />
            <button className="btn btn-primary mt-3 w-full" disabled={!clubId} onClick={() => clubId && startCareer(clubId, manager)}>
              Görevi kabul et <Icon name="arrowRight" size={13} />
            </button>
            <button className="btn mt-2 w-full" disabled={!clubId} onClick={() => clubId && startMultiplayer(clubId, manager)}>
              <Icon name="user" size={13} /> Arkadaşla oyna · Multiplayer
            </button>
            <div className="mt-1.5 text-center text-[10px] text-[#7e7e7e]">
              Seçtiğin kulüple lobiye girersin. Ortak ligi sen seçer, arkadaşın başka bir kulüp alır. Hile kapalıdır.
            </div>
            <div className="mt-2 text-center text-[10px] text-[#7e7e7e]">
              Kariyer bu tarayıcıda kaydedilir. Hesap gerekmez.
            </div>
          </aside>
        </div>

        <footer className="mt-8 text-[10.5px] text-[#6e6e6e]">
          Oyuncu verisi {world.generatedAt} tarihli EA FC kariyer veritabanı. Hayran projesi. Sports Interactive,
          Sega veya EA ile bağlantısı yoktur.
        </footer>
      </div>
    </div>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[11px] border border-white/[0.07] bg-black/25 px-2.5 py-1.5">
      <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[#8a8a8a]">{label}</div>
      <div className="num truncate text-[12.5px] font-semibold text-[#f2f5f8]">{value}</div>
    </div>
  );
}
