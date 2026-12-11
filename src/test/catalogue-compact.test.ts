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

  it("le site affiche les mêmes offres, dans le même ordre, avec les mêmes données", () => {
    const a = normalizeDeals(clone(full));
    const b = normalizeDeals(clone(compact));
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) {
      const { product_url: pa, ...ra } = a[i] as any;
      const { product_url: pb, ...rb } = b[i] as any;
      expect(rb).toEqual(ra);
      // Le lien de sortie (affilié, sinon adresse marchande) est identique.
      expect(b[i].affiliate_url || pb).toBe(a[i].affiliate_url || pa);
    }
  });

  it("une offre complète n'est pas modifiée par expandDeal", () => {
    for (const d of full.slice(0, 500)) expect(expandDeal(d)).toEqual(d);
  });

  it("les champs utiles aux autres lecteurs (sitemap, vidéos) sont restitués", () => {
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

  it("le fichier servi est au moins deux fois plus léger", () => {
    const avant = gzipSync(JSON.stringify(full)).length;
    const apres = gzipSync(JSON.stringify(compact)).length;
    expect(apres).toBeLessThan(avant / 2);
  });
});
