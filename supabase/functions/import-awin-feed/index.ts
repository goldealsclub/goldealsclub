// Awin datafeed importer (STREAMING version)
// The Awin gzipped feed is ~90 MB compressed (~500 MB decompressed) — far too
// large to load fully into edge-function memory (~150 MB limit).
// Strategy:
//   1. Stream the gzipped HTTP response through DecompressionStream("gzip")
//   2. Pipe through TextDecoderStream
//   3. Read line-by-line, parsing CSV as we go
//   4. Only keep deals matching our filters in memory (small subset)
//   5. Upsert in batches

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ──────────────────────────────────────────────────────────────────────────────
// Streaming line iterator (handles CSV with quoted multi-line fields)
// ──────────────────────────────────────────────────────────────────────────────
async function* iterateCsvLines(stream: ReadableStream<string>): AsyncGenerator<string> {
  // Scanne chaque caractère UNE seule fois : `scanPos` mémorise où reprendre,
  // l'état `inQuotes` reste cohérent entre deux chunks (l'ancienne version
  // re-scannait la fin du buffer et inversait l'état des guillemets, ce qui
  // pouvait faire gonfler le buffer jusqu'au manque de ressources).
  const reader = stream.getReader();
  let buffer = "";
  let scanPos = 0;
  let inQuotes = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;

    let lineStart = 0;
    let i = scanPos;
    for (; i < buffer.length; i++) {
      const c = buffer.charCodeAt(i);
      if (c === 34 /* " */) {
        if (inQuotes && i + 1 < buffer.length && buffer.charCodeAt(i + 1) === 34) { i++; continue; }
        if (inQuotes && i + 1 >= buffer.length) break; // attendre le chunk suivant pour trancher
        inQuotes = !inQuotes;
      } else if (c === 10 /* \n */ && !inQuotes) {
        let line = buffer.slice(lineStart, i);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        yield line;
        lineStart = i + 1;
      }
    }
    buffer = buffer.slice(lineStart);
    scanPos = i - lineStart;
  }
  if (buffer.length > 0) {
    let line = buffer;
    if (line.endsWith("\r")) line = line.slice(0, -1);
    if (line.length > 0) yield line;
  }
}

// Parse a single CSV row into fields (handles quoted fields with commas)
function parseRow(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { fields.push(field); field = ""; }
      else field += c;
    }
  }
  fields.push(field);
  return fields;
}

// ──────────────────────────────────────────────────────────────────────────────
// Normalization helpers
// ──────────────────────────────────────────────────────────────────────────────
function inferCategory(category: string, title: string): string {
  const t = ` ${(title || "").toLowerCase()} `;
  const cat = ` ${(category || "").toLowerCase()} `;
  const all = t + cat;

  // ── HIGH PRIORITY: specific items that should NEVER be t-shirt/hoodie ────
  // Swimwear, underwear, lingerie → accessoires
  if (/(slip de bain|maillot de bain|bikini|swimsuit|swim short|boardshort|swimwear|swim brief|costume da bagno|badeanzug)/i.test(all)) return "accessoires";
  if (/(brassi[èe]re|sports bra|sport bra|culotte|boxer|underwear|sous-v[êe]tement|lingerie|caleçon|string|tanga)/i.test(all)) return "accessoires";
  // Socks, gloves, masks, headbands
  if (/(chaussette|socquette|sock |socks |bas |collant|tights|gants|glove|mitten|masque|mask |bandeau|headband|wristband|poignet)/i.test(all)) return "accessoires";
  // Bags, caps, belts, jewelry, watches, sunglasses
  if (/(casquette|cap |bonnet|beanie|chapeau|hat |bucket hat|9forty|59fifty|new era cap)/i.test(all)) return "accessoires";
  if (/(sac |bag |backpack|sac à dos|gym bag|sport bag|tote|pochette|wallet|portefeuille|porte-monnaie)/i.test(all)) return "accessoires";
  if (/(ceinture|belt |bracelet|collier|bague|jewel|watch |montre|sunglas|lunettes|écharpe|scarf|foulard)/i.test(all)) return "accessoires";
  // Sport equipment
  if (/(yoga (block|mat|brick)|bloc de yoga|tapis de yoga|haltère|dumbbell|kettlebell|élastique|resistance band|protège-tibia|shin guard|gourde|bottle|water bottle|towel|serviette)/i.test(all)) return "accessoires";
  // Costumes / disguises / home (not apparel)
  if (/(costume |disguise|déguisement|rideau|curtain|cushion|coussin|drap|bedding|housse|décoration)/i.test(all)) return "autres";

  // Short = pantalons (handball short, swim short already filtered above)
  if (/( short |shorts | bermuda)/i.test(all)) return "pantalons";

  // ── Category-field hints ───────────────────────────────────────────────
  if (/(jacket|veste|manteau|coat|blouson|parka|doudoune|bomber|puffer|gilet|anorak|windbreaker|softshell|shacket|outerwear)/i.test(cat)) return "vestes";
  if (/(hoodie|sweat|capuche|sweatshirt|fleece|pullover|crewneck|sweater)/i.test(cat)) return "hoodies";
  if (/(pant|trouser|jean|legging|jogger|jogging|cargo|tracksuit|trackpant|sweatpant|pantalon)/i.test(cat)) return "pantalons";
  if (/(t-shirt|tshirt|polo|tank|jersey|maillot|chemise|shirt|\btops?\b|tee )/i.test(cat)) return "t-shirts";
  if (/(sneaker|shoe|chaussure|basket|trainer|boot|sandal|tong|claquette|slide|footwear)/i.test(cat)) return "sneakers";
  if (/(robe |dress |jupe |skirt )/i.test(cat)) return "autres";

  // ── Title-based heuristics ─────────────────────────────────────────────
  const jacketKw = ["jacket","veste","manteau","coat","blouson","parka","doudoune","windbreaker","bomber","puffer","gilet","anorak","softshell","shacket","coupe-vent","coupe vent"];
  if (jacketKw.some(k => t.includes(k))) return "vestes";

  const hoodieKw = ["hoodie","sweat ","capuche","pullover","crewneck","sweater","fleece","half-zip","full zip","sweatshirt"];
  const hoodieExclude = ["short","pant","jogger","legging","jeans","sweatpant","skirt","robe","sock"];
  if (hoodieKw.some(k => t.includes(k)) && !hoodieExclude.some(k => t.includes(k))) return "hoodies";

  const pantsKw = ["pantalon","jogger","pant ","pants","legging","jogging","jeans","jean ","sweatpant","trackpant","tracksuit","cargo"];
  if (pantsKw.some(k => t.includes(k))) return "pantalons";

  const tshirtKw = ["t-shirt","tee ","tee-","jersey","polo ","maillot","tank top","crew "," shirt ","débardeur","camisole"];
  if (tshirtKw.some(k => t.includes(k))) return "t-shirts";

  const sneakerKw = ["sneaker","basket","chaussure","shoe","air max","air force","dunk","jordan","yeezy","new balance","574","990","gel-","old skool","chuck taylor","stan smith","superstar","gazelle","samba","ultraboost","sandale","escarpin","talon","wedge heel","running","trainer"];
  if (sneakerKw.some(k => t.includes(k))) return "sneakers";

  // Robes / jupes → autres (pas de catégorie dédiée)
  if (/( robe | dress | jupe | skirt )/i.test(t)) return "autres";

  // ── Rattrapage "autres" : familles fréquentes mal classées ─────────────
  // Chaussures non-sneakers
  if (/(botte|bottine|chausson|clog\b|crocs|mule[s]?\b|sabot|espadrille|mocassin|loafer|derby\b|ballerine)/i.test(all)) return "sneakers";
  // Mailles / polaires
  if (/(pull\b|pull |pull-|polaire|knit\b|tricot|cardigan|col-v|col rond|col roulé)/i.test(all)) return "hoodies";
  // Chemises / tops
  if (/(chemise|blouse|chasuble|débardeur|body\b|top\b)/i.test(all)) return "t-shirts";
  // Bas
  if (/(cuissard|sous-short|corsaire|pantacourt|salopette|surv[êe]tement|ensemble )/i.test(all)) return "pantalons";
  // Combinaisons / tenues chaudes
  if (/(combinaison de ski|combinaison hiver)/i.test(all)) return "vestes";
  // Petits équipements portés → accessoires
  if (/(b[ée]ret|banane|sacoche|lacet|laces\b|moufle|jambi[èe]re|genouill[èe]re|coudi[èe]re|chevill[èe]re|prot[èe]ge|brassard|manchon|cagoule|tour de cou|mitaine|serre-t[êe]te)/i.test(all)) return "accessoires";

  return "autres";
}

