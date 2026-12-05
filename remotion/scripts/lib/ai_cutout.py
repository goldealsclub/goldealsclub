#!/usr/bin/env python3
"""
Détourage IA d'un packshot (modèle u2net via rembg), avec contrôle d'intégrité.

Lit une image sur l'entrée standard, écrit un PNG transparent sur la sortie standard.
Le modèle reconnaît le produit : il enlève aussi le sol, le reflet et l'ombre portée
du studio et ne laisse aucun cadre autour de l'image.

Contrôle d'intégrité (ajouté le 05/12/2026 après une vidéo publiée avec une Vans
amputée du talon et du bout, et un filament parasite) :
  1. Produit complet : toute zone nettement visible du produit sur la photo d'origine
     (pixel foncé ou coloré sur le fond blanc du studio) doit se retrouver dans le
     détourage. Si une partie du produit a été mangée (talon, bout, semelle…),
     l'image est refusée : la vidéo prend la méthode classique ou un autre article.
  2. Pas de morceau parasite : les filaments fins et petits fragments détachés du
     produit sont effacés ; un fragment détaché important fait refuser l'image.
  3. Contour propre : un contour très dentelé ou en pointe anormale (rapport
     périmètre / surface) fait refuser l'image.

Sortie d'erreur : une ligne « METRIQUES {json} » (mesures du contrôle).
Codes de sortie : 0 accepté, 2 aucun produit, 3 refusé par le contrôle d'intégrité.

Post-traitement :
  - alpha < 24 → 0 (supprime le voile quasi invisible qui dessinait un rectangle
    une fois l'ombre portée appliquée dans la vidéo)
  - recadrage serré sur le produit + marge transparente de 6 %
"""
import io
import json
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage

# Seuils du contrôle d'intégrité (voir scripts/qa-cutout.mjs pour les cas de référence).
SEUIL_PRODUIT = 60          # écart au blanc (0-255) au-delà duquel un pixel est « du produit »
MAX_PRODUIT_MANQUANT = 0.02  # part maximale de pixels produit hors détourage
MAX_BLOC_MANQUANT = 0.006    # plus gros morceau de produit manquant (part de la surface produit)
MAX_FRAGMENT = 0.01          # fragment détaché conservé au-delà duquel on refuse (part du produit)
MAX_DENTELURE = 2.6

ort.set_default_logger_severity(3)  # pas d'avertissements matériels dans les journaux          # périmètre / périmètre d'un disque de même surface, par objet


def mesurer(rgb: np.ndarray, alpha: np.ndarray) -> dict:
    """Mesures d'intégrité sur l'image d'origine (fond blanc) et le masque."""
    ecart = 255 - rgb.min(axis=2).astype(np.int16)        # foncé ou coloré = écart au blanc
    produit = ecart > SEUIL_PRODUIT
    # Les pixels isolés (bruit JPEG) ne comptent pas comme produit.
    produit = ndimage.binary_opening(produit, structure=np.ones((3, 3)))
    garde = alpha >= 128
    n_produit = int(produit.sum())
    if n_produit == 0:
        return {"produit": 0}
    # Tolérance de 3 px sur le bord du masque (anticrénelage, ombre de contact).
    garde_large = ndimage.binary_dilation(garde, iterations=3)
    manquant = produit & ~garde_large
    etiq, n = ndimage.label(manquant)
    plus_gros = int(np.bincount(etiq.ravel())[1:].max()) if n else 0

    # Fragments détachés : composantes du masque hors de l'objet principal.
    etiq_m, nm = ndimage.label(garde)
    tailles = np.bincount(etiq_m.ravel())[1:] if nm else np.array([0])
    principal = int(tailles.max()) if nm else 0
    # Une paire de chaussures = deux gros objets : seuls les petits morceaux comptent.
    fragments = [int(t) for t in tailles if t < 0.15 * principal]
    # Dentelure : périmètre réel / périmètre d'un disque de même surface, pour chaque gros objet.
    dentelure = 0.0
    for i, t in enumerate(tailles, start=1):
        if t < 0.15 * principal:
            continue
        obj = etiq_m == i
        bord = obj & ~ndimage.binary_erosion(obj)
        dentelure = max(dentelure, float(bord.sum()) / (2 * np.sqrt(np.pi * t)))
    return {
        "produit": n_produit,
        "manquant": round(float(manquant.sum()) / n_produit, 4),
        "bloc_manquant": round(plus_gros / n_produit, 4),
        "fragment_max": round(max(fragments, default=0) / max(principal, 1), 4),
        "dentelure": round(dentelure, 2),
    }


