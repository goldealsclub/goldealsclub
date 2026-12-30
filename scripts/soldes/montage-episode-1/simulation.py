"""Simulation « publicité sponsorisée » sur Instagram Reels, Facebook Reels et TikTok (zones approximatives, décembre 2026).
Usage : simulation.py sortie.png image1.png [image2.png …]"""
import sys
from PIL import Image, ImageDraw, ImageFont

F = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
f = lambda n, gras=True: ImageFont.truetype(F if gras else FR, n)
BLANC = (255, 255, 255, 235)

# chaque plateforme : en-tête, colonne d'icônes, bloc compte + légende, bouton publicitaire, barre de navigation
PLATEFORMES = {
    "Instagram Reels": {"haut": (0, 0, 1080, 140, "Reels"), "icones": (955, 1060, 1080, 1640), "compte": (36, 1590, 900, 1740),
                        "bouton": (30, 1490, 930, 1570, "S’inscrire  ›"), "nav": (0, 1820, 1080, 1920)},
    "Facebook Reels": {"haut": (0, 0, 1080, 150, "Reels"), "icones": (950, 1000, 1080, 1620), "compte": (36, 1490, 900, 1650),
                       "bouton": (30, 1665, 1050, 1750, "S’inscrire"), "nav": (0, 1830, 1080, 1920)},
    "TikTok": {"haut": (0, 0, 1080, 160, "Abonnements   Pour toi"), "icones": (930, 760, 1080, 1620), "compte": (36, 1450, 900, 1625),
               "bouton": (30, 1640, 900, 1720, "S’inscrire"), "nav": (0, 1820, 1080, 1920)},
}


def ecran(img, nom):
    z = PLATEFORMES[nom]
    im = img.convert("RGBA").resize((1080, 1920))
    c = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    x0, y0, x1, y1, t = z["haut"]
    d.rectangle((x0, y0, x1, y1), fill=(0, 0, 0, 90)); d.text((40, y1 - 90), t, fill=BLANC, font=f(46))
    x0, y0, x1, y1 = z["icones"]
    for i in range(5):
        cy = y0 + 40 + i * (y1 - y0 - 80) / 4
        d.ellipse((x0 + 22, cy - 38, x0 + 98, cy + 38), fill=(255, 255, 255, 150))
    x0, y0, x1, y1 = z["compte"]
    d.rectangle((0, y0 - 10, 1080, y1 + 10), fill=(0, 0, 0, 70))
    d.ellipse((x0, y0 + 4, x0 + 64, y0 + 68), fill=(212, 175, 55, 255))
    d.text((x0 + 80, y0 + 6), "goldealsclub", fill=BLANC, font=f(34))
    d.text((x0 + 80, y0 + 48), "Sponsorisé", fill=BLANC, font=f(26, False))
    d.text((x0, y0 + 92), "Psst… les soldes arrivent ! Vos boutiques…", fill=BLANC, font=f(30, False))
    x0, y0, x1, y1, t = z["bouton"]
    d.rounded_rectangle((x0, y0, x1, y1), radius=14, fill=(255, 255, 255, 235) if nom != "TikTok" else (254, 44, 85, 240))
    d.text((x0 + 30, y0 + (y1 - y0) / 2 - 22), t, fill=(20, 20, 20, 255) if nom != "TikTok" else (255, 255, 255, 255), font=f(40))
    x0, y0, x1, y1 = z["nav"]
    d.rectangle((x0, y0, x1, y1), fill=(0, 0, 0, 200))
    im = Image.alpha_composite(im, c).convert("RGB").resize((360, 640), Image.LANCZOS)
    W, H = 360 + 24, 640 + 76
    t = Image.new("RGB", (W, H), (243, 234, 214))
    dd = ImageDraw.Draw(t)
    dd.rounded_rectangle((0, 0, W - 1, H - 1), radius=42, fill=(22, 22, 22))
    t.paste(im, (12, 38))
    dd.rounded_rectangle((W // 2 - 44, 14, W // 2 + 44, 26), radius=6, fill=(60, 60, 60))
    return t


if __name__ == "__main__":
    sortie, *images = sys.argv[1:]
    noms = list(PLATEFORMES)
    tel = [[ecran(Image.open(i), n) for i in images] for n in noms]
    w, h = tel[0][0].size
    W = len(noms) * (len(images) * (w + 14) + 40)
    c = Image.new("RGB", (W, h + 70), (243, 234, 214))
    d = ImageDraw.Draw(c)
    x = 20
    for n, ts in zip(noms, tel):
        d.text((x, 16), n + " · publicité", fill=(38, 32, 27), font=f(26))
        for i, t in enumerate(ts):
            c.paste(t, (x + i * (w + 14), 62))
        x += len(images) * (w + 14) + 40
    c.save(sortie, quality=90)
    print(c.size)
