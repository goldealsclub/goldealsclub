/**
 * Contrôle du site public tel qu'un visiteur des publicités le voit (téléphone et ordinateur), dans un vrai navigateur.
 * Utilisé par controle-lancement.mjs. Rien n'est cliqué vers les boutiques (aucun clic d'affiliation) ; les requêtes vers
 * d'autres sites que goldealsclub.com (Meta, Awin, Daisycon, boutiques…) sont bloquées ; le robot n'est pas compté dans
 * l'audience (navigateur « headless », écarté par api/evt.js).
 *
 * export async function controleSite({ site, liens, sortie, ouverte }) → [{ niveau, sujet, detail }]
 *   ouverte : true si la campagne doit être visible (après le 6 janvier 8 h, heure de Paris)
 */
import fs from "fs";
import path from "path";

export async function controleSite({ site, liens, sortie, ouverte, titre, simule }) {
  let chromium;
  try { ({ chromium } = await import("playwright")); } catch { return [{ niveau: "🟠", sujet: "site sur téléphone et ordinateur", detail: "navigateur de contrôle indisponible : non vérifié" }]; }
  const res = [];
  let browser;
  try {
    // Google Chrome du serveur de contrôle (présent sur les machines GitHub), sinon le navigateur de Playwright
    browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  } catch (e) {
    return [{ niveau: "🟠", sujet: "site sur téléphone et ordinateur", detail: `navigateur de contrôle indisponible (${e.message.split("\n")[0].slice(0, 80)}) : non vérifié` }];
  }
  const hote = new URL(site).hostname.replace(/^www\./, "");
  const appareils = [
    ["téléphone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ["ordinateur", { viewport: { width: 1440, height: 900 } }],
  ];
  try {
    for (const [src, url] of liens) {
      for (const [nom, opts] of appareils) {
        if (nom === "ordinateur" && src !== "pub_instagram") continue; // un seul passage ordinateur suffit
        const ctx = await browser.newContext({ ...opts, locale: "fr-FR", timezoneId: "Europe/Paris" });
        await ctx.route("**/*", (r) => {
          const h = new URL(r.request().url()).hostname.replace(/^www\./, "");
          return h === hote || h.endsWith(`.${hote}`) ? r.continue() : r.abort();
        });
        const page = await ctx.newPage();
        if (simule) await page.clock.setFixedTime(simule);
        const erreurs = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        try {
          const rep = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
          await page.waitForTimeout(6000);
          const e = await page.evaluate(() => {
            const r = (s) => { const x = document.querySelector(s); if (!x) return null; const b = x.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; };
            return {
              rubrique: !!document.querySelector(".sd-pub"), titre: document.querySelector(".sd-pub-h2")?.textContent?.trim() || null,
              cartes: [...document.querySelectorAll(".sd-pub-carte")].map((c) => c.getAttribute("data-etat")),
              vedette: r(".sd-pub-carte--vedette .sd-pub-photo img"), prix: r(".sd-pub-carte--vedette .sd-pub-prix"), bouton: r(".sd-pub-carte--vedette .sd-pub-voir"),
              cookies: r('[aria-label="Consentement aux cookies"]'), choix: document.querySelectorAll('[aria-label="Consentement aux cookies"] button').length,
              debord: document.documentElement.scrollWidth - window.innerWidth, h: window.innerHeight, source: sessionStorage.getItem("goldeals_source"),
            };
          });
          const fichier = `site-${src}-${nom}.jpg`;
          if (sortie) await page.screenshot({ path: path.join(sortie, fichier), type: "jpeg", quality: 70 });
          const sujet = `${src.replace("pub_", "lien ")} · ${nom}`;
          if (!rep || rep.status() >= 400) { res.push({ niveau: "🔴", sujet, detail: `HTTP ${rep?.status()}` }); }
          else if (!ouverte) {
            res.push({ niveau: e.rubrique ? "🟠" : "🟢", sujet, detail: e.rubrique ? "rubrique déjà visible avant l'ouverture" : `page /soldes servie, rubrique pas encore affichée (normal avant 8 h) · source retenue : ${e.source}` });
          } else {
            const vue = (b) => b && b.top >= 0 && b.bottom <= e.h;
            const cache = (b) => b && e.cookies && b.bottom > e.cookies.top;
            const ok = e.rubrique && e.cartes.length === 5 && vue(e.vedette) && vue(e.prix) && vue(e.bouton) && !cache(e.bouton) && e.debord <= 1 && e.source === src && !erreurs.length;
            const epuisees = e.cartes.filter((x) => x === "indisponible").length;
            res.push({ niveau: !e.rubrique ? "🔴" : ok && !epuisees ? "🟢" : "🟠", sujet,
              detail: `${e.rubrique ? `rubrique « ${e.titre} »` : "rubrique ABSENTE"} · ${e.cartes.length} cartes${epuisees ? ` dont ${epuisees} épuisée(s)` : ""} · offre vedette, prix et bouton ${vue(e.vedette) && vue(e.prix) && vue(e.bouton) ? "visibles dès l'arrivée" : "PAS tous visibles à l'arrivée"}${cache(e.bouton) ? " · bouton caché par le bandeau cookies" : ""} · bandeau cookies ${e.cookies ? `${e.choix} choix` : "absent"} · source ${e.source || "PERDUE"}${e.debord > 1 ? ` · débord horizontal ${e.debord} px` : ""}${erreurs.length ? ` · erreur : ${erreurs[0].slice(0, 80)}` : ""} · capture ${fichier}` });
          }
          if (titre && e.rubrique && e.titre && e.titre.toLowerCase() !== titre.toLowerCase()) res.push({ niveau: "🟠", sujet: `${sujet} · titre`, detail: `« ${e.titre} » au lieu de « ${titre} »` });
        } catch (err) {
          res.push({ niveau: "🟠", sujet: `${src} · ${nom}`, detail: `page non chargée par le navigateur de contrôle (${err.message.slice(0, 80)}) : non vérifié` });
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
  return res;
}
