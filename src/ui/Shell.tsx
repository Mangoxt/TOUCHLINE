import type { ReactNode } from "react";
import { useGame, type Screen } from "../game/store";
import { Crest } from "./components";
import { Icon, type IconName } from "./icons";
import { fmtShort, money, sortTable } from "../game/core";
import { nextUserFixture } from "../game/season";

const NAV: { id: Screen; label: string; icon: IconName }[] = [
  { id: "home", label: "Genel Bakış", icon: "home" },
  { id: "inbox", label: "Gelen Kutusu", icon: "inbox" },
  { id: "squad", label: "Kadro", icon: "squad" },
  { id: "tactics", label: "Taktik", icon: "tactics" },
  { id: "training", label: "Antrenman", icon: "chart" },
  { id: "morale", label: "Moral & Basın", icon: "user" },
  { id: "transfers", label: "Transfer", icon: "transfers" },
  { id: "fixtures", label: "Fikstür", icon: "fixtures" },
  { id: "table", label: "Lig", icon: "table" },
  { id: "club", label: "Kulüp", icon: "club" },
];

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

export default function Shell({ children }: { children: ReactNode }) {
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const continueGame = useGame((s) => s.continueGame);
  const openPalette = useGame((s) => s.togglePalette);
  if (!career) return null;

  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const next = nextUserFixture(career);
  const unread = career.inbox.filter((m) => !m.read).length;
  const fin = career.finances[career.clubId];
  const table = sortTable(Object.values(career.tables[career.leagueId] ?? {}));
  const pos = table.findIndex((r) => r.clubId === career.clubId) + 1;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[238px] shrink-0 flex-col border-r border-white/[0.055] bg-[linear-gradient(180deg,rgba(12,15,19,0.92),rgba(7,9,12,0.96))] backdrop-blur-2xl md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
          <div className="grid h-8 w-8 place-items-center rounded-[10px] bg-gradient-to-br from-[#4be7a6] to-[#17a973] text-[13px] font-black text-[#04140d] shadow-[0_8px_20px_-8px_rgba(61,220,151,0.9)]">
            T
          </div>
          <div className="display text-[14px] font-extrabold tracking-tight text-white">
            TOUCH<span className="text-[#3ddc97]">LINE</span>
          </div>
        </div>

        <div className="lift relative mx-3 mb-4 overflow-hidden rounded-[16px] border border-white/[0.07] bg-white/[0.028] p-3">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-25"
            style={{ background: `radial-gradient(120px 60px at 30% 0%, ${club.colors[0]}, transparent 70%)` }}
          />
          <div className="flex items-center gap-2.5">
            <Crest club={club} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold text-white">{club.name}</div>
              <div className="truncate text-[10.5px] text-[#7c8794]">
                {league?.name} {pos > 0 ? `· ${pos}.` : ""}
              </div>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-[10px] border border-white/[0.05] bg-black/30 px-2 py-1.5">
              <div className="text-[9px] uppercase tracking-[0.1em] text-[#6b7683]">Bütçe</div>
              <div className="num text-[11.5px] font-semibold text-[#dbe3ea]">{money(fin?.transferBudget ?? 0)}</div>
            </div>
            <div className="rounded-[10px] border border-white/[0.05] bg-black/30 px-2 py-1.5">
              <div className="text-[9px] uppercase tracking-[0.1em] text-[#6b7683]">Kasa</div>
              <div className="num text-[11.5px] font-semibold text-[#dbe3ea]">{money(fin?.balance ?? 0)}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5">
          {NAV.map((n) => {
            const active = screen === n.id;
            return (
              <button
                key={n.id}
                onClick={() => go(n.id)}
                className={`group relative mb-1 flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-[8px] text-left text-[12.5px] transition-all duration-200 ${
                  active
                    ? "bg-white/[0.075] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.05)_inset,0_10px_24px_-18px_rgba(0,0,0,1)]"
                    : "text-[#93a0ad] hover:bg-white/[0.04] hover:text-[#dbe3ea]"
                }`}
              >
                {active && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r bg-[#3ddc97]" />}
                <Icon name={n.icon} size={15} className={active ? "text-[#3ddc97]" : "text-[#6b7683] group-hover:text-[#a7b4c1]"} />
                <span className="flex-1">{n.label}</span>
                {n.id === "inbox" && unread > 0 && (
                  <span className="num rounded-full bg-[#3ddc97] px-1.5 text-[9.5px] font-bold text-[#04140d]">{unread}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-3 pb-4">
          <button
            onClick={openPalette}
            className="flex w-full items-center gap-2 rounded-[10px] border border-white/[0.07] bg-white/[0.02] px-2.5 py-2 text-[11.5px] text-[#7c8794] transition hover:border-white/[0.14] hover:text-[#dbe3ea]"
          >
            <Icon name="search" size={13} />
            <span className="flex-1 text-left">Hızlı arama</span>
            <span className="rounded border border-white/10 px-1 text-[9px]">⌘K</span>
          </button>
          <div className="mt-3 flex items-center gap-2 px-1">
            <div className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.06] text-[10px] font-semibold text-[#a7b4c1]">
              {career.manager.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11.5px] font-medium text-[#dbe3ea]">{career.manager}</div>
              <div className="text-[9.5px] text-[#6b7683]">Teknik Direktör</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />
          <div className="hidden items-center gap-2 md:flex">
            <span className="display text-[14px] font-semibold text-white">{TITLES[screen] ?? ""}</span>
            <span className="text-[#3a434d]">/</span>
            <span className="num text-[11.5px] text-[#7c8794]">
              {fmtShort(career.date)} · {career.season}/{(career.season + 1) % 100}
            </span>
          </div>

          <div className="md:hidden">
            <Crest club={club} size={24} />
          </div>

          {next && (
            <div className="ml-1 hidden items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.03] px-3 py-1.5 lg:flex">
              <span className="label !text-[9px] !tracking-[0.1em]">Sıradaki</span>
              <Crest club={career.clubs[next.home]} size={16} />
              <span className="text-[11.5px] text-[#dbe3ea]">{career.clubs[next.home].name}</span>
              <span className="text-[10px] text-[#4c5661]">-</span>
              <Crest club={career.clubs[next.away]} size={16} />
              <span className="text-[11.5px] text-[#dbe3ea]">{career.clubs[next.away].name}</span>
              <span className="num ml-1 text-[10.5px] text-[#7c8794]">{fmtShort(next.date)}</span>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span
              className={`hidden rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:block ${
                career.windowOpen
                  ? "border-[#1c5442] bg-[#12332a] text-[#6ee7b7]"
                  : "border-white/10 bg-white/[0.03] text-[#7c8794]"
              }`}
            >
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
        </header>

        <main className="fade-up mx-auto w-full max-w-[1500px] flex-1 px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}
