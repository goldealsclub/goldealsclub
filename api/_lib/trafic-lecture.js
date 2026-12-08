// Lecture des compteurs d'audience dans Redis (voir trafic.js).
// Les jours passés ne changent plus : ils sont gardés en mémoire ; seul le jour en
// cours est relu (au plus toutes les minutes).
import { redisDisponible, pipeline, enObjet } from "./redis.js";
import { PREFIXES } from "./trafic.js";
import { jourParis } from "./periodes.js";

const passes = new Map(); // jour -> compteurs
let debutCache = null;
let courant = { at: 0, jour: null, val: null };

/** Renvoie { disponible, debut (jour ou null), misEnService, donnees: {jour: {t,p,s,d,c,f,e}} }. */
export async function lireTrafic(jours, forcer = false) {
  if (!redisDisponible()) return { disponible: false, raison: "collecte_non_configuree", debut: null, donnees: {} };
  try {
    if (!debutCache || forcer) {
      const [d] = await pipeline([["GET", "trafic:debut"]]);
      if (d) debutCache = d;
    }
    const aujourdhui = jourParis(Date.now());
    const debut = debutCache ? jourParis(debutCache) : null;
    const donnees = {};
    if (!debut) return { disponible: true, debut: null, misEnService: null, donnees };
    const aLire = [];
    for (const j of jours) {
      if (j < debut || j > aujourdhui) continue;
      if (j === aujourdhui) {
        if (!forcer && courant.jour === j && Date.now() - courant.at < 60 * 1000) donnees[j] = courant.val;
        else aLire.push(j);
      } else if (passes.has(j)) donnees[j] = passes.get(j);
      else aLire.push(j);
    }
    for (let i = 0; i < aLire.length; i += 100) {
      const lot = aLire.slice(i, i + 100);
      const res = await pipeline(lot.flatMap((j) => PREFIXES.map((p) => ["HGETALL", `${p}:${j}`])));
      lot.forEach((j, k) => {
        const v = Object.fromEntries(PREFIXES.map((p, q) => [p, enObjet(res[k * PREFIXES.length + q])]));
        donnees[j] = v;
        if (j === aujourdhui) courant = { at: Date.now(), jour: j, val: v };
        else passes.set(j, v);
      });
    }
    return { disponible: true, debut, misEnService: debutCache, donnees };
  } catch (e) {
    console.error("trafic", e.message);
    return { disponible: false, raison: "base_injoignable", debut: null, donnees: {} };
  }
}
