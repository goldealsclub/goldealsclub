"""Épisode 1 — version finale sponsorisée (brief du 29/12, 16 h 03) : un seul calendrier, mur des partenaires tenu 1,5 s,
signature mise en avant, fonctionnement en trois phrases, alerte « gratuit » prioritaire, écran final ≥ 2,5 s, ~30 s.
Les répliques nouvelles (p3-*) sont mesurées sur leurs fichiers quand ils existent ; sinon on prend une estimation.
Écrit apercus/montage.json, remotion/src/soldes-presentation-temps.json et /home/claude/qa/presentation3-timeline.json."""
import json, os, subprocess, sys
sys.path.insert(0, "/home/claude/qa")
FPS = 30; F = lambda s: round(s * FPS)
exec(open("/home/claude/qa/final.py").read().split("# ══ Épisode 1")[0])   # SFX, sfx(), analyses A/B
VB = "/home/claude/goldealsclub/apercus/voix-b"
GARDER_GOLDEALS = True         # « Goldeals Club. » après la signature : retiré pour tenir ~30 s (l'adresse s'affiche à ce moment)
RECEVEZ = "p3-recevez"         # prise existante (« Recevez les offres… ») ; « p3-recevez » = nouvelle prise avec « meilleures »

def duree(f, estimation):
    p = f"{VB}/{f}.mp3"
    if not os.path.exists(p): return estimation, True
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p])), False

# repères (s depuis le début de la réplique) : mesurés (découpe whisper, silences) ; pour p3-*, estimés puis relus dans decoupe.json
dec = {}
# les quatre phrases viennent d'une même prise complète (30/12, direction de voix d'origine), jugée la plus homogène à l'écoute ;
# repères mesurés (decoupe.json), corrigés du recadrage des fichiers
def mot(rep, mot_, estimation):
    for r in dec.get("repliques", []):
        if r["id"] == rep:
            for a, b, m in dec.get("mots", []):
                if a >= r["debut"] - 0.01 and m.lower().strip(",.!…").startswith(mot_): return round(a - r["debut"], 2)
    return estimation
LIGNES = [  # clé, fichier, estimation de durée, écart avant (s)
  ("psst", "pres-psst", 0.34, 0.05), ("arrivent", "pres-arrivent", 1.62, -0.04), ("rdv", "p2-rdv", 3.27, 0.10),
  ("partenaires", "pres-partenaires", 3.50, 0.08), ("signature", "pres-signature", 2.74, None), ("goldeals", "pres-goldeals", 1.10, 0.12),
  ("principe_a", "pres-principe-a", 1.67, None), ("choisissez", "p3-choisissez", 1.45, 0.30), ("achetez", "p3-achetez", 3.10, 0.30),
  ("alerte", RECEVEZ, 4.31 if RECEVEZ == "pres-alerte" else 4.70, 0.40), ("activez", "p3-activez", 2.50, 0.35), ("fin", "pres-fin", 2.59, 0.35)]   # respirations naturelles
if not GARDER_GOLDEALS: LIGNES = [l for l in LIGNES if l[0] != "goldeals"]
v, V, estimees, t = {}, {}, [], 0.0
for cle, fich, est, ecart in LIGNES:
    d, e = duree(fich, est)
    if e: estimees.append(fich)
    if cle == "psst": t = ecart
    elif cle == "signature":
        # le mur reste complet 1,5 s, les logos se posent autour du médaillon (0,45 s), puis la voix
        complet = v["partenaires"] + 1.94 + 0.30 + 0.95
        t = complet + 1.5 + 0.05
    elif cle == "principe_a":
        fs = v["goldeals"] + V["goldeals"] if GARDER_GOLDEALS else v["signature"] + V["signature"]
        ru = v["goldeals"] if GARDER_GOLDEALS else v["signature"] + 1.78 + 0.3
        t = max(round(fs * FPS) + 6, round((ru + 1.15) * FPS)) / FPS + 0.2   # le plan du fonctionnement commence, puis la voix
    else: t = t_fin + ecart
    v[cle], V[cle] = round(t, 3), round(d, 3); t_fin = t + d
