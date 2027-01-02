import { describe, it, expect } from "vitest";
import { pageOffre } from "../../api/page-offre.js";
import { sansReferenceIncertaine, referenceIncertaine } from "@/lib/reference-prix.js";
import { messagePartage } from "@/lib/partage";

const MODELE = `<!doctype html><html><head><title>x</title>
<meta name="description" content="d" />
<meta property="og:title" content="t" />
<meta property="og:description" content="d" />
<meta property="og:image" content="i" />
<meta property="og:url" content="u" />
<meta name="twitter:title" content="t" />
<meta name="twitter:description" content="d" />
<meta name="twitter:image" content="i" />
</head><body><div id="root"></div></body></html>`;

describe("aperçus de partage : caractères spéciaux (02/01/2027)", () => {
  const drm = { id: "awin-D15138-190665591743", title: "Dr. Martens Jorge II « Cuir » & Daim $& $1 $'", brand: "Dr. Martens", merchant: "Dr. Martens FR", sale_price: 139, original_price: 199, discount_percent: 30,
    image_url: "https://cdn.media.amplience.net/i/drmartens/NX_31060362.80.png?$medium$&bg=rgb(226%2C216%2C202)", category: "sneakers", affiliate_url: "https://lt45.net/c/?si=15138&li=1&wi=460459&ws=&dl=x" };
  const html = pageOffre(MODELE, drm);
  it("aucun fragment technique avant l'en-tête ni balise recopiée", () => {
    const avantBody = html.slice(0, html.indexOf("<body>"));
    expect(html.indexOf("amp;bg=")).toBeGreaterThan(html.indexOf('<meta property="og:image"') - 1);
    expect(html.split('<meta property="og:image"').length - 1).toBe(1);
    expect(html.split('<meta name="twitter:image"').length - 1).toBe(1);
    expect(html.split("<title>").length - 1).toBe(1);
    expect(avantBody).toContain('content="https://cdn.media.amplience.net/i/drmartens/NX_31060362.80.png?$medium$&amp;bg=rgb(226%2C216%2C202)"');
    expect(html.slice(html.indexOf("<body>"))).not.toMatch(/amp;bg=|<meta /);
  });
  it("échappement du titre sans double encodage", () => {
    expect(html).toContain("&amp; Daim $&amp; $1 $'");
    expect(html).not.toContain("&amp;amp;");
  });
});

describe("prix de référence incertain : même règle partout", () => {
  const puma = { id: "awin-D17002-404486_09_4070032660509", title: "PUMA Sneakers Caven III Unisexe", brand: "PUMA", merchant: "Puma FR", sale_price: 34, original_price: 56, discount_percent: 39, image_url: "https://x/p.jpg", category: "sneakers" };
  it("Caven III : ni prix barré ni remise (fiche, partage, aperçus)", () => {
    const d = sansReferenceIncertaine(puma);
    expect(d.original_price).toBeNull();
    const m = messagePartage(d, "u", "fr");
    expect(m).not.toMatch(/au lieu de|%/);
    const html = pageOffre(MODELE, d);
    expect(html).not.toMatch(/56|39 %|-39/);
  });
  it("les autres Puma gardent leur remise", () => {
    expect(referenceIncertaine("awin-D17002-392290_04_38")).toBeNull();
  });
});
