import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useGame, type Screen } from "../game/store";
import { Crest } from "./components";
import { Icon, type IconName } from "./icons";
import { fmtShort, money, sortTable } from "../game/core";
import { nextUserFixture } from "../game/season";

type NavItem = { id: Screen; label: string; icon: IconName; short: string };

const NAV: NavItem[] = [
  { id: "home", label: "Genel Bakış", icon: "home", short: "Genel" },
  { id: "squad", label: "Kadro", icon: "squad", short: "Kadro" },
  { id: "tactics", label: "Taktik", icon: "tactics", short: "Taktik" },
  { id: "transfers", label: "Transfer", icon: "transfers", short: "Transfer" },
  { id: "news", label: "Haberler", icon: "bell", short: "Haber" },
  { id: "fixtures", label: "Fikstür", icon: "fixtures", short: "Fikstür" },
  { id: "table", label: "Lig", icon: "table", short: "Lig" },
  { id: "morale", label: "Soyunma Odası", icon: "heart", short: "Moral" },
  { id: "training", label: "Antrenman", icon: "chart", short: "Antrenman" },
  { id: "inbox", label: "Mesajlar", icon: "inbox", short: "Kutu" },
  { id: "club", label: "Kulüp", icon: "club", short: "Kulüp" },
];

const TITLES: Partial<Record<Screen, string>> = {
  home: "Genel Bakış",
  inbox: "Mesajlar",
  news: "Haberler",
  squad: "Kadro",
  tactics: "Taktik",
  training: "Antrenman",
  morale: "Soyunma Odası",
  transfers: "Transfer",
  fixtures: "Fikstür",
  table: "Lig",
  club: "Kulüp",
  match: "Maç",
  season: "Sezon Özeti",
};

const MOBILE: NavItem[] = ["home", "squad", "tactics", "table", "morale"]
  .map((id) => NAV.find((n) => n.id === id))
  .filter(Boolean) as NavItem[];

