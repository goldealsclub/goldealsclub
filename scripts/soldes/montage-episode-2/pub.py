"""
Épisode 2, version publicitaire (brief du 30/12/2026) : props de la vidéo et bande-son, à partir de la configuration
commune de la campagne (public/campagne/pub-soldes.json), du catalogue du jour et de la prise de voix découpée.

  python3 pub.py <prise>     (ex. e2p-2)  → props-e2-pub.json, apercus/montage.json (bande-son), controle-e2-pub.txt

Le jour du lancement : remettre à jour pub-soldes.json (identifiants, photos), relancer le contrôle des offres,
puis ce script et le rendu ; la voix n'est refaite que si un prix annoncé change.
"""
import json, os, re, subprocess, sys
FPS = 30; T = lambda f: round(f / FPS, 3)
Q = "/home/claude/qa"; REPO = "/home/claude/goldealsclub"
PRISE = sys.argv[1] if len(sys.argv) > 1 else "e2p-1"
cfg = json.load(open(f"{REPO}/public/campagne/pub-soldes.json"))
cat = json.loads(subprocess.run(["git", "-C", REPO, "show", "origin/main:public/deals.json"], capture_output=True, check=True).stdout)
parId = {d["id"]: d for d in cat}
ctl = json.load(open(f"{Q}/controle-e2-pub.json"))
an = json.load(open(f"{Q}/analyse-sons.json")); B = an["B"]
dec = json.load(open(f"{Q}/decoupe-e2-pub.json"))[PRISE]
num = PRISE.split("-")[-1]
V = {r["id"].split("-", 1)[1]: r for r in dec["repliques"]}
fichier = lambda i: f"apercus/voix-b/t{num}-{i}.mp3"
ALERTES = []
def verifie(cond, msg):
    if not cond: ALERTES.append(msg)
    return cond

# ══ Les offres : catalogue du jour (prix, lien, titre), photo et forme de la vidéo ══
pct = lambda s, o: round((1 - s / o) * 100)
def ancien_confirme(page, a):
    """ancien prix confirmé seulement si la page publie le même prix de référence que celui affiché"""
    m = re.search(r"prix de référence ([\d.]+)", page.get("detail") or "")
    return bool(m) and abs(float(m.group(1)) - a) < 0.01
def offre(o):
    d = parId.get(o["id"]) or (next((x for k, x in parId.items() if k.startswith(o["cle"])), None) if o.get("cle") else None)
    verifie(d is not None, f"{o['marque']} {o['nom']} : absente du catalogue du jour")
    d = d or {}
    s, a = float(d.get("sale_price", o["prix"])), float(d.get("original_price", o["ancien"]))
    verifie(abs(s - o["prix"]) < 0.005 and abs(a - o["ancien"]) < 0.005, f"{o['marque']} {o['nom']} : {s} / {a} € au catalogue, {o['prix']} / {o['ancien']} € dans la configuration")
    page = next((r for r in ctl["offres"] if r["id"] == o["id"] or (o.get("cle") and r["id"].startswith(o["cle"]))), {}).get("page", {})
    v = o["video"]
    return {"id": o["id"], "title": d.get("title", ""), "titreBrut": d.get("title", ""), "brand": o["marque"], "nom": o["nom"], "merchant": o["boutique"],
            "merchantLogo": v["logo"], "logoCarre": v["logoCarre"], "imageUrl": v["photo"], "ratio": v["ratio"], "attache": v["attache"], "talon": v["talon"], "vue": v.get("vue"),
            "salePrice": s, "originalPrice": a, "discountPercent": pct(s, a), "lien": d.get("product_url", ""), "categorie": v["categorie"],
            "prixVerifie": page.get("statut") == "ok" or d.get("verif") == "partenaire", "ancienConfirme": ancien_confirme(page, a)}
offres = [offre(o) for o in cfg["offres"]]
accroche, deals = offres[0], offres[1:5]
montage = [{"src": f"concept/montage-e2-{i + 1}.png", "brand": v["brand"], "categorie": v["categorie"], "ratio": v["ratio"], "remise": v["remise"], "verifie": v["verifie"], "id": v["id"]}
           for i, v in enumerate(ctl["vitrine"][:8])]
