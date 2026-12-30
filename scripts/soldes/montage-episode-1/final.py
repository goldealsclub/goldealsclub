"""
Montage final des deux épisodes (finitions du 28/12) : calage image / voix / musique, son des deux épisodes,
et contrôle de cohérence voix ↔ image ↔ données avant export.
  python3 final.py            → props-e1-final.json, props-e2-final.json, apercus/montage.json, controle-final.txt
"""
import json, math, os, re, sys
FPS = 30; T = lambda f: round(f / FPS, 3)
Q = "/home/claude/qa"; REPO = "/home/claude/goldealsclub"
an = json.load(open(f"{Q}/analyse-sons.json")); A, B = an["A"], an["B"]
SFX = {"clochette": "https://cdn.pixabay.com/download/audio/2021/08/04/audio_cbdaac3beb.mp3?filename=freesound_community-shop-door-bell-6405.mp3",
  "store_haut": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_0dbee58c00.mp3?filename=freesound_community-roller-shade-up-39139.mp3",
  "store": "https://cdn.pixabay.com/download/audio/2022/03/21/audio_52e3f5e84b.mp3?filename=freesound_community-blinds-98529.mp3",
  "tampon": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_c082c74781.mp3?filename=freesound_community-traditional-stamp-44189.mp3",
  "interrupteur": "https://cdn.pixabay.com/download/audio/2025/07/30/audio_4858a65b3c.mp3?filename=dragon-studio-light-switch-on-382714.mp3",
  "page": "https://cdn.pixabay.com/download/audio/2022/03/10/audio_71e4fc8a6e.mp3?filename=freesound_community-page-flip-47177.mp3",
  "mecanique": "https://cdn.pixabay.com/download/audio/2022/03/09/audio_9de4de43f0.mp3?filename=freesound_community-mechanical-25592.mp3"}
def sfx(k, f, db, dur=None, prof=False, dt=0.0):
    d = {"k": k, "t": round(T(f) + dt, 3), "db": db}
    d.update({"fichier": f"remotion/public/audio/{k}.mp3"} if k in ("ding", "whoosh") else {"url": SFX[k]})
    if dur: d["dur"] = dur
    if prof: d["profondeur"] = True
    return d
ALERTES = []
def verifie(cond, msg):
    if not cond: ALERTES.append(msg)
    return cond

