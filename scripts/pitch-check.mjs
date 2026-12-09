/**
 * Opens a match, runs the pitch for a few seconds at 1x and 4x, and records
 * where the ball and the players are. It checks that the ball stays close to a
 * player and that the frame rate holds.
 * Run: bun scripts/pitch-check.mjs
 */
import puppeteer from "puppeteer-core";

const URL = process.env.URL ?? "http://127.0.0.1:5173/?pitchcheck=1";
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

  for (const speedLabel of ["1×", "4×"]) {
    await page.evaluate((label) => {
      const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
      btn?.click();
    }, speedLabel);
    await new Promise((r) => setTimeout(r, 400));

    const res = await page.evaluate(async () => {
      const samples = [];
      const deltas = [];
      const t0 = performance.now();
      await new Promise((resolve) => {
        let last = performance.now();
        function frame(t) {
          deltas.push(t - last);
          last = t;
          const d = window.__pitchDebug;
          if (d && typeof d.nearest === "number") samples.push(d.nearest);
          if (t - t0 < 6000) requestAnimationFrame(frame);
          else resolve(null);
        }
        requestAnimationFrame(frame);
      });
      const sorted = [...deltas].sort((a, b) => a - b);
      const avg = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
      const gaps = samples.filter((g) => Number.isFinite(g)).sort((a, b) => a - b);
      return {
        fps: +(1000 / avg).toFixed(1),
        p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
        over16: deltas.filter((x) => x > 16.7).length,
        samples: samples.length,
        ballToNearestPlayer: {
          median: +(gaps[Math.floor(gaps.length / 2)] ?? -1).toFixed(2),
          p90: +(gaps[Math.floor(gaps.length * 0.9)] ?? -1).toFixed(2),
        },
        checks: (window.__pitchGoalChecks ?? []).length,
      };
    });
    console.log(speedLabel, JSON.stringify(res));
  }
} finally {
  await browser.close();
}
