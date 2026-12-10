import { useEffect, useState, type ReactNode } from "react";
import { useGame, type Screen } from "../game/store";
import { Crest } from "./components";
import { Icon, type IconName } from "./icons";
import { fmtShort, money, sortTable } from "../game/core";
import { nextUserFixture } from "../game/season";

type NavItem = { id: Screen; label: string; icon: IconName; short: string };

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Kulüp",
    items: [
      { id: "home", label: "Genel Bakış", icon: "home", short: "Genel" },
      { id: "inbox", label: "Gelen Kutusu", icon: "inbox", short: "Kutu" },
      { id: "club", label: "Kulüp", icon: "club", short: "Kulüp" },
    ],
  },
  {
    label: "Takım",
    items: [
      { id: "squad", label: "Kadro", icon: "squad", short: "Kadro" },
      { id: "tactics", label: "Taktik", icon: "tactics", short: "Taktik" },
      { id: "training", label: "Antrenman", icon: "chart", short: "Antrenman" },
      { id: "morale", label: "Moral & Basın", icon: "heart", short: "Moral" },
    ],
  },
  {
    label: "Sezon",
    items: [
      { id: "fixtures", label: "Fikstür", icon: "fixtures", short: "Fikstür" },
      { id: "table", label: "Lig", icon: "table", short: "Lig" },
      { id: "transfers", label: "Transfer", icon: "transfers", short: "Transfer" },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.items);

const TITLES: Partial<Record<Screen, string>> = {
  home: "Genel Bakış",
  inbox: "Gelen Kutusu",
  squad: "Kadro",
  tactics: "Taktik",
  training: "Antrenman",
  morale: "Moral & Basın",
  transfers: "Transfer",
  fixtures: "Fikstür",
  table: "Lig",
  club: "Kulüp",
  match: "Maç",
  season: "Sezon Özeti",
};

const SUBTITLES: Partial<Record<Screen, string>> = {
  home: "Kulübün bugünkü durumu",
  inbox: "Mesajlar ve raporlar",
  squad: "Oyuncular, sözleşmeler, gelişim",
  tactics: "Diziliş, roller ve talimatlar",
  training: "Haftalık çalışma planı",
  morale: "Soyunma odası ve basın",
  transfers: "Transfer pazarı",
  fixtures: "Sezon takvimi",
  table: "Puan durumu",
  club: "Tesisler ve finans",
};

const MOBILE: NavItem[] = ["home", "squad", "tactics", "morale", "table"]
  .map((id) => ALL.find((n) => n.id === id))
  .filter(Boolean) as NavItem[];

/** Short message at the bottom of the screen. Shows the player's words after a talk. */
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
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6">
      <div
        key={toast}
        className="pop-in pointer-events-auto flex max-w-[640px] items-start gap-2.5 rounded-[14px] border border-white/10 bg-[#0d1218]/95 px-4 py-2.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur"
      >
        <Icon name="bell" size={13} className="mt-0.5 shrink-0 text-[#3ddc97]" />
        <div className="line-clamp-3 text-[11.5px] leading-5 text-[#dde5ed]">{toast}</div>
        <button onClick={clearToast} className="shrink-0 text-[#7c8794] transition hover:text-white">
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
  const [sheet, setSheet] = useState(false);
  if (!career) return null;

  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const next = nextUserFixture(career);
  const unread = career.inbox.filter((m) => !m.read).length;
  const fin = career.finances[career.clubId];
  const table = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
  const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;
  const pressWaiting = (career.press?.pending ?? []).length;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-gradient-to-br from-[#6cf0bd] to-[#17a973] text-[13px] font-black text-[#04140d] shadow-[0_10px_22px_-10px_rgba(52,211,153,0.9)]">
            T
          </span>
          <span className="display text-[14.5px] font-extrabold tracking-tight text-white">
            TOUCH<span className="text-[#3ddc97]">LINE</span>
          </span>
        </div>

        <button
          onClick={() => go("club")}
          className="group lift relative mx-3 mb-4 overflow-hidden rounded-[16px] border border-white/[0.07] bg-white/[0.03] p-3 text-left"
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-35 transition-opacity duration-500 group-hover:opacity-60"
            style={{ background: `radial-gradient(150px 80px at 30% 0%, ${club.colors[0]}, transparent 72%)` }}
          />
          <span className="relative flex items-center gap-2.5">
            <Crest club={club} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold text-white">{club.name}</span>
              <span className="block truncate text-[10.5px] text-[#7b8794]">
                {league?.name}
                {pos > 0 ? ` · ${pos}. sıra` : ""}
              </span>
            </span>
          </span>
          <span className="relative mt-2.5 grid grid-cols-2 gap-1.5">
            <span className="rounded-[9px] bg-black/35 px-2 py-1.5">
              <span className="block text-[8.5px] uppercase tracking-[0.12em] text-[#6b7686]">Transfer</span>
              <span className="num block text-[11px] font-semibold text-[#dde5ed]">{money(fin?.transferBudget ?? 0)}</span>
            </span>
            <span className="rounded-[9px] bg-black/35 px-2 py-1.5">
              <span className="block text-[8.5px] uppercase tracking-[0.12em] text-[#6b7686]">Kasa</span>
              <span className="num block text-[11px] font-semibold text-[#dde5ed]">{money(fin?.balance ?? 0)}</span>
            </span>
          </span>
        </button>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-2">
          {GROUPS.map((group) => (
            <div key={group.label} className="mb-4">
              <div className="px-2.5 pb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#59636f]">
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => go(item.id)}
                    data-active={active}
                    className="navlink mb-0.5 text-left"
                  >
                    <Icon name={item.icon} size={15} className={active ? "text-[#3ddc97]" : "text-[#6b7686]"} />
                    <span className="flex-1">{item.label}</span>
                    {item.id === "inbox" && unread > 0 && (
                      <span className="num rounded-full bg-[#34d399] px-1.5 text-[9.5px] font-bold text-[#04140d]">
                        {unread}
                      </span>
                    )}
                    {item.id === "morale" && pressWaiting > 0 && (
                      <span className="num rounded-full bg-[#f5b757] px-1.5 text-[9.5px] font-bold text-[#241a05]">
                        {pressWaiting}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.055] px-3 pb-4 pt-3">
          <button
            onClick={openPalette}
            className="flex w-full items-center gap-2 rounded-[11px] border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-[11.5px] text-[#7b8794] transition hover:border-white/[0.16] hover:text-[#dde5ed]"
          >
            <Icon name="search" size={13} />
            <span className="flex-1 text-left">Ara</span>
            <span className="rounded border border-white/10 px-1 text-[9px]">⌘K</span>
          </button>
          <div className="mt-3 flex items-center gap-2 px-1">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#2c3745] to-[#1a2129] text-[10px] font-semibold text-[#c6d1dc] ring-1 ring-white/10">
              {career.manager.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[11.5px] font-medium text-[#dde5ed]">{career.manager}</span>
              <span className="block text-[9.5px] text-[#6b7686]">Teknik Direktör</span>
            </span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30">
          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
            <span className="md:hidden">
              <Crest club={club} size={28} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="display truncate text-[15px] font-semibold text-white">{TITLES[screen] ?? ""}</h1>
                <span className="hidden text-[10px] text-[#4a5460] sm:inline">·</span>
                <span className="num hidden text-[11px] text-[#7b8794] sm:inline">
                  {fmtShort(career.date)} · {career.season}/{(career.season + 1) % 100}
                </span>
              </div>
              <div className="hidden truncate text-[10.5px] text-[#6b7686] sm:block">{SUBTITLES[screen] ?? ""}</div>
            </div>

            {next && (
              <button
                onClick={() => go("fixtures")}
                className="ml-2 hidden items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.035] px-3 py-1.5 transition hover:border-white/[0.16] hover:bg-white/[0.06] lg:flex"
              >
                <span className="label !text-[8.5px] !tracking-[0.12em]">Sıradaki</span>
                <Crest club={career.clubs[next.home]} size={17} />
                <span className="max-w-[110px] truncate text-[11.5px] text-[#dde5ed]">{career.clubs[next.home].name}</span>
                <span className="text-[10px] text-[#4a5460]">-</span>
                <Crest club={career.clubs[next.away]} size={17} />
                <span className="max-w-[110px] truncate text-[11.5px] text-[#dde5ed]">{career.clubs[next.away].name}</span>
                <span className="num ml-1 text-[10.5px] text-[#7b8794]">{fmtShort(next.date)}</span>
              </button>
            )}

            <div className="ml-auto flex items-center gap-2">
              <span
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:flex ${
                  career.windowOpen
                    ? "border-[#1d5a45] bg-[#10342a] text-[#6ee7b7]"
                    : "border-white/10 bg-white/[0.035] text-[#7b8794]"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${career.windowOpen ? "live-dot bg-[#3ddc97]" : "bg-[#59636f]"}`} />
                {career.windowOpen ? "Transfer açık" : "Transfer kapalı"}
              </span>
              <button className="btn btn-ghost !px-2.5" onClick={openPalette} title="Ara (⌘K)">
                <Icon name="search" size={14} />
              </button>
              {screen !== "match" && (
                <button className="btn btn-primary" onClick={continueGame}>
                  Devam
                  <Icon name="skip" size={11} />
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          key={screen}
          className="screen-in mx-auto w-full max-w-[1480px] flex-1 px-4 pb-24 pt-4 sm:px-6 sm:pb-8 sm:pt-5 md:pb-8"
        >
          {children}
        </main>
      </div>

      <nav className="tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 md:hidden">
        {MOBILE.map((item) => (
          <button key={item.id} onClick={() => go(item.id)} data-active={screen === item.id} className="tab">
            <Icon name={item.icon} size={19} />
            <span>{item.short}</span>
          </button>
        ))}
        <button onClick={() => setSheet(true)} data-active={sheet} className="tab">
          <Icon name="bell" size={19} />
          <span>Daha</span>
        </button>
      </nav>

      <ToastHost />

      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden" onClick={() => setSheet(false)}>
          <div
            className="sheet-in w-full rounded-t-[24px] border-t border-white/10 bg-[#0b0e12] p-4 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15" />
            <div className="mb-3 flex items-center gap-2.5">
              <Crest club={club} size={32} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-white">{club.name}</div>
                <div className="text-[10.5px] text-[#7b8794]">
                  {career.manager} · {league?.name}
                </div>
              </div>
              <button className="btn btn-ghost !px-2" onClick={() => setSheet(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ALL.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setSheet(false);
                    go(item.id);
                  }}
                  data-on={screen === item.id}
                  className="tile flex flex-col items-start gap-2 p-3 text-left"
                >
                  <Icon name={item.icon} size={17} className={screen === item.id ? "text-[#3ddc97]" : "text-[#8b96a3]"} />
                  <span className="text-[11.5px] font-medium text-[#e3eaf0]">{item.short}</span>
                </button>
              ))}
            </div>
            <button
              className="btn btn-primary mt-3 w-full"
              onClick={() => {
                setSheet(false);
                continueGame();
              }}
            >
              Devam <Icon name="skip" size={11} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
