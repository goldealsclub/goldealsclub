import { sansReferenceIncertaine } from "./reference-prix.js";
import { inferBrand } from "@/lib/brand-normalization";
import { expandDeal, upgradeImageUrl } from "@/lib/catalogue-compact.js";
import { lienPubliable } from "@/lib/affiliation.js";

export type DealLevel = "hot-deal" | "bon-deal" | "promo-normale";
export type Category = "sneakers" | "jackets" | "hoodies" | "tshirts" | "t-shirts" | "pants" | "pantalons" | "accessories" | "accessoires" | "vestes" | "autres";
export type Gender = "homme" | "femme" | "enfant" | "unisexe";

export interface Deal {
  id: string;
  title: string;
  brand: string;
  category: Category;
  gender: Gender;
  gender_label: string;
  sale_price: number | null;
  original_price: number | null;
  discount_percent: number | null;
  image_url: string;
  product_url: string;
  affiliate_url: string | null;
  merchant: string;
  source: string;
  currency: string;
  description: string;
  promo_start_date: string;
  promo_end_date: string | null;
  is_super_deal: boolean;
  /** Remise vérifiée (« partenaire ») ou prix barré corrigé (« corrige ») : scripts/verification-remises.py */
  verif?: "partenaire" | "corrige";
  /** Tailles proposées par le marchand pour ce coloris (brutes ; voir src/lib/sizes.ts). */
  sizes?: string[];
  /** Prix le plus bas relevé depuis N jours, après une vraie baisse (scripts/prix-bas.py). */
  bas?: number;
  /** Date d'arrivée dans le catalogue (AAAA-MM-JJ), offres arrivées depuis moins de 7 jours (scripts/prix-bas.py). */
  vu?: string;
  deal_level: DealLevel;
  flame_count: number;
  popularity: number;
  saved: boolean;
  detected_at: string;
}

export interface Seller {
  name: string;
  logo: string;
  dealCount: number;
  trusted: boolean;
}

// Marchands partenaires réels (flux Awin). Le nombre d'offres est calculé à
// l'affichage avec sellersWithCounts() — plus de chiffres inventés.
export const sellers: Seller[] = [
  { name: "Snipes", logo: "", dealCount: 0, trusted: true },
  { name: "Sport Is Good", logo: "", dealCount: 0, trusted: true },
  { name: "Training Fit", logo: "", dealCount: 0, trusted: true },
  { name: "Sneakin", logo: "", dealCount: 0, trusted: true },
  { name: "Sport Outlet", logo: "", dealCount: 0, trusted: true },
  { name: "Kappa", logo: "", dealCount: 0, trusted: true },
  { name: "PlanetFoot", logo: "", dealCount: 0, trusted: true },
  { name: "JD Sports", logo: "", dealCount: 0, trusted: true },
  { name: "Direct Running", logo: "", dealCount: 0, trusted: true },
  { name: "Atmosfera Sport", logo: "", dealCount: 0, trusted: true },
  { name: "Basket Center", logo: "", dealCount: 0, trusted: true },
  { name: "Sneakids", logo: "", dealCount: 0, trusted: true },
  { name: "Foot Store", logo: "", dealCount: 0, trusted: true },
  { name: "Puma", logo: "", dealCount: 0, trusted: true },
  { name: "Superdry", logo: "", dealCount: 0, trusted: true },
  { name: "DressInn", logo: "", dealCount: 0, trusted: true },
  { name: "RunnerInn", logo: "", dealCount: 0, trusted: true },
  { name: "GoalInn", logo: "", dealCount: 0, trusted: true },
  { name: "TrainInn", logo: "", dealCount: 0, trusted: true },
  { name: "KidInn", logo: "", dealCount: 0, trusted: true },
  { name: "TrekkInn", logo: "", dealCount: 0, trusted: true },
  { name: "XtremeInn", logo: "", dealCount: 0, trusted: true },
  { name: "SnowInn", logo: "", dealCount: 0, trusted: true },
  { name: "Place des Tendances", logo: "", dealCount: 0, trusted: true },
  { name: "Blue Tomato", logo: "", dealCount: 0, trusted: true },
  { name: "Wilson", logo: "", dealCount: 0, trusted: true },
];

export function sellersWithCounts(list: { merchant?: string }[]): Seller[] {
  return sellers
    .map((s) => ({
      ...s,
      dealCount: list.filter((d) => (d.merchant || "").toLowerCase().includes(s.name.toLowerCase())).length,
    }))
    .filter((s) => s.dealCount > 0)
    .sort((a, b) => b.dealCount - a.dealCount);
}

export function isTrustedMerchant(merchant: string): boolean {
  for (const s of sellers) {
    if (s.trusted && merchant.toLowerCase().includes(s.name.toLowerCase())) return true;
  }
  return false;
}

/** Check if an image URL is usable (not empty) */
function isValidImage(url: string): boolean {
  return !!url && url.trim() !== "";
}

// upgradeImageUrl : partagée avec la compaction du catalogue servi (src/lib/catalogue-compact.js).

