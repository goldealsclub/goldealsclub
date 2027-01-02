import { useRef, type ReactNode, type MouseEvent, type PointerEvent, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { lienOffre, clicOffre, type OffreCliquable, type ZoneClic } from "@/lib/ouvrir-offre";

interface Props {
  offre: OffreCliquable;
  /** Emplacement dans le site (carte, fiche, comparateur, vitrine-soldes…) : mesure et sous-identifiant. */
  emplacement: string;
  zone: ZoneClic;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  /** Libellé accessible (le nom de la boutique y figure toujours). */
  ariaLabel?: string;
  title?: string;
  tabIndex?: number;
  ariaHidden?: boolean;
  /** Sans lien affilié vérifié : lien vers la fiche interne à la place (jamais de lien marchand non affilié). */
  repliInterne?: boolean;
  /** Appelé après l'ouverture de la boutique (ex. fermer la recherche). */
  onOuvert?: () => void;
  onMouseEnter?: () => void;
  dataIdx?: number;
}

/**
 * Lien direct vers le produit chez la boutique partenaire (nouvel onglet), via son lien affilié
 * vérifié. La page Goldeals Club reste ouverte derrière (filtres, défilement, recherche intacts).
 * Un glissement (carrousel, défilement au doigt) terminé sur le lien n'ouvre pas la boutique.
 */
const LienOffre = ({ offre, emplacement, zone, className, style, children, ariaLabel, title, tabIndex, ariaHidden, repliInterne = true, onOuvert, onMouseEnter, dataIdx }: Props) => {
  const depart = useRef<{ x: number; y: number } | null>(null);
  const href = lienOffre(offre, emplacement);
  if (!href) {
    if (!repliInterne) return <span className={className} style={style}>{children}</span>;
    return (
      <Link to={`/deal/${offre.id}`} className={className} style={style} aria-label={ariaLabel} title={title} tabIndex={tabIndex} aria-hidden={ariaHidden} onClick={onOuvert} onMouseEnter={onMouseEnter} data-idx={dataIdx}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored noopener noreferrer"
      className={className}
      style={style}
      aria-label={ariaLabel}
      title={title}
      tabIndex={tabIndex}
      aria-hidden={ariaHidden}
      data-lien-boutique={zone}
      data-idx={dataIdx}
      onMouseEnter={onMouseEnter}
      onPointerDown={(e: PointerEvent<HTMLAnchorElement>) => { depart.current = { x: e.clientX, y: e.clientY }; }}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        const d = depart.current;
        depart.current = null;
        // Clic souris ou tap (pas le clavier, e.detail = 0) après un glissement de plus de 10 px : défilement, pas un choix.
        if (d && e.detail > 0 && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) {
          e.preventDefault();
          return;
        }
        if (!clicOffre(offre, emplacement, zone, e.currentTarget)) { e.preventDefault(); return; }
        onOuvert?.();
      }}
    >
      {children}
    </a>
  );
};

export default LienOffre;
