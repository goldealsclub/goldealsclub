import PartageOffre from "./PartageOffre";
import type { OffrePartagee } from "@/lib/partage";
export { adressePublique } from "@/lib/partage";

interface ShareMenuProps {
  /** Adresse de la page partagée : chemin du site (« /deal/… ») ou adresse complète. */
  url: string;
  title: string;
  dealId?: string;
  image?: string | null;
  /** Offre complète : message enrichi (marque, prix, remise, boutique). */
  offre?: OffrePartagee | null;
  emplacement?: string;
}

/** Bouton de partage (icône) : ouvre la fenêtre commune « Envoyer ce bon plan à un ami ». */
const ShareMenu = ({ url, title, offre, emplacement }: ShareMenuProps) => (
  <PartageOffre offre={offre} chemin={url} titre={title} emplacement={emplacement} />
);

export default ShareMenu;