const RX_accessKw = motsVersRegex(["casquette","cap ","cap,","sac ","bag ","bag,","backpack","bagpack","chaussette","sock","socks","socken","bonnet","beanie","ceinture","belt","écharpe","scarf","gant","glove","porte","wallet","lunette","bandeau","headband","chapeau","hat ","9forty","9twenty","9fifty","59fifty","mvp ","new era","flexfit","durag","balaclava","bauchtasche","crossbody","neckwarmer","chain ","bikini","trunk ","trunks","cache-cou","cache-oreilles","brassard","bracelet","caleçon","boxer","boxers","briefs","underwear","slip ","underpant","sous-vêtement","blitzing","cuff ","fitted ","visor","brim","tumbler","stanley","quencher"," ball ","deflated","romper","hipbag","fanny","springer","duffle","airliner","casio","watch ","montre","snapback","bucket ","trucker","strapback","dad cap","waist bag","mini bag","shoulder bag","tote ","clutch","keychain","porte-clé","sunglasses","lunettes","g-shock","day pak","patrol pack","convertible hood","quarter sock","denim cap","ga-","gma-","gm-s","gbd-","dw-","playground 2.0"]);
const RX_enfantExclude = motsVersRegex(["baby tee","bra ","crop","robe di kappa","junior mesure","junior porte"]);
const RX_enfantKw = motsVersRegex(["pour ado","pour enfant"," enfant","enfants","enfant ",
    "kids","junior","bébé","nourrisson","toddler","infant","little kids",
    "big kids","td ","ps ","gs ","(gs)","(td)","(ps)","youth",
    "jeune enfant","petit enfant","newborn","nouveau-né",
    "tee & short set","short set ","kinder","jdb ","sportsweat "]);
const RX_femmeExclude = motsVersRegex(["robe di kappa","dress shirt","stacked western"]);
const RX_femmeKw = motsVersRegex(["pour femme"," femme "," femme,"," femmes ","pour fille"," fille ","women","woman","wmns","w's ","ladies","damen"," mujer "," donna ",
    "baby tee","bra ","brassière","legging","sports bra","sport bra","crop top",
    "cropped top","cropped ","crop ","mini skirt","mini jupe","dress ","bikini top",
    "yoga ","maternity","enceinte","low waist","hooded top","racer top","tank top wmn","wmn",
    "wide leg","wide-leg","high rise","high-rise","low rise","flare flap","parachute high","ribbed tank","rib tank",
    "classic ultra mini","classic mini ","tazz","lowmel","funkette","tazzelle","disquette",
    "pipah","cora sand","goldenstar","scuffette","w disquette","w classic",
    " gls","pro sculpt","phoenix fleece","brooklyn fleece oversized",
    "high-waisted","jupe ","escarpin","ballerine","soutien-gorge","nuisette"]);
const RX_hommeKw = motsVersRegex(["pour homme"," homme "," homme,"," hommes ","pour garçon"," garçon "," garcon ",
    "men's","for men"," herren "," mens "," male "," hombre "," uomo ","boxer homme","caleçon homme"]);
