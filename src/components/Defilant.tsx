import { cloneElement, isValidElement, useEffect, useRef, type ReactElement } from "react";

/**
 * Bandeau de logos qui défile tout seul, en boucle, sur ordinateur comme sur téléphone (30/12/2026).
 * - Il s'arrête quand on le survole à la souris, qu'on le touche ou qu'on y navigue au clavier :
 *   le temps de choisir une boutique. Il repart quand la souris sort, ou 3 s après le dernier toucher.
 * - On peut aussi le faire glisser au doigt : c'est un vrai défilement horizontal.
 * - Si le téléphone demande de réduire les animations, il défile deux fois plus lentement.
 * Le contenu est répété une fois (copie masquée aux lecteurs d'écran, hors tabulation) pour boucler sans saut.
 */
export default function Defilant({ items, vitesse = 28, className = "", classeRang = "", label }: {
  items: ReactElement[];
  /** pixels par seconde */
  vitesse?: number;
  className?: string;
  /** classes de chaque copie (grille, espacement…) */
  classeRang?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pause = useRef(false);
  const reprise = useRef<number>();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const v = reduit ? vitesse / 2 : vitesse;
    let raf = 0;
    let avant = performance.now();
    let reste = 0;
    const tour = (t: number) => {
      const dt = Math.min(64, t - avant);
      avant = t;
      const premier = el.firstElementChild as HTMLElement | null;
      const ecart = parseFloat(getComputedStyle(el).columnGap) || 0;
      const moitie = premier ? premier.offsetWidth + ecart : 0;
      if (moitie > 0 && el.scrollWidth > el.clientWidth + 4) {
        if (!pause.current && !document.hidden) {
          reste += (v * dt) / 1000;
          if (reste >= 1) { const n = Math.floor(reste); reste -= n; el.scrollLeft += n; }
        }
        // boucle : la copie a pris exactement la place de l'original
        if (el.scrollLeft >= moitie) el.scrollLeft -= moitie;
        else if (el.scrollLeft <= 0 && pause.current) el.scrollLeft += moitie;
      }
      raf = requestAnimationFrame(tour);
    };
    raf = requestAnimationFrame(tour);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(reprise.current); };
  }, [vitesse]);

  const arreter = () => { window.clearTimeout(reprise.current); pause.current = true; };
  const repartir = (delai = 0) => {
    window.clearTimeout(reprise.current);
    reprise.current = window.setTimeout(() => { pause.current = false; }, delai);
  };

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      className={`flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") arreter(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") repartir(); }}
      onTouchStart={arreter}
      onTouchEnd={() => repartir(3000)}
      onFocusCapture={arreter}
      onBlurCapture={() => repartir(1500)}
    >
      <div className={`shrink-0 ${classeRang}`}>{items}</div>
      <div className={`shrink-0 ${classeRang}`} aria-hidden="true">
        {items.map((it, i) => (isValidElement(it) ? cloneElement(it as ReactElement<{ tabIndex?: number }>, { key: `copie-${it.key ?? i}`, tabIndex: -1 }) : it))}
      </div>
    </div>
  );
}
