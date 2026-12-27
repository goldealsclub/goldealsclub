// Extrait de validation : plages d'images et props écrits par qa/extrait.py ; rendu image par image (mémoire).
import path from "path";
import fs from "fs";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderMedia, openBrowser } from "@remotion/renderer";
const root = "/home/claude/goldealsclub/remotion";
const plages = JSON.parse(fs.readFileSync("/tmp/extrait-plages.json", "utf8"));
const bundled = await bundle({ entryPoint: path.resolve(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome", chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } });
for (const [id, props, range, out] of [
  ["soldes-episode-1", "/home/claude/qa/props-e1.json", plages.e1, "/tmp/extrait-e1.mp4"],
  ["soldes-episode-2", "/tmp/props-e2-extrait.json", plages.e2, "/tmp/extrait-e2.mp4"],
].filter(([id]) => !process.env.SEUL || id === process.env.SEUL)) {
  const inputProps = JSON.parse(fs.readFileSync(props, "utf8"));
  const composition = await selectComposition({ serveUrl: bundled, id, puppeteerInstance: browser, inputProps });
  await renderMedia({ composition, serveUrl: bundled, codec: "h264", outputLocation: out, inputProps, frameRange: range, scale: 1, crf: 18,
    puppeteerInstance: browser, concurrency: 1, muted: true });
  console.log("ok", out);
}
await browser.close({ silent: true });
