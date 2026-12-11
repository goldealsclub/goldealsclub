import { describe, it, expect } from "vitest";
import { messageErreurAuth } from "@/lib/auth-erreurs";

describe("messageErreurAuth", () => {
  it("traduit les erreurs Supabase courantes", () => {
    expect(messageErreurAuth({ message: "Invalid login credentials" })).toMatch(/incorrect/);
    expect(messageErreurAuth({ message: "Email not confirmed" })).toMatch(/confirmée/);
    expect(messageErreurAuth({ message: "User already registered" })).toMatch(/existe déjà/);
    expect(messageErreurAuth({ message: "Password should be at least 6 characters." })).toMatch(/6 caractères/);
    expect(messageErreurAuth({ message: "email rate limit exceeded" })).toMatch(/Patientez/);
    expect(messageErreurAuth({ message: "Failed to fetch" })).toMatch(/réseau/);
  });
  it("ne montre jamais un message anglais brut", () => {
    expect(messageErreurAuth({ message: "Something odd happened" })).toBe("Une erreur est survenue. Réessayez dans un instant.");
    expect(messageErreurAuth(null)).toMatch(/erreur/);
  });
});
