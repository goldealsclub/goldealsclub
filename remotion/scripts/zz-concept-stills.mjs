import path from "path";
import fs from "fs";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill, openBrowser } from "@remotion/renderer";
const root = "/home/claude/goldealsclub/remotion";
const [propsFile, out, framesArg] = process.argv.slice(2);
const props = JSON.parse(fs.readFileSync(propsFile, "utf8"));
const frames = JSON.parse(framesArg);
const bundled = await bundle({ entryPoint: path.resolve(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome", chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } });
const composition = await selectComposition({ serveUrl: bundled, id: process.env.COMPO || "concept-soldes", puppeteerInstance: browser, inputProps: props });
console.log("durée", composition.durationInFrames);
let i = 0;
for (const f of frames) {
  await renderStill({ composition, serveUrl: bundled, output: `${out}-${String(i++).padStart(2, "0")}.png`, frame: f, puppeteerInstance: browser, inputProps: props, imageFormat: "png" });
}
await browser.close({ silent: true });
console.log("ok");