# ══ Épisode 1 (630 images, 21 s) : une bande-son par jour de diffusion (le calendrier tourne plus ou moins de pages) ══
E1 = 630; FIN1 = 420; FIN_TINTE = 158; APPEL = 69
HIT_A = 115.31; LEAD_A = 115.31 - 113.46          # la fin du swing : deux mesures, puis le dernier accord « stop »
def montage_e1(J=5, demain=False, nom="episode-1-son"):
    """J = jours restants (5 → 1er janvier … 1 → 5 janvier), 0 = version intemporelle ; demain = plaque « C'est demain ! »."""
    pages = [14, 26, 36, 44, 51][5 - (J if J >= 1 else 5):]
    tb = [b - A["attaque"] for b in A["battements"] if b >= A["attaque"]]
    Tc = min(tb, key=lambda t: abs(t + LEAD_A - T(FIN1 + FIN_TINTE)))   # raccord sur un temps : l'accord final tombe avec la clochette
    Th = Tc + LEAD_A
    return {"nom": nom, "duree": T(E1), "duck_db": -7,
      "musiques": [
        {"id": "A", "src_debut": A["attaque"], "t": 0, "fin": round(Tc + 0.05, 3), "fondu_fin": 0.05,
         "points": [[0, 560, -16], [0.6, 760, -14], [3.0, 1150, -12], [6.7, 1700, -10], [9.2, 2500, -8], [12.4, 4200, -6], [14.3, 4200, -6], [15.2, 850, -10], [Tc + 0.05, 850, -10]]},
        # signature : le filtre s'ouvre sur les deux dernières mesures du morceau, l'orchestre frappe l'accord final avec la clochette
        {"id": "A", "src_debut": round(HIT_A - LEAD_A, 3), "t": round(Tc, 3), "fin": T(E1), "fondu_debut": 0.05,
         "points": [[0, 850, -10], [LEAD_A * 0.55, 2200, -8], [LEAD_A - 0.05, 16000, -4], [LEAD_A + 0.9, 16000, -4], [T(E1) - Tc, 9000, -30]]}],
      "bruitages": [sfx("interrupteur", f, -14, 0.35) for f in (4, 9, 13, 18)]                                  # l'enseigne hésite puis s'allume
        + [sfx("page", 36, -19, 0.5)]                                                                             # « Les soldes arrivent » s'écrit sur l'affiche
        + [sfx("page", 100 + f, -12 + i, 0.5) for i, f in enumerate(pages)]                                       # une page par jour restant
        + [sfx("page", 160, -20, 0.45), sfx("tampon", 179, -7, 0.6)]                                              # le crayon entoure le 6, le tampon « 8 H »
        + [sfx("mecanique", f, -8, 0.25, True) for f in (210, 218, 226, 234)] + [sfx("tampon", 236, -14, 0.35)]   # compteur, puis le mot qui s'imprime
        + ([sfx("page", 244, -11, 0.4)] if demain else [])                                                        # la plaque bascule sur « DEMAIN ! »
        + [sfx("interrupteur", f, -9 + (i % 2), 0.35, True) for i, f in enumerate((293, 315, 337, 359))]          # projecteurs, un par produit
        + [sfx("store", 430, -8, 1.1, True), sfx("tampon", 456, -12, 0.4), sfx("page", 470, -10, 0.4),
           sfx("clochette", round(Th * FPS), -7, prof=True)],                                                     # la clochette sur l'accord final : signature
      # voix définitive (une seule prise, chaque phrase au même niveau ; le « Pssst » soufflé un peu en dessous)
      "voix": [{"fichier": "apercus/voix-b/e1-def-pssst.mp3", "t": 0.15},       # dès le premier clignotement de l'enseigne
               {"fichier": "apercus/voix-b/e1-def-arrivent.mp3", "t": 1.15},    # « soldes » quand le titre s’écrit
               {"fichier": "apercus/voix-b/e1-def-rdv.mp3", "t": 5.6},          # tampon « 8 H », puis le compte à rebours
               {"fichier": "apercus/voix-b/e1-def-offres.mp3", "t": 9.7},       # les produits s'illuminent un à un
               {"fichier": "apercus/voix-b/e1-def-premiers.mp3", "t": 15.0},    # le store se ferme
               {"fichier": "apercus/voix-b/e1-def-alerte.mp3", "t": T(FIN1 + APPEL)}]}   # avec l'impulsion du bandeau
e1 = montage_e1()
if os.environ.get("E1_JOURS"):  # les cinq bandes-son de l'épisode 1, une par jour de diffusion (1er → 5 janvier)
    jours = [montage_e1(6 - j, demain=(j == 5), nom=f"episode-1-son-2027-01-0{j}") for j in range(1, 6)]
    json.dump({"montages": jours}, open(f"{REPO}/apercus/montage.json", "w"), ensure_ascii=False, indent=1)
    print("cinq bandes-son de l'épisode 1 :", ", ".join(m["nom"] for m in jours)); sys.exit(0)

# ══ Épisode 2 : calé sur la voix ══
props = json.load(open(f"{Q}/props-e2.json"))
dec = json.load(open(f"{Q}/decoupe.json"))["e2-complet"] if os.path.exists(f"{Q}/decoupe.json") else None
V = {r["id"]: r for r in dec["repliques"]} if dec else {}
fichier = lambda i: f"apercus/voix-b/{i}.mp3"
if not dec:  # pas encore de voix complète pour l'épisode 2 : le son de l'épisode 1 seul
    json.dump({"montages": [e1]}, open(f"{REPO}/apercus/montage.json", "w"), ensure_ascii=False, indent=1); print("épisode 1 seul"); sys.exit(0)
