// Aperçu basse résolution du raccord : fin de l'épisode 1 puis début de l'épisode 2 (images seulement).
import path from "path";
import fs from "fs";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderMedia, openBrowser } from "@remotion/renderer";
const root = "/home/claude/goldealsclub/remotion";
const bundled = await bundle({ entryPoint: path.resolve(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome", chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } });
for (const [id, props, range, out] of [
  ["soldes-episode-1", "/tmp/props-e1.json", [390, 549], "/tmp/raccord-e1.mp4"],
  ["soldes-episode-2", "/tmp/props-e2.json", [0, 239], "/tmp/raccord-e2.mp4"],
]) {
  const inputProps = JSON.parse(fs.readFileSync(props, "utf8"));
  const composition = await selectComposition({ serveUrl: bundled, id, puppeteerInstance: browser, inputProps });
  await renderMedia({ composition, serveUrl: bundled, codec: "h264", outputLocation: out, inputProps, frameRange: range, scale: 0.5, crf: 20,
    puppeteerInstance: browser, concurrency: 2, muted: true, onProgress: ({ progress }) => { if (Math.round(progress * 100) % 25 === 0) console.log(id, Math.round(progress * 100) + "%"); } });
  console.log("ok", out);
}
await browser.close({ silent: true });
