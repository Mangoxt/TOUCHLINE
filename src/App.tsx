import { lazy, Suspense, useEffect, useRef } from "react";
import { useGame } from "./game/store";
import Shell from "./ui/Shell";
import StartScreen from "./ui/StartScreen";

const Home = lazy(() => import("./ui/Home"));
const Inbox = lazy(() => import("./ui/Inbox"));
const News = lazy(() => import("./ui/News"));
const Squad = lazy(() => import("./ui/Squad"));
const Tactics = lazy(() => import("./ui/Tactics"));
const Training = lazy(() => import("./ui/Training"));
const Morale = lazy(() => import("./ui/Morale"));
const Transfers = lazy(() => import("./ui/Transfers"));
const Fixtures = lazy(() => import("./ui/Fixtures"));
const LeagueTable = lazy(() => import("./ui/LeagueTable"));
const Club = lazy(() => import("./ui/Club"));
const MatchScreen = lazy(() => import("./ui/MatchScreen"));
const MultiScreen = lazy(() => import("./ui/MultiScreen"));
const SeasonEnd = lazy(() => import("./ui/SeasonEnd"));
const Retired = lazy(() => import("./ui/Retired"));
const PlayerPage = lazy(() => import("./ui/PlayerPage"));
const CommandPalette = lazy(() => import("./ui/CommandPalette"));

const RouteFallback = (
  <div className="py-12 text-center text-[11px] uppercase tracking-[0.16em] text-white/35">Yükleniyor…</div>
);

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
  if (multiplayer) {
    return (
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-[11px] uppercase tracking-[0.16em] text-white/40">Yükleniyor…</div>}>
        <MultiScreen />
      </Suspense>
    );
  }

  if (screen === "retired" || career.retired) {
    return (
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-[11px] uppercase tracking-[0.16em] text-white/40">Yükleniyor…</div>}>
        <Retired />
      </Suspense>
    );
  }

  if (screen === "season")
    return (
      <Shell>
        <Suspense fallback={RouteFallback}>
          <SeasonEnd />
        </Suspense>
      </Shell>
    );

  return (
    <>
      <Shell>
        <Suspense fallback={RouteFallback}>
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
        </Suspense>
      </Shell>
      <Suspense fallback={null}>
        <CommandPalette />
        <PlayerPage />
      </Suspense>
    </>
  );
}