DEB = 16
dP = V["e2-parti"]["duree"]; vP = 0                # « C'est parti » dès la clochette
vV = vP + round(dP * FPS) - 4                       # la phrase de l'offre vedette suit sans temps mort
prixV = vV + round(V["e2-vedette"]["repere"] * FPS) - 4
verifie(prixV <= 89, f"premier prix à {T(prixV)} s (objectif : avant 3 s)")
PROD = max(40, prixV - 30)
vedette = max(prixV + 66, vV + round(V["e2-vedette"]["duree"] * FPS) + 8)
offres, voixO = [], []
for i, vid in enumerate(["e2-o1", "e2-o2", "e2-o3", "e2-o4"]):
    v = V[vid]; vO = -6
    prix = vO + round(v["repere"] * FPS) - 3
    verifie(prix >= 18, f"{vid} : prix trop tôt ({prix})")
    offres.append({"frames": max(prix + 66, vO + round(v["duree"] * FPS) + 8), "prix": prix}); voixO.append(vO)
debuts = [vedette]
for o in offres: debuts.append(debuts[-1] + o["frames"])
bV = debuts[-1]
vVit = 8; VIT = max(112, vVit + round(V["e2-vitrine"]["duree"] * FPS) + 10)
bF = bV + VIT
# fin : « Goldeals Club. On déniche, vous cliquez ! » — « On déniche. » s'écrit de l'image 18 à 34 ; puis « Le lien est en bio ! »
vFin = max(-4, 20 - round(V["e2-fin"]["repere"] * FPS))
finVoix = vFin + round(V["e2-fin"]["duree"] * FPS)
# vraie conclusion du rock'n'roll : le break et l'accord final du morceau (72,50 s), posés juste après « vous cliquez ! »
HIT_SRC = 72.50; LEAD = 8 * 0.4906                     # deux mesures avant l'accord final
cible = T(bF + finVoix + 2)
tb = [DEB / FPS + (b - B["attaque"]) for b in B["battements"] if b >= B["attaque"]]
Tc = min((t for t in tb if t > 20), key=lambda t: abs(t + LEAD - cible))   # raccord sur un temps de la musique
Th = Tc + LEAD
vBio = round(Th * FPS) - bF + 10
FIN = max(140, vBio + round(V["e2-bio"]["duree"] * FPS) + 36)
E2 = bF + FIN
verifie(E2 <= 30 * FPS + 15, f"épisode 2 : {T(E2)} s")
verifie(FIN - 46 >= 90, f"écran final complet seulement {T(FIN - 46)} s")
timing = {"vedette": vedette, "produitVedette": PROD, "prixVedette": prixV, "offres": offres, "vitrine": VIT, "fin": FIN}
props.update(timing=timing, intensite=B["intensite"], debutMusique=DEB,
             battements=[round(DEB + (b - B["attaque"]) * FPS) for b in B["battements"] if b >= B["attaque"]])
json.dump(props, open(f"{Q}/props-e2-final.json", "w"), ensure_ascii=False)
S = debuts
entrees = [("whoosh", -14), ("whoosh", -13), ("page", -13), ("whoosh", -11)]
fin_main = round(Tc + 0.06, 3)
e2 = {"nom": "episode-2-son", "duree": T(E2), "duck_db": -9,
  "musiques": [
    {"id": "B", "src_debut": B["attaque"], "t": T(DEB), "fin": fin_main, "fondu_fin": 0.06, "points": [[0, 16000, -2.5], [fin_main - T(DEB), 16000, -2.5]]},
    {"id": "B", "src_debut": round(HIT_SRC - LEAD, 3), "t": round(Tc, 3), "fin": T(E2), "fondu_debut": 0.05,
     "points": [[0, 16000, -2.5], [T(E2) - Tc - 0.9, 16000, -3.5], [T(E2) - Tc, 9000, -30]]}],
  "bruitages": [sfx("clochette", 2, -3), sfx("page", 5, -16, 0.35), sfx("store_haut", 16, -5, 0.9, True), sfx("whoosh", PROD, -11, 0.6, dt=-0.12),
                sfx("ding", prixV, -9, 0.8), sfx("tampon", prixV + 3, -10, 0.4)]
    + [sfx("whoosh" if i % 2 == 0 else "store", S[i], -9, 0.6, dt=-0.25) for i in range(4)]
    + [sfx(k, S[i] + 2, db, 0.5) for i, (k, db) in enumerate(entrees)]
    + [sfx("mecanique", S[i] + 5, -15, 0.22) for i in range(4)]                                         # l'enseigne de la boutique se visse
    + [sfx("ding", S[i] + offres[i]["prix"], -9 - (i % 2), 0.8) for i in range(4)]
    + [sfx("tampon", S[i] + offres[i]["prix"] + 3, -10 + (i % 2), 0.4) for i in range(4)]
    + [sfx("store", bV, -10, 0.6, True, dt=-0.2)] + [sfx("mecanique", bV + 22 + 10 * j, -13, 0.25) for j in range(3)]
    + [sfx("whoosh", bF, -9, 0.6, dt=-0.25), sfx("clochette", round(Th * FPS), -6, prof=True)],          # la clochette sur l'accord final
  "voix": [{"fichier": fichier("e2-parti"), "t": T(vP)}, {"fichier": fichier("e2-vedette"), "t": T(vV)}]
    + [{"fichier": fichier(v), "t": T(S[i] + voixO[i])} for i, v in enumerate(["e2-o1", "e2-o2", "e2-o3", "e2-o4"])]
    + [{"fichier": fichier("e2-vitrine"), "t": T(bV + vVit)}, {"fichier": fichier("e2-fin"), "t": T(bF + vFin)}, {"fichier": fichier("e2-bio"), "t": T(bF + vBio)}]}