const RX_hoodieExclude = motsVersRegex(["short","pant","jogger","legging","bermuda","cargo","jogging","jeans","jean ","tracksuit","track suit","sweatpant","skirt","jupe","robe ","dress ","sock","socks","socken","chaussette"]);
const RX_hoodieKw = motsVersRegex(["hoodie","hooded-","sweatshirt","sweat ","sweat,","sweats ","capuche","pullover","crew neck","crewneck","sweater","sweatjacket","tracktop","track top","trainingstop","zip top","halfzip","half-zip","half zip","zipper ","flc po ","troyer"]);
const RX_jacketKw = motsVersRegex(["jacket","veste","manteau","coat","blouson","parka","doudoune","windbreaker","wind breaker","windrunner","coupe-vent","bomber","puffer","gilet","weste ","overshirt","vest ","anorak","softshell","teddy ","firebird tt","jacke ","sherpa","traningsjacke","sst tt","cardigan","mount hope","winterized","wr fz","adverzip"]);
const RX_pantsExclude = motsVersRegex(["shortsleeve","short sleeve","short-sleeve"]);
const RX_pantsKw = motsVersRegex(["pantalon","jogger","pant ","pants","legging","shorts","bermuda","cargo","jogging","jean ","jeans","flared","flare ","slim fit","baggy","survêtement","ensemble","trainingsanzüge","straight tp","tracküants","trackpant","track pant","sweatpant","sweatpants","training pant","tracksuit","trainingsanzug","track suit","inseam","trainingshose","jggr ","bootcut"]);
const RX_sneakerKw = motsVersRegex(["sneaker","basket ","baskets","chaussure","shoe","footwear","air max","air force","dunk","jordan post","jordan 1 ","jordan 4 ","jordan 5 ","jordan 11","yeezy","new balance ","574","990","2002r","gel-","gel ","asics","old skool","sk8-","chuck taylor","converse","all star","stan smith","superstar","forum","gazelle","samba","campus","ozweego","ultraboost","slide","mule","sandale","tong","tongs","adilette","claquette","arizona eva","dr. martens","dr martens","vans ","era ","palermo","suede ","classic az","croco ","offcourt","slingback","reebok classic","puma cali","knu skool","lowpro","stealthform","cloudmonster","cloudswift","speedcross","xt-6","v2 ","made in ","fresh foam","fuelcell","1906","hoka ","clifton","bondi ","arahi","timberland ","premium 6","chukka","boat shoe","loafer","mocassin","espadrille","sabot","birkenstock","speedcat","mostro","predator sala","technochaos","spiritain","spiritian","adistar","megaride","ghostride","taekwondo","firebird lacett","spacer cutline","galaxy og","dame x ","tokyo w ","zx 500","total 90","vertebrae","gato ","sb chron","sb force","inhale ","fade nitro","arizona nylon","creeper","pluto ","neo run","citigo","shadow skate","venice skate","skate low","command ","club low ","h-street","lafranc","la franc","lxry 2k","lxyr 2k","89 2k","89 prm","89 up","89 tailor","89 classic","89 lxry","prime runner","goalgetter","goldenglow","session ","stadium 90","court graffik"," stag ","dc stag","infinite pro","echo ","aura ","ld-1000","play off speckle","jordan los","pipah plateau","classic ultra mini","classic mini ","tazz","disquette","lowmel","funkette","tazzelle","classic micro","cora sand","t-clip","spinor","l003 ","cloud 6","cloudtilt","cloudsurfer","cloudvista","cloudnova","xt-whisper","acs+","acs +","ava rover","avanti ","pointe ","hammer street","r400 ","club c ","skepta ","italia 70s","japan w ","anthony edwards","jordan remix","salomon ","on cloud","tasman","trekker","train 89","masters court","bedford","stone street","hylane","motion 6","cloudzone","sprint trekker","euro trekker","field trekker","lace up","spiridon","zoom spiridon","spizike","air zoom","air rift","pegasus","vomero","winflo","react ","flyknit","presto","huarache","tuned ","tn ","air more","uptempo","max 90","max 95","max 97","max 1 ","max 270","max 720","janoski","classic nylon","evx pump","adiracer","pumps nylon","post "]);
const RX_tshirtKw = motsVersRegex(["t-shirt","tee ","tee,","tee-","jersey","polo ","maillot","débardeur","tank top","tanktop","shortsleeve","short sleeve","short-sleeve"," crew ","trikot","chemise","pintuck t ","cropped t ","baseball shirt","baseballshirt"," shirt ","shirt,","crop top","v-neck","mesh button front","dress ","swingman"]);
/** Liste de mots → une seule expression (recherche de sous-chaîne, comme .includes) : ~10× plus rapide
 *  que .some(includes) sur 16 000 offres à chaque chargement (02/01/2027). */
