import { describe, expect, it } from "vitest";
import { etatCampagne, prochaineBascule } from "@/lib/campagne";
import { soldesEnCours } from "@/lib/selections.js";

// Heures de Paris (hiver, UTC+1) converties en instants UTC.
const paris = (iso: string) => new Date(`${iso}+01:00`);

describe("Soldes d'hiver 2027 : bornes exactes (6 janvier 8 h → mardi 9 février inclus)", () => {
  it("avant le lancement : 6 janvier 7 h 59 min 59 s (aucun texte « les soldes ont commencé »)", () => {
    expect(etatCampagne(paris("2027-01-06T07:59:59"))?.phase).toBe("avant");
    expect(soldesEnCours(paris("2027-01-06T07:59:59"))).toBeNull();
  });
  it("lancement à 8 h 00 min 00 s pile", () => {
    expect(etatCampagne(paris("2027-01-06T08:00:00"))?.phase).toBe("pendant");
    expect(soldesEnCours(paris("2027-01-06T08:00:00"))?.debut).toBe("2027-01-06");
  });
  it("dernier jour inclus : 9 février 23 h 59 min 59 s", () => {
    const e = etatCampagne(paris("2027-02-09T23:59:59"));
    expect(e).not.toBeNull();
    expect(soldesEnCours(paris("2027-02-09T23:59:59"))?.fin).toBe("2027-02-09");
  });
  it("retour au site habituel le 10 février à 0 h 00 min 00 s", () => {
    expect(etatCampagne(paris("2027-02-10T00:00:00"))).toBeNull();
    expect(soldesEnCours(paris("2027-02-10T00:00:00"))).toBeNull();
  });
  it("une page restée ouverte bascule au bon instant", () => {
    const avant = etatCampagne(paris("2027-01-06T07:59:00"));
    expect(prochaineBascule(avant, paris("2027-01-06T07:59:00"))).toBe(paris("2027-01-06T08:00:00").getTime());
    const fin = etatCampagne(paris("2027-02-09T23:00:00"));
    expect(prochaineBascule(fin, paris("2027-02-09T23:00:00"))).toBe(paris("2027-02-10T00:00:00").getTime());
  });
});
