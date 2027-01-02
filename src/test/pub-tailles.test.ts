import { describe, it, expect } from "vitest";
import { resumeTailles } from "@/components/soldes/PubSoldes";

describe("tailles de la vitrine pub", () => {
  it("Napapijri : XS, S, M gardés tels quels", () => {
    expect(resumeTailles(["XS", "S", "M"])?.texte).toBe("XS, S, M");
  });
  it("Puma : 15 pointures résumées sur une ligne, liste complète en infobulle", () => {
    const r = resumeTailles(["43", "47", "44", "44.5", "42", "35.5", "38", "37.5", "36", "38.5", "40", "46", "41", "45", "37"]);
    expect(r?.texte).toBe("du 35.5 au 47");
    expect(r?.n).toBe(15);
    expect(r?.complet.startsWith("35.5, 36, 37")).toBe(true);
  });
  it("aucune taille : rien", () => {
    expect(resumeTailles([])).toBeNull();
    expect(resumeTailles(undefined)).toBeNull();
  });
});
