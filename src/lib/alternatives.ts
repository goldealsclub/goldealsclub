// Alternatives à une offre terminée (02/01/2027), dans l'ordre demandé :
//   1. le même article dans une autre taille (même boutique, même titre) ;
//   2. le même produit chez une autre boutique ;
//   3. le même modèle dans un autre coloris ;
//   4. la même marque (même rayon d'abord) ;
//   5. le même rayon.
// Rien n'est inventé : chaque groupe ne contient que des offres réellement en ligne.

export interface OffreRef {
  id: string;
  title: string;
  brand?: string | null;
  merchant?: string | null;
  category?: string | null;
  discount_percent?: number | null;
}

const COULEURS = new Set(("noir noire noirs blanc blanche blancs gris grise bleu bleue marine rouge rose vert verte kaki beige marron brun "
  + "jaune orange violet violette bordeaux creme ecru argent dore or camel taupe anthracite multicolore "
  + "black white grey gray blue navy red pink green olive khaki brown yellow purple burgundy cream silver gold sand "
  + "triple core cloud off").split(" "));

const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const sansMarque = (o: OffreRef) => {
  const m = norm(o.brand || "");
  let t = norm(o.title);
  if (m && t.startsWith(m + " ")) t = t.slice(m.length + 1);
  return t;
};
export const cleProduit = (o: OffreRef) => `${norm(o.brand || "")}|${sansMarque(o)}`;
const motsModele = (o: OffreRef) => sansMarque(o).split(" ").filter((w) => w && !COULEURS.has(w) && !/^(homme|femme|enfant|mixte|unisex|men|women|kids|taille|size)$/.test(w));
const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
};

export type GroupeAlternatives = { cle: "taille" | "boutique" | "couleur" | "marque" | "categorie"; titre: string; offres: OffreRef[] };

export function alternatives<T extends OffreRef>(ref: OffreRef, catalogue: T[], parGroupe = 4, total = 12): { cle: GroupeAlternatives["cle"]; titre: string; offres: T[] }[] {
  const pris = new Set<string>([ref.id]);
  const cle = cleProduit(ref);
  const marque = norm(ref.brand || "");
  const modele = motsModele(ref);
  const tri = (a: T, b: T) => (b.discount_percent ?? 0) - (a.discount_percent ?? 0);
  const groupes: { cle: GroupeAlternatives["cle"]; titre: string; offres: T[] }[] = [];
  let reste = total;
  const ajouter = (c: GroupeAlternatives["cle"], titre: string, filtre: (o: T) => boolean) => {
    if (reste <= 0) return;
    const liste = catalogue.filter((o) => !pris.has(o.id) && filtre(o)).sort(tri).slice(0, Math.min(parGroupe, reste));
    liste.forEach((o) => pris.add(o.id));
    if (liste.length) { groupes.push({ cle: c, titre, offres: liste }); reste -= liste.length; }
  };
  ajouter("taille", "Le même article, dans une autre taille", (o) => cleProduit(o) === cle && norm(o.merchant || "") === norm(ref.merchant || ""));
  ajouter("boutique", "Le même produit chez une autre boutique", (o) => cleProduit(o) === cle);
  if (marque && modele.length) ajouter("couleur", "Le même modèle dans un autre coloris", (o) => norm(o.brand || "") === marque && jaccard(motsModele(o), modele) >= 0.6);
  if (marque) ajouter("marque", `Autres offres ${ref.brand}`, (o) => norm(o.brand || "") === marque && (!ref.category || o.category === ref.category));
  if (marque) ajouter("marque", `Autres offres ${ref.brand}`, (o) => norm(o.brand || "") === marque);
  if (ref.category) ajouter("categorie", "Dans le même rayon", (o) => o.category === ref.category && (o.discount_percent ?? 0) >= 15);
  // deux passes « marque » : fusion en un seul groupe
  const fusion: typeof groupes = [];
  for (const g of groupes) {
    const p = fusion.find((x) => x.cle === g.cle);
    if (p) p.offres.push(...g.offres); else fusion.push(g);
  }
  return fusion;
}