function motsVersRegex(mots: string[]): RegExp {
  return new RegExp(mots.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"));
}

/** Infer gender from description, falling back to the gender field */
function inferGender(genderField: string, description: string, title: string): Gender {
  const desc = (description || "").toLowerCase();
  const ttl = (title || "").toLowerCase();
  const combined = ` ${desc} ${ttl} `;

  // Enfant-specific patterns — check FIRST since "Enfant" in title is definitive
  if (RX_enfantKw.test(combined) && !RX_enfantExclude.test(combined)) return "enfant";

  // Femme-specific patterns
  if (RX_femmeKw.test(combined) && !RX_femmeExclude.test(combined)) return "femme";

  // Homme-specific patterns — seulement des signaux explicites
  if (RX_hommeKw.test(combined)) return "homme";

  const g = (genderField || "").toLowerCase();
  if (g === "homme" || g === "men") return "homme";
  if (g === "femme" || g === "women") return "femme";
  if (g === "enfant" || g === "kids") return "enfant";
  if (g === "unisexe" || g === "unisex") return "unisexe";

  return "unisexe";
}

/** Derive gender_label from gender */
function genderToLabel(gender: Gender): string {
  switch (gender) {
    case "homme": return "Homme";
    case "femme": return "Femme";
    case "enfant": return "Enfant";
    case "unisexe": return "Unisexe";
    default: return "";
  }
}

/** Infer category from title keywords when source category seems wrong */
function inferCategory(category: string, title: string): Category {
  const t = ` ${(title || "").toLowerCase()} `;

  // 0. Noms de produits sans ambiguïté, testés AVANT les mots-clés partiels
  //    (sinon « Bottes western » → vestes via « weste », « Chaussettes Crew » → t-shirts…)
  if (/^ (sac|sacs|sacoche|chaussettes?|socks?|ballons?|balles?|casques?|bob|bonnets?|casquettes?|gants?|ceintures?|gourdes?|cagoule|tour de cou|bandeau|serviette|trousse|valise)\b/.test(t)
    || /\b(sac à dos|sac de sport|crew socks?|ballon de|mini-ballon)\b/.test(t)) return "accessoires";
  const FOOTWEAR = /\b(chaussures?|sneakers?|bottes?|bottines?|boots?|sandales?|claquettes?|tongs?|baskets)\b/;
  const APPAREL = /\b(t-shirts?|tee|hoodie|sweat\S*|leggings?|pantalons?|shorts?|vestes?|jackets?|polos?|chemises?|maillots?|robes?|chaussettes?|socks?)\b|bootcut|boot cut|désodorisant/;
  if ((/^ (chaussures?|sneakers?|bottes?|bottines?|boots?|sandales?|claquettes?|tongs?|baskets?) /.test(t) && !/\b(hoodie|sweat\S*|t-shirts?|tee)\b/.test(t))
    || (FOOTWEAR.test(t) && !APPAREL.test(t))) return "sneakers";
  if (/\b(brassi[èe]re|soutien-gorge|sports? bra|rashguard)\b/.test(t) || /^ haut /.test(t)) return "t-shirts";
  if (/\bsweat-shirt|sweat à capuche|sweatshirt à capuche/.test(t)) return "hoodies";
  if (/^ (blazers?|cabans?|trench)\b/.test(t)) return "vestes";
  if (/^ (chemisiers?|blouses?|tuniques?|bodys?)\b/.test(t)) return "t-shirts";
  if (/^ (derbies?|derbys?|escarpins?|ballerines?|mocassins?|espadrilles?)\b/.test(t)) return "sneakers";
  if (/^ (slips?|shorty|culottes?|strings?|tangas?|boxers?|caleçons?)\b/.test(t) || /\bsloggi\b/.test(t)) return "accessoires";
  if (/\b(short|collant|cuissard)s?\b/.test(t) && !/short[ -]?sleeve|manches? courtes?|jacket|veste|doudoune|parka/.test(t)) return "pantalons";

  // 1. Jackets FIRST – "Short Puffer Jacket" must not match "short " in pants
  const tJacket = t.replace("teddy smith", ""); // marque, pas un « teddy »
  if (RX_jacketKw.test(tJacket)) return "vestes";

  // 2. Hoodies — exclude items that also match pants/shorts/skirt keywords
  if (RX_hoodieKw.test(t) && !RX_hoodieExclude.test(t)) return "hoodies";

  // 2b. Fleece tops only (exclude fleece shorts/pants/skirts)
  if (t.includes("fleece") && !RX_hoodieExclude.test(t)) return "hoodies";

  // 3. Pants — use pantsExclude to avoid "shorts" matching "shortsleeve"
  if (RX_pantsKw.test(t) && !RX_pantsExclude.test(t)) return "pantalons";

  // 3b. Hauts nommés « Top » ou à manches longues (« Total 90 Dri-FIT Long-Sleeve Soccer Top »,
  //     17/12/2026) : à classer avant les noms de modèles de sneakers (« total 90 »).
  //     « High Top » / « Mid Top » (chaussures) et le modèle « Top » d'Havaianas (titre qui
  //     commence par « Top ») restent des chaussures.
  if (!/\b(robes?|dress|jumpsuit|combinaisons?|bodys?|set|ensembles?|pulls?|zip)\b/.test(t)
    && (/long[- ]?sleeve|longsleeve|manches? longues/.test(t)
      || (/\w \btops?\b/.test(t) && !/\b(high|hi|mid|low)[- ]?tops?\b/.test(t)))) return "t-shirts";

  // 4. T-shirts
  if (RX_tshirtKw.test(t)) return "t-shirts";

  // 5. Accessories – removed "knit "
  if (RX_accessKw.test(t)) return "accessoires";

  // 6. Sneakers last
  if (RX_sneakerKw.test(t)) return "sneakers";

  // 7. Rattrapage des familles qui tombaient en "autres"
  if (/(botte|bottine|chausson|clog\b|crocs|mule[s]?\b|sabot|espadrille|mocassin|loafer|derby\b|ballerine)/i.test(t)) return "sneakers";
  if (/(pull\b|pull |pull-|polaire|tricot|cardigan|col-v|col rond|col roul[ée])/i.test(t)) return "hoodies";
  if (/(chemise|blouse|chasuble|body\b)/i.test(t)) return "t-shirts";
  if (/(cuissard|sous-short|corsaire|pantacourt|salopette|surv[êe]tement)/i.test(t)) return "pantalons";
  if (/(combinaison de ski|combinaison hiver)/i.test(t)) return "vestes";
  if (/(b[ée]ret|banane|sacoche|lacet|laces\b|moufle|jambi[èe]re|genouill[èe]re|coudi[èe]re|chevill[èe]re|prot[èe]ge|brassard|manchon|cagoule|tour de cou|mitaine|serre-t[êe]te)/i.test(t)) return "accessoires";

  return category as Category;
}

/** Les flux Awin des magasins de sport contiennent aussi des produits hors mode
 *  (maison, jouets, outillage, équitation, pêche, musculation, nutrition…), souvent
 *  avec des titres en allemand. Règle : un article resté en « autres » après
 *  classement n'est gardé que s'il ressemble à un vêtement. */
const AUTRES_KEEP = /\b(robes?|jupes?|jupe-short|combinaisons?|combi|tenues?|ensembles?|surv[êe]tements?|dress|skirt|jumpsuit|overall|salopettes?|bodys?|tuniques?|lingerie|pyjamas?|peignoirs?|nuisettes?|maillots?|jersey|shorty|ponchos?|capes?|knickers|tights|swimsuit|trikot|kleid|rock|bademode|badeanzug)\b/i;

// Équipement de sport, accessoires techniques, animaux… : hors du périmètre mode/streetwear,
// quelle que soit la catégorie du flux (contrôle du 20/10/2026).
// « Crème » et « bandes » ne comptent que comme produits (crème chauffante, bandes de
// boxe) : JD Sports écrit le coloris « - Crème, Crème » et adidas parle de « 3 bandes »
// (11/12/2026 : 13 sneakers et vêtements JD masqués à tort).
const EQUIPEMENT = /\b(ballons?(?!\s+court)|prot[eè]ge[s-]?\w*|coquilles?|gants? de (boxe|gardien|frappe|musculation)|casques?|bouteilles?|gourdes?|gobelets?|tapis|sacs? de frappe|semelles?|cr[eè]mes? (chauffantes?|de|pour|hydratantes?|solaires?|nettoyantes?|apaisantes?|anti-?\w+)|trousses?|flocages?|appareils?|disques?|mat[eé]riel|halt[eè]res?|kettlebells?|raquettes?|plots?|cerceaux?|filets?|chevaux|cheval|[eé]quitation|chiens?|jibbitz|kimonos?|judogi|karategi|dobok|rashguards?|bandes? (de (boxe|judo|r[eé]sistance|kin[eé]siologie|support|couleur)|[eé]lastiques?)|chevill[eè]res?|genouill[eè]res?|bandages?)\b/i;

export function isNonFashion(title: string, category: string): boolean {
  if (EQUIPEMENT.test(title || "")) return true;
  return category === "autres" && !AUTRES_KEEP.test(title || "");
}

/** Normalize raw JSON deals, filtering out broken entries.
 *  Dedupe strategy: collapse SKU/size variants but PRESERVE color variants.
 *  → primary key = merchant + image_url (different colors = different images)
 *  → fallback   = merchant + brand + normalized title (when image is missing) */
export function normalizeDeals(raw: any[], horsListe?: Map<string, Deal>): Deal[] {
  const g = normaliser(raw, horsListe);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/**
 * Même traitement, en laissant la main au navigateur toutes les ~1 500 offres (02/01/2027) :
 * le traitement de 16 000 offres bloquait la page 1 à 2 s d'affilée sur téléphone (TBT Lighthouse).
 */
export async function normalizeDealsParEtapes(raw: any[], horsListe?: Map<string, Deal>): Promise<Deal[]> {
  const g = normaliser(raw, horsListe);
  let r = g.next();
  while (!r.done) {
    await laisserLaMain();
    r = g.next();
  }
  return r.value;
}

const laisserLaMain = () =>
  new Promise<void>((ok) => {
    const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (s?.yield) s.yield().then(ok);
    else setTimeout(ok, 0);
  });

const ETAPE = 1500;

function* normaliser(raw: any[], horsListe?: Map<string, Deal>): Generator<void, Deal[], void> {
  const uniqueDeals = new Map<string, any>();
  // Offres du catalogue absentes de la liste (autre taille d'un même article,
  // équipement, sans prix barré) : gardées à part pour que leur page s'ouvre quand
  // même, car Pinterest, Telegram, les pages SEO et Google y renvoient (11/12/2026).
  const ecartees: any[] = [];

  let compteur = 0;
  for (const item of raw) {
    if (++compteur % ETAPE === 0) yield;
    // /deals.json est servi en version compacte (voir src/lib/catalogue-compact.js).
    const d = expandDeal(item);
    if (!isValidImage(d.image_url || "")) continue;

    const originalPrice = Number(d.original_price);
    const salePrice = Number(d.sale_price);
    const merchant = (d.merchant || "").toLowerCase().trim();

    if (!Number.isFinite(salePrice) || salePrice <= 0) continue;

    // Prix barré gardé seulement s'il représente au moins 1 % de remise (02/01/2027) : 34,95 € au
    // lieu de 35 € s'affichait « −0 % », ce qui n'est pas une promotion.
    const hasValidOriginalPrice = Number.isFinite(originalPrice) && originalPrice > salePrice && Math.round((1 - salePrice / originalPrice) * 100) >= 1;

    d.sale_price = salePrice;
    d.original_price = hasValidOriginalPrice ? originalPrice : null;
    d.discount_percent = hasValidOriginalPrice
      ? Math.round(((originalPrice - salePrice) / originalPrice) * 100)
      : null;

    const img = (d.image_url || "").trim();
    const titleNorm = (d.title || "")
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const dedupeKey = img
      ? `${merchant}|img:${img}`
      : `${merchant}|t:${(d.brand || "").toString().trim().toLowerCase()}|${titleNorm}`;

    if (!uniqueDeals.has(dedupeKey)) {
      uniqueDeals.set(dedupeKey, d);
    } else if (horsListe) {
      ecartees.push(d);
    }
  }

  const categories = new Map<any, Category>();
  const categorieDe = (d: any) => {
    let c = categories.get(d);
    if (c === undefined) { c = inferCategory(d.category || "autres", d.title || ""); categories.set(d, c); }
    return c;
  };
  const listee = (d: any) =>
    // Site de promos : un article sans prix barré (aucune remise) n'est pas affiché.
    d.original_price !== null &&
    // Jamais de lien marchand non affilié : sans lien affilié vérifié, l'offre n'est pas listée
    // (sa fiche reste ouverte, sans bouton vers la boutique). Voir src/lib/affiliation.js.
    lienPubliable(d) &&
    !isNonFashion(d.title || "", categorieDe(d));
  const gardees: any[] = [];
  for (const d of uniqueDeals.values()) {
    if (++compteur % ETAPE === 0) yield;
    if (listee(d)) gardees.push(d);
    else if (horsListe) ecartees.push(d);
  }

  const enrichir = (d: any, i: number): Deal => {
    const brand = inferBrand(d.brand || "", d.title || "");
    const gender = inferGender(d.gender || "", d.description || "", d.title || "");
    const category = categorieDe(d);
    let discountPercent = d.discount_percent ?? null;
    if (d.original_price && d.sale_price && d.original_price > d.sale_price) {
      discountPercent = Math.round(((d.original_price - d.sale_price) / d.original_price) * 100);
    }

    let dealLevel = d.deal_level || "promo-normale";
    let flameCount = d.flame_count ?? 1;
    if (discountPercent !== null) {
      if (discountPercent >= 50) { dealLevel = "hot-deal"; flameCount = 3; }
      else if (discountPercent >= 30) { dealLevel = "bon-deal"; flameCount = 2; }
      else { dealLevel = "promo-normale"; flameCount = 1; }
    }

    // prix de référence non fiable (voir reference-prix.js) : ni prix barré ni remise, partout sur le site
    return sansReferenceIncertaine({
      ...d,
      id: d.id || `deal-${i}-${(d.title || "").slice(0, 30).replace(/\s+/g, "-").toLowerCase()}`,
      image_url: upgradeImageUrl(d.image_url || ""),
      brand,
      category,
      gender,
      gender_label: genderToLabel(gender),
      source: d.source || "",
      currency: d.currency || "EUR",
      promo_start_date: d.promo_start_date || d.detected_at || "",
      promo_end_date: d.promo_end_date || null,
      discount_percent: discountPercent,
      deal_level: dealLevel as DealLevel,
      flame_count: flameCount,
    }) as Deal;
  };

  if (horsListe) {
    horsListe.clear();
    if (horsListe instanceof CarteHorsListe) {
      // ~10 000 offres hors liste : enrichies seulement quand une page en a besoin (02/01/2027, perf mobile)
      horsListe.remplir(ecartees.filter((d) => d.id).map((d, i) => [d.id, () => enrichir(d, i)]));
    } else {
      ecartees.forEach((d, i) => { if (d.id) horsListe.set(d.id, enrichir(d, i)); });
    }
  }
  const resultat: Deal[] = [];
  for (let i = 0; i < gardees.length; i++) {
    if (i % ETAPE === 0 && i) yield;
    resultat.push(enrichir(gardees[i], i));
  }
  return resultat;
}

/** Offres hors liste, enrichies à la demande (même interface qu'une Map). */
export class CarteHorsListe extends Map<string, Deal> {
  private brut = new Map<string, () => Deal>();
  remplir(entrees: [string, () => Deal][]) { this.brut = new Map(entrees); }
  reprendre(autre: CarteHorsListe) { super.clear(); this.brut = autre.brut; }
  override clear() { super.clear(); this.brut = new Map(); }
  override has(k: string) { return super.has(k) || this.brut.has(k); }
  override get(k: string) {
    if (!super.has(k)) { const f = this.brut.get(k); if (!f) return undefined; super.set(k, f()); }
    return super.get(k);
  }
  override get size() { return this.brut.size; }
  override keys() { return this.brut.keys(); }
  override *values(): MapIterator<Deal> { for (const k of this.brut.keys()) yield this.get(k) as Deal; }
  override *entries(): MapIterator<[string, Deal]> { for (const k of this.brut.keys()) yield [k, this.get(k) as Deal]; }
  override [Symbol.iterator]() { return this.entries(); }
  override forEach(fn: (v: Deal, k: string, m: Map<string, Deal>) => void) { for (const [k, v] of this.entries()) fn(v, k, this); }
}
export const deals: Deal[] = [];
/** Pages d'offres hors liste (voir normalizeDeals) : ouvertes par lien direct seulement. */
export const dealsHorsListe: Map<string, Deal> = new CarteHorsListe();
let _loading = false;
let _loaded = false;
let _listeners: Array<() => void> = [];
let _revalidating = false;

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/* -------------------------------------------------------------------------- */
/* Browser-side cache (localStorage) with TTL.                                */
/*   - FRESH window (15 min): served instantly, no revalidation needed.       */
/*   - STALE window (24 h): served instantly, revalidated in background.      */
/*   - Past 24 h: cache is ignored.                                           */
/*   Keyed by build version so a deploy invalidates everything atomically.    */
/* -------------------------------------------------------------------------- */
const CACHE_KEY = "gdc:deals-cache:v1";
const CACHE_FRESH_MS = 15 * 60 * 1000;          // 15 minutes
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;   // 24 hours
const BUILD_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined)
  ?? (import.meta.env.MODE as string | undefined)
  ?? "dev";

type CachedPayload = { v: string; ts: number; raw: any[] };

function readCache(): CachedPayload | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    const txt = window.localStorage.getItem(CACHE_KEY);
    if (!txt) return null;
    const parsed = JSON.parse(txt) as CachedPayload;
    if (!parsed || parsed.v !== BUILD_VERSION || !Array.isArray(parsed.raw)) return null;
    if (Date.now() - parsed.ts > CACHE_MAX_AGE_MS) return null;
    return parsed;
  } catch { return null; }
}

