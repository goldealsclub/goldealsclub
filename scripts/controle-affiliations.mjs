#!/usr/bin/env node
// Contrôle quotidien des liens d'affiliation (workflow « Catalogue quotidien », avant publication).
//
//   node scripts/controle-affiliations.mjs --catalogue /tmp/deals.json --premium public/premium.json \
//     --precedent public/affiliations.json --sortie public/affiliations.json --appliquer
//
// - Analyse 100 % des offres (catalogue + premium), tous réseaux : lien présent, réseau reconnu,
//   identifiant éditeur Goldeals Club, campagne cohérente avec la boutique, format, double
//   affiliation… (src/lib/affiliation.js). Aucun lien n'est suivi : aucun clic artificiel.
// - --appliquer : écarte de la publication les offres sans lien affilié valide (elles reviennent
//   automatiquement le jour où leur lien redevient valide, puisque le contrôle repart du flux).
//   Si trop d'offres sont concernées (flux cassé, règle trop stricte), le script s'arrête en
//   erreur SANS toucher au catalogue : le workflow échoue et le catalogue précédent reste en ligne.
// - Vérifie aussi le catalogue tel qu'il sera servi (compacté puis remis en forme par le site).
// - Écrit public/affiliations.json (tableau de bord « Santé des affiliations », alertes e-mail).
// - --test : contrôles du script lui-même, sans fichier.
import fs from "node:fs";
import { construireRapport, exclusionAcceptable, analyserCatalogue } from "../src/lib/sante-affiliations.js";
import { compactDeals, expandDeals, awinLinkFromId } from "../src/lib/catalogue-compact.js";
import { trouverOffrePub } from "../src/lib/pub-correspondance.js";

const args = process.argv.slice(2);
const opt = (n, d = null) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const lire = (f, d) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};

function test() {
  const ok = (c, m) => {
    if (!c) {
      console.error("ÉCHEC :", m);
      process.exit(1);
    }
  };
  const base = { title: "T", merchant: "JD Sports FR", source: "awin", sale_price: 50, original_price: 100, image_url: "https://x/a.jpg" };
  const cat = [
    { ...base, id: "awin-7322-1", affiliate_url: "https://www.awin1.com/pclick.php?p=1&a=2806680&m=7322" },
    { ...base, id: "awin-7322-2", affiliate_url: "https://www.jdsports.fr/p/2" },
    { ...base, id: "awin-7322-3", affiliate_url: "https://www.awin1.com/pclick.php?p=3&a=999&m=7322" },
    { ...base, id: "awin-7322-4", affiliate_url: "" },
  ];
  const r = construireRapport({ catalogue: cat, servies: expandDeals(compactDeals([cat[0], { ...cat[3], affiliate_url: "https://www.awin1.com/pclick.php?p=4&a=2806680&m=7322", image_url: "https://x/b.jpg" }])) });
  ok(r.resume.importees === 4, "importées");
  ok(r.resume.reparees === 1, "réparation du lien Awin manquant depuis l'identifiant");
  ok(r.resume.nonAffilies === 1 && r.resume.invalides === 1, "non affilié + éditeur incorrect");
  ok(r.niveau === "rouge", "éditeur incorrect = rouge");
  ok(r.resume.couverture === 100, "couverture des offres servies");
  ok(r.resume.couvertureAvantExclusion === 50, "couverture avant exclusion");
  ok(!exclusionAcceptable(r).ok, "50 % d'offres écartées : publication bloquée");
  console.log("controle-affiliations : tests OK");
}

if (args.includes("--test")) {
  test();
  process.exit(0);
}

const fCatalogue = opt("catalogue", "public/deals.json");
const fPremium = opt("premium", "public/premium.json");
const fSortie = opt("sortie", "public/affiliations.json");
const precedent = lire(opt("precedent", fSortie), null);
const catalogue = lire(fCatalogue, []);
const premium = lire(fPremium, []);
const stats = lire(opt("stats", "public/stats.json"), {});
const pubConfig = lire(opt("pub", "public/campagne/pub-soldes.json"), { offres: [] });
const appliquer = args.includes("--appliquer");

// Offres de la publicité en cours : contrôle prioritaire (budget publicitaire).
const idsPub = (pubConfig.offres || []).map((p) => trouverOffrePub(p, catalogue)?.id).filter(Boolean);
const pubAbsentes = (pubConfig.offres || []).filter((p) => !trouverOffrePub(p, catalogue)).map((p) => `${p.marque} ${p.nom} (${p.boutique})`);

// 1er passage : analyse, pour savoir quelles offres garder.
// (liste complète : le rapport, lui, ne garde que les premières anomalies pour rester léger)
const ecartees = new Set([...analyserCatalogue(catalogue).ecartees, ...analyserCatalogue(premium).ecartees].map((o) => o.id));
const gardees = catalogue
  .filter((o) => !ecartees.has(o.id))
  // Lien Awin réparé depuis l'identifiant (réparation officielle) : écrit dans le catalogue.
  .map((o) => (o.affiliate_url ? o : { ...o, affiliate_url: awinLinkFromId(o.id) }));
const premiumGardees = premium.filter((o) => !ecartees.has(o.id));

// 2e passage : le catalogue tel qu'il sera servi aux visiteurs (compaction incluse).
const servies = expandDeals(compactDeals(gardees));
const rapport = construireRapport({ catalogue, premium, servies, precedent, idsPub, pubAbsentes, maj: stats.maj || null });
const decision = exclusionAcceptable(rapport);
rapport.publication = appliquer ? (decision.ok ? "publié" : `bloqué : ${decision.raison}`) : "contrôle seul";

fs.writeFileSync(fSortie, JSON.stringify(rapport, null, 1));
const r = rapport.resume;
console.log(`Affiliations : ${r.importees} offres analysées, ${r.valides}/${r.publiees} servies avec lien valide (${r.couverture} %), ` +
  `avant exclusion ${r.couvertureAvantExclusion} %, ${r.ecartees} écartée(s), ${r.reparees} réparée(s), niveau ${rapport.niveau}`);
for (const m of rapport.motifs) console.log(`${m.niveau === "rouge" ? "::error::" : "::warning::"}Affiliations : ${m.texte}`);

if (appliquer) {
  if (!decision.ok) {
    console.log(`::error::${decision.raison}`);
    process.exit(3);
  }
  if (ecartees.size || r.reparees) {
    fs.writeFileSync(fCatalogue, JSON.stringify(gardees));
    if (premiumGardees.length !== premium.length) fs.writeFileSync(fPremium, JSON.stringify(premiumGardees, null, 1));
    console.log(`::notice::Affiliations : ${ecartees.size} offre(s) écartée(s) de la publication, ${r.reparees} lien(s) réparé(s)`);
  }
  if (r.serviesInvalides > 0) {
    console.log("::error::Des offres servies n'ont pas de lien valide après compaction : publication arrêtée");
    process.exit(4);
  }
}
