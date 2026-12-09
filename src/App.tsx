import { useEffect, useRef } from "react";
import { useGame } from "./game/store";
import Shell from "./ui/Shell";
import StartScreen from "./ui/StartScreen";
import Inbox from "./ui/Inbox";
import Squad from "./ui/Squad";
import Tactics from "./ui/Tactics";
import Transfers from "./ui/Transfers";
import Fixtures from "./ui/Fixtures";
import LeagueTable from "./ui/LeagueTable";
import Club from "./ui/Club";
import MatchScreen from "./ui/MatchScreen";
import SeasonEnd from "./ui/SeasonEnd";

export default function App() {
  const world = useGame((s) => s.world);
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const loading = useGame((s) => s.loading);
  const init = useGame((s) => s.init);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void init();
  }, [init]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#070b0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-[#1e2a28] border-t-[#34d399]" />
          <div className="label">Loading the football world…</div>
        </div>
      </div>
    );
  }

  if (!world) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#070b0a] px-6 text-center">
        <div>
          <h1 className="text-xl font-semibold text-white">Data not found</h1>
          <p className="mt-2 max-w-md text-[13px] text-[#9fb0ac]">
            The game could not load data/world.json. Run <code className="text-[#6ee7b7]">bun run data</code> to build it,
            then refresh the page.
          </p>
        </div>
      </div>
    );
  }

  if (!career) return <StartScreen world={world} />;

  if (screen === "season")
    return (
      <Shell>
        <SeasonEnd />
      </Shell>
    );

  return (
    <Shell>
      {screen === "inbox" && <Inbox />}
      {screen === "squad" && <Squad />}
      {screen === "tactics" && <Tactics />}
      {screen === "transfers" && <Transfers />}
      {screen === "fixtures" && <Fixtures />}
      {screen === "table" && <LeagueTable />}
      {screen === "club" && <Club />}
      {screen === "match" && <MatchScreen />}
    </Shell>
  );
}
