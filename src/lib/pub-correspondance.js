// Retrouver une offre de la pub dans le catalogue (site : src/lib/pub-soldes.ts ; tableau de bord :
// api/_lib/controle-pub.js). Par identifiant exact, puis par début d'identifiant stable (« cle »), puis —
// pour les offres Daisycon dont l'identifiant porte la taille (…D8B003 → …D8B002, même article, même
// couleur) — par le même article dans une autre taille, à condition que la marque, le nom du modèle et
// le prix restent ceux de la pub. Le 31/12/2026, la veste Superdry de la pub avait ainsi changé de
// référence de taille dans le flux et apparaissait à tort « épuisée ».
const norme = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

export function trouverOffrePub(pub, deals, parId = null) {
  const exact = parId ? parId.get(pub.id) : deals.find((d) => d.id === pub.id);
  if (exact) return exact;
  if (pub.cle) { const c = deals.find((d) => String(d.id).startsWith(pub.cle)); if (c) return c; }
  // Superdry : référence + coloris, puis la taille (3 caractères). Puma (02/01/2027) : « article_coloris_EAN »,
  // l'EAN change avec la taille représentée (Caven III : …660578 dans la pub, …660509 dans le catalogue).
  const puma = String(pub.id).match(/^(awin-D\d+-\d+_\d+_)\d{8,14}$/);
  if (puma) {
    const mots = norme(pub.nom).split(" ").filter((x) => x.length > 1);
    const c = deals.filter((d) => String(d.id).startsWith(puma[1]) && norme(d.brand) === norme(pub.marque) && mots.every((x) => norme(d.title).includes(x)));
    c.sort((a, b) => Number(a.sale_price) - Number(b.sale_price));
    return c.find((d) => Number(d.sale_price) <= Number(pub.prix) + 0.001) || c[0] || null;
  }
  const m = String(pub.id).match(/^(awin-D\d+-[0-9A-Z]+?)\d{3}$/);
  if (!m) return null;
  const mots = norme(pub.nom).split(" ").filter((x) => x.length > 1);
  const candidats = deals.filter((d) => String(d.id).startsWith(m[1]) && /^\d{3}$/.test(String(d.id).slice(m[1].length))
    && norme(d.brand) === norme(pub.marque) && mots.every((x) => norme(d.title).includes(x)));
  // Le moins cher d'abord (le prix de la pub est le repère) ; jamais un article plus cher que la pub.
  candidats.sort((a, b) => Number(a.sale_price) - Number(b.sale_price));
  return candidats.find((d) => Number(d.sale_price) <= Number(pub.prix) + 0.001) || candidats[0] || null;
}