def nettoyer(alpha: np.ndarray) -> np.ndarray:
    """Efface filaments fins et petits fragments détachés du produit."""
    garde = alpha > 0
    # Filaments : ce qui disparaît à l'ouverture 5×5 et n'est pas adjacent au produit épais.
    epais = ndimage.binary_opening(garde, structure=np.ones((5, 5)))
    filament = garde & ~ndimage.binary_dilation(epais, iterations=2)
    alpha = alpha.copy()
    alpha[filament] = 0
    etiq, n = ndimage.label(alpha > 0)
    if n > 1:
        tailles = np.bincount(etiq.ravel())
        tailles[0] = 0
        principal = tailles.max()
        petits = np.isin(etiq, np.nonzero(tailles < 0.003 * principal)[0])
        alpha[petits] = 0
    return alpha


def main() -> None:
    src = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA")
    # Fond blanc sous les éventuelles zones déjà transparentes.
    flat = Image.new("RGBA", src.size, (255, 255, 255, 255))
    flat.alpha_composite(src)
    rgb_img = flat.convert("RGB")
    out = remove(rgb_img, session=new_session("u2net"))

    a = np.array(out.getchannel("A"))
    a = np.where(a < 24, 0, np.where(a > 235, 255, a)).astype(np.uint8)
    a = nettoyer(a)
    m = mesurer(np.array(rgb_img), a)
    sys.stderr.write("METRIQUES " + json.dumps(m) + "\n")
    import os
    if os.environ.get("CUTOUT_DEBUG"):
        # Image de contrôle : détourage sur fond crème, produit manquant en rouge.
        rgb = np.array(rgb_img).astype(np.float32)
        al = (a.astype(np.float32) / 255)[..., None]
        fond = np.array([238, 234, 226], np.float32)
        vue = rgb * al + fond * (1 - al)
        ecart = 255 - np.array(rgb_img).min(axis=2).astype(np.int16)
        produit = ndimage.binary_opening(ecart > SEUIL_PRODUIT, structure=np.ones((3, 3)))
        manq = produit & ~ndimage.binary_dilation(a >= 128, iterations=3)
        vue[manq] = [230, 30, 30]
        Image.fromarray(vue.astype(np.uint8)).save(os.environ["CUTOUT_DEBUG"])
    if not m.get("produit") or not (a > 0).any():
        sys.stderr.write("aucun produit détecté\n")
        sys.exit(2)
    raisons = []
    if m["manquant"] > MAX_PRODUIT_MANQUANT:
        raisons.append(f"produit incomplet ({m['manquant']:.1%} du produit hors détourage)")
    if m["bloc_manquant"] > MAX_BLOC_MANQUANT:
        raisons.append(f"morceau de produit coupé ({m['bloc_manquant']:.1%})")
    if m["fragment_max"] > MAX_FRAGMENT:
        raisons.append(f"fragment détaché ({m['fragment_max']:.1%})")
    if m["dentelure"] > MAX_DENTELURE:
        raisons.append(f"contour irrégulier ({m['dentelure']})")
    if raisons:
        sys.stderr.write("intégrité refusée : " + " ; ".join(raisons) + "\n")
        sys.exit(3)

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