// Produits hors-sujet (mode/streetwear) présents dans certains flux Awin
// (pêche, nutrition, matériel technique, maison…). Ils polluent le catalogue
// et doivent être rejetés dès l'import.
const OFF_TOPIC_RE =
  /(hame[çc]on|plomb[s]? |plombs\b|amor[çc]age|bouillette|boilie|appât|appat|leurre|canne à p[êe]che|moulinet|bas de ligne|t[êe]te plomb[ée]e|p[êc]he\b|carpe\b|carp\b|fishing|rod pod|épuisette|bivvy|fluorocarbon|tresse de p[êe]che|nasse|flotteur\b|émerillon|emerillon|swivel\b|hookbait|pellet[s]?\b|pva\b|method feeder|cage feeder)/i;
const OFF_TOPIC_RE2 =
  /(prot[ée]ine en poudre|whey\b|cr[ée]atine|gainer\b|barre [ée]nerg[ée]tique|gel [ée]nerg[ée]tique|compl[ée]ment alimentaire|vitamine[s]?\b|boisson isotonique|shaker\b)/i;
// Moto / vélo / équitation / matériel de club / maison : hors périmètre mode.
const OFF_TOPIC_RE3 =
  /(moto\b|scooter|vespa|casque (de |)moto|clignotant|amortisseur|rockshox|d[ée]railleur|guidon|cintre zipp|plaquette[s]? de frein|chambre à air|v[ée]lo\b|cyclisme|vtt\b|[ée]quitation|licol|r[êe]nes|[ée]trier[s]?\b|chambri[èe]re|tapis de selle|mors\b|imperm[ée]abilisant|produit[s]? d'entretien|drapeau|banderole|pompe à ballon|gonfleur|haie tremblay|plot[s]? de marquage|filet de but|panier de basket|but de football)/i;

// Matériel de club, pièces techniques, maison, bagagerie, soins : hors mode.
const OFF_TOPIC_RE4 =
  /(pour cheval|couverture d'ext[ée]rieur|cr[ée]me solaire|pi[èe]ces? d[ée]tach[ée]e|joint[s]? de fourche|roulement|antivol|porte[- ]bidon|cordage|filet de (table|tennis)|anneaux de coordination|balle h[ée]risson|poids additionnel|dalle pleine|haltère|lampe\b|led lenser|valise|bagage|bols?\b|vaisselle|interior gift|tapis de sol|table de tennis|arbitr[ea]|kit arbitro|tresse shimano|cible\b|raquette)/i;

// Direct Running FR (annonceur 65156) : ~280 000 lignes, surtout de l'outdoor (randonnée,
// ski, natation…) hors du périmètre sneakers / streetwear du site. On ne garde que les
// marques sport et streetwear recherchées, hors chaussures de randonnée et matériel.
export const DIRECT_RUNNING_ID = "65156";
// Atmosfera Sport (annonceur 114822, ~70 000 produits) : même périmètre que Direct Running.
export const ATMOSFERA_ID = "114822";
// Basket Center (annonceur 65154, ~130 000 lignes) : même groupe et même catalogue partagé que Direct Running.
export const BASKET_CENTER_ID = "65154";
// Sneakids (annonceur 70849, ~166 000 lignes, 723 marques) : chaussures et vêtements enfant.
// Accepté le 14/12/2026 ; même filtre de marques sport / streetwear que Direct Running.
export const SNEAKIDS_ID = "70849";
// Foot Store (annonceur 55619, ~209 000 lignes, 210 marques) : boutique football, surtout du
// textile de club (Joma, Macron, Errea…). Accepté le 14/12/2026 ; même filtre de marques.
export const FOOT_STORE_ID = "55619";
// Boutiques Tradeinn via Daisycon (acceptées le 14/12/2026) : DressInn (~113 000 lignes, 1 756 marques),
// RunnerInn (~57 000), GoalInn (~108 000, surtout du textile de club), TrainInn (~65 000).
// KidInn (20605), TrekkInn (20618), XtremeInn (20620) et SnowInn (20614) : acceptées le 14/12/2026, testées le 18/12/2026.
const TRADEINN_IDS = ["D20602", "D20607", "D20601", "D20617", "D20605", "D20618", "D20620", "D20614"];
// Place des Tendances via Daisycon (acceptée le 15/12/2026) : grand magasin mode en ligne (prêt-à-porter,
// créateurs, sneakers) ; on n'en garde que les marques sport / streetwear, comme les autres généralistes.
export const PLACE_DES_TENDANCES_ID = "D21630";
const GROS_GENERALISTES = new Set([DIRECT_RUNNING_ID, ATMOSFERA_ID, BASKET_CENTER_ID, SNEAKIDS_ID, FOOT_STORE_ID, ...TRADEINN_IDS, PLACE_DES_TENDANCES_ID]);
// Blue Tomato (annonceur 13316, flux « Model Feed » 32857, ~22 000 modèles) : boutique skate, surf, snow
// et streetwear, acceptée le 16/12/2026. On garde le rayon streetwear, les chaussures et quelques
// accessoires de mode ; planches, combinaisons, matériel de ski / snow et vélo restent hors du site.
export const BLUE_TOMATO_ID = "13316";
const BT_GARDE = /^\s*(streetwear|chaussures)\s*>|^\s*accessoires\s*>\s*(casquettes|bonnets|ceintures|sacs\s*>\s*(sacs [àa] dos|sacs banane))/i;
const BT_HORS = /serviettes|ponchos|sous-v[êe]tements|chaussures de ski|chaussures de snow|claquettes|tongs|sandales/i;
// HUGO BOSS (annonceur 13163, flux 36015, ~8 400 produits BOSS et HUGO) : accepté le 16/12/2026, présenté
// sur sa page premium. On écarte ce qui ne parle pas à notre public ou que la marque ne met pas en avant
// (one-pager du 16/12 : ni montres, ni parfums, ni sous-vêtements, ni chaussettes, ni lots) : enfant,
// lingerie, pyjamas, bijoux, costumes et tenue de bureau, équitation, maison.
export const HUGO_BOSS_ID = "13163";
const HB_HORS = /enfant|b[ée]b[ée]|junior|tout-petit|sous-v[êe]tements|slips|boxers|soutiens-gorge|lingerie|pyjamas|loungewear|chaussettes|lot de|parfum|eau de (toilette|parfum)|montre|bijou|maison|serviettes|tapis|[ée]quitation|costume|cravate|papillon|c[ée]r[ée]monie|habill[ée]|business|lunettes optiques/i;
export function hugoBossRetenu(category: string, title: string): boolean {
  return !HB_HORS.test(category || "") && !HB_HORS.test(title || "");
}
// Zadig&Voltaire via Daisycon (campagne 15679, flux « General (FR) », ~3 200 produits) : accepté le
// 16/12/2026, présenté sur sa page premium (masquée tant que la marque n'a pas validé l'aperçu). On garde
// le prêt-à-porter homme et femme, les sneakers et la maroquinerie ; enfant, parfums, beauté, montres,
// bijoux, lingerie et maison restent hors du site.
export const ZADIG_VOLTAIRE_ID = "D15679";
const ZV_HORS = /enfant|kids|b[ée]b[ée]|junior|fille|gar[çc]on|parfum|eau de (toilette|parfum)|beaut[ée]|bougie|montre|bijou|bague|collier|boucles? d'oreilles?|lingerie|pyjama|maison/i;
export function zadigVoltaireRetenu(category: string, title: string): boolean {
  return !ZV_HORS.test(category || "") && !ZV_HORS.test(title || "");
}
// Espace Luxe via Daisycon, acceptés le 21/12/2026 : Stella McCartney (15224) et Giglio (19810, multimarque
// de luxe italien). Pages masquées tant que les marques n'ont pas validé l'aperçu ; même tri que Zadig&Voltaire
// (ni enfant, ni parfum, beauté, montres, bijoux, lingerie ou maison).
export const LUXE_DAISYCON_IDS = ["D15224", "D19810"];
// Wilson (INT) via Daisycon (campagne 23314), acceptée le 23/12/2026 : marque de tennis, basket et golf.
// Demande de Goldy (24/12/2026) : seulement ce qui intéresse notre public, chaussures, vêtements, casquettes
// et bonnets ; raquettes, balles, ballons, cordages, grips, sacs, golf et tout autre matériel restent hors du site.
export const WILSON_ID = "D23314";
const WILSON_GARDE = /chaussure|basket|sneaker|footwear|\bshoes?\b|v[êe]tement|apparel|clothing|t-shirt|tee-shirt|\btee\b|sweat|hoodie|veste|blouson|doudoune|parka|coupe-vent|jacket|gilet|pull|polo|chemise|pantalon|pants|jogging|\bshorts?\b|jupe|skirt|robe|dress|legging|d[ée]bardeur|\btank\b|\btop\b|brassi[èe]re|casquette|\bcap\b|bonnet|beanie/i;
const WILSON_HORS = /raquette|racket|racquet|\bballes?\b|\bballs?\b|ballon|cordage|\bstrings?\b|\bgrips?\b|surgrip|overgrip|\bsacs?\b|\bbags?\b|thermo|golf|filet|\bnets?\b|[ée]quipement|equipment|mat[ée]riel|chaussettes?|\bsocks?\b|poignet|wristband|bandeau|headband|anti-?vibr|dampener|protection|\bgants?\b|\bgloves?\b|pickleball|padel|badminton|squash|volley|batte|\bbat\b|baseball|softball|panier|\bhoop\b|pompe|trophy|troph[ée]e/i;
export function wilsonRetenu(category: string, title: string): boolean {
  const t = `${category || ""} ${title || ""}`;
  return WILSON_GARDE.test(t) && !WILSON_HORS.test(t);
}
export function blueTomatoRetenu(category: string): boolean {
  const c = category || "";
  return BT_GARDE.test(c) && !BT_HORS.test(c);
}
// Nom affiché du marchand quand le flux en donne un peu lisible (« AtmosferaSport_FR »).
const NOMS_MARCHANDS: Record<string, string> = { [ATMOSFERA_ID]: "Atmosfera Sport FR" };
const DR_MARQUES = new Set([
  "adidas", "adidas originals", "nike", "jordan", "puma", "asics", "new balance", "hoka", "hoka one one", "on", "on running",
  "saucony", "mizuno", "brooks", "under armour", "reebok", "salomon", "the north face", "napapijri", "helly hansen",
  "columbia", "vans", "converse", "fila", "kappa", "champion", "ellesse", "lacoste", "timberland", "umbro",
  "le coq sportif", "diadora", "karhu", "new era", "carhartt", "carhartt wip", "patagonia", "arc'teryx", "veja",
  "superdry", "kangol", "eastpak", "project x paris", "starter", "mitchell & ness", "mitchell and ness",
]);
const DR_HORS_SUJET = /(randonn[ée]e\s*>\s*chaussures|natation|piscine|\bski\b|snowboard|v[ée]lo|cyclisme|nutrition|[ée]lectronique|cardio|gps|montre|mat[ée]riel|[ée]quipement|camping|tente|b[âa]ton)/i;
export function directRunningRetenu(brand: string, category: string): boolean {
  const m = (brand || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return DR_MARQUES.has(m) && !DR_HORS_SUJET.test(category || "");
}

export function isOffTopic(title: string, category: string, description: string): boolean {
  const all = ` ${(title || "")} ${(category || "")} ${(description || "").slice(0, 300)} `;
  return OFF_TOPIC_RE.test(all) || OFF_TOPIC_RE2.test(all) || OFF_TOPIC_RE3.test(all) || OFF_TOPIC_RE4.test(all);
}

/** Normalise une valeur de genre fournie par le marchand (Fashion:suitable_for, gender…). */
function normalizeSuppliedGender(raw: string): string {
  const s = ` ${(raw || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")} `;
  if (s.trim() === "") return "";
  if (/\b(enfants?|kids?|junior|juniors|children|child|youth|bebe|baby|garcons?|filles?|boys?|girls?|kinder)\b/.test(s)) return "enfant";
  if (/\b(unisex|unisexe|mixte)\b/.test(s)) return "unisexe";
  if (/\b(femmes?|women|womens|woman|female|ladies|damen|mujer|donna)\b/.test(s)) return "femme";
  if (/\b(hommes?|men|mens|man|male|herren|hombre|uomo)\b/.test(s)) return "homme";
  return "";
}

function inferGender(title: string, description: string, productCategory: string, genderField = ""): string {
  const combined = ` ${(description || "").toLowerCase()} ${(title || "").toLowerCase()} ${(productCategory || "").toLowerCase()} `;
  const supplied = normalizeSuppliedGender(genderField);

  // 1. Champ marchand « enfant » : définitif.
  if (supplied === "enfant") return "enfant";

  // 2. Marqueurs enfant explicites dans le titre (ex. Snipes range les « (GS) » chez Hommes).
  const enfantKw = [" enfant","enfants","kids","junior","bébé","toddler","infant","youth","kinder"," boy "," girl ",
     " garçon"," garcon"," fille ","(gs)","(ps)","(td)"," jr "," gs)"," cadet","juniors"];
  const enfantExclude = ["baby tee","junior mesure"];
  if (enfantKw.some(k => combined.includes(k)) && !enfantExclude.some(k => combined.includes(k))) return "enfant";

  // 3. Le champ marchand adulte est prioritaire sur les heuristiques texte.
  if (supplied) return supplied;

  const femmeKw = ["pour femme"," femme ", " femme,", " femmes ","women","woman","wmns","w's ","ladies","damen",
    "pour fille", " fille ", "mädchen", " mujer ", " donna ",
    "baby tee","bra ","brassière","soutien-gorge","legging","sports bra","crop top","cropped","mini skirt","mini jupe","jupe ","robe ","dress ","bikini","yoga","wide leg","high rise","ribbed tank",
    "escarpin", "ballerine", "nuisette", "maternity"];
  const femmeExclude = ["dress shirt"];
  if (femmeKw.some(k => combined.includes(k)) && !femmeExclude.some(k => combined.includes(k))) return "femme";

  const hommeKw = ["pour homme"," homme ", " homme,", " hommes ","men's","for men"," herren", " herren "," mens "," male ",
    "pour garçon", " garçon ", " garcon ", " hombre ", " uomo ", "boxer homme", "caleçon homme"];
  if (hommeKw.some(k => combined.includes(k))) return "homme";

  return "unisexe";
}

function genderToLabel(g: string): string {
  return g === "homme" ? "Homme" : g === "femme" ? "Femme" : g === "enfant" ? "Enfant" : "Unisexe";
}

function cleanBrand(brand: string, merchant: string): string {
  if (!brand || brand.trim() === "") return merchant;
  const b = brand.trim();
  const lower = b.toLowerCase();
  if (lower === "nike sportswear") return "Nike";
  if (lower === "adidas originals" || lower === "adidas performance" || lower === "adidas sportswear") return "adidas";
  if (lower === "asics sportstyle") return "ASICS";
  if (lower === "jordan brand") return "Jordan";
  if (lower === "puma") return "PUMA";
  if (lower === "asics") return "ASICS";
  if (lower === "ugg") return "UGG";
  return b;
}

// Force HD versions of merchant/CDN image URLs.
// Awin/merchant feeds often expose low-res images by default — most CDNs accept
// width/quality params. We rewrite known patterns to request a 1200px version.
function upscaleImageUrl(url: string): string {
  if (!url) return url;
  try {
    let out = url.trim();

    // Awin productserve thumbnails: /pservice/v3/...?w=200 → w=1200
    out = out.replace(/([?&])(w|width|h|height)=\d+/gi, "$1$2=1200");

    // Scene7 / Demandware (adidas, nike partners, etc.): &wid=300&hei=300 → 1200
    out = out.replace(/([?&])(wid|hei|sw|sh)=\d+/gi, "$1$2=1200");

    // Shopify CDN: _200x.jpg / _small.jpg / _medium.jpg / _grande.jpg → _1200x
    out = out.replace(/_(pico|icon|thumb|small|compact|medium|large|grande|original)(?=\.(jpe?g|png|webp))/gi, "_1200x");
    out = out.replace(/_\d{2,4}x(\d{2,4})?(?=\.(jpe?g|png|webp))/gi, "_1200x");

    // Generic /thumb/ or /small/ path segments → /large/
    out = out.replace(/\/(thumb|thumbnail|small|medium|tiny|mini)\//gi, "/large/");

    // Snipes / Sneakin patterns: -100.jpg / -300.jpg → -1200.jpg (size suffix)
    out = out.replace(/-(\d{2,3})(?=\.(jpe?g|png|webp)(\?|$))/gi, "-1200");

    // imgix / Cloudinary: insert w_1200 if not present
    if (/cloudinary\.com\/.+\/upload\//i.test(out) && !/\/w_\d+/i.test(out)) {
      out = out.replace(/\/upload\//i, "/upload/w_1200,q_auto,f_auto/");
    }

    return out;
  } catch {
    return url;
  }
}

function toNum(v: string): number | null {
  if (!v || v.trim() === "") return null;
  const cleaned = v.replace(/[^\d.,-]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

// ──────────────────────────────────────────────────────────────────────────────
// Main handler
// ──────────────────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const AWIN_API_KEY = Deno.env.get("AWIN_API_KEY");
    if (!AWIN_API_KEY) throw new Error("AWIN_API_KEY is not configured");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Accept FID via query param (?fid=48225) or body { fid }
    const url = new URL(req.url);
    let fidParam = url.searchParams.get("fid");
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      try { body = (await req.json()) ?? {}; } catch { /* no body */ }
    }
    if (!fidParam && body?.fid) fidParam = String(body.fid);
    // Découpage optionnel : ne traiter que les lignes [offset, offset+limit).
    // `run_started_at` est partagé par tous les morceaux d'un même import ;
    // `cleanup=1` (dernier morceau) supprime les offres du marchand non vues
    // depuis ce début d'import.
    const param = (k: string) => url.searchParams.get(k) ?? (body[k] != null ? String(body[k]) : null);
    const offset = Math.max(0, parseInt(param("offset") || "0", 10) || 0);
    const limit = Math.max(0, parseInt(param("limit") || "0", 10) || 0); // 0 = illimité
    const runStartedAt = param("run_started_at") || new Date().toISOString();
    const doCleanup = (param("cleanup") ?? "1") !== "0";
    // Flux historiques + nouveaux partenaires acceptés trouvés automatiquement (EXTRA_FIDS).
    const ALL_FIDS = ["48225", "87190", "87833", "90621", "111256", "112989", "119715",
      ...(Deno.env.get("EXTRA_FIDS") || "").split(",").map((s) => s.trim()).filter((s) => /^[FDK]?\d+$/.test(s))];
    // Flux au nouveau format « Google » d'Awin (ex. PlanetFoot, F3201) : autre adresse, autres colonnes.
    const isGoogleFeed = /^F\d+$/.test(fidParam || "");
    // Un flux déjà téléchargé par le workflow (adresse fournie par Awin) est accepté aussi.
    let fichierLocalDispo = false;
    const dirLocal = Deno.env.get("GOOGLE_FEED_DIR");
    if (fidParam && /^[FDK]?\d+$/.test(fidParam) && dirLocal) {
      try { await Deno.stat(`${dirLocal}/${fidParam}.csv`); fichierLocalDispo = true; } catch { /* absent */ }
    }
    if (!fidParam || (!ALL_FIDS.includes(fidParam) && !fichierLocalDispo)) {
      return new Response(
        JSON.stringify({
          error: "Missing or invalid `fid` parameter",
          valid_fids: ALL_FIDS,
          hint: "Call with ?fid=<one of valid_fids>. Use `import-awin-orchestrator` to import all in sequence.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Snipes EU (FID 112989) is a pan-European catalog imported with `language/fr`.
    // Some merchants reject the extended price columns; Snipes accepts the
    // standard set + product_price_old / base_price / saving fallbacks.
    const COLUMNS = [
      "aw_deep_link","product_name","aw_product_id","merchant_product_id",
      "merchant_image_url","description","merchant_category","search_price",
      "merchant_name","merchant_id","category_name","aw_image_url","currency","gender","product_gender",
      // Genre fourni par le marchand (Snipes : Femmes/Hommes/Unisex)
      "Fashion:suitable_for","Fashion:size",
      "merchant_deep_link","brand_name","rrp_price","savings_percent",
      "in_stock","stock_status","large_image","valid_from","valid_to",
      // Some merchants ship the RRP only via product_price_old / base_price / saving
      "product_price_old","base_price","saving",
      // Code-barres : sert à vérifier les remises en comparant le même produit entre partenaires
      "ean","product_GTIN",
      // Spacefoot (Direct Running, Handball Store, Direct Volley) : la taille est dans custom_1
      // (confirmé par Spacefoot le 29/12/2026, « Fashion:size » vide chez eux).
      "custom_1",
    ].join(",");

    const PUBLISHER_ID = Deno.env.get("AWIN_PUBLISHER_ID") || "2806680";
    const feedUrl = isGoogleFeed
      ? `https://ui.awin.com/productdata-darwin-download/publisher/${PUBLISHER_ID}/${AWIN_API_KEY}/1/feed/${fidParam}.csv.gz`
      : `https://productdata.awin.com/datafeed/download/apikey/${AWIN_API_KEY}/language/fr/fid/${fidParam}/rid/0/hasEnhancedFeeds/1/columns/${COLUMNS}/format/csv/delimiter/%2C/compression/gzip/adultcontent/1/`;

    // Les flux Google n'ont souvent pas de prix barré (sale_price vide). Pour les
    // boutiques Shopify, le prix barré public (« compare_at_price ») est lu dans
    // /products.json de la boutique, par identifiant de variante.
    let compareAt: Map<string, number> | null = null;
    async function loadShopifyCompareAt(link: string) {
      compareAt = new Map();
      // Prix barrés déjà récupérés par le workflow (curl) : prioritaires.
      if (localFile) {
        try {
          const m = JSON.parse(await Deno.readTextFile(localFile.replace(/\.csv$/, ".compare.json")));
          for (const [k, v] of Object.entries(m)) compareAt.set(k, Number(v));
          console.log(`🏷️ ${compareAt.size} variantes avec prix barré (fichier)`);
          if (compareAt.size) return;
        } catch { /* pas de fichier : lecture directe ci-dessous */ }
      }
      let host = "";
      try { host = new URL(link).host; } catch { return; }
      for (let page = 1; page <= 200; page++) {
        try {
          const res = await fetch(`https://${host}/products.json?limit=250&page=${page}`, { headers: { "User-Agent": "GoldealsClub/1.0 (+https://www.goldealsclub.com)" } });
          if (!res.ok) break;
          const j = await res.json();
          const products = (j?.products || []) as Array<{ variants?: Array<{ id: number; price: string; compare_at_price: string | null }> }>;
          if (!products.length) break;
          for (const pr of products) for (const v of pr.variants || []) {
            const cmp = toNum(v.compare_at_price || ""), pz = toNum(v.price || "");
            if (cmp && pz && cmp > pz) compareAt!.set(String(v.id), cmp);
          }
        } catch { break; }
      }
      console.log(`🏷️ ${host} : ${compareAt.size} variantes avec prix barré (Shopify)`);
    }

    console.log(`📡 Streaming Awin feed for FID ${fidParam}...`);
    // Flux Google : téléchargé au préalable par le workflow (curl), le téléchargement
    // direct par Deno échouant (« failed to write whole buffer »).
    const localDir = Deno.env.get("GOOGLE_FEED_DIR");
    // Fichier local (flux Google, ou flux téléchargé par le workflow via l'adresse
    // fournie par Awin dans sa liste) : prioritaire sur le téléchargement direct.
    let localFile: string | null = null;
    if (localDir) {
      try { await Deno.stat(`${localDir}/${fidParam}.csv`); localFile = `${localDir}/${fidParam}.csv`; } catch { /* absent */ }
    }
    let feedRes = localFile
      ? new Response((await Deno.open(localFile)).readable)
      : await fetch(feedUrl);
    // Certains marchands (ex. JD Sports) refusent les colonnes qu'ils ne proposent
    // pas (403) : nouvel essai avec les colonnes de base, communes à tous les flux.
    if (!localFile && !isGoogleFeed && feedRes.status === 403) {
      const BASE_COLUMNS = [
        "aw_deep_link","product_name","aw_product_id","merchant_product_id","merchant_image_url","description",
        "merchant_category","search_price","merchant_name","merchant_id","category_name","aw_image_url","currency",
        "Fashion:suitable_for","merchant_deep_link","brand_name","rrp_price","in_stock",
      ].join(",");
      console.log("↩️ 403 : nouvel essai avec les colonnes de base");
      feedRes = await fetch(feedUrl.replace(`/columns/${COLUMNS}/`, `/columns/${BASE_COLUMNS}/`));
    }
    if (!feedRes.ok || !feedRes.body) {
      throw new Error(`Awin feed download failed: ${feedRes.status}`);
    }

    // Pipeline: gzipped bytes → decompressed bytes → text lines.
    // Les flux Google (petits) arrivent parfois déjà décompressés (Content-Encoding
    // gzip) : on regarde les premiers octets avant de décompresser.
    let textStream: ReadableStream<string>;
    if (localFile) {
      textStream = feedRes.body.pipeThrough(new TextDecoderStream("utf-8"));
    } else if (isGoogleFeed) {
      const buf = new Uint8Array(await feedRes.arrayBuffer());
      const gz = buf[0] === 0x1f && buf[1] === 0x8b;
      const raw = new Blob([buf]).stream();
      textStream = (gz ? raw.pipeThrough(new DecompressionStream("gzip")) : raw).pipeThrough(new TextDecoderStream("utf-8"));
    } else {
      textStream = feedRes.body
        .pipeThrough(new DecompressionStream("gzip"))
        .pipeThrough(new TextDecoderStream("utf-8"));
    }

    let headers: string[] | null = null;
    let reachedEnd = true;
    const merchantIds = new Set<string>();
    const merchantNames = new Map<string, string>();
    let rowCount = 0;
    let kept = 0;
    let skippedNoImage = 0, skippedNoPrice = 0, skippedOutOfStock = 0, skippedNoTitle = 0, skippedOffTopic = 0;
    const importedIds = new Set<string>();
    let buffer: Record<string, any>[] = [];
    const BATCH_SIZE = 500;

    async function flushBuffer() {
      if (buffer.length === 0) return;
      let { error } = await supabase.from("deals").upsert(buffer, { onConflict: "id" });
      // Timeout SQL ponctuel (autovacuum, charge) : on réessaie en deux moitiés.
      if (error?.code === "57014") {
        console.warn("⚠️ upsert timeout, retry in halves");
        const half = Math.ceil(buffer.length / 2);
        for (const part of [buffer.slice(0, half), buffer.slice(half)]) {
          await new Promise((r) => setTimeout(r, 1500));
          ({ error } = await supabase.from("deals").upsert(part, { onConflict: "id" }));
          if (error) break;
        }
      }
      if (error) {
        console.error("Upsert error:", error.message);
        throw error;
      }
      kept += buffer.length;
      buffer = [];
    }

    for await (const line of iterateCsvLines(textStream)) {
      if (!line) continue;

      if (!headers) {
        headers = parseRow(line).map((h) => h.replace(/^\uFEFF/, "").trim());
        console.log(`📋 Headers (${headers.length}): ${headers.slice(0, 5).join(", ")}...`);
        continue;
      }

      rowCount++;
      if (rowCount <= offset) continue;            // avant la fenêtre : pas de parsing
      if (limit && rowCount > offset + limit) { reachedEnd = false; break; }
      const fields = parseRow(line);
      if (fields.length !== headers.length) continue;

      let r: Record<string, string> = {};
      for (let i = 0; i < headers.length; i++) r[headers[i]] = fields[i];
      if (isGoogleFeed) {
        const g = r;
        if (!compareAt && g.link) await loadShopifyCompareAt(g.link);
        const hasSale = !!toNum(g.sale_price || "");
        const cmp = compareAt?.get(String(g.id)) ?? null;
        // Titres Shopify par variante : « … Homme Noir - XS » → taille retirée.
        let gTitle = (g.title || "").trim();
        if (g.size && gTitle.endsWith(` - ${g.size}`)) gTitle = gTitle.slice(0, -(g.size.length + 3)).trim();
        else gTitle = gTitle.replace(/\s+-\s+(XXS|XS|S|M|L|XL|XXL|XXXL|\d{1,2}(\.5)?|\d{1,2}M|\d{1,2}-\d{1,2} ans|[A-Z0-9/ -]{1,12} ans)$/i, "");
        r = {
          product_name: gTitle, aw_product_id: g.id, merchant_id: g.advertiser_id, merchant_name: g.advertiser_name,
          description: g.description, merchant_category: g.product_type || g.google_product_category || "",
          search_price: hasSale ? g.sale_price : g.price,
          rrp_price: hasSale ? g.price : (cmp != null ? String(cmp) : ""),
          brand_name: g.brand, aw_deep_link: g.aw_deep_link, merchant_deep_link: g.link,
          large_image: g.image_link, gender: g.gender, currency: "EUR", ean: g.gtin || "", "Fashion:size": g.size || "",
          in_stock: /out_of_stock/i.test(g.availability || "") ? "0" : "1",
        };
      }

      // Stock filter
      const inStock = (r.in_stock || "").trim();
      const stockStatus = (r.stock_status || "").toLowerCase();
      if (inStock === "0" || stockStatus === "out of stock" || stockStatus === "outofstock") {
        skippedOutOfStock++;
        continue;
      }

      // Image — prefer the largest available, then upscale URL params to HD
      const rawImage = r.large_image || r.aw_image_url || r.merchant_image_url || "";
      if (!rawImage || !rawImage.startsWith("http")) { skippedNoImage++; continue; }
      const imageUrl = upscaleImageUrl(rawImage);

      // Price — sale_price comes from search_price.
      // For original_price, try rrp_price first (standard Awin), then merchant-specific
      // fallbacks: product_price_old (used by Snipes EU) and base_price.
      // Also derive an original price from `saving` (absolute discount in currency)
      // when no reference price column is filled.
      const salePrice = toNum(r.search_price);
      let originalPrice =
        toNum(r.rrp_price) ??
        toNum(r.product_price_old) ??
        toNum(r.base_price);
      const savingAbs = toNum(r.saving);
      if ((!originalPrice || originalPrice <= 0) && salePrice && savingAbs && savingAbs > 0) {
        originalPrice = salePrice + savingAbs;
      }

      // Sanitize: 0 or values not strictly greater than sale_price are not real RRPs
      if (!originalPrice || originalPrice <= 0 || (salePrice && originalPrice <= salePrice)) {
        originalPrice = null;
      }
      if (!salePrice || salePrice <= 0) { skippedNoPrice++; continue; }
      // Le site n'affiche que les vraies promos (prix barré) : inutile de stocker le reste,
      // ça remplissait le disque de la base gratuite (×3 lignes, écritures quotidiennes).
      if (!originalPrice) { skippedNoPrice++; continue; }

      let discount = toNum(r.savings_percent);
      if ((!discount || discount <= 0) && originalPrice && originalPrice > salePrice) {
        discount = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
      }
      discount = discount ?? 0;

      // Prix barrés gonflés : au-delà de 90 % de remise, le prix de référence
      // n'est pas crédible (constaté sur Sport Outlet). On neutralise le prix
      // barré plutôt que de supprimer l'offre.
      // Aucune remise n'est écartée ici : leur authenticité est vérifiée sur le catalogue complet
      // (scripts/verification-remises.py : autres partenaires, autres coloris, historique des prix).
      if (!originalPrice) { skippedNoPrice++; continue; }

      const merchantId = r.merchant_id || "0";
      merchantIds.add(merchantId);
      const productId = r.aw_product_id || r.merchant_product_id || "";
      if (!productId) continue;
      const id = `awin-${merchantId}-${productId}`;
      if (importedIds.has(id)) continue;
      importedIds.add(id);

      const title = (r.product_name || "").trim();
      if (!title) { skippedNoTitle++; continue; }
      if (isOffTopic(title, r.merchant_product_category_path || r.merchant_category || r.category_name || "", r.description || "")) {
        skippedOffTopic++;
        continue;
      }


      if (GROS_GENERALISTES.has(r.merchant_id) && !directRunningRetenu(r.brand_name || "", r.merchant_product_category_path || r.merchant_category || "")) {
        skippedOffTopic++;
        continue;
      }

      if (r.merchant_id === HUGO_BOSS_ID && !hugoBossRetenu(r.merchant_product_category_path || r.merchant_category || "", title)) {
        skippedOffTopic++;
        continue;
      }

      if ((r.merchant_id === ZADIG_VOLTAIRE_ID || LUXE_DAISYCON_IDS.includes(r.merchant_id)) && !zadigVoltaireRetenu(r.merchant_product_category_path || r.merchant_category || "", title)) {
        skippedOffTopic++;
        continue;
      }

      if (r.merchant_id === WILSON_ID && !wilsonRetenu(r.merchant_product_category_path || r.merchant_category || "", title)) {
        skippedOffTopic++;
        continue;
      }

      if (r.merchant_id === BLUE_TOMATO_ID && !blueTomatoRetenu(r.merchant_product_category_path || r.merchant_category || "")) {
        skippedOffTopic++;
        continue;
      }

      const merchant = NOMS_MARCHANDS[r.merchant_id] || (r.merchant_name || "").trim() || "Awin";
      merchantNames.set(merchantId, merchant);
      const brand = cleanBrand(r.brand_name || "", merchant);
      const category = inferCategory(r.merchant_product_category_path || r.merchant_category || r.category_name || "", title);
      const gender = inferGender(title, r.description || "", r.merchant_product_category_path || r.merchant_category || "", r["Fashion:suitable_for"] || r.gender || r.product_gender || "");

      let dealLevel = "promo-normale", flameCount = 1;
      if (discount >= 50) { dealLevel = "hot-deal"; flameCount = 3; }
      else if (discount >= 30) { dealLevel = "bon-deal"; flameCount = 2; }

      buffer.push({
        id,
        title: title.slice(0, 500),
        brand,
        category,
        gender,
        gender_label: genderToLabel(gender),
        sale_price: salePrice,
        original_price: originalPrice,
        discount_percent: discount,
        image_url: imageUrl,
        product_url: r.merchant_deep_link || r.aw_deep_link || "",
        affiliate_url: r.aw_deep_link || "",
        merchant,
        source: r.source || "awin", // « daisycon » pour les flux Daisycon convertis
        currency: r.currency || "EUR",
        description: (r.description || "").slice(0, 600), // limité : la base gratuite a peu de disque
        promo_start_date: r.valid_from || null,
        promo_end_date: r.valid_to || null,
        is_super_deal: discount >= 50,
        deal_level: dealLevel,
        flame_count: flameCount,
        detected_at: runStartedAt,
        // Taille de cette ligne du flux (une ligne = une taille d'un coloris) ; regroupées par coloris dans deals-json.
        size: ((r["Fashion:size"] || r.size || (/^(Direct Running|Handball Store|Direct Volley)\b/i.test(merchant) ? r.custom_1 : "") || "").trim().slice(0, 24)) || null,
        ean: /^\d{8,14}$/.test((r.ean || r.product_GTIN || r.gtin || "").trim()) ? (r.ean || r.product_GTIN || r.gtin).trim().replace(/^0+(?=\d{12,13}$)/, "") : null,
      });

      if (buffer.length >= BATCH_SIZE) await flushBuffer();

      if (rowCount % 5000 === 0) {
        console.log(`⏳ ${rowCount} rows scanned, ${kept + buffer.length} kept`);
      }
    }

    await flushBuffer();
    console.log(`✅ Total: ${rowCount} rows scanned, ${kept} imported`);

    // Nettoyage : toutes les offres importées par ce run ont detected_at =
    // run_started_at. On supprime celles du marchand restées plus anciennes,
    // uniquement si le flux a été lu jusqu'au bout (dernier morceau).
    let deleted = 0;
    if (doCleanup && reachedEnd && kept > 0) {
      for (const mid of merchantIds) {
        // Parcours par clé primaire (pagination keyset, 1000 lignes/requête)
        // puis suppression par lots de 200 : chaque requête reste courte même
        // quand la table est gonflée par les upserts successifs.
        const lo = `awin-${mid}-`, hi = `awin-${mid}.`;
        let cursor = lo;
        const stale: string[] = [];
        for (let guard = 0; guard < 500; guard++) {
          const { data: page, error: selErr } = await supabase
            .from("deals").select("id,detected_at")
            .gt("id", cursor).lt("id", hi)
            .order("id", { ascending: true })
            .limit(1000);
          if (selErr) { console.error("cleanup select failed", selErr); throw selErr; }
          if (!page || page.length === 0) break;
          for (const d of page) if (!d.detected_at || d.detected_at < runStartedAt) {
            // comparaison robuste (formats ISO différents)
            if (!d.detected_at || new Date(d.detected_at).getTime() < new Date(runStartedAt).getTime()) stale.push(d.id);
          }
          cursor = page[page.length - 1].id;
          if (page.length < 1000) break;
        }
        console.log(`🧹 ${stale.length} offres obsolètes à supprimer pour ${mid}`);
        for (let j = 0; j < stale.length; j += 200) {
          const { error: delErr } = await supabase.from("deals").delete().in("id", stale.slice(j, j + 200));
          if (delErr) { console.error("cleanup delete failed", delErr); throw delErr; }
          deleted += Math.min(200, stale.length - j);
        }
      }
    }

    const result = {
      success: true,
      fid: fidParam,
      offset, limit, run_started_at: runStartedAt,
      reached_end: reachedEnd,
      cleanup_done: doCleanup && reachedEnd && kept > 0,
      total_rows: rowCount,
      imported: kept,
      deleted_stale: deleted,
      skipped: { no_image: skippedNoImage, no_price: skippedNoPrice, out_of_stock: skippedOutOfStock, no_title: skippedNoTitle, off_topic: skippedOffTopic },
    };
    console.log("🎉 Done:", JSON.stringify(result));

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("❌ Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
