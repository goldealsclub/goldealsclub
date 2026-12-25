import { describe, it, expect } from "vitest";
import { calculer, lireRequete } from "../../api/_lib/reseaux-core.js";

// Jeu de données : 2 jours suivis (7 et 8 décembre), « maintenant » = 8/12 à 15 h (Paris).
const MAINTENANT = Date.parse("2026-12-08T14:00:00Z");
const pub = (reseau: string, id: string, date: string, theme: string, c: Record<string, number | null> = {}) => ({
  reseau, id, date, theme, titre: `La sélection ${theme} du jour`, lien: `https://ex/${id}`, enLigne: true,
  vues: null, likes: null, commentaires: null, partages: null, enregistrements: null, ...c,
});
const THEMES = ["sneakers", "vetements", "accessoires", "enfants"];
const publications = [
  // 7/12 : tout publié partout
  ...["facebook", "instagram", "tiktok", "youtube", "telegram"].flatMap((r) => THEMES.map((t, i) =>
    pub(r, `${r}-7-${t}`, `2026-12-07T07:0${i}:00Z`, t,
      r === "tiktok" ? { vues: 100, likes: 5, commentaires: 1, partages: 0, enregistrements: 0 }
        : r === "youtube" ? { vues: 50, likes: 1, commentaires: 0 }
        : r === "telegram" ? { vues: 3 }
        : { likes: 1, commentaires: 0 }))),
  // 8/12 : Telegram sans « enfants », Instagram en double sur « accessoires »
  ...["facebook", "instagram", "tiktok", "youtube", "telegram"].flatMap((r) => THEMES.filter((t) => !(r === "telegram" && t === "enfants")).map((t, i) =>
    pub(r, `${r}-8-${t}`, `2026-12-08T02:0${i}:00Z`, t, r === "tiktok" ? { vues: 10, likes: 1, commentaires: 0, partages: 0, enregistrements: 0 } : r === "youtube" ? { vues: 5, likes: 0, commentaires: 0 } : r === "telegram" ? { vues: 1 } : { likes: 0, commentaires: 0 }))),
  pub("instagram", "instagram-8-accessoires-bis", "2026-12-08T02:09:00Z", "accessoires", { likes: 0, commentaires: 0 }),
];
const doc = {
  maj: "2026-12-08T13:30:00Z",
  abonnes: [
    { t: "2026-12-06T22:00:00Z", facebook: 1, instagram: 3, tiktok: 4, youtube: 2, telegram: 2 },
    { t: "2026-12-08T12:00:00Z", facebook: 1, instagram: 2, tiktok: 6, youtube: 2, telegram: 2 },
  ],
  publications,
  sante: { meta: { valide: true, accesDonneesJusquau: "2026-12-20T00:00:00Z" }, zernio: [{ reseau: "tiktok", actif: true }], permissionsManquantes: [{ reseau: "facebook", permission: "read_insights" }], erreurs: [] },
};
const run = (q: Record<string, string>) => calculer(doc, lireRequete(q), MAINTENANT);

describe("réseaux sociaux : chiffres de la période", () => {
  it("compte les publications et additionne les compteurs par réseau", () => {
    const r = run({ periode: "perso:2026-12-07:2026-12-08" });
    const tk = r.parReseau.find((x: { reseau: string }) => x.reseau === "tiktok");
    expect(tk.publications).toBe(8);
    expect(tk.vues).toBe(440);
    expect(tk.likes).toBe(24);
    expect(r.total.publications).toBe(40); // 20 + 19 + 1 doublon
  });
  it("vues Facebook/Instagram non disponibles : null, jamais 0", () => {
    const r = run({ periode: "j7" });
    const fb = r.parReseau.find((x: { reseau: string }) => x.reseau === "facebook");
    expect(fb.vues).toBeNull();
    expect(fb.vuesDisponibles).toBe(false);
    expect(r.serie.every((t: Record<string, unknown>) => t.facebook === null)).toBe(true);
  });
  it("taux d'engagement calculé seulement là où les vues sont connues", () => {
    const r = run({ periode: "perso:2026-12-07:2026-12-07" });
    const tk = r.parReseau.find((x: { reseau: string }) => x.reseau === "tiktok");
    expect(tk.engagement).toBe(6); // (20 + 4) / 400
  });
  it("abonnés : variation depuis le début de la période quand un relevé existe", () => {
    const r = run({ periode: "perso:2026-12-07:2026-12-08" });
    expect(r.parReseau.find((x: { reseau: string }) => x.reseau === "tiktok").variationAbonnes).toBe(2);
    expect(run({ periode: "perso:2026-12-01:2026-12-08" }).parReseau[0].variationAbonnes).toBeNull(); // pas de relevé avant le 1er
  });
  it("pas de comparaison avant le début du suivi", () => {
    expect(run({ periode: "j7" }).periode.comparable).toBe(false);
    expect(run({ periode: "j7" }).total.precedent).toBeNull();
  });
  it("filtres réseau et thème sur la liste des publications", () => {
    const r = run({ periode: "perso:2026-12-07:2026-12-08", rs_reseau: "youtube", rs_theme: "enfants" });
    expect(r.publications.total).toBe(2);
    expect(r.publications.lignes.every((p: { reseau: string; theme: string }) => p.reseau === "youtube" && p.theme === "enfants")).toBe(true);
  });
  it("tri par vues", () => {
    const v = run({ periode: "perso:2026-12-07:2026-12-08", rs_tri: "vues" }).publications.lignes.map((p: { vues: number | null }) => p.vues ?? -1);
    expect(v).toEqual([...v].sort((a, b) => b - a));
  });
});

