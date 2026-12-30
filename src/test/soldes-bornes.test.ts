import { describe, expect, it } from "vitest";
import { soldesEnCours } from "@/lib/selections.js";

const paris = (iso: string) => new Date(`${iso}+01:00`);

describe("Soldes d'hiver 2027 : 6 janvier 8 h → mardi 9 février inclus", () => {
  it("rien d'annoncé comme commencé avant 8 h le 6 janvier", () => {
    expect(soldesEnCours(paris("2027-01-06T07:59:59"))).toBeNull();
    expect(soldesEnCours(paris("2027-01-06T08:00:00"))?.fin).toBe("2027-02-09");
  });
  it("dernier jour inclus, retour au site habituel le 10 février à 0 h", () => {
    expect(soldesEnCours(paris("2027-02-09T23:59:59"))?.fin).toBe("2027-02-09");
    expect(soldesEnCours(paris("2027-02-10T00:00:00"))).toBeNull();
  });
});
