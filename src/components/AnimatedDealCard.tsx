import { motion } from "framer-motion";
import DealCard from "./DealCard";
import type { Deal } from "@/lib/data";

interface AnimatedDealCardProps {
  deal: Deal;
  index: number;
  featured?: boolean;
}

const AnimatedDealCard = ({ deal, index, featured }: AnimatedDealCardProps) => (
  // h-full : la carte occupe toute la hauteur de la rangée (boutons alignés entre cartes voisines).
  <motion.div
    className="h-full"
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    // Déclenchée un peu avant l'entrée à l'écran : même un défilement rapide ne laisse pas de carte invisible.
    viewport={{ once: true, amount: 0, margin: "0px 0px 240px 0px" }}
    transition={{ duration: 0.4, delay: index * 0.08, ease: "easeOut" }}
  >
    <DealCard deal={deal} featured={featured} />
  </motion.div>
);

export default AnimatedDealCard;