import { describe, it, expect } from "vitest";
import { decider, RETARD_PROLONGE_MS, FIN_VERIFICATION_SOLDES } from "@/lib/catalogue-soldes";
import { controlerOffresPub, controleLien } from "../../api/_lib/controle-pub.js";
import { controleCatalogue } from "../../api/_lib/alerte-envoi.js";

/** Ouverture des soldes (6 janvier 2027, 8 h à Paris) : quand la vitrine peut-elle montrer des offres ? */
const OUVERTURE = Date.parse("2027-01-06T07:00:00Z");
const h = (heurePrais: string) => Date.parse(`2027-01-06T${heurePrais}:00+01:00`);
const neuf = { debut: "2027-01-06T07:02:10Z", maj: "2027-01-06T08:12+00:00", offres: 16800, offres_servies: 16790 };
const nuit = { debut: "2027-01-06T01:21:00Z", maj: "2027-01-06T02:30+00:00", offres: 16700, offres_servies: 16700 };

describe("vitrine des soldes à partir de 8 h", () => {
  it("avant 8 h (5 janvier 23 h 59, 6 janvier 7 h 59) : rien à vérifier, la vitrine de nuit reste", () => {
    expect(decider(nuit, { offres: 16700, lu: 0 }, Date.parse("2027-01-05T23:59:00+01:00")).etat).toBe("hors");
    expect(decider(nuit, { offres: 16700, lu: 0 }, h("07:59")).etat).toBe("hors");
  });
  it("8 h avec le catalogue de la nuit : attente (aucun ancien prix affiché)", () => {
    expect(decider(nuit, { offres: 16700, lu: h("07:30") }, h("08:00")).etat).toBe("attente");
  });
  it("8 h, catalogue indisponible (stats.json illisible) : attente", () => {
    expect(decider(null, { offres: 16700, lu: h("07:30") }, h("08:00")).etat).toBe("attente");
  });
  it("catalogue incomplet (panne de flux) : attente", () => {
    expect(decider({ ...neuf, offres: 900, offres_servies: 900 }, { offres: 900, lu: h("09:20") }, h("09:20")).etat).toBe("attente");
  });
  it("catalogue publié pendant la visite : rechargement demandé, puis vitrine ouverte", () => {
    const avant = decider(neuf, { offres: 16700, lu: h("07:30") }, h("09:16"));
    expect(avant).toMatchObject({ etat: "attente", recharger: true });
    expect(decider(neuf, { offres: 16790, lu: h("09:16") }, h("09:16")).etat).toBe("pret");
  });
  it("horloge de l'appareil en retard : le fichier rechargé pour cette version suffit", () => {
    expect(decider(neuf, { offres: 16790, lu: h("08:50"), version: neuf.maj }, h("08:50")).etat).toBe("pret");
  });
  it("même nombre d'offres mais fichier lu avant la publication : rechargé quand même", () => {
    expect(decider(neuf, { offres: 16790, lu: h("09:00") }, h("09:16"))).toMatchObject({ etat: "attente", recharger: true });
  });
  it("retard prolongé (après 10 h 30) : message adapté", () => {
    expect(decider(nuit, { offres: 16700, lu: h("07:30") }, OUVERTURE + RETARD_PROLONGE_MS + 60000).etat).toBe("retard");
  });
  it("à partir du 9 janvier : plus de vérification", () => {
    expect(decider(nuit, { offres: 1, lu: 0 }, FIN_VERIFICATION_SOLDES).etat).toBe("hors");
  });
  it("même contrôle que l'alerte e-mail (nombre exact d'offres servies)", () => {
    expect(controleCatalogue(neuf, { ouverture: OUVERTURE, nbOffresServies: 16790 }).ok).toBe(true);
    expect(controleCatalogue(neuf, { ouverture: OUVERTURE, nbOffresServies: 16800 }).ok).toBe(false);
  });
});

describe("les 5 offres de la pub contre le catalogue", () => {
  const config = { offres: [
    { id: "awin-122628-1", role: "vedette", image: "/campagne/pub/nb.webp", marque: "New Balance", nom: "2010", boutique: "Snipes", prix: 70, ancien: 159.99 },
    { id: "awin-D17002-404486_x", cle: "awin-D17002-404486_", role: "offre", image: "/campagne/pub/puma.webp", marque: "Puma", nom: "Caven III", boutique: "Puma", prix: 34, ancien: 53 },
  ] };
  const nb = { id: "awin-122628-1", brand: "New Balance", title: "2010", merchant: "Snipes EU", sale_price: 70, original_price: 159.99, sizes: ["42"], image_url: "x", affiliate_url: "https://www.awin1.com/pclick.php?p=1&a=2806680&m=122628" };
  const puma = { id: "awin-D17002-404486_y", brand: "PUMA", title: "PUMA Sneakers Caven III", merchant: "Puma FR", sale_price: 34, original_price: 53, sizes: ["41"], image_url: "x", affiliate_url: "https://jf79.net/c/?si=17002&li=1&wi=460459&pid=a" };
  const images = new Map([["/campagne/pub/nb.webp", true], ["/campagne/pub/puma.webp", true]]);

  it("tout correspond : pub activable", () => {
    const r = controlerOffresPub({ offres: [config.offres[0]] }, [nb], { imagesPub: images });
    expect(r.niveau).toBe("ok");
    expect(r.pret).toBe(true);
  });
  it("prix de référence Puma FR incertain (53 € → 56 €, 65 € sur puma.com) : à confirmer, jamais « prêt » sans réserve", () => {
    const r = controlerOffresPub(config, [nb, puma], { imagesPub: images });
    expect(r.niveau).toBe("attention");
    const p = r.lignes[1].points.find((x: { sujet: string }) => x.sujet === "Prix initial");
    expect(p.niveau).toBe("attention");
  });
  it("prix en hausse : bloquant (la vidéo montrerait un prix plus bas que la réalité)", () => {
    const r = controlerOffresPub(config, [{ ...nb, sale_price: 79.99 }, puma], { imagesPub: images });
    expect(r.lignes[0].niveau).toBe("bloquant");
    expect(r.pret).toBe(false);
  });
  it("prix en baisse : conforme", () => {
    expect(controlerOffresPub(config, [{ ...nb, sale_price: 65 }, puma], { imagesPub: images }).lignes[0].niveau).toBe("ok");
  });
  it("rupture (absente du catalogue) : bloquant", () => {
    expect(controlerOffresPub(config, [puma], { imagesPub: images }).lignes[0].niveau).toBe("bloquant");
  });
  it("autre boutique ou visuel introuvable : bloquant", () => {
    expect(controlerOffresPub(config, [{ ...nb, merchant: "Courir" }, puma], { imagesPub: images }).lignes[0].niveau).toBe("bloquant");
    expect(controlerOffresPub(config, [nb, puma], { imagesPub: new Map([["/campagne/pub/nb.webp", false]]) }).lignes[0].niveau).toBe("bloquant");
  });
  it("liens d'affiliation : éditeur et boutique vérifiés, jamais suivis", () => {
    expect(controleLien(nb).niveau).toBe("ok");
    expect(controleLien({ ...nb, affiliate_url: "https://www.awin1.com/pclick.php?p=1&a=999&m=122628" }).niveau).toBe("bloquant");
    expect(controleLien(puma).niveau).toBe("ok");
    expect(controleLien({ ...puma, affiliate_url: "https://jf79.net/c/?si=99&wi=460459" }).niveau).toBe("bloquant");
  });
});
