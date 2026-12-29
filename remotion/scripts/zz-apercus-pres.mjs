// Extraits animés (basse définition) des scènes de la version « présentation » de l'épisode 1.
import path from "path";
import fs from "fs";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderMedia, openBrowser } from "@remotion/renderer";
const root = "/home/claude/goldealsclub/remotion";
const scenes = JSON.parse(process.env.SCENES); // [[scene, derniere image], …]
const bundled = await bundle({ entryPoint: path.resolve(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome", chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } });
for (const [scene, fin] of scenes) {
  const inputProps = JSON.parse(fs.readFileSync(`/home/claude/qa/pres/props-${scene}.json`, "utf8"));
  const composition = await selectComposition({ serveUrl: bundled, id: "soldes-presentation-apercu", puppeteerInstance: browser, inputProps });
  const t0 = Date.now();
  await renderMedia({ composition, serveUrl: bundled, codec: "h264", outputLocation: `/home/claude/qa/pres/anim-${scene}.mp4`, inputProps, scale: 0.5, crf: 22,
    frameRange: [0, fin], puppeteerInstance: browser, concurrency: 1, muted: true });
  console.log("ok", scene, Math.round((Date.now() - t0) / 1000), "s");
}
await browser.close({ silent: true });
