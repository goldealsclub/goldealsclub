#!/usr/bin/env node
/** Diagnostic : annonceurs Awin ayant un flux pour la France, par statut d'adhésion (clé jamais affichée). */
const KEY = process.env.AWIN_API_KEY;
const PUBLISHER = process.env.AWIN_PUBLISHER_ID || "2806680";
let text = "";
for (const url of [
  `https://ui.awin.com/productdata-darwin-download/publisher/${PUBLISHER}/${KEY}/1/feedList`,
  `https://productdata.awin.com/datafeed/list/apikey/${KEY}`,
]) {
  try { const r = await fetch(url); if (!r.ok) continue; const t = await r.text(); if (t.includes("Feed ID")) { text += t + "\n"; } } catch {}
}
const rows = []; let row = [], cur = "", q = false;
for (let i = 0; i < text.length; i++) { const c = text[i];
  if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
  else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; }
  else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.length > 1) rows.push(row); row = []; }
  else cur += c; }
let head = null; const adv = new Map();
for (const r of rows) {
  if (r.some((x) => /feed id/i.test(x))) { head = r.map((h) => h.trim().toLowerCase()); continue; }
  if (!head) continue;
  const g = (n) => (r[head.findIndex((h) => h.includes(n))] || "").trim();
  const lang = g("language").toLowerCase(), region = g("primary region").toUpperCase();
  if (!lang.startsWith("fr") && region !== "FR") continue;
  const id = g("advertiser id"); const e = adv.get(id) || { name: g("advertiser name"), status: g("membership").toLowerCase(), vertical: g("vertical"), n: 0, region };
  e.n += Number(g("no of products")) || 0; adv.set(id, e);
}
const by = {};
for (const [id, e] of adv) (by[e.status] ||= []).push(`${e.name} (${id}, ${e.vertical || "?"}, ${e.n} produits)`);
for (const [s, l] of Object.entries(by)) {
  console.log(`STATUT ${s} : ${l.length}`);
  l.sort();
  for (let i = 0; i < l.length; i += 8) console.log(`${s} | ` + l.slice(i, i + 8).join(" ; "));
}