function writeCache(raw: any[]) {
  if (typeof window === "undefined" || !window.localStorage) return;
  // Le catalogue complet (≈ 8 Mo) dépasse le quota du navigateur (≈ 5 Mo) : l'écriture échouait à
  // chaque visite après une sérialisation coûteuse. On ne tente plus (02/01/2027).
  if (raw.length > 2000) { try { window.localStorage.removeItem(CACHE_KEY); } catch { /* rien */ } return; }
  try {
    const payload: CachedPayload = { v: BUILD_VERSION, ts: Date.now(), raw };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Quota exceeded → drop the cache silently.
    try { window.localStorage.removeItem(CACHE_KEY); } catch {}
  }
}

function isCacheFresh(c: CachedPayload): boolean {
  return Date.now() - c.ts < CACHE_FRESH_MS;
}

const CATALOGUE_STATIQUE = true;

/** Fetch the live edge function (deals-json). Slow (2-5s) but always fresh. */
async function fetchLive(): Promise<any[] | null> {
  // Désactivé (déc. 2026) : le catalogue est fabriqué chaque nuit par GitHub
  // (workflow « Catalogue quotidien ») et servi par Vercel dans /deals.json.
  // Le servir depuis Supabase a épuisé le quota de transfert de l'offre gratuite.
  if (CATALOGUE_STATIQUE) return null;
  if (!SUPABASE_URL || !PUBLISHABLE_KEY) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/deals-json`, {
      headers: { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${PUBLISHABLE_KEY}` },
    });
    if (!r.ok) return null;
    const data = await r.json();
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch { return null; }
}