R = {"soldes": 0.49, "six": 1.32, "des8": 2.26, "jd": 0.01, "snipes": 1.03, "puma": 1.94, "autres": 2.66, "une": 1.78,
     "deniche": 0.28, "achetez": 0.35, "surcout": 2.05,
     "marques": 1.07 if RECEVEZ == "pres-alerte" else 1.69, "taille": 2.05 if RECEVEZ == "pres-alerte" else 2.47,
     "mail": 3.07 if RECEVEZ == "pres-alerte" else 3.52, "gratuitement": 0.72, "on_deniche": 1.25}
m = {"soldes": v["arrivent"] + R["soldes"], "six": v["rdv"] + R["six"], "des8": v["rdv"] + R["des8"], "jd": v["partenaires"] + R["jd"],
     "snipes": v["partenaires"] + R["snipes"], "puma": v["partenaires"] + R["puma"], "autres": v["partenaires"] + R["autres"], "une": v["signature"] + R["une"],
     "deniche": v["principe_a"] + R["deniche"], "achetez": v["achetez"] + R["achetez"], "surcout": v["achetez"] + R["surcout"],
     "marques": v["alerte"] + R["marques"], "taille": v["alerte"] + R["taille"], "mail": v["alerte"] + R["mail"], "gratuitement": v["activez"] + R["gratuitement"],
     "on_deniche": v["fin"] + R["on_deniche"]}
# ── plans (images) ──
S = {"nuit": 0}
S["calendrier"] = F(v["rdv"]) + 6
S["galerie"] = F(v["partenaires"]) - 4
S["signature"] = F(v["signature"]) - 12                 # les logos se posent avant la phrase
fin_sig = v["goldeals"] + V["goldeals"] if GARDER_GOLDEALS else v["signature"] + V["signature"]
RUBAN = m["une"] + 0.3 if not GARDER_GOLDEALS else v["goldeals"]         # GOLDEALSCLUB.COM sur son ruban, juste après le tampon
S["parcours"] = max(F(fin_sig) + 6, F(RUBAN + 1.15))                       # la composition complète reste ≥ 1 s
S["alerte"] = F(v["achetez"] + V["achetez"]) + 6
S["fin"] = F(v["activez"] + V["activez"]) - 14          # la caméra recule pendant « … dès maintenant »
fin_voix = v["fin"] + V["fin"]
tb = [b - A["attaque"] for b in A["battements"] if b >= A["attaque"]]
HIT_A = 115.31; LEAD_A = 115.31 - 113.46
Tc = min((x for x in tb if x + LEAD_A >= fin_voix + 0.25), key=lambda x: x); Th = Tc + LEAD_A
compose = S["fin"] + 42                                  # écran final entièrement composé (store, pancarte, bandeau, néon)
DUREE = round(max(Th + 0.6, compose / FPS + 2.55), 2); N = F(DUREE)
ordre = ["nuit", "calendrier", "galerie", "signature", "parcours", "alerte", "fin"]
duree_plan = {p: (S[ordre[i + 1]] if i + 1 < len(ordre) else N) - S[p] for i, p in enumerate(ordre)}
L = lambda plan, s: F(s) - S[plan]
temps = {
  "duree": N, "plans": duree_plan, "debuts": S,
  "calendrier": {"pages": 26, "cercle": L("calendrier", m["six"]), "tampon": L("calendrier", m["des8"])},
  "galerie": {"jd": L("galerie", m["jd"]), "snipes": L("galerie", m["snipes"]), "puma": L("galerie", m["puma"]), "autres": L("galerie", m["puma"]) + 9,
              "compteur": L("galerie", m["puma"]) + 20},
  "signature": {"rassemble": 0, "preferees": L("signature", v["signature"]), "adresse": L("signature", m["une"]),
                "site": L("signature", RUBAN)},
  "parcours": {"deniche": L("parcours", m["deniche"]) - 4, "choisit": L("parcours", v["choisissez"]) - 2, "clic": L("parcours", v["choisissez"] + V["choisissez"]) - 4,
               "marchand": L("parcours", m["achetez"]), "badges": L("parcours", m["surcout"]) - 4},
  "alerte": {"arrivee": 0, "ouvre": 14, "marques": L("alerte", m["marques"]) - 3, "taille": L("alerte", m["taille"]) - 3, "mail": L("alerte", m["mail"]) - 3,
             "appel": L("alerte", v["activez"]) - 2},
  "fin": {"neon": L("fin", m["on_deniche"]) - 10, "allume": L("fin", m["on_deniche"]) - 1, "sonne": L("fin", Th), "compose": compose - S["fin"]},
}
json.dump(temps, open("/home/claude/goldealsclub/remotion/src/soldes-presentation-temps.json", "w"), indent=1)
g = lambda plan, cle: S[plan] + temps[plan][cle]
C, G, Si, P, Al, Fi = [(lambda pl: (lambda c: g(pl, c)))(pl) for pl in ("calendrier", "galerie", "signature", "parcours", "alerte", "fin")]
# ── musique : baisse sous la voix, remonte aux transitions ; montée aux partenaires et à l'appel « gratuit » ──
t_ad = m["une"]
pts = [[0, 600, -15], [0.4, 900, -14], [S["calendrier"] / FPS, 1200, -12], [S["galerie"] / FPS, 2600, -10], [m["autres"], 4000, -11], [v["partenaires"] + V["partenaires"], 4200, -11], [v["partenaires"] + V["partenaires"] + 0.6, 7000, -5],   # la montée attend la fin de « … et bien d'autres ! »
       [v["signature"] - 0.15, 7000, -6], [v["signature"], 5200, -11], [t_ad - 0.4, 5200, -11], [t_ad - 0.1, 1400, -16], [t_ad + 0.02, 16000, -7],
       [fin_sig + 0.1, 9000, -7], [S["parcours"] / FPS + 0.3, 9000, -10], [S["alerte"] / FPS - 0.2, 9000, -6], [S["alerte"] / FPS + 0.3, 9000, -10],
       [v["activez"] - 0.1, 9000, -10], [v["activez"], 12000, -9], [v["activez"] + V["activez"], 12000, -7], [S["fin"] / FPS + 0.8, 1300, -10],
       [v["fin"] - 0.1, 1300, -10], [v["fin"] + 0.05, 1300, -16], [v["fin"] + 0.8, 1300, -16], [v["fin"] + 1.0, 1300, -12], [Tc + 0.05, 1300, -12]]