json.dump({"montages": [e1, e2]}, open(f"{REPO}/apercus/montage.json", "w"), ensure_ascii=False, indent=1)

# ══ Contrôle de cohérence voix ↔ image ↔ données ══
deals = [props["accroche"]] + props["deals"][:4]
textes = json.load(open(f"{Q}/script-e2.json"))
pct = lambda d: round((1 - d["salePrice"] / d["originalPrice"]) * 100)
for d, vid in zip(deals, ["e2-vedette", "e2-o1", "e2-o2", "e2-o3", "e2-o4"]):
    t = textes[vid].lower()
    verifie(d["brand"].lower().split()[0] in t, f"{vid} : la marque {d['brand']} n'est pas dite")
    m = re.search(r"moins de (\d+) euros", t)
    if m: verifie(d["salePrice"] < int(m.group(1)) <= d["salePrice"] + 1.5, f"{vid} : « moins de {m.group(1)} euros » pour {d['salePrice']} €")
    m = re.search(r"seulement (\d+) euros", t)
    if m: verifie(abs(d["salePrice"] - int(m.group(1))) < 0.005, f"{vid} : « seulement {m.group(1)} euros » pour {d['salePrice']} €")
    m = re.search(r"moins (\d+) ?%", t)
    if m: verifie(pct(d) == int(m.group(1)), f"{vid} : « {m.group(1)} % » pour une remise affichée de {pct(d)} %")
    verifie(d["discountPercent"] == pct(d) or abs(d["discountPercent"] - pct(d)) <= 1, f"{d['brand']} : remise du catalogue {d['discountPercent']} % ≠ remise affichée {pct(d)} %")
for r in (dec or {}).get("repliques", []):
    verifie(not r["manque"], f"{r['id']} : mots non entendus {r['manque']}")
maxVit = max(it["remise"] for it in props["montage"][:8])
verifie(all(it.get("verifie") and it.get("id") for it in props["montage"][:8]), "vitrine : article sans contrôle de disponibilité")
rapport = [f"Épisode 2 : {T(E2)} s ({E2} images) · écran final complet {T(FIN - 46)} s · premier prix à {T(prixV)} s · fin de la vitrine à {T(bF)} s · accord final à {Th:.2f} s",
           f"  offres : " + ", ".join(f"{T(o['frames'])} s (prix à {T(o['prix'])} s, lisible {T(o['frames'] - o['prix'] - 4)} s)" for o in offres),
           f"  vitrine : jusqu'à −{maxVit} % (plus forte étiquette) · {props['nbOffres']} offres · {props['nbBoutiques']} boutiques · contrôle du {props.get('controle', '?')}",
           "ALERTES :" if ALERTES else "Aucune alerte."] + [f"  ⚠️  {a}" for a in ALERTES]
open(f"{Q}/controle-final.txt", "w").write("\n".join(rapport) + "\n"); print("\n".join(rapport))
