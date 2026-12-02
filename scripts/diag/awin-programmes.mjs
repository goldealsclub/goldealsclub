#!/usr/bin/env node
/**
 * Liste les annonceurs Awin qui ont un flux produits en France, avec le statut
 * d'adhésion de Goldeals Club (inscrit / non inscrit / en attente…).
 * Sert à repérer les partenariats à demander : sans flux produits, un annonceur
 * ne peut pas alimenter le site automatiquement.
 *
 * Secret : AWIN_API_KEY (clé des flux produits). La clé n'est jamais affichée.
 * Sortie : tableau texte + awin-programmes.csv
 */
import fs from "fs";

const KEY = process.env.AWIN_API_KEY;
if (!KEY) { console.error("AWIN_API_KEY manquant"); process.exit(1); }

const r = await fetch(`https://productdata.awin.com/datafeed/list/apikey/${KEY}`);
if (!r.ok) { console.error(`Liste des flux Awin → HTTP ${r.status}`); process.exit(1); }
const text = await r.text();

// CSV avec guillemets
const rows = [];
let row = [], cur = "", q = false;
for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (q) {
    if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
    else if (c === '"') q = false;
    else cur += c;
  } else if (c === '"') q = true;
  else if (c === ",") { row.push(cur); cur = ""; }
  else if (c === "\n" || c === "\r") {
    if (c === "\r" && text[i + 1] === "\n") i++;
    row.push(cur); cur = "";
    if (row.length > 1) rows.push(row);
    row = [];
  } else cur += c;
}
if (cur || row.length) { row.push(cur); rows.push(row); }

const head = rows.shift().map((h) => h.trim().toLowerCase());
const col = (name) => head.findIndex((h) => h.includes(name));
const I = {
  id: col("advertiser id"), name: col("advertiser name"), region: col("primary region"),
  status: col("membership"), lang: col("language"), vertical: col("vertical"),
  products: col("no of products"), feed: col("feed id"),
};
console.log(`Colonnes : ${head.join(" | ")}`);
console.log(`Flux listés : ${rows.length}`);

const FASHION = /(fashion|apparel|cloth|shoe|footwear|sport|outdoor|accessor|mode|vêtement|chaussure|jewel|bag)/i;
const byAdv = new Map();
for (const r of rows) {
  const region = (r[I.region] || "").trim();
  const lang = (r[I.lang] || "").trim().toLowerCase();
  if (region !== "FR" && !lang.startsWith("fr")) continue;
  const id = r[I.id];
  const cur = byAdv.get(id) || {
    id, name: r[I.name], region, status: r[I.status], verticals: new Set(), products: 0, feeds: 0,
  };
  cur.verticals.add(r[I.vertical]);
  cur.products += Number(r[I.products]) || 0;
  cur.feeds += 1;
  byAdv.set(id, cur);
}

const all = [...byAdv.values()].map((a) => ({ ...a, verticals: [...a.verticals].join(" / ") }));
const relevant = all.filter((a) => FASHION.test(a.verticals) || FASHION.test(a.name));
relevant.sort((a, b) => (a.status > b.status ? 1 : a.status < b.status ? -1 : b.products - a.products));

const statuses = [...new Set(all.map((a) => a.status))];
console.log(`Annonceurs avec flux FR : ${all.length} — statuts : ${statuses.join(", ")}`);
console.log(`Dont mode / sport / chaussures : ${relevant.length}\n`);
for (const a of relevant) {
  console.log(`${a.status.padEnd(12)} ${String(a.id).padEnd(7)} ${a.name.slice(0, 40).padEnd(40)} ${String(a.products).padStart(7)} produits  ${a.verticals.slice(0, 60)}`);
}

const csv = ["statut,advertiser_id,annonceur,region,produits,flux,secteurs"]
  .concat(all.map((a) => [a.status, a.id, a.name, a.region, a.products, a.feeds, a.verticals]
    .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")))
  .join("\n");
fs.writeFileSync("awin-programmes.csv", csv);
