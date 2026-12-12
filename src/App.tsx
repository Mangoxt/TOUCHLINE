import { useEffect, useRef } from "react";
import { useGame } from "./game/store";
import Shell from "./ui/Shell";
import StartScreen from "./ui/StartScreen";
import Home from "./ui/Home";
import Inbox from "./ui/Inbox";
import News from "./ui/News";
import Squad from "./ui/Squad";
import Tactics from "./ui/Tactics";
import Training from "./ui/Training";
import Morale from "./ui/Morale";
import Transfers from "./ui/Transfers";
import Fixtures from "./ui/Fixtures";
import LeagueTable from "./ui/LeagueTable";
import Club from "./ui/Club";
import MatchScreen from "./ui/MatchScreen";
import MultiScreen from "./ui/MultiScreen";
import SeasonEnd from "./ui/SeasonEnd";
import Retired from "./ui/Retired";
import PlayerPage from "./ui/PlayerPage";
import CommandPalette from "./ui/CommandPalette";

export default function App() {
  const world = useGame((s) => s.world);
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const multiplayer = useGame((s) => s.multiplayer);
  const loading = useGame((s) => s.loading);
  const init = useGame((s) => s.init);
  const togglePalette = useGame((s) => s.togglePalette);
  const continueGame = useGame((s) => s.continueGame);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void init();
  }, [init]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        togglePalette();
        return;
      }
      if (typing) return;
      if (e.code === "Space" && career && screen !== "match") {
        e.preventDefault();
        continueGame();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePalette, continueGame, career, screen]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-[#e8e8e8]" />
          <div className="label">Futbol dünyası yükleniyor…</div>
        </div>
      </div>
    );
  }

  if (!world) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <h1 className="display text-xl font-semibold text-white">Veri bulunamadı</h1>
          <p className="mt-2 max-w-md text-[13px] text-[#8b96a3]">
            Oyun <code className="text-[#e8e8e8]">data/world.json</code> dosyasını yükleyemedi.{" "}
            <code className="text-[#e8e8e8]">bun run data</code> komutunu çalıştır, sonra sayfayı yenile.
          </p>
        </div>
      </div>
    );
  }

  if (!career) return <StartScreen world={world} />;

  // A multiplayer session owns the screen: lobby first, then the full game.
  if (multiplayer) return <MultiScreen />;

  if (screen === "retired" || career.retired) return <Retired />;

  if (screen === "season")
    return (
      <Shell>
        <SeasonEnd />
      </Shell>
    );

  return (
    <>
      <Shell>
        {screen === "home" && <Home />}
        {screen === "inbox" && <Inbox />}
        {screen === "news" && <News />}
        {screen === "squad" && <Squad />}
        {screen === "tactics" && <Tactics />}
        {screen === "training" && <Training />}
        {screen === "morale" && <Morale />}
        {screen === "transfers" && <Transfers />}
        {screen === "fixtures" && <Fixtures />}
        {screen === "table" && <LeagueTable />}
        {screen === "club" && <Club />}
        {screen === "match" && <MatchScreen />}
      </Shell>
      <CommandPalette />
      <PlayerPage />
    </>
  );
}
