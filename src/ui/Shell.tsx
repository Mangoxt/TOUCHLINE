import type { ReactNode } from "react";
import { useGame, type Screen } from "../game/store";
import { Crest } from "./components";
import { fmtShort, money } from "../game/core";
import { nextUserFixture } from "../game/season";

const NAV: { id: Screen; label: string; icon: string }[] = [
  { id: "inbox", label: "Inbox", icon: "✉" },
  { id: "squad", label: "Squad", icon: "◫" },
  { id: "tactics", label: "Tactics", icon: "◎" },
  { id: "transfers", label: "Transfers", icon: "⇄" },
  { id: "fixtures", label: "Fixtures", icon: "▤" },
  { id: "table", label: "League", icon: "≡" },
  { id: "club", label: "Club", icon: "⚑" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const { career, screen, go, continueGame, toast, clearToast } = useGame();
  if (!career) return null;
  const club = career.clubs[career.clubId];
  const league = career.leagues[career.leagueId];
  const next = nextUserFixture(career);
  const unread = career.inbox.filter((m) => !m.read).length;
  const fin = career.finances[career.clubId];

  return (
    <div className="flex min-h-screen bg-[#070b0a]">
      <aside className="sticky top-0 flex h-screen w-[196px] shrink-0 flex-col border-r border-[#1a2523] bg-[#0a100f]">
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-[#34d399] text-xs font-black text-[#04120c]">T</div>
          <div className="text-[13px] font-bold tracking-wide text-white">
            TOUCH<span className="text-[#34d399]">LINE</span>
          </div>
        </div>

        <div className="mx-3 mb-3 rounded-xl border border-[#1e2a28] bg-[#0f1615] p-2.5">
          <div className="flex items-center gap-2">
            <Crest club={club} size={30} />
            <div className="min-w-0">
              <div className="truncate text-[12px] font-semibold text-[#eaf2ef]">{club.name}</div>
              <div className="truncate text-[10px] text-[#7f918d]">{league?.name}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => go(n.id)}
              className={`mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition ${
                screen === n.id ? "bg-[#14302a] font-semibold text-[#6ee7b7]" : "text-[#a2b1ad] hover:bg-[#131c1a]"
              }`}
            >
              <span className="w-3 text-center text-[11px] opacity-70">{n.icon}</span>
              <span className="flex-1">{n.label}</span>
              {n.id === "inbox" && unread > 0 && (
                <span className="num rounded-full bg-[#34d399] px-1.5 text-[10px] font-bold text-[#04120c]">{unread}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="border-t border-[#1a2523] px-3 py-3 text-[11px] text-[#7f918d]">
          <div className="flex justify-between">
            <span>Budget</span>
            <span className="num text-[#d7e2df]">{money(fin?.transferBudget ?? 0)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Balance</span>
            <span className="num text-[#d7e2df]">{money(fin?.balance ?? 0)}</span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#1a2523] bg-[#080d0c]/95 px-5 py-3 backdrop-blur">
          <div className="min-w-0">
            <div className="label">Today</div>
            <div className="num text-[13px] font-semibold text-white">{fmtShort(career.date)} · {career.season}/{(career.season + 1) % 100}</div>
          </div>

          <div className="mx-2 h-8 w-px bg-[#1e2a28]" />

          {next ? (
            <div className="flex min-w-0 items-center gap-2 text-[12px] text-[#a2b1ad]">
              <span className="label">Next</span>
              <Crest club={career.clubs[next.home]} size={20} />
              <span className="truncate text-[#e6ecea]">{career.clubs[next.home].name}</span>
              <span className="text-[#5d6d69]">v</span>
              <Crest club={career.clubs[next.away]} size={20} />
              <span className="truncate text-[#e6ecea]">{career.clubs[next.away].name}</span>
              <span className="num ml-1 text-[11px] text-[#7f918d]">{fmtShort(next.date)}</span>
            </div>
          ) : (
            <div className="text-[12px] text-[#7f918d]">No more matches this season</div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {!career.windowOpen && <span className="rounded-md bg-[#1a2321] px-2 py-1 text-[10px] text-[#8a9a96]">Window closed</span>}
            {career.windowOpen && <span className="rounded-md bg-[#12332a] px-2 py-1 text-[10px] text-[#6ee7b7]">Window open</span>}
            {screen !== "match" && (
              <button className="btn btn-primary" onClick={continueGame}>
                Continue <span className="text-[10px] opacity-70">▶▶</span>
              </button>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 px-5 py-5">{children}</main>

        {toast && (
          <div className="fixed bottom-6 right-6 z-50 fade-up">
            <div className="panel flex items-center gap-3 px-4 py-3 text-[13px] text-[#e6ecea]">
              <span>{toast}</span>
              <button className="text-[#7f918d] hover:text-white" onClick={clearToast}>
                ✕
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
