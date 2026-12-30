# Campagne soldes d'hiver 2027 — fiche commune site ↔ vidéos

Concept : **« Une boutique, deux moments »**.
1. La boutique vintage américaine est **fermée**. Elle prépare les soldes (vidéo d'annonce, site jusqu'au 6 janvier 7 h 59).
2. La même boutique **ouvre** le mercredi 6 janvier 2027 à 8 h, heure de Paris (vidéo de lancement, site à partir de 8 h).

Source unique des produits : `public/campagne/pub-soldes.json`. La vidéo, la rubrique « Les offres vues dans notre pub » et le contrôle du matin lisent ce fichier. Il ne faut pas recopier les produits ailleurs.

## Dates (heure de Paris)
| Moment | Site |
|---|---|
| Jusqu'au 6 janvier 7 h 59 | Devanture **fermée**, la nuit. Pas de produit, de prix, de remise ni de bouton d'achat dans la partie soldes. |
| 6 janvier 8 h 00 pile | Ouverture **automatique**, même sur une page déjà ouverte : animation d'environ 3 s, puis les offres. |
| Du 6 janvier au 9 février | Soldes ouverts, avec « Les offres vues dans notre pub » en tête de /soldes. |
| 4 derniers jours | « Dernière chance », compte à rebours jusqu'à la fin. |
| 10 février 0 h 00 | Retour automatique au site habituel. |

Dates calculées par `src/lib/calendrier-promos.js` et `src/lib/campagne.ts`. Aperçus : `?campagne=avant`, `?campagne=ouverture` (rejoue l'animation), `?campagne=pendant`, `?campagne=fin`, `?campagne=off`.

## Textes (identiques sur le site et dans les vidéos)
**Avant l'ouverture**
- « Les soldes arrivent… »
- « Mercredi 6 janvier dès 8 h »
- « Vos boutiques préférées. Une seule adresse. »
- « Goldeals Club déniche pour vous les meilleures offres de sneakers, vêtements et accessoires auprès de ses boutiques partenaires. »
- Bouton : « Activer mon alerte soldes »
- Sous le bouton : « Gratuit · Un seul e-mail · Des offres dans votre taille »
- Pancarte de la porte : « Fermé — Ouverture mercredi 8 h »

**À l'ouverture**
- « C'est parti pour les soldes ! »
- Bouton : « Découvrir les soldes »
- Rubrique : « Les offres vues dans notre pub »

**Réassurance**
- « Vous choisissez votre offre sur Goldeals Club et vous achetez directement sur le site de la boutique partenaire. »
- Service gratuit · Sans surcoût · Achat et paiement directement chez le partenaire · Offres actualisées chaque nuit · Boutique partenaire indiquée sur chaque offre.

## Les 5 offres de la pub (contrôlées le 30/12/2026 dans le catalogue du jour)
| Ordre | Produit | Boutique | Prix | Prix barré | Remise | Photo |
|---|---|---|---|---|---|---|
| 1 (vedette) | New Balance 2010 | Snipes | 70 € | 159,99 € | −56 % | `/campagne/pub/new-balance-2010.webp` |
| 2 | Puma Caven III | Puma | 34 € | 53 € | −36 % | `/campagne/pub/puma-caven-iii.webp` |
| 3 | adidas Veste Tech Apparel | Direct Running | 29,43 € | 75 € | −61 % | `/campagne/pub/adidas-veste-tech-apparel.webp` |
| 4 | Superdry Veste Polaire Borg Vintage | Superdry | 69,99 € | 99,99 € | −30 % | `/campagne/pub/superdry-polaire-borg-kaki.webp` |
| 5 | Napapijri Doudoune A-Molveno | Direct Running | 91,53 € | 240 € | −62 % | `/campagne/pub/napapijri-doudoune-a-molveno.webp` |

Les 5 prix correspondent au catalogue du 30/12. Le site affiche toujours le prix réel du jour, jamais l'ancien prix de la pub :
- si le prix baisse : « Encore moins cher que dans notre pub ! » ;
- s'il monte : « Prix mis à jour par la boutique depuis notre pub » ;
- si l'offre a disparu : carte grisée, « Offre épuisée » et alternatives.

À contrôler de nouveau avant la diffusion : contrôle automatique du 6 janvier à 7 h 30 et 8 h 10, rapport sur le ticket GitHub n° 10. En cas d'écart, la vidéo doit être actualisée.

Blue Tomato reste exclu des pubs Meta.

## Liens publicitaires (destination unique : /soldes)
| Vidéo | Instagram | Facebook | TikTok |
|---|---|---|---|
| Annonce (boutique fermée) | `https://www.goldealsclub.com/soldes?utm_source=pub_instagram&utm_medium=paid_social&utm_campaign=soldes_hiver_2027&utm_content=annonce` | `…utm_source=pub_facebook…&utm_content=annonce` | `…utm_source=pub_tiktok…&utm_content=annonce` |
| Lancement (« C'est parti ») | `https://www.goldealsclub.com/soldes?utm_source=pub_instagram&utm_medium=paid_social&utm_campaign=soldes_hiver_2027&utm_content=c_est_parti` | `…utm_source=pub_facebook…&utm_content=c_est_parti` | `…utm_source=pub_tiktok…&utm_content=c_est_parti` |

Comportement des liens :
- Un lien de la vidéo d'annonce ouvert après le 6 janvier 8 h montre automatiquement les soldes ouverts et la rubrique des 5 offres.
- Les visiteurs venus d'une pub arrivent directement sur « Les offres vues dans notre pub », titre visible sous l'en-tête. Dès leur premier geste (défilement, toucher, clavier), la page ne les replace plus.

## Mesure
- Vue d'une offre de la pub : comptée une fois par visite, quand la carte est visible à au moins 50 % (carrousel du téléphone compris), et seulement après accord à la mesure d'audience.
- Clic vers la boutique : compté avec sa source (`vus_dans_notre_pub_1` à `_5`). Un clic n'est jamais compté comme un achat : les ventes ne se voient que chez les réseaux d'affiliation.

## Ressources graphiques du site
- `public/campagne/` : papier (`papier-tuile.jpg`), rayons (`rayons.webp`), mannequin (`mannequin.webp`), logo de l'enseigne (`logo-mot.png`), polices (`fonts/`), photos détourées des 5 offres (`pub/`).
- Devanture dessinée en CSS (`src/components/soldes/devanture.css`) :
  - bois vert bouteille, filets dorés, store rayé rouge et crème ;
  - vitrine éclairée avec le mannequin et les sacs ;
  - pancarte « Fermé », enseigne aux ampoules qui s'allument une à une.
- Logos officiels des partenaires : `src/assets/partner-*.svg|png` (liste dans `src/lib/logos-partenaires.ts`).