function ToastHost() {
  const toast = useGame((s) => s.toast);
  const clearToast = useGame((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 6000);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-5">
      <div
        key={toast}
        className="pop-in pointer-events-auto flex max-w-[620px] items-start gap-3 border border-white/25 bg-[#0a0a0a] px-4 py-2.5"
      >
        <span className="num mt-0.5 shrink-0 text-[9px] uppercase tracking-[0.16em] text-white/45">Not</span>
        <div className="line-clamp-3 flex-1 text-[11.5px] leading-5 text-white/85">{toast}</div>
        <button onClick={clearToast} className="shrink-0 text-white/40 transition hover:text-white">
          <Icon name="x" size={12} />
        </button>
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const continueGame = useGame((s) => s.continueGame);
  const openPalette = useGame((s) => s.togglePalette);
  const startMultiplayer = useGame((s) => s.startMultiplayer);
  const multiplayer = useGame((s) => s.multiplayer);
  const [menu, setMenu] = useState(false);

  const derived = useMemo(() => {
    if (!career) return null;
    const next = nextUserFixture(career);
    let unread = 0;
    for (const m of career.inbox) if (!m.read) unread++;
    const table = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
    const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;
    let totalCount = 0;
    let playedCount = 0;
    for (const f of career.fixtures) {
      if (f.leagueId === career.leagueId && (f.home === career.clubId || f.away === career.clubId)) {
        totalCount++;
        if (f.played) playedCount++;
      }
    }
    const seasonPct = totalCount ? Math.round((playedCount / totalCount) * 100) : 0;
    return { next, unread, pos, seasonPct };
  }, [career]);

  if (!career || !derived) return null;

  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const { next, unread, pos, seasonPct } = derived;
  const fin = career.finances[career.clubId];
  const pressWaiting = (career.press?.pending ?? []).length;

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="ambient" aria-hidden />
      {/* ── top bar ── */}
      <header className="glass sticky top-0 z-40">
        <div className="mx-auto flex h-[54px] w-full max-w-[1500px] items-center gap-4 px-4 sm:px-6">
          <button onClick={() => go("home")} className="group flex shrink-0 items-baseline gap-2">
            <span className="display text-[19px] leading-none text-white">Touchline</span>
            <span className="hidden text-[8.5px] font-semibold uppercase tracking-[0.22em] text-white/35 sm:block">
              {career.season}/{(career.season + 1) % 100}
            </span>
          </button>

          <nav className="ml-2 hidden items-center gap-4 lg:flex xl:gap-5">
            {NAV.map((item, i) => (
              <button
                key={item.id}
                onClick={() => go(item.id)}
                data-active={screen === item.id}
                className={`tablink ${i >= 7 ? "hidden xl:inline-flex" : ""}`}
              >
                {item.label}
                {item.id === "inbox" && unread > 0 && <span className="num text-[9px] text-white/50">{unread}</span>}
                {item.id === "morale" && pressWaiting > 0 && (
                  <span className="h-1 w-1 rounded-full bg-white" />
                )}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <span className="num hidden text-[10.5px] tracking-wide text-white/40 sm:block">{fmtShort(career.date)}</span>
            <span className="hidden items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/45 md:flex">
              <span className={`h-1.5 w-1.5 ${career.windowOpen ? "live-dot bg-white" : "bg-white/25"}`} />
              {career.windowOpen ? "Pencere açık" : "Pencere kapalı"}
            </span>
            {!multiplayer && (
              <button
                onClick={() => startMultiplayer(career.clubId, career.manager)}
                className="flex h-8 items-center gap-1.5 border border-white/12 px-2.5 text-[10.5px] text-white/60 transition hover:border-white/40 hover:text-white"
                title="Multiplayer lobisi"
              >
                <Icon name="user" size={12} />
                <span className="hidden sm:inline">Lobi</span>
              </button>
            )}
            <button
              onClick={openPalette}
              className="grid h-8 w-8 place-items-center border border-white/12 text-white/60 transition hover:border-white/40 hover:text-white"
              title="Ara"
            >
              <Icon name="search" size={13} />
            </button>
            {screen !== "match" && !multiplayer && (
              <button className="btn btn-primary !px-4" onClick={continueGame}>
                Devam <Icon name="arrowRight" size={12} />
              </button>
            )}
            <button
              onClick={() => setMenu(true)}
              className="grid h-8 w-8 place-items-center border border-white/12 text-white/70 xl:hidden"
            >
              <Icon name="table" size={13} />
            </button>
          </div>
        </div>

        {/* ── club strip ── */}
        {screen !== "match" && (
          <div className="border-t border-white/[0.07]">
            <div className="mx-auto flex w-full max-w-[1500px] items-center gap-3 overflow-x-auto px-4 py-[7px] no-scrollbar sm:gap-5 sm:px-6">
              <button onClick={() => go("club")} className="flex shrink-0 items-center gap-2.5">
                <Crest club={club} size={22} />
                <span className="text-[11.5px] font-medium text-white">{club.name}</span>
              </button>
              <span className="hidden h-3 w-px shrink-0 bg-white/12 sm:block" />
              <span className="shrink-0 text-[10px] uppercase tracking-[0.12em] text-white/40">{league?.name}</span>
              <span className="num shrink-0 text-[10.5px] text-white/60">{pos > 0 ? `${pos}. sıra` : "—"}</span>
              <span className="hidden shrink-0 items-center gap-1.5 text-[10px] text-white/50 md:flex">
                <span className="text-white/30">Transfer</span>
                <span className="num text-white/80">{money(fin?.transferBudget ?? 0)}</span>
              </span>
              <span className="hidden shrink-0 items-center gap-1.5 text-[10px] text-white/50 md:flex">
                <span className="text-white/30">Kasa</span>
                <span className="num text-white/80">{money(fin?.balance ?? 0)}</span>
              </span>
              {next && (
                <button onClick={() => go("fixtures")} className="ml-auto flex shrink-0 items-center gap-2 text-[10px] text-white/45 transition hover:text-white">
                  <span className="hidden uppercase tracking-[0.14em] sm:block">Sıradaki</span>
                  <Crest club={career.clubs[next.home]} size={14} />
                  <span className="hidden max-w-[92px] truncate text-white/75 sm:block">{career.clubs[next.home].name}</span>
                  <span className="text-white/25">v</span>
                  <Crest club={career.clubs[next.away]} size={14} />
                  <span className="hidden max-w-[92px] truncate text-white/75 sm:block">{career.clubs[next.away].name}</span>
                  <span className="num text-white/50">{fmtShort(next.date)}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── season progress ── */}
        <div className="h-[2px] w-full bg-white/[0.06]">
          <div
            className="h-full bg-white/60 transition-[width] duration-700 ease-out"
            style={{ width: `${seasonPct}%` }}
          />
        </div>
      </header>

      <main
        key={screen}
        className={`screen-in mx-auto w-full max-w-[1500px] flex-1 ${
          screen === "match" ? "px-3 pb-20 pt-2.5 sm:px-5 sm:pb-5" : "px-4 pb-24 pt-5 sm:px-6 sm:pb-10"
        }`}
      >
        {screen !== "match" && (
          <div className="mb-4 hidden items-baseline justify-between border-b border-white/[0.07] pb-2 xl:flex">
            <h1 className="display text-[22px] leading-none text-white">{TITLES[screen] ?? ""}</h1>
            <span className="text-[9px] uppercase tracking-[0.2em] text-white/30">Touchline · Futbol Menajeri</span>
          </div>
        )}
        {children}
      </main>

      {/* ── mobile tabs ── */}
      <nav className="tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 md:hidden">
        {MOBILE.map((item) => (
          <button key={item.id} onClick={() => go(item.id)} data-active={screen === item.id} className="tab">
            <Icon name={item.icon} size={17} />
            <span>{item.short}</span>
          </button>
        ))}
        <button onClick={() => setMenu(true)} data-active={menu} className="tab">
          <Icon name="table" size={17} />
          <span>Tümü</span>
        </button>
      </nav>

      <ToastHost />

      {menu && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/80 xl:hidden" onClick={() => setMenu(false)}>
          <div className="sheet-in w-full border-t border-white/20 bg-[#080808] p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-3 border-b border-white/10 pb-3">
              <Crest club={club} size={26} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-white">{club.name}</div>
                <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">{league?.name}</div>
              </div>
              <button className="btn btn-ghost !px-2" onClick={() => setMenu(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-px bg-white/10">
              {NAV.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setMenu(false);
                    go(item.id);
                  }}
                  className={`flex items-center gap-2.5 bg-[#0a0a0a] px-3 py-3 text-left text-[11.5px] transition ${
                    screen === item.id ? "text-white" : "text-white/65"
                  }`}
                >
                  <Icon name={item.icon} size={14} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
