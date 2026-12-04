#!/usr/bin/env python3
"""Historique des offres publiées sur le site (tableau de bord /admin).

Chaque nuit, après la fabrication de public/deals.json, ce script met à jour
l'historique compressé deals-history.json.gz, rangé dans la branche git `data`
(réécrite à chaque fois : le dépôt ne grossit pas).

Règles de comptage :
  - une ligne par offre = un produit (une couleur) chez un marchand, reconnu
    comme sur le site : même marchand + même photo produit. Les tailles d'un
    même produit ont des identifiants Awin différents (et le catalogue n'en
    garde pas toujours la même) : elles restent une seule offre, et tous les
    identifiants vus sont conservés pour rattacher les clics. Un même produit
    chez deux marchands = deux offres distinctes ;
  - vu_1 = première détection, jamais modifiée ensuite : une offre revue les
    nuits suivantes, relevée deux fois la même nuit, ou retirée puis remise en
    ligne, ne redevient jamais « nouvelle » ;
  - vu_n = dernier relevé où l'offre était en ligne ;
  - prix, remise… = dernière version vue ;
  - ini = 1 pour les offres déjà présentes au tout premier relevé (date
    d'arrivée réelle inconnue) : elles ne comptent pas comme nouvelles.

Les dates sont stockées en minutes depuis le 1/1/1970 (UTC).

Usage :
  python3 scripts/deals-history.py <historique.json.gz>              relevé de public/deals.json
  python3 scripts/deals-history.py <historique.json.gz> --backfill   reconstitution depuis git
"""
import gzip, json, os, re, subprocess, sys, unicodedata
from urllib.parse import urlparse, parse_qs
from datetime import datetime, timezone

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEALS = os.path.join(RACINE, "public", "deals.json")
DEBUT_SUIVI = "2026-12-02"  # premier catalogue fabriqué par GitHub
RETENTION_MIN = 420 * 24 * 60  # offres disparues depuis plus de 420 jours : supprimées
COLONNES = ["id", "ids", "cle", "titre", "marque", "marchand", "categorie", "prix_initial", "prix", "remise", "lien", "vu_1", "vu_n", "ini"]


