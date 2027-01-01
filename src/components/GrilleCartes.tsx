import type { ReactNode } from "react";

/**
 * Grille commune des cartes produits (02/01/2027) : mêmes colonnes et espacements partout.
 *   - téléphone : 1 colonne sous 360 px, 2 colonnes au-delà (cartes compactes, index.css) ;
 *   - ordinateur : 4 colonnes (ou 3 puis 4 avec `colonnes="3-4"`, pages catalogue).
 * Les cartes occupent toute la hauteur de leur rangée : boutons alignés d'une carte à l'autre.
 */
export default function GrilleCartes({ children, colonnes = "4", sombre = false, className = "" }: { children: ReactNode; colonnes?: "4" | "3-4"; sombre?: boolean; className?: string }) {
  const cols = colonnes === "3-4" ? "lg:grid-cols-3 xl:grid-cols-4" : "lg:grid-cols-4";
  return (
    <div className={`grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 ${cols} gap-px ${sombre ? "bg-background/10" : "bg-foreground/8"} ${className}`}>
      {children}
    </div>
  );
}