describe("réseaux sociaux : suivi des publications et alertes", () => {
  it("repère la vidéo manquante et le doublon du jour", () => {
    const r = run({ periode: "perso:2026-12-07:2026-12-08" });
    const auj = r.suivi.find((l: { jour: string }) => l.jour === "2026-12-08");
    expect(auj.reseaux.telegram).toMatchObject({ etat: "incomplet", manquants: ["enfants"] });
    expect(auj.reseaux.instagram).toMatchObject({ etat: "doublon", doublons: ["accessoires"] });
    expect(auj.reseaux.tiktok.etat).toBe("ok");
    const codes = r.alertes.map((a: { code: string; reseau?: string }) => `${a.code}:${a.reseau || ""}`);
    expect(codes).toContain("publication_manquante:telegram");
    expect(codes).toContain("doublon:instagram");
    expect(codes).toContain("acces_meta_expire:");
    expect(codes).toContain("abonnes_en_baisse:instagram");
  });
  it("Telegram sans thème dans la légende : thème repris de la même vidéo publiée ailleurs le même jour", () => {
    const sansTheme = { ...doc, publications: doc.publications.map((p) => (p.reseau === "telegram" ? { ...p, theme: null } : p)) };
    const r = calculer(sansTheme, lireRequete({ periode: "perso:2026-12-07:2026-12-08" }), MAINTENANT);
    const j7 = r.suivi.find((l: { jour: string }) => l.jour === "2026-12-07");
    expect(j7.reseaux.telegram.etat).toBe("ok");
  });
  it("carrousel photos Instagram (lien /p/) : pas compté comme vidéo en double", () => {
    const carrousel = { ...pub("instagram", "ig-7-carrousel", "2026-12-07T07:10:00Z", "sneakers", { likes: 0, commentaires: 0 }), lien: "https://www.instagram.com/p/AbC123/" };
    const r = calculer({ ...doc, publications: [...doc.publications, carrousel] }, lireRequete({ periode: "perso:2026-12-07:2026-12-08" }), MAINTENANT);
    const j7 = r.suivi.find((l: { jour: string }) => l.jour === "2026-12-07");
    expect(j7.reseaux.instagram.etat).toBe("ok");
  });
  it("le matin, une journée pas encore publiée est « en attente », pas « absente »", () => {
    const matin = Date.parse("2026-12-09T05:00:00Z"); // 6 h à Paris
    const r = calculer(doc, lireRequete({ periode: "aujourdhui" }), matin);
    expect(r.suivi[0].reseaux.tiktok.etat).toBe("en_attente");
    expect(r.alertes.some((a: { code: string }) => a.code === "rien_publie_aujourdhui")).toBe(false);
  });
  it("l'après-midi, rien publié aujourd'hui = alerte critique", () => {
    const apresMidi = Date.parse("2026-12-09T13:00:00Z");
    const r = calculer({ ...doc, maj: "2026-12-09T12:00:00Z" }, lireRequete({ periode: "aujourdhui" }), apresMidi);
    expect(r.alertes[0]).toMatchObject({ niveau: "critique", code: "rien_publie_aujourdhui" });
  });
  it("collecte trop ancienne signalée", () => {
    const r = calculer(doc, lireRequete({ periode: "j7" }), Date.parse("2026-12-09T08:00:00Z"));
    expect(r.alertes.some((a: { code: string }) => a.code === "collecte_ancienne")).toBe(true);
  });
});
