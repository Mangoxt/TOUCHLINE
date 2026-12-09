/**
 * Measures the pitch frame rate at 4x match speed and checks that ball moves
 * follow the real match events. Run: bun scripts/measure-fps.mjs
 */
import puppeteer from "puppeteer-core";

const URL = process.env.URL ?? "http://127.0.0.1:5173/?perf=1";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--hide-scrollbars", "--mute-audio"],
  defaultViewport: { width: 1280, height: 860 },
});

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });

  await page.waitForFunction(
    () => {
      const s = window.__touchlineStore?.getState?.();
      return !!s && (!!s.career || !!s.world);
    },
    { timeout: 90000 },
  );

  await page.evaluate(() => {
    const s = window.__touchlineStore.getState();
    if (!s.career) {
      const w = Object.values(s).find((v) => v && v.leagues && v.clubs && v.players);
      const club = Object.values(w.clubs).find((c) => c.name === "Arsenal");
      s.startCareer(club.id, "Test");
    }
    window.__pitchGoalChecks = [];
    window.__touchlineStore.getState().talk("calm");
  });

  await page.waitForSelector("canvas", { timeout: 20000 });

  const speed = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "4×");
    btn?.click();
    const active = [...document.querySelectorAll("button")].find(
      (b) => /^\d×$/.test(b.textContent.trim()) && b.dataset.active === "true",
    );
    return active?.textContent?.trim() ?? "?";
  });

  const run = await page.evaluate(async () => {
    const deltas = [];
    const t0 = performance.now();
    const firstMinute = window.__pitchDebug?.minute ?? null;
    await new Promise((resolve) => {
      let last = performance.now();
      function frame(t) {
        deltas.push(t - last);
        last = t;
        if (t - t0 < 20000) requestAnimationFrame(frame);
        else resolve(null);
      }
      requestAnimationFrame(frame);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    const avg = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
    const st = window.__touchlineStore.getState();
    return {
      frames: deltas.length,
      fps: +(1000 / avg).toFixed(1),
      avgMs: +avg.toFixed(2),
      p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
      worstMs: +sorted[sorted.length - 1].toFixed(1),
      over16ms: deltas.filter((d) => d > 16.7).length,
      over33ms: deltas.filter((d) => d > 33).length,
      firstMinute,
      pitchStats: window.__pitchStats ?? null,
      minute: window.__pitchDebug?.minute ?? null,
      pitchSpeed: window.__pitchDebug?.speed ?? null,
      goalChecks: window.__pitchGoalChecks ?? [],
      liveGoals: (st.live?.events ?? []).filter((e) => e.type === "goal").map((e) => ({ min: e.min, side: e.side })),
    };
  });

  console.log(JSON.stringify({ speed, ...run }, null, 2));
} finally {
  await browser.close();
}
