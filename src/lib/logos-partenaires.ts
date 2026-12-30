/** Logos officiels des boutiques partenaires (mêmes fichiers que l'en-tête), pour la campagne des soldes. */
import jd from "@/assets/partner-jdsports.png";
import snipes from "@/assets/partner-snipes.svg";
import puma from "@/assets/partner-puma.svg";
import superdry from "@/assets/partner-superdry.svg";
import dressinn from "@/assets/partner-dressinn.svg";
import sarenza from "@/assets/partner-sarenza.svg";
import drmartens from "@/assets/partner-drmartens.svg";
import salomon from "@/assets/partner-salomon.svg";
import atmosfera from "@/assets/partner-atmosferasport.png";
import sportisgood from "@/assets/partner-sportisgood.svg";
import footstore from "@/assets/partner-foot-store.svg";
import runnerinn from "@/assets/partner-runnerinn.svg";
import directrunning from "@/assets/partner-directrunning.svg";
import planetfoot from "@/assets/partner-planetfoot.png";
import sneakin from "@/assets/partner-sneakin.svg";
import basketcenter from "@/assets/partner-basketcenter.svg";
import bluetomato from "@/assets/partner-bluetomato.svg";
import deeluxe from "@/assets/partner-deeluxe.svg";
import kaporal from "@/assets/partner-kaporal.png";
import geonorway from "@/assets/partner-geographicalnorway.png";
import wilson from "@/assets/partner-wilson.svg";
import trekkinn from "@/assets/partner-trekkinn.svg";
import goalinn from "@/assets/partner-goalinn.svg";
import sneakids from "@/assets/partner-sneakids.svg";

/** nom = nom de la boutique dans le catalogue (sans « FR »/« EU »). Ordre : notoriété. */
export const LOGOS_PARTENAIRES: { nom: string; src: string }[] = [
  { nom: "JD Sports", src: jd }, { nom: "Snipes", src: snipes }, { nom: "Puma", src: puma }, { nom: "Superdry", src: superdry },
  { nom: "DressInn", src: dressinn }, { nom: "Sarenza", src: sarenza }, { nom: "Dr. Martens", src: drmartens }, { nom: "Salomon", src: salomon },
  { nom: "Atmosfera Sport", src: atmosfera }, { nom: "Sport Is Good", src: sportisgood }, { nom: "Foot Store", src: footstore },
  { nom: "RunnerInn", src: runnerinn }, { nom: "Direct Running", src: directrunning }, { nom: "PlanetFoot", src: planetfoot },
  { nom: "Sneakin", src: sneakin }, { nom: "Basket Center", src: basketcenter }, { nom: "Blue Tomato", src: bluetomato },
  { nom: "Deeluxe", src: deeluxe }, { nom: "Kaporal", src: kaporal }, { nom: "Geographical Norway", src: geonorway },
  { nom: "Wilson", src: wilson }, { nom: "TrekkInn", src: trekkinn }, { nom: "GoalInn", src: goalinn }, { nom: "Sneakids", src: sneakids },
];