const SNAPSHOT_MAX_AGE_MS = 30 * 60 * 60 * 1000;

/** Fetch the daily snapshot from Storage CDN. Fast (~1s, brotli + edge cached). */
async function fetchSnapshot(): Promise<any[] | null> {
  if (CATALOGUE_STATIQUE) return null;
  if (!SUPABASE_URL) return null;
  try {
    const r = await fetch(
      `${SUPABASE_URL}/storage/v1/object/public/deals-snapshots/all.json`,
    );
    if (!r.ok) return null;
    const data = await r.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    // Snapshot figé (ex. 02/10 → 07/10/2026 : job quotidien en échec) = offres
    // expirées et pages « Deal not found ». Au-delà de 30 h, on l'ignore et la
    // fonction live prend le relais.
    let newest = 0;
    for (const d of data) {
      const ts = Date.parse(d?.detected_at || "");
      if (ts > newest) newest = ts;
    }
    if (newest && Date.now() - newest > SNAPSHOT_MAX_AGE_MS) return null;
    return data;
  } catch { return null; }
}

/** Fetch the bundled static fallback. Always available, may be stale. */
async function fetchBundled(): Promise<any[] | null> {
  try {
    const r = await fetch("/deals.json", { cache: "no-cache" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

/** Catalogue en mémoire : nombre d'offres du fichier publié et heure de sa lecture sur le réseau. */
let _brut: { offres: number; lu: number; version?: string } = { offres: 0, lu: 0 };
export const etatCatalogueCharge = () => ({ ..._brut });
/** Événement émis quand un catalogue plus récent remplace celui de la page (sans la recharger). */
export const EVT_CATALOGUE_MAJ = "gdc:catalogue-maj";

async function applyDeals(raw: any[], lu = Date.now()) {
  // hors liste préparée à part : la carte en service reste valable pendant le traitement
  const horsListe = new CarteHorsListe();
  const normalized = await normalizeDealsParEtapes(raw, horsListe);
  (dealsHorsListe as CarteHorsListe).reprendre(horsListe);
  deals.length = 0;
  deals.push(...normalized);
  _brut = { offres: raw.length, lu };
}

/**
 * Recharge le catalogue publié (contourne tous les caches : navigateur, CDN, copie locale) et
 * prévient la page. Utilisé le 6 janvier quand le catalogue des soldes est publié pendant la visite.
 * `version` : marqueur du catalogue attendu (stats.json → « maj »), pour une adresse unique.
 */
export async function rechargerCatalogue(version = String(Date.now())): Promise<number> {
  const r = await fetch(`/deals.json?v=${encodeURIComponent(version)}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`catalogue ${r.status}`);
  const raw = await r.json();
  if (!Array.isArray(raw) || !raw.length) throw new Error("catalogue vide");
  await applyDeals(raw);
  // Version explicite : ne dépend pas de l'horloge de l'appareil (souvent décalée de quelques minutes).
  _brut.version = version;
  writeCache(raw);
  _loaded = true;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVT_CATALOGUE_MAJ));
  return raw.length;
}

/**
 * SNAPSHOT-FIRST loading strategy with browser cache (stale-while-revalidate).
 *
 * 0. Browser cache (localStorage, keyed by build version):
 *    - FRESH (<15 min) → render instantly, skip network entirely.
 *    - STALE (<24 h)   → render instantly, revalidate in background.
 * 1. Otherwise race snapshot CDN (~1s) vs live edge function (~3s).
 *    Whichever returns first is shown immediately.
 * 2. If snapshot wins, kick off a background revalidation with the live
 *    feed so the next render sees the freshest data.
 * 3. Bundled `public/deals.json` is the ultimate fallback.
 */
export async function loadDeals(): Promise<Deal[]> {
  if (_loaded) return deals;
  if (_loading) {
    return new Promise((resolve) => {
      _listeners.push(() => resolve(deals));
    });
  }
  _loading = true;
  try {
    // Step 0 — try browser cache first.
    const cached = readCache();
    if (cached) {
      await applyDeals(cached.raw, cached.ts);
      _loaded = true;
      _loading = false;

      if (!isCacheFresh(cached) && !_revalidating) {
        // Stale → revalidate in background, don't block UI.
        _revalidating = true;
        (async () => {
          const live = await fetchLive();
          const fresh = live ?? (await fetchSnapshot()) ?? (await fetchBundled());
          if (fresh && fresh.length > 0) {
            writeCache(fresh);
            await applyDeals(fresh);
            _listeners.forEach((fn) => fn());
            _listeners = [];
          }
          _revalidating = false;
        })();
      }

      return deals;
    }

    const livePromise = fetchLive();
    const snapPromise = fetchSnapshot();

    // Race: take whichever arrives first with a valid payload.
    const winner = await Promise.race([
      snapPromise.then((d) => (d ? { source: "snapshot", data: d } : null)),
      livePromise.then((d) => (d ? { source: "live", data: d } : null)),
    ]);

    let raw = winner?.data ?? null;
    let firstSource = winner?.source ?? null;

    // If the racer was null (e.g. snapshot 404), wait for the other.
    if (!raw) {
      const both = await Promise.all([livePromise, snapPromise]);
      raw = both[0] ?? both[1];
      firstSource = both[0] ? "live" : "snapshot";
    }

    if (!raw) raw = await fetchBundled();
    if (!raw) raw = [];

    await applyDeals(raw);
    if (raw.length > 0) writeCache(raw);
    _loaded = true;

    // Background revalidation: if snapshot won, fetch live to refresh.
    if (firstSource === "snapshot" && !_revalidating) {
      _revalidating = true;
      livePromise
        .then(async (live) => {
          if (live && live.length > 0) {
            writeCache(live);
            await applyDeals(live);
            _listeners.forEach((fn) => fn());
            _listeners = [];
          }
        })
        .finally(() => { _revalidating = false; });
    }
  } catch (e) {
    console.error("Failed to load deals:", e);
    _loaded = true;
  }
  _loading = false;
  _listeners.forEach((fn) => fn());
  _listeners = [];
  return deals;
}

/** Force-clear the browser cache (e.g. after a manual refresh action). */
export function clearDealsCache() {
  if (typeof window === "undefined" || !window.localStorage) return;
  try { window.localStorage.removeItem(CACHE_KEY); } catch {}
}

import catSneakers from "@/assets/cat-sneakers.jpg";
import catJackets from "@/assets/cat-jackets.jpg";
import catHoodies from "@/assets/cat-hoodies.jpg";
import catTshirts from "@/assets/cat-tshirts.jpg";
import catPants from "@/assets/cat-pants.jpg";
import catAccessories from "@/assets/cat-accessories.jpg";

export const categoryList: { key: Category; image: string }[] = [
  { key: "sneakers", image: catSneakers },
  { key: "vestes", image: catJackets },
  { key: "hoodies", image: catHoodies },
  { key: "t-shirts", image: catTshirts },
  { key: "pantalons", image: catPants },
  { key: "accessoires", image: catAccessories },
];

/** Get the most recent deal date as the "last updated" timestamp */
export function getLastUpdatedDate(): string {
  if (deals.length === 0) return "";
  const latest = deals.reduce((max, deal) => {
    const t = new Date(deal.detected_at || deal.promo_start_date).getTime();
    return t > max ? t : max;
  }, 0);
  return new Date(latest).toISOString();
}

// Sort by promo_start_date desc, then detected_at desc
export function sortByDate(a: Deal, b: Deal): number {
  const dateA = new Date(a.promo_start_date || a.detected_at).getTime();
  const dateB = new Date(b.promo_start_date || b.detected_at).getTime();
  if (dateB !== dateA) return dateB - dateA;
  return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
}
