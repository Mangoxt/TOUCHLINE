// Build one offline HTML file: styles, script and world data are inlined.
// Use it from a USB stick when a school network blocks websites.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");

const html = readFileSync(resolve(dist, "index.html"), "utf8");
const jsPath = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/)?.[1];
const cssPath = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)?.[1];
if (!jsPath || !cssPath) throw new Error("Could not find the built JS or CSS file");

const safe = (text) => text.replace(/<\/script/gi, "<\\/script");
const js = safe(readFileSync(resolve(dist, jsPath.replace(/^\.\//, "")), "utf8"));
const css = readFileSync(resolve(dist, cssPath.replace(/^\.\//, "")), "utf8");
const world = safe(readFileSync(resolve(root, "public/data/world.json"), "utf8"));
const logos = safe(readFileSync(resolve(root, "public/data/logos.json"), "utf8"));

if (/\bimport\s*\(\s*["']\.\/|\bfrom\s*["']\.\/assets\//.test(js)) {
  throw new Error("Offline bundle still contains external chunk imports");
}

let out = html;
// No network requests for fonts or modulepreloads in the offline copy.
out = out.replace(/<link[^>]*rel="modulepreload"[^>]*>/gi, "");
out = out.replace(/<link[^>]*preconnect[^>]*>/gi, "");
out = out.replace(/<link[\s\S]*?fonts\.googleapis\.com[\s\S]*?>/gi, "");
// Use a replacer function: a replacement string would treat "$" in the
// minified code as a special pattern and corrupt it.
out = out.replace(/<link[^>]*rel="stylesheet"[^>]*href="[^"]+"[^>]*>/i, () => `<style>\n${css}\n</style>`);
out = out.replace(
  /<script[^>]*src="[^"]+"[^>]*><\/script>/i,
  () => `<script>window.__WORLD__=${world};window.__LOGOS__=${logos};</script>\n<script type="module">\n${js}\n</script>`,
);

if (/(src|href)=["']\.\/assets\//i.test(out)) {
  throw new Error("Offline HTML still references ./assets/");
}

const target = resolve(dist, "offline.html");
writeFileSync(target, out);
const mb = (Buffer.byteLength(out) / 1024 / 1024).toFixed(1);
console.log(`Wrote ${target} (${mb} MB)`);