# articles de la vitrine sortis du catalogue depuis le contrôle : remplacés un par un (le reste de la vitrine ne bouge pas)
REMPLACE_VITRINE = {  # 30/12 après-midi : le t-shirt Nike (−67 %) a quitté le catalogue
    "awin-122628-44147219870": {"src": "concept/montage-e2-6b.png", "brand": "adidas", "categorie": "vestes", "ratio": 1.3826714801444044, "remise": 61,
                                "verifie": True, "id": "awin-65156-43622206510"}}  # coupe-vent adidas Tech Apparel, Direct Running, S à 2XL
for i, it in enumerate(montage):
    if it["id"] not in parId and it["id"] in REMPLACE_VITRINE: montage[i] = REMPLACE_VITRINE[it["id"]]
    verifie(montage[i]["id"] in parId, f"vitrine : {montage[i]['brand']} {montage[i]['categorie']} absent du catalogue du jour")
verifie(not any("blue tomato" in v["boutique"].lower() for v in ctl["vitrine"][:8]), "vitrine : Blue Tomato est exclu des publicités Meta")
ch = ctl["chiffres"]

# ══ Calage image / voix ══
DEB = 16
vP = 2                                               # « C'est parti pour les soldes ! » avec la clochette
vV = vP + round(V["parti"]["duree"] * FPS) - 4       # la phrase de l'offre vedette suit sans temps mort
PROD, prixV = 28, 40                                 # produit, prix, ancien prix barré et remise lisibles avant 2 s (brief du 30/12)
LIT = 54                                             # prix lisible au moins 1,8 s (offre visible plus de 3,5 s en tout)
vedette = max(prixV + LIT, vV + round(V["vedette"]["duree"] * FPS) + 8)
offs, voixO = [], []
for i in range(4):
    v = V[f"o{i + 1}"]; vO = -6
    prix = vO + round(v["repere"] * FPS) - 3
    verifie(prix >= 18, f"o{i + 1} : prix trop tôt ({prix})")
    offs.append({"frames": max(prix + LIT, vO + round(v["duree"] * FPS) + 8), "prix": prix}); voixO.append(vO)
debuts = [vedette]
for o in offs: debuts.append(debuts[-1] + o["frames"])
bV = debuts[-1]
vVit = 2
promesse = vVit + round(V["vitrine"]["repere"] * FPS) - 6   # la promesse remplace le compteur quand la voix dit « vos boutiques »
VIT = max(140, vVit + round(V["vitrine"]["duree"] * FPS) + 8, promesse + 60)
bF = bV + VIT
vFin = max(-4, 20 - round(V["fin"]["repere"] * FPS))      # « On déniche. » s'écrit de l'image 18 à 34
finVoix = vFin + round(V["fin"]["duree"] * FPS)
HIT_SRC = 72.50; LEAD = 8 * 0.4906                     # accord final du rock'n'roll, deux mesures avant
cible = T(bF + finVoix + 2)
tb = [DEB / FPS + (b - B["attaque"]) for b in B["battements"] if b >= B["attaque"]]
Tc = min((t for t in tb if t > 20), key=lambda t: abs(t + LEAD - cible))
Th = Tc + LEAD
vAppel = finVoix + 6                                          # « Cliquez pour découvrir… » enchaîné, sur la fin de l'accord
FIN = max(166, vAppel + round(V["appel"]["duree"] * FPS) + 24)
E2 = bF + FIN
verifie(29 * FPS <= E2 <= 32 * FPS + 15, f"épisode 2 : {T(E2)} s (cible 29 à 32 s)")
verifie(FIN - 74 >= 90, f"écran final complet seulement {T(FIN - 74)} s")
timing = {"vedette": vedette, "produitVedette": PROD, "prixVedette": prixV, "offres": offs, "vitrine": VIT, "fin": FIN}
# compteur de la vitrine : seuil durable validé par Goldy (« plus de 14 000 promos »), contrôlé chaque matin par controle-lancement.mjs
seuil = cfg.get("promessesChiffrees", {}).get("offresMin")
nbOffres = seuil or ch["nbOffres"]
props = {"accroche": accroche, "deals": deals, "montage": montage, "nbOffres": nbOffres, "plusDe": bool(seuil), "nbBoutiques": ch["nbBoutiques"], "remiseMax": ch["remiseMaxSite"],
         "controle": ctl["fabrique"], "timing": timing, "intensite": B["intensite"], "debutMusique": DEB,
         "battements": [round(DEB + (b - B["attaque"]) * FPS) for b in B["battements"] if b >= B["attaque"]],
         "pub": True, "promesseVitrine": promesse,
         "sousTitreVitrine": "chez nos boutiques partenaires" if seuil else f"dans {ch['nbBoutiques']} boutiques partenaires"}
