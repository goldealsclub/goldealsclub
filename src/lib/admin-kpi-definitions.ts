/**
 * Définition de chaque indicateur du tableau de bord /admin.
 * resume : une phrase toujours visible sous la valeur.
 * calcul, source, frequence, lecture : détail affiché à la demande.
 */
export type KpiDef = {
  titre: string;
  resume: string;
  calcul: string;
  source: string;
  frequence: string;
  lecture: string;
};

export const KPI: Record<string, KpiDef> = {
  // ---- Revenus & conversion (Awin) ----
  commissions: {
    titre: "Commissions",
    resume: "Ce que tes liens ont rapporté sur les 30 derniers jours.",
    calcul: "Somme des commissions de toutes les ventes attribuées à Goldeals Club (en attente + validées + bonus), hors ventes refusées.",
    source: "API Awin — rapport « Advertiser Performance », région FR.",
    frequence: "Lu en direct chez Awin à l'ouverture du tableau de bord (mis en cache 10 min).",
    lecture: "C'est l'indicateur de revenu principal. Une partie reste « en attente » tant que le marchand n'a pas validé la commande (retours possibles, en général 30 à 60 jours). Comparer avec la période précédente pour voir la tendance.",
  },
  commissionsValidees: {
    titre: "Commissions validées",
    resume: "La part des commissions déjà confirmée par les marchands.",
    calcul: "Commissions des ventes au statut « confirmed » sur les 30 derniers jours.",
    source: "API Awin.",
    frequence: "En direct (cache 10 min).",
    lecture: "C'est l'argent acquis, qui sera versé par Awin une fois le marchand payé. Un écart durable avec les commissions totales signale beaucoup de retours ou un marchand lent à valider.",
  },
  ventes: {
    titre: "Ventes",
    resume: "Nombre de commandes passées après un clic sur Goldeals Club.",
    calcul: "Nombre total de transactions attribuées (en attente + validées + bonus) sur 30 jours.",
    source: "API Awin.",
    frequence: "En direct (cache 10 min).",
    lecture: "Une vente est attribuée si l'achat a lieu dans les 30 jours après le clic (durée du cookie chez la plupart des partenaires).",
  },
  clics: {
    titre: "Clics vers les partenaires",
    resume: "Visiteurs envoyés vers les boutiques via « Voir l'offre » et les vidéos.",
    calcul: "Clics enregistrés par Awin sur les liens Goldeals Club, sur 30 jours.",
    source: "API Awin.",
    frequence: "En direct (cache 10 min).",
    lecture: "Mesure l'intérêt réel pour les offres. Si les clics montent sans ventes, regarder le taux de conversion par partenaire : prix, stock ou page d'arrivée peuvent bloquer l'achat.",
  },
  conversion: {
    titre: "Taux de conversion",
    resume: "Part des clics qui finissent en commande.",
    calcul: "Ventes ÷ clics × 100, sur 30 jours.",
    source: "Calculé à partir des données Awin.",
    frequence: "En direct.",
    lecture: "En mode et sneakers, 1 à 3 % est courant. Sous 1 %, vérifier que les offres mises en avant sont toujours en stock et au bon prix.",
  },
  epc: {
    titre: "Gain par clic (EPC)",
    resume: "Ce que rapporte en moyenne un clic envoyé vers un partenaire.",
    calcul: "Commissions ÷ clics, sur 30 jours.",
    source: "Calculé à partir des données Awin.",
    frequence: "En direct.",
    lecture: "Permet de comparer les partenaires : à trafic égal, mettre en avant ceux qui ont le meilleur EPC augmente les revenus.",
  },
  panier: {
    titre: "Panier moyen",
    resume: "Montant moyen d'une commande passée via Goldeals Club.",
    calcul: "Chiffre d'affaires généré chez les partenaires ÷ nombre de ventes, sur 30 jours.",
    source: "Calculé à partir des données Awin.",
    frequence: "En direct.",
    lecture: "Un panier élevé (sneakers premium, doudounes) rapporte plus de commission par vente.",
  },
  // ---- Audience ----
  instagram: {
    titre: "Abonnés Instagram",
    resume: "Personnes abonnées au compte Instagram Goldeals Club.",
    calcul: "Champ « followers_count » du compte Instagram professionnel.",
    source: "API Meta (Instagram Graph).",
    frequence: "Relevé chaque nuit avec le catalogue.",
    lecture: "L'audience qui voit les 4 vidéos quotidiennes. C'est aussi un chiffre clé pour convaincre les grandes marques.",
  },
  facebook: {
    titre: "Abonnés Facebook",
    resume: "Personnes abonnées à la page Facebook Goldeals Club.",
    calcul: "Champ « followers_count » de la page.",
    source: "API Meta (Facebook Graph).",
    frequence: "Relevé chaque nuit avec le catalogue.",
    lecture: "Les Reels y sont publiés chaque jour ; à suivre avec les clics pour voir ce que rapportent les réseaux.",
  },
  visites: {
    titre: "Visites du site",
    resume: "Visiteurs, pages vues, pays et pages les plus vues.",
    calcul: "Mesure d'audience Vercel, sans cookie.",
    source: "Vercel Web Analytics.",
    frequence: "En temps réel, consultable dans Vercel.",
    lecture: "Vercel ne permet pas de lire ces chiffres depuis un autre site : ils s'affichent dans l'onglet Analytics du projet Vercel.",
  },
  // ---- Catalogue ----
  offres: {
    titre: "Offres en ligne",
    resume: "Articles en promotion affichés sur le site aujourd'hui.",
    calcul: "Nombre d'offres dans le catalogue publié (une par produit, toutes tailles regroupées), uniquement les articles avec un prix barré.",
    source: "Catalogue fabriqué chaque nuit à partir des flux Awin des partenaires.",
    frequence: "Chaque nuit (vers 3 h).",
    lecture: "Une chute brutale d'un jour à l'autre signale un flux partenaire en panne (voir la répartition par partenaire).",
  },
  partenaires: {
    titre: "Partenaires actifs",
    resume: "Boutiques dont les offres sont en ligne.",
    calcul: "Nombre de marchands présents dans le catalogue du jour.",
    source: "Catalogue du jour.",
    frequence: "Chaque nuit.",
    lecture: "Si un partenaire disparaît, son flux n'a pas pu être lu : ses offres de la veille restent en ligne 3 jours maximum.",
  },
  marques: {
    titre: "Marques",
    resume: "Marques différentes présentes dans le catalogue.",
    calcul: "Nombre de marques distinctes parmi les offres du jour.",
    source: "Catalogue du jour.",
    frequence: "Chaque nuit.",
    lecture: "La variété attire un public plus large ; les marques tendance (Nike, adidas, New Balance…) sont mises en avant dans les vitrines.",
  },
  remise: {
    titre: "Remise moyenne",
    resume: "Réduction moyenne par rapport au prix barré.",
    calcul: "Moyenne des pourcentages de remise de toutes les offres du jour.",
    source: "Catalogue du jour (prix barré et prix promo des flux officiels).",
    frequence: "Chaque nuit.",
    lecture: "Plus elle est haute, plus les offres sont attractives. Les remises au-delà de 85 % sont écartées car souvent des erreurs de prix.",
  },
  prixMedian: {
    titre: "Prix médian",
    resume: "La moitié des offres coûte moins que ce prix.",
    calcul: "Médiane des prix promo des offres du jour.",
    source: "Catalogue du jour.",
    frequence: "Chaque nuit.",
    lecture: "Donne une idée du budget type des articles mis en avant.",
  },
  // ---- Production ----
  videos: {
    titre: "Vidéos publiées (7 jours)",
    resume: "Vidéos quotidiennes publiées sur Facebook et Instagram.",
    calcul: "Pour chaque jour, nombre de thèmes (sneakers, vêtements, accessoires, enfants) dont la publication a réussi.",
    source: "Historique des tâches automatiques GitHub (« Daily TikTok video »).",
    frequence: "Mis à jour à chaque publication (une fois par jour, après le catalogue).",
    lecture: "Objectif : 4 sur 4 chaque jour. Un jour incomplet signale un refus de la plateforme ou un contrôle qualité qui a bloqué une vidéo.",
  },
  fabrication: {
    titre: "Dernier catalogue",
    resume: "Date et résultat de la dernière fabrication du catalogue.",
    calcul: "Dernière exécution terminée de la tâche « Catalogue quotidien ».",
    source: "Historique des tâches automatiques GitHub.",
    frequence: "Chaque nuit.",
    lecture: "« Réussi » = le site affiche les offres du jour. En cas d'échec, le site garde le catalogue précédent.",
  },
};

