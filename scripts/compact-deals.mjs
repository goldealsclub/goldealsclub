#!/usr/bin/env node
/**
 * Build du site, dernière étape : remplace dist/deals.json (copie de public/deals.json)
 * par sa version compacte, ~60 % plus légère une fois compressée (voir
 * src/lib/catalogue-compact.js). Lancé APRÈS prerender-seo.mjs, qui lit le catalogue complet.
 * public/deals.json reste complet dans le dépôt. N'échoue jamais : au pire, le
 * catalogue complet reste servi, comme avant.
 */
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { compactDeals } from "../src/lib/catalogue-compact.js";

const file = path.join(process.argv[2] || "dist", "deals.json");
try {
  const brut = fs.readFileSync(file);
  const full = JSON.parse(brut);
  if (!Array.isArray(full) || full.length === 0) throw new Error("catalogue vide ou illisible");
  const compact = JSON.stringify(compactDeals(full));
  fs.writeFileSync(file, compact);
  const ko = (n) => `${Math.round(n / 1024)} Ko`;
  const gzAvant = zlib.gzipSync(brut).length;
  const gzApres = zlib.gzipSync(compact).length;
  console.log(`📦 deals.json compact : ${full.length} offres, ${ko(gzAvant)} → ${ko(gzApres)} compressé`);
} catch (e) {
  console.log(`⚠️  deals.json non compacté (${e.message}) : catalogue complet servi`);
}
