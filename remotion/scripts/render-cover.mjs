#!/usr/bin/env node
/**
 * Rend la couverture (composition « cover ») avec les données actuelles de src/data.ts.
 * Sert à vérifier le gabarit : une image par thème, plus une planche « grille de profil »
 * (recadrage 3:4, 3 colonnes, comme sur Instagram et TikTok).
 *
 * Usage : node scripts/render-cover.mjs [--out=/tmp/covers] [--chrome=/usr/bin/google-chrome]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = path.resolve(arg("out", "/tmp/covers"));
fs.mkdirSync(out, { recursive: true });

const { bundle } = await import("@remotion/bundler");
const { renderStill, selectComposition, openBrowser } = await import("@remotion/renderer");
const serveUrl = await bundle({ entryPoint: path.resolve(rootDir, "src/index.ts") });
const browser = await openBrowser("chrome", {
  browserExecutable: arg("chrome", process.env.PUPPETEER_EXECUTABLE_PATH ?? "/bin/chromium"),
  chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] },
  chromeMode: "chrome-for-testing",
});
const variants = [
  { themeLabel: "Sneakers", heroIndex: 0 },
  { themeLabel: "Vêtements", heroIndex: 1 },
  { themeLabel: "Accessoires", heroIndex: 2 },
  { themeLabel: "Enfants", heroIndex: 3 },
];
for (const [i, props] of variants.entries()) {
  const composition = await selectComposition({ serveUrl, id: "cover", inputProps: props, puppeteerInstance: browser });
  const file = path.join(out, `cover-${i + 1}.jpg`);
  await renderStill({ composition, serveUrl, output: file, inputProps: props, imageFormat: "jpeg", jpegQuality: 92, puppeteerInstance: browser });
  console.log(`🖼️  ${file}`);
}
await browser.close({ silent: true });
