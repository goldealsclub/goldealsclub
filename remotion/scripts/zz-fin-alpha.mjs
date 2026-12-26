// Rend la scène de fin seule, fond transparent (ProRes 4444), pour la poser sur une vidéo déjà faite.
import path from "path";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderMedia, openBrowser } from "@remotion/renderer";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const [out, frames] = process.argv.slice(2);
const props = { mode: "pendant", deals: [], hero: 0, montage: [], nbBoutiques: 27, nbOffres: 16916, scenes: [{ id: "fin", frames: Number(frames) }], fondTransparent: true };
const bundled = await bundle({ entryPoint: path.join(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", { browserExecutable: "/usr/bin/google-chrome", chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } });
const composition = await selectComposition({ serveUrl: bundled, id: "soldes-voix", puppeteerInstance: browser, inputProps: props });
await renderMedia({ composition, serveUrl: bundled, codec: "prores", proResProfile: "4444", imageFormat: "png", pixelFormat: "yuva444p10le",
  outputLocation: out, puppeteerInstance: browser, inputProps: props, muted: true, concurrency: 2 });
await browser.close({ silent: true });
console.log("ok", out);