export const GRAPHES: Record<string, { titre: string; description: string }> = {
  clicsParJour: {
    titre: "Clics vers les partenaires — 14 derniers jours",
    description: "Nombre de clics envoyés chaque jour vers les boutiques (source Awin). Permet de voir l'effet des vidéos et des nouveautés au jour le jour. Survoler une barre pour le détail (clics, ventes, commissions).",
  },
  partenairesAwin: {
    titre: "Performance par partenaire — 30 jours",
    description: "Pour chaque boutique : clics envoyés, ventes, chiffre d'affaires généré, commissions et gain par clic (EPC). Trié par commissions. Sert à décider quels partenaires mettre en avant.",
  },
  offresParPartenaire: {
    titre: "Offres en ligne par partenaire",
    description: "Nombre d'offres de chaque boutique dans le catalogue du jour, avec leur remise moyenne. Un partenaire à zéro ou en forte baisse signale un problème de flux.",
  },
  tranchesRemise: {
    titre: "Répartition des remises",
    description: "Nombre d'offres par niveau de réduction. Les offres à 50 % et plus sont les plus fortes en vidéo et en vitrine « Hot deals ».",
  },
  categories: {
    titre: "Offres par catégorie",
    description: "Répartition du catalogue du jour entre sneakers, vêtements et accessoires. Aide à équilibrer les vitrines et les thèmes vidéo.",
  },
  videosGrille: {
    titre: "Publications vidéo — 7 derniers jours",
    description: "Chaque case est une vidéo du jour par thème : coche = publiée sur Facebook et Instagram, croix = non publiée.",
  },
};