def _norm(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def cle_offre(d):
    """Même règle que le dédoublonnage du site (pipeline.ts) : marchand + photo,
    sinon marchand + marque + titre. La photo est lue dans le paramètre `url`
    du proxy d'images Awin, qui change parfois de signature d'un jour à l'autre."""
    img = (d.get("image_url") or "").strip()
    if img:
        try:
            u = urlparse(img)
            inner = parse_qs(u.query).get("url")
            img = inner[0] if inner and "productserve" in u.netloc else img.split("?")[0]
        except Exception:
            pass
        return f"{_norm(d.get('merchant'))}|img:{img}"
    return f"{_norm(d.get('merchant'))}|t:{_norm(d.get('brand'))}|{_norm(d.get('title'))}"


def minutes(iso):
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() // 60)


def vide():
    return {"debut": None, "maj": None, "releves": 0, "offres": {}}


def charger(chemin):
    if not os.path.exists(chemin) or os.path.getsize(chemin) == 0:
        return vide()
    with gzip.open(chemin, "rt") as f:
        doc = json.load(f)
    dic = {"marque": doc["marques"], "marchand": doc["marchands"], "categorie": doc["categories"]}
    offres = {}
    for r in doc["offres"]:
        o = dict(zip(COLONNES, r))
        for k, v in dic.items():
            o[k] = v[o[k]]
        o["ids"] = o["ids"].split(" ")
        offres[o["cle"]] = o
    return {"debut": doc["debut"], "maj": doc["maj"], "releves": doc["releves"], "offres": offres}


def horodatage(deals, defaut):
    ts = [minutes(d["detected_at"]) for d in deals if d.get("detected_at")]
    return max(ts) if ts else defaut


def lien_court(url):
    for p in ("https://", "http://"):
        if url.startswith(p):
            return url[len(p):]
    return url


def releve(h, deals, ts):
    premier = h["releves"] == 0
    vus = set()
    for d in deals:
        i = d.get("id")
        if not i:
            continue
        try:
            prix = round(float(d.get("sale_price") or 0), 2)
            pi = round(float(d.get("original_price") or 0), 2)
        except (TypeError, ValueError):
            continue
        cle = cle_offre(d)
        if cle in vus:
            continue  # même offre deux fois dans un relevé (tailles) : comptée une fois
        vus.add(cle)
        infos = {
            "titre": (d.get("title") or "").strip()[:120],
            "marque": (d.get("brand") or "").strip() or "—",
            "marchand": (d.get("merchant") or "").strip() or "—",
            "categorie": d.get("category") or "autres",
            "prix_initial": pi,
            "prix": prix,
            "remise": int(d.get("discount_percent") or 0),
            "lien": lien_court(d.get("product_url") or d.get("affiliate_url") or ""),
        }
        o = h["offres"].get(cle)
        if o is None:
            h["offres"][cle] = {"id": i, "ids": [i], "cle": cle, **infos, "vu_1": ts, "vu_n": ts, "ini": 1 if premier else 0}
        else:
            if i not in o["ids"]:
                o["ids"] = (o["ids"] + [i])[-30:]
            if ts >= o["vu_n"]:
                o.update(infos)
                o["id"] = i
                o["vu_n"] = ts
            if ts < o["vu_1"]:
                o["vu_1"] = ts
    h["releves"] += 1
    h["debut"] = min(h["debut"] or ts, ts)
    h["maj"] = max(h["maj"] or ts, ts)
    return len(vus)


def ecrire(h, chemin):
    limite = (h["maj"] or 0) - RETENTION_MIN
    lignes = sorted((o for o in h["offres"].values() if o["vu_n"] >= limite), key=lambda o: (o["vu_1"], o["cle"]))
    dic = {k: sorted({o[k] for o in lignes}) for k in ("marque", "marchand", "categorie")}
    idx = {k: {v: n for n, v in enumerate(vs)} for k, vs in dic.items()}
    doc = {
        "version": 3,
        "debut": h["debut"], "maj": h["maj"], "releves": h["releves"],
        "colonnes": COLONNES,
        "marques": dic["marque"], "marchands": dic["marchand"], "categories": dic["categorie"],
        "offres": [[idx[c][o[c]] if c in idx else (" ".join(o[c]) if c == "ids" else o[c]) for c in COLONNES] for o in lignes],
    }
    os.makedirs(os.path.dirname(os.path.abspath(chemin)), exist_ok=True)
    with gzip.open(chemin, "wt", compresslevel=9) as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    return len(lignes)


def backfill():
    log = subprocess.check_output(
        ["git", "log", "--reverse", "--format=%H %cI %s", f"--since={DEBUT_SUIVI}", "--", "public/deals.json"],
        cwd=RACINE, text=True,
    ).splitlines()
    h = vide()
    for ligne in log:
        sha, date, msg = ligne.split(" ", 2)
        if not msg.startswith("Catalogue"):
            continue
        try:
            deals = json.loads(subprocess.check_output(["git", "show", f"{sha}:public/deals.json"], cwd=RACINE))
        except Exception:
            continue
        n = releve(h, deals, horodatage(deals, minutes(date)))
        print(f"{sha[:7]} {date[:16]} {n} offres -> {len(h['offres'])} au total")
    return h


if __name__ == "__main__":
    chemin = sys.argv[1]
    if "--backfill" in sys.argv:
        h = backfill()
    else:
        h = charger(chemin)
        deals = json.load(open(DEALS))
        ts = horodatage(deals, int(datetime.now(timezone.utc).timestamp() // 60))
        if h["maj"] and ts <= h["maj"]:
            print("Relevé déjà intégré, rien à faire.")
            sys.exit(0)
        releve(h, deals, ts)
    n = ecrire(h, chemin)
    print(f"Historique : {n} offres, {h['releves']} relevés, depuis {datetime.fromtimestamp(h['debut']*60, timezone.utc):%Y-%m-%d %H:%M} UTC")
