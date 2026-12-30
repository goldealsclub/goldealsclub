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

/**
 * Gestes du visiteur qui mettent fin à tout pilotage automatique (correction de position, focus) :
 * toucher, clic, molette, touche du clavier, focus dans un champ, ouverture du clavier du téléphone.
 * Le premier clic qui lance le défilement est déjà passé quand allerVers est appelé : il ne compte pas.
 */
const GESTES = ["pointerdown", "touchstart", "wheel", "keydown", "focusin"] as const;

/** Renvoie une fonction qui annule le pilotage (utile aux tests et aux navigations). */
export function allerVers(el: HTMLElement | null, reduit = false): () => void {
  if (!el) return () => {};
  const minuteries: number[] = [];
  let fini = false;
  const vv = window.visualViewport;
  const hauteurVue = vv?.height ?? window.innerHeight;
  const arreter = () => {
    if (fini) return;
    fini = true;
    minuteries.forEach((m) => window.clearTimeout(m));
    GESTES.forEach((g) => window.removeEventListener(g, arreter, true));
    vv?.removeEventListener("resize", surClavier);
  };
  // Clavier du téléphone qui s'ouvre : la hauteur visible chute nettement.
  const surClavier = () => { if (vv && vv.height < hauteurVue - 120) arreter(); };
  GESTES.forEach((g) => window.addEventListener(g, arreter, { capture: true, passive: true }));
  vv?.addEventListener("resize", surClavier);

  window.dispatchEvent(new CustomEvent(EVT_PREPARER_DEFILEMENT));
  // repère : bas de l'en-tête replié (mesuré à chaque étape) + 12 px
  const ecart = () => el.getBoundingClientRect().top - basEntete() - MARGE_HAUT;
  const viser = (doux: boolean) => window.scrollTo({ top: Math.max(0, Math.round(window.scrollY + ecart())), behavior: doux ? "smooth" : "auto" });
  const plus = (ms: number, f: () => void) => minuteries.push(window.setTimeout(() => { if (!fini) f(); }, ms));
  // l'en-tête met 300 ms à se replier : on part ensuite, puis petite correction à l'arrivée (seulement si
  // le visiteur n'a rien touché entre-temps)
  plus(reduit ? 0 : 320, () => viser(!reduit));
  plus(reduit ? 350 : 1350, () => { if (Math.abs(ecart()) > 3) viser(false); });
  // Focus sur la section (lecteurs d'écran, clavier), jamais sur un champ : pas de clavier qui s'ouvre.
  // Seulement si le focus est encore sur le bouton cliqué ou nulle part (le visiteur n'a rien choisi).
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  const depart = document.activeElement;
  plus(reduit ? 360 : 1400, () => {
    const a = document.activeElement;
    if (a === depart || a === document.body || a === null) { try { el.focus({ preventScroll: true }); } catch { /* rien */ } }
    arreter();
  });
  return arreter;
}