json.dump(props, open(f"{Q}/props-e2-pub.json", "w"), ensure_ascii=False)

# ══ Bande-son ══
SFX = {"clochette": "https://cdn.pixabay.com/download/audio/2021/08/04/audio_cbdaac3beb.mp3?filename=freesound_community-shop-door-bell-6405.mp3",
  "store_haut": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_0dbee58c00.mp3?filename=freesound_community-roller-shade-up-39139.mp3",
  "store": "https://cdn.pixabay.com/download/audio/2022/03/21/audio_52e3f5e84b.mp3?filename=freesound_community-blinds-98529.mp3",
  "tampon": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_c082c74781.mp3?filename=freesound_community-traditional-stamp-44189.mp3",
  "page": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_71e4fc8a6e.mp3?filename=freesound_community-page-flip-47177.mp3",
  "mecanique": "https://cdn.pixabay.com/download/audio/2022/03/09/audio_9de4de43f0.mp3?filename=freesound_community-mechanical-25592.mp3"}
def sfx(k, f, db, dur=None, prof=False, dt=0.0):
    d = {"k": k, "t": round(T(f) + dt, 3), "db": db}
    d.update({"fichier": f"remotion/public/audio/gc-{k}.mp3"} if k in ("ding", "whoosh") else {"url": SFX[k]})
    if dur: d["dur"] = dur
    if prof: d["profondeur"] = True
    return d
S = debuts
entrees = [("whoosh", -14), ("whoosh", -13), ("page", -13), ("whoosh", -11)]
fin_main = round(Tc + 0.06, 3)
e2 = {"nom": "episode-2-pub-son", "duree": T(E2), "duck_db": -9,
  "musiques": [
    {"id": "B", "src_debut": B["attaque"], "t": T(DEB), "fin": fin_main, "fondu_fin": 0.06, "points": [[0, 16000, -2.5], [fin_main - T(DEB), 16000, -2.5]]},
    {"id": "B", "src_debut": round(HIT_SRC - LEAD, 3), "t": round(Tc, 3), "fin": T(E2), "fondu_debut": 0.05,
     "points": [[0, 16000, -2.5], [T(E2) - Tc - 0.9, 16000, -3.5], [T(E2) - Tc, 9000, -30]]}],
  "bruitages": [sfx("clochette", 1, -3), sfx("store_haut", 9, -5, 0.9, True), sfx("whoosh", PROD, -11, 0.6, dt=-0.12),
                sfx("ding", prixV, -9, 0.8), sfx("tampon", prixV + 3, -10, 0.4)]
    + [sfx("whoosh" if i % 2 == 0 else "store", S[i], -9, 0.6, dt=-0.25) for i in range(4)]
    + [sfx(k, S[i] + 2, db, 0.5) for i, (k, db) in enumerate(entrees)]
    + [sfx("mecanique", S[i] + 5, -15, 0.22) for i in range(4)]
    + [sfx("ding", S[i] + offs[i]["prix"], -9 - (i % 2), 0.8) for i in range(4)]
    + [sfx("tampon", S[i] + offs[i]["prix"] + 3, -10 + (i % 2), 0.4) for i in range(4)]
    + [sfx("store", bV, -10, 0.6, True, dt=-0.2)] + [sfx("mecanique", bV + 22 + 10 * j, -13, 0.25) for j in range(3)]
    + [sfx("tampon", bV + promesse, -12, 0.4), sfx("tampon", bV + promesse + 9, -10, 0.4)]               # la promesse, en deux coups de tampon
    + [sfx("whoosh", bF, -9, 0.6, dt=-0.25), sfx("clochette", round(Th * FPS), -6, prof=True)],
  "voix": [{"fichier": fichier("parti"), "t": T(vP)}, {"fichier": fichier("vedette"), "t": T(vV)}]
    + [{"fichier": fichier(f"o{i + 1}"), "t": T(S[i] + voixO[i])} for i in range(4)]
    + [{"fichier": fichier("vitrine"), "t": T(bV + vVit)}, {"fichier": fichier("fin"), "t": T(bF + vFin)}, {"fichier": fichier("appel"), "t": T(bF + vAppel)}]}