mus = [{"id": "A", "src_debut": A["attaque"], "t": 0, "fin": round(Tc + 0.05, 3), "fondu_fin": 0.05, "points": pts},
       {"id": "A", "src_debut": round(HIT_A - LEAD_A, 3), "t": round(Tc, 3), "fin": DUREE, "fondu_debut": 0.05,
        "points": [[0, 1300, -12], [LEAD_A * 0.55, 3000, -9], [LEAD_A - 0.05, 16000, -5], [LEAD_A + 0.6, 16000, -5], [DUREE - Tc, 9000, -26]]}]
c0 = S["calendrier"]; tc = temps["calendrier"]
cal = lambda i: c0 + round(i * tc["pages"] / 52)
bru = ([sfx("interrupteur", f, -14, 0.35) for f in (2, 5, 8)] + [sfx("page", 14, -22, 0.5), sfx("tampon", 37, -22, 0.3)]
  + [sfx("page", cal(i), -13 + j, 0.5) for j, i in enumerate((14, 26, 36, 44, 51))] + [sfx("page", C("cercle") - 3, -19, 0.45), sfx("tampon", C("tampon"), -8, 0.6), sfx("mecanique", C("tampon") - 2, -14, 0.25)]
  + [sfx("interrupteur", G("jd") - 4, -9, 0.35, True), sfx("mecanique", G("snipes") - 8, -13, 0.3), sfx("tampon", G("snipes") + 2, -15, 0.3),
     sfx("mecanique", G("puma") - 6, -12, 0.3), sfx("page", G("puma") + 4, -16, 0.3)]
  + [sfx("interrupteur", G("autres") + 6 + round(j * 2.1), -22 - (j % 3), 0.25) for j in range(12)] + [sfx("mecanique", G("compteur") + j * 4, -12, 0.25) for j in range(4)]
  + [sfx("whoosh", Si("rassemble") + 1, -15, 0.6), sfx("interrupteur", Si("rassemble") + 14, -18, 0.3),
     sfx("tampon", Si("adresse"), -9, 0.6), sfx("ding", Si("adresse") + 1, -15, 1.2), sfx("whoosh", Si("site") - 3, -17, 0.5)]   # discrets sous la signature
  + [sfx("whoosh", P("deniche"), -14, 0.6), sfx("page", P("choisit") + 2, -19, 0.4), sfx("mecanique", P("clic"), -8, 0.18), sfx("tampon", P("clic") + 1, -14, 0.25),
     sfx("page", P("marchand") - 6, -12, 0.4), sfx("ding", P("marchand") + 10, -14, 1.0)] + [sfx("tampon", P("badges") + i * 4, -15, 0.3) for i in range(4)]
  + [sfx("whoosh", Al("arrivee"), -12, 0.6), sfx("page", Al("ouvre"), -10, 0.5)] + [sfx("whoosh", Al("ouvre") + 10 + i * 4, -20, 0.4) for i in range(4)]
  + [sfx("tampon", Al("marques") + 4 + i * 3, -20, 0.2) for i in range(4)] + [sfx("tampon", Al("taille") + 3 + i * 4, -17, 0.25) for i in range(2)]
  + [sfx("tampon", Al("mail") + 12, -10, 0.4), sfx("tampon", Al("appel") + 4, -9, 0.4), sfx("ding", Al("appel") + 8, -13, 1.0)]
  + [sfx("store", S["fin"] + 4, -9, 1.1, True), sfx("tampon", S["fin"] + 16, -13, 0.4), sfx("page", S["fin"] + 22, -11, 0.4),
     sfx("interrupteur", Fi("allume") - 1, -13, 0.3), sfx("interrupteur", Fi("allume") + 3, -16, 0.3), sfx("clochette", F(Th), -7, prof=True)])
