/**
 * Défilement précis vers une section (formulaire d'alerte soldes…), sans que le repli de l'en-tête
 * ne décale la cible : l'en-tête est d'abord replié et masqué (événement écouté par Header), puis la
 * page descend en douceur, puis une petite correction finale place le titre 12 px sous la barre du logo
 * (qui reste collée en haut).
 * Aucun champ n'est mis en focus (pas de clavier qui s'ouvre tout seul sur téléphone).
 */
export const EVT_PREPARER_DEFILEMENT = "gdc:preparer-defilement";
export const MARGE_HAUT = 12;

/** Position de défilement qui place le haut de l'élément à `marge` px du haut de l'écran. */
export function positionCible(hautElement: number, scrollY: number, marge = MARGE_HAUT): number {
  return Math.max(0, Math.round(scrollY + hautElement - marge));
}

/** Bas de la partie de l'en-tête qui reste affichée (barre au logo, collée en haut), 0 s'il est masqué. */
export function basEntete(): number {
  const h = document.querySelector("header");
  if (!h) return 0;
  const r = h.getBoundingClientRect();
  return r.bottom > 0 && getComputedStyle(h).visibility !== "hidden" ? r.bottom : 0;
}

export function allerVers(el: HTMLElement | null, reduit = false) {
  if (!el) return;
  window.dispatchEvent(new CustomEvent(EVT_PREPARER_DEFILEMENT));
  // repère : bas de l'en-tête replié (mesuré à chaque étape) + 12 px
  const ecart = () => el.getBoundingClientRect().top - basEntete() - MARGE_HAUT;
  const viser = (doux: boolean) => window.scrollTo({ top: Math.max(0, Math.round(window.scrollY + ecart())), behavior: doux ? "smooth" : "auto" });
  // l'en-tête met 300 ms à se replier : on part ensuite, puis on corrige à l'arrivée
  window.setTimeout(() => viser(!reduit), reduit ? 0 : 320);
  window.setTimeout(() => { if (Math.abs(ecart()) > 3) viser(false); }, reduit ? 350 : 1350);
  // focus sur la section (lecteurs d'écran, clavier) sans ouvrir le clavier du téléphone
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  window.setTimeout(() => { try { el.focus({ preventScroll: true }); } catch { /* rien */ } }, reduit ? 360 : 1400);
}
