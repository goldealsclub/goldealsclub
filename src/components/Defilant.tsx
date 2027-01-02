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
    // Mesures faites seulement quand la taille change (02/01/2027) : les relire à chaque image
    // (getComputedStyle, offsetWidth, scrollWidth) forçait un recalcul de mise en page 60 fois par
    // seconde, coûteux sur téléphone. Le bandeau s'arrête aussi quand il n'est pas à l'écran.
    let moitie = 0;
    let defile = false;
    const mesurer = () => {
      const premier = el.firstElementChild as HTMLElement | null;
      const ecart = parseFloat(getComputedStyle(el).columnGap) || 0;
      moitie = premier ? premier.offsetWidth + ecart : 0;
      defile = moitie > 0 && el.scrollWidth > el.clientWidth + 4;
    };
    let raf = 0;
    let visible = true;
    let avant = performance.now();
    let reste = 0;
    let position = el.scrollLeft;
    const tour = (t: number) => {
      const dt = Math.min(64, t - avant);
      avant = t;
      if (defile) {
        if (!pause.current && !document.hidden) {
          reste += (v * dt) / 1000;
          if (reste >= 1) { const n = Math.floor(reste); reste -= n; position += n; }
        } else {
          position = el.scrollLeft; // glissé au doigt : on repart d'où la personne s'est arrêtée
        }
        // boucle : la copie a pris exactement la place de l'original
        if (position >= moitie) position -= moitie;
        else if (position <= 0 && pause.current) position += moitie;
        if (!pause.current) el.scrollLeft = position;
        else if (position !== el.scrollLeft) el.scrollLeft = position;
      }
      raf = visible ? requestAnimationFrame(tour) : 0;
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(mesurer) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    mesurer();
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { avant = performance.now(); raf = requestAnimationFrame(tour); }
    }) : null;
    io?.observe(el);
    raf = requestAnimationFrame(tour);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); window.clearTimeout(reprise.current); };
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
