/**
 * Inter et Playfair Display : utilisées seulement par les outils vidéo de l'administration
 * (rendu sur canvas). Chargées à la demande, plus pour chaque visiteur du site.
 */
const URL_POLICES = "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@200;300;400;500;600;700&family=Inter:wght@300;400;500;600;700;800&display=swap";
let chargement: Promise<void> | null = null;

export function chargerPolicesAdmin(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  return (chargement ??= new Promise<void>((ok) => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = URL_POLICES;
    l.onload = () => ok();
    l.onerror = () => ok();
    document.head.appendChild(l);
  }));
}
