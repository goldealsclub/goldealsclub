import { it, expect } from "vitest";
import fs from "node:fs";
import { expandDeal } from "@/lib/catalogue-compact.js";
import { analyserLien, lienPubliable } from "@/lib/affiliation.js";
it("chemins rapides (Awin, Daisycon) = analyse complète sur tout le catalogue", () => {
  const e = JSON.parse(fs.readFileSync("public/deals.json", "utf8")).map((x: any) => expandDeal(x));
  const diff = e.filter((d: any) => lienPubliable(d) !== (analyserLien(d).statut === "valide"));
  expect(diff.length).toBe(0);
  const d = e.find((x: any) => x.source === "daisycon");
  expect(lienPubliable({ ...d, affiliate_url: d.affiliate_url.replace("wi=460459", "wi=1") })).toBe(false);
  expect(lienPubliable({ ...d, id: "awin-D999-1" })).toBe(false);
  const double = { ...d, affiliate_url: d.affiliate_url.replace(/dl=[^&]*/, "dl=" + encodeURIComponent("click?url=" + encodeURIComponent("https://www.awin1.com/cread.php?x=1"))) };
  expect(analyserLien(double).statut).not.toBe("valide");
  expect(lienPubliable(double)).toBe(false);
}, 120000);
