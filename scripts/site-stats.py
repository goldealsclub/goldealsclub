# Chiffres publics du site (public/stats.json), recalculés chaque nuit par « Catalogue quotidien ».
# Utilisés par la page Media kit et le tableau de bord /admin.
import json, os, urllib.request, collections, datetime, statistics
d = json.load(open("public/deals.json"))
def nom(m): return (m or "?").replace(" FR", "").replace(" EU", "")
marchands = collections.defaultdict(list)
for x in d: marchands[nom(x.get("merchant"))].append(x)
remises = [x.get("discount_percent") or 0 for x in d]
prix = [x.get("sale_price") for x in d if x.get("sale_price")]
cats = collections.Counter(x.get("category") or "autres" for x in d)
genres = collections.Counter(x.get("gender") or "unisex" for x in d)
marques = collections.Counter((x.get("brand") or "").strip() for x in d if x.get("brand"))
stats = {
    "maj": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
    # Heure de téléchargement des flux partenaires (workflow « Catalogue quotidien ») : sert à
    # vérifier que le catalogue du 6 janvier contient bien les prix d'après l'ouverture des soldes.
    "debut": os.environ.get("CATALOGUE_DEBUT") or None,
    "offres": len(d),
    "partenaires": len(marchands),
    "marques": len({(x.get("brand") or "").strip().lower() for x in d if x.get("brand")}),
    "remise_moyenne": round(sum(remises) / max(1, len(d))),
    "prix_median": round(statistics.median(prix), 2) if prix else None,
    "videos_par_jour": 4,
    "tranches_remise": {
        "20-29 %": sum(1 for r in remises if 20 <= r < 30),
        "30-49 %": sum(1 for r in remises if 30 <= r < 50),
        "50 % et +": sum(1 for r in remises if r >= 50),
        "moins de 20 %": sum(1 for r in remises if r < 20),
    },
    "par_partenaire": sorted([{"nom": k, "offres": len(v), "remise_moyenne": round(sum((x.get("discount_percent") or 0) for x in v) / len(v))} for k, v in marchands.items()], key=lambda p: -p["offres"]),
    "categories": dict(cats.most_common()),
    "genres": dict(genres.most_common()),
    "top_marques": [{"nom": k, "offres": n} for k, n in marques.most_common(12)],
    "reseaux": {},
}
tok = os.environ.get("FB_PAGE_TOKEN")
def graph(path, fields):
    try:
        with urllib.request.urlopen(f"https://graph.facebook.com/v23.0/{path}?fields={fields}&access_token={tok}", timeout=30) as r:
            return json.load(r)
    except Exception as e:
        print(f"::notice::Meta {path}: indisponible ({type(e).__name__})"); return {}
if tok and os.environ.get("FB_PAGE_ID"):
    fb = graph(os.environ["FB_PAGE_ID"], "name,link,followers_count,fan_count")
    if fb: stats["reseaux"]["facebook"] = {"url": fb.get("link"), "abonnes": fb.get("followers_count") or fb.get("fan_count")}
if tok and os.environ.get("IG_USER_ID"):
    ig = graph(os.environ["IG_USER_ID"], "username,followers_count,media_count")
    if ig.get("username"): stats["reseaux"]["instagram"] = {"url": f"https://www.instagram.com/{ig['username']}/", "abonnes": ig.get("followers_count"), "publications": ig.get("media_count")}
json.dump(stats, open("public/stats.json", "w"), ensure_ascii=False, indent=1)
print("::notice::Chiffres : " + json.dumps({k: stats[k] for k in ("offres", "partenaires", "marques", "remise_moyenne")}, ensure_ascii=False) + " réseaux=" + ",".join(stats["reseaux"]))
