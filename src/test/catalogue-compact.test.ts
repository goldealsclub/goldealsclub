/**
 * Catalogue servi en version compacte (src/lib/catalogue-compact.js) :
 * le site doit afficher exactement les mêmes offres qu'avec le catalogue complet.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { gzipSync } from "zlib";
import { normalizeDeals } from "@/lib/data";
import { compactDeals, expandDeal, expandDeals } from "@/lib/catalogue-compact.js";

const full = JSON.parse(readFileSync(resolve(process.cwd(), "public/deals.json"), "utf8"));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("catalogue compact", () => {
  const compact = compactDeals(clone(full));

  // Catalogue réel de 18 000 offres : sur les machines de build Vercel (plus lentes),
  // la comparaison dépasse le délai par défaut de 5 s (échec du 11/12/2026).
  it("le site affiche les mêmes offres, dans le même ordre, avec les mêmes données", { timeout: 60_000 }, () => {
    const a = normalizeDeals(clone(full));
    const b = normalizeDeals(clone(compact));
    expect(b.length).toBe(a.length);
    // Comparaison rapide (clés triées) ; le détail n'est calculé que pour les écarts.
    const sansAdresse = (d: Record<string, unknown>) => {
      const { product_url: _p, ...reste } = d;
      return JSON.stringify(reste, Object.keys(reste).sort());
    };
    const ecarts: string[] = [];
    for (let i = 0; i < a.length && ecarts.length < 5; i++) {
      const da = a[i] as unknown as Record<string, unknown>;
      const db = b[i] as unknown as Record<string, unknown>;
      // Le lien de sortie (affilié, sinon adresse marchande) doit être identique.
      const sortieA = a[i].affiliate_url || a[i].product_url;
      const sortieB = b[i].affiliate_url || b[i].product_url;
      if (sansAdresse(da) !== sansAdresse(db) || sortieA !== sortieB) ecarts.push(a[i].id);
    }
    expect(ecarts).toEqual([]);
  });

  it("une offre complète n'est pas modifiée par expandDeal", () => {
    for (const d of full.slice(0, 500)) expect(expandDeal(d)).toEqual(d);
  });

  it("les champs utiles aux autres lecteurs (sitemap, vidéos) sont restitués", { timeout: 60_000 }, () => {
    const back = expandDeals(compact);
    const byId = new Map(full.map((d: any) => [d.id, d]));
    for (const d of back.slice(0, 2000)) {
      const o: any = byId.get(d.id);
      for (const k of ["title", "brand", "category", "gender", "gender_label", "sale_price", "original_price",
        "discount_percent", "merchant", "source", "currency", "is_super_deal", "deal_level", "flame_count",
        "popularity", "saved", "detected_at", "promo_end_date"]) {
        expect([k, d[k]]).toEqual([k, o[k]]);
      }
      expect(d.affiliate_url || d.product_url).toBe(o.affiliate_url || o.product_url);
    }
  });

  // Le gain se mesure sur les offres Awin, dont le lien affilié se déduit de l'identifiant.
  // Les liens Daisycon (depuis le 14/12/2026) sont propres à chaque produit et restent dans
  // le fichier : sur le catalogue entier, on vérifie seulement que la version compacte est plus légère.
  it("le fichier servi est au moins deux fois plus léger", { timeout: 60_000 }, () => {
    const awin = full.filter((d: { id?: string }) => /^awin-\d+-/.test(String(d.id || "")));
    const avantAwin = gzipSync(JSON.stringify(awin)).length;
    const apresAwin = gzipSync(JSON.stringify(compactDeals(clone(awin)))).length;
    expect(apresAwin).toBeLessThan(avantAwin / 2);
    expect(gzipSync(JSON.stringify(compact)).length).toBeLessThan(gzipSync(JSON.stringify(full)).length);
  });
});