# 30/12 (brief 16 h 12) : la voix ne doit jamais être couverte. Un bruitage qui tombe pendant une phrase est baissé de 3 dB,
# la clochette finale (sur « Cliquez pour découvrir… ») de 6 dB ; musique et bruitages restent les mêmes.
duree_voix = {"parti": V["parti"]["duree"], "vedette": V["vedette"]["duree"], "vitrine": V["vitrine"]["duree"], "fin": V["fin"]["duree"], "appel": V["appel"]["duree"],
              **{f"o{i + 1}": V[f"o{i + 1}"]["duree"] for i in range(4)}}
plages = [(v["t"], v["t"] + duree_voix[v["fichier"].rsplit("-", 1)[1][:-4]]) for v in e2["voix"]]
for b in e2["bruitages"]:
    if any(a - 0.1 <= b["t"] <= z for a, z in plages):
        b["db"] = round(b["db"] - (6 if b["k"] == "clochette" and b["t"] > 20 else 3), 1); b["sous_voix"] = True
json.dump({"montages": [e2]}, open(f"{REPO}/apercus/montage.json", "w"), ensure_ascii=False, indent=1)

# ══ Contrôle de cohérence voix ↔ image ↔ données ══
for d, k in zip(offres, ["vedette", "o1", "o2", "o3", "o4"]):
    t = next(o["video"]["voix"] for o in cfg["offres"] if o["id"] == d["id"]).lower()
    verifie(d["brand"].lower().split()[0] in t, f"{k} : la marque {d['brand']} n'est pas dite")
    m = re.search(r"moins de (\d+) euros", t)
    if m: verifie(d["salePrice"] < int(m.group(1)) <= max(d["salePrice"] + 1.5, d["salePrice"] * 1.15), f"{k} : « moins de {m.group(1)} euros » pour {d['salePrice']} €")
    m = re.search(r"moins (\d+) ?%", t)
    if m: verifie(d["discountPercent"] == int(m.group(1)), f"{k} : « {m.group(1)} % » pour une remise affichée de {d['discountPercent']} %")
    cat_pct = parId.get(d["id"], {}).get("discount_percent")
    verifie(cat_pct is None or abs(cat_pct - d["discountPercent"]) <= 1, f"{d['brand']} : remise du catalogue {cat_pct} % ≠ remise affichée {d['discountPercent']} %")
for r in dec["repliques"]:
    verifie(not r["manque"], f"{r['id']} : mots non entendus {r['manque']}")
verifie(all(it.get("verifie") and it.get("id") for it in montage), "vitrine : article sans contrôle de disponibilité")
rapport = [f"Épisode 2 (pub, prise {PRISE}) : {T(E2)} s ({E2} images) · offre vedette complète à {T(prixV + 10)} s · promesse à {T(bV + promesse)} s · fin à {T(bF)} s · écran final complet {T(FIN - 74)} s · accord final à {Th:.2f} s",
           "  offres : " + ", ".join(f"{T(o['frames'])} s (prix à {T(o['prix'])} s)" for o in offs),
           f"  vitrine : {'plus de ' if seuil else ''}{nbOffres} promos (site : {ch['nbOffres']}) · {ch['nbBoutiques']} boutiques · jusqu'à −{max(it['remise'] for it in montage)} % sur la sélection · contrôle du {ctl['fabrique']}",
           "ALERTES :" if ALERTES else "Aucune alerte."] + [f"  ⚠️  {a}" for a in ALERTES]
open(f"{Q}/controle-e2-pub.txt", "w").write("\n".join(rapport) + "\n"); print("\n".join(rapport))