for b in bru:
    if b.get("fichier", "").endswith(("/ding.mp3", "/whoosh.mp3")):
        b["fichier"] = b["fichier"].replace("/ding.mp3", "/gc-ding.mp3").replace("/whoosh.mp3", "/gc-whoosh.mp3")
def gain(f):  # aligne les nouvelles prises (enregistrées plus fort) sur le niveau des répliques existantes (~ -23 LUFS)
    p = f"{VB}/{f}.mp3"
    if not f.startswith(("p2-", "p3-")) or not os.path.exists(p): return {}
    o = subprocess.run(["ffmpeg", "-hide_banner", "-i", p, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float([l for l in o.splitlines() if " I:" in l][-1].split()[1])
    return {"db": round(-22.8 - I, 1)}
# en attendant la prise du 30/12 (quota de la voix épuisé le 29) : prises existantes les plus proches, aux mêmes instants
PROVISOIRE = {"p3-achetez": "pres-principe-b", "p3-recevez": "pres-alerte", "p3-activez": "p2-appel-court"}
def fichier(f):
    if os.path.exists(f"{VB}/{f}.mp3") or f not in PROVISOIRE: return f
    return PROVISOIRE[f]
voix = [{"fichier": f"apercus/voix-b/{fichier(f)}.mp3", "t": v[k], **gain(fichier(f))} for k, f, *_ in LIGNES if os.path.exists(f"{VB}/{fichier(f)}.mp3")]
montage = {"nom": "episode-1-final-son", "duree": DUREE, "duck_db": -10, "musiques": mus, "bruitages": bru, "voix": voix}
json.dump({"montages": [montage]}, open("/home/claude/goldealsclub/apercus/montage.json", "w"), ensure_ascii=False, indent=1)
json.dump({"duree": DUREE, "images": N, "plans": {p: [round(S[p] / FPS, 2), round((S[p] + duree_plan[p]) / FPS, 2)] for p in ordre}, "voix": v, "durees": V, "mots": m,
           "temps": temps, "accord": Th, "estimees": estimees}, open("/home/claude/qa/presentation3-timeline.json", "w"), ensure_ascii=False, indent=1)
print(f"durée {DUREE} s ({N} images) · accord {Th:.2f} · fin de voix {fin_voix:.2f} · écran final composé à {compose / FPS:.2f} s · estimées : {estimees}")
for p in ordre: print(f"  {p:11s} {S[p] / FPS:6.2f} → {(S[p] + duree_plan[p]) / FPS:6.2f} s  ({duree_plan[p]} images)")
print({k: round(x, 2) for k, x in v.items()})
print(json.dumps({k: temps[k] for k in ("calendrier", "galerie", "signature", "parcours", "alerte", "fin")}))
