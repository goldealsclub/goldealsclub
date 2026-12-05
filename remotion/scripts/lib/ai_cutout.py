#!/usr/bin/env python3
"""
Détourage IA d'un packshot, avec double vérification.

Lit une image (photo produit sur fond blanc) sur l'entrée standard, écrit un PNG
transparent sur la sortie standard, ou refuse l'image (code 3).

Incident du 05/12/2026 : une Vans a été publiée sans sa semelle blanche, avec un bout
en pointe et un filament au talon. Le modèle u2net seul se trompe sur une part
importante des photos (parties blanches, manches colorées, articles multiples).
Depuis :
  1. Le détourage est fait par IS-Net (isnet-general-use), plus précis.
  2. Il n'est accepté que si un second modèle indépendant (u2net) trouve le même
     contour : là où les deux modèles divergent, l'un des deux se trompe forcément.
  3. Et si le contour « classique » (tout ce qui n'est pas le fond blanc relié aux
     bords) ne montre aucune partie colorée ou foncée du produit oubliée — ce qui
     attrape les erreurs communes aux deux modèles (article d'un lot oublié…).
     Les ombres grises du studio et les zones blanches enclavées ne comptent pas.
  4. Les filaments fins et petits fragments détachés sont effacés.
Toute image refusée est écartée : la vidéo prend l'article suivant. Il n'y a plus de
méthode de secours sans vérification.

Réglages validés sur 56 photos du catalogue le 05/12/2026 (39 acceptées, toutes
propres ; les 17 refusées comprennent toutes les erreurs de détourage observées).

Sortie d'erreur : une ligne « METRIQUES {json} ».
Codes : 0 accepté, 2 aucun produit, 3 refusé.
Variable CUTOUT_DEBUG=<chemin.jpg> : image de contrôle (zones de désaccord / manquantes).
"""
import io
import json
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage

ort.set_default_logger_severity(3)  # pas d'avertissements matériels dans les journaux

MAX_DESACCORD = 0.02      # zones épaisses gardées par un seul des deux modèles (part du produit)
MAX_MANQUANT = 0.015      # produit coloré/foncé hors détourage (part du contour classique)
MAX_BLOC_MANQUANT = 0.01  # plus gros morceau manquant
SEUIL_FOND = 42           # écart au blanc en dessous duquel un pixel peut être du fond


def alpha_de(session, img: Image.Image) -> np.ndarray:
    a = np.array(remove(img, session=session).getchannel("A"))
    return np.where(a < 24, 0, np.where(a > 235, 255, a)).astype(np.uint8)


def nettoyer(alpha: np.ndarray) -> np.ndarray:
    """Efface filaments fins et petits fragments détachés du produit."""
    garde = alpha > 0
    epais = ndimage.binary_opening(garde, structure=np.ones((5, 5)))
    filament = garde & ~ndimage.binary_dilation(epais, iterations=2)
    alpha = alpha.copy()
    alpha[filament] = 0
    etiq, n = ndimage.label(alpha > 0)
    if n > 1:
        tailles = np.bincount(etiq.ravel())
        tailles[0] = 0
        petits = np.isin(etiq, np.nonzero(tailles < 0.003 * tailles.max())[0])
        alpha[petits] = 0
    return alpha


def verifier(rgb: np.ndarray, a_principal: np.ndarray, a_second: np.ndarray):
    P, S = a_principal >= 128, a_second >= 128
    ecart_modeles = ndimage.binary_opening(P ^ S, structure=np.ones((5, 5)))
    m = {"desaccord": round(float(ecart_modeles.sum()) / max(int(P.sum()), 1), 4)}

    r = rgb.astype(np.int16)
    proche_blanc = (255 - r.min(axis=2)) <= SEUIL_FOND
    etiq, _ = ndimage.label(proche_blanc)
    bords = np.unique(np.concatenate([etiq[0], etiq[-1], etiq[:, 0], etiq[:, -1]]))
    fond = np.isin(etiq, bords[bords > 0])
    bord_blanc = float(np.concatenate([fond[0], fond[-1], fond[:, 0], fond[:, -1]]).mean())
    manquant = None
    if bord_blanc >= 0.9 and fond.mean() >= 0.15:  # photo sur fond blanc : vérifiable
        contour = ~fond
        sat = r.max(axis=2) - r.min(axis=2)
        v = r.mean(axis=2)
        ombre = (sat < 25) & (v >= 40) & (v <= 232)
        manquant = contour & ~proche_blanc & ~ombre & ~ndimage.binary_dilation(P, iterations=3)
        manquant = ndimage.binary_opening(manquant, structure=np.ones((3, 3)))
        e, k = ndimage.label(manquant)
        n = max(int(contour.sum()), 1)
        m["manquant"] = round(float(manquant.sum()) / n, 4)
        m["bloc_manquant"] = round((int(np.bincount(e.ravel())[1:].max()) if k else 0) / n, 4)
    else:
        m["manquant"] = None  # fond non blanc : seul l'accord des deux modèles fait foi

    raisons = []
    if m["desaccord"] > MAX_DESACCORD:
        raisons.append(f"les deux modèles divergent ({m['desaccord']:.1%} du produit)")
    if m["manquant"] is not None and m["manquant"] > MAX_MANQUANT:
        raisons.append(f"produit incomplet ({m['manquant']:.1%} hors détourage)")
    if m["manquant"] is not None and m["bloc_manquant"] > MAX_BLOC_MANQUANT:
        raisons.append(f"morceau de produit coupé ({m['bloc_manquant']:.1%})")
    return raisons, m, ecart_modeles, manquant


def main() -> None:
    src = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA")
    flat = Image.new("RGBA", src.size, (255, 255, 255, 255))
    flat.alpha_composite(src)
    img = flat.convert("RGB")
    rgb = np.array(img)

    a = alpha_de(new_session("isnet-general-use"), img)
    a2 = alpha_de(new_session("u2net"), img)
    a = nettoyer(a)
    raisons, m, ecart_modeles, manquant = verifier(rgb, a, a2)
    sys.stderr.write("METRIQUES " + json.dumps(m) + "\n")

    if os.environ.get("CUTOUT_DEBUG"):
        al = (a.astype(np.float32) / 255)[..., None]
        vue = rgb.astype(np.float32) * al + np.array([238, 234, 226], np.float32) * (1 - al)
        vue[ecart_modeles] = [30, 90, 230]       # bleu : désaccord entre les modèles
        if manquant is not None:
            vue[manquant] = [230, 30, 30]       # rouge : produit oublié
        Image.fromarray(vue.astype(np.uint8)).save(os.environ["CUTOUT_DEBUG"])

    if not (a > 0).any():
        sys.stderr.write("aucun produit détecté\n")
        sys.exit(2)
    if raisons:
        sys.stderr.write("détourage refusé : " + " ; ".join(raisons) + "\n")
        sys.exit(3)

    out = img.convert("RGBA")
    out.putalpha(Image.fromarray(a))
    bbox = out.getchannel("A").getbbox()
    out = out.crop(bbox)
    margin = int(max(out.size) * 0.06)
    canvas = Image.new("RGBA", (out.width + 2 * margin, out.height + 2 * margin), (255, 255, 255, 0))
    canvas.paste(out, (margin, margin))
    buf = io.BytesIO()
    canvas.save(buf, format="PNG", optimize=True)
    sys.stdout.buffer.write(buf.getvalue())


if __name__ == "__main__":
    main()
