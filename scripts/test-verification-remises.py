#!/usr/bin/env python3
"""Tests de scripts/verification-remises.py (lancés par le catalogue avant publication)."""
import datetime, importlib.util, sys
spec = importlib.util.spec_from_file_location("v", __file__.replace("test-verification-remises.py", "verification-remises.py"))
v = importlib.util.module_from_spec(spec); spec.loader.exec_module(v)

def offre(i, m, titre, o, p, ean=None, marque="Puma"):
    return {"id": i, "merchant": m, "brand": marque, "title": titre, "original_price": o, "sale_price": p,
            "discount_percent": round((o - p) / o * 100), "ean": ean}

# 1. Autre partenaire : confirmée, et gonflée corrigée
d = [offre("a", "Snipes EU", "Speedcat OG Noir", 110, 33, "4065452"+"123456"), offre("b", "JD Sports FR", "Speedcat OG Blanc", 110, 80, "4065452"+"123456"),
     offre("c", "Direct Running FR", "Short Dreamrun", 160, 40, "4099683000001"), offre("d", "Sport Is Good FR", "Short Dreamrun", 45, 40, "4099683000001"),
     offre("c2", "Snipes EU", "Chuck Taylor All Star OX", 69.99, 45, marque="Converse"), offre("d2", "JD Sports FR", "Chuck Taylor All Star OX Enfant", 45, 30, marque="Converse")]
g, s, _ = v.verifier(d)
a = next(x for x in g if x["id"] == "a"); assert a["verif"] == "partenaire" and a["discount_percent"] == 70, a
c = next(x for x in g if x["id"] == "c"); assert c["verif"] == "corrige" and c["original_price"] == 45 and c["discount_percent"] == 11, c
assert all("ean" not in x for x in g)
c2 = next(x for x in g if x["id"] == "c2"); assert c2["original_price"] == 69.99 and "verif" not in c2, c2  # enfant ≠ adulte

# 2. Autres coloris du même marchand
d = [offre("e", "Direct Running FR", "Short Puma Dreamrun noir", 160, 30), offre("f", "Direct Running FR", "Short Puma Dreamrun bleu", 45, 30),
     offre("g", "Direct Running FR", "Short Puma Dreamrun rouge", 45, 35)]
g, s, _ = v.verifier(d)
e = next(x for x in g if x["id"] == "e"); assert e["original_price"] == 45 and e["verif"] == "corrige", e

# 3. Historique : prix barré relevé avant la promo ; correction qui annule la remise → retirée
now = datetime.datetime(2026, 12, 9, tzinfo=datetime.timezone.utc)
d = [offre("h", "Kappa FR", "Veste Kappa", 120, 50, marque="Kappa"), offre("i", "Kappa FR", "Polo Kappa", 60, 59, marque="Kappa")]
g, s, _ = v.verifier(d, {"h": (70, now - datetime.timedelta(days=3)), "i": (45, now - datetime.timedelta(days=2))}, now)
h = next(x for x in g if x["id"] == "h"); assert h["original_price"] == 70 and h["discount_percent"] == 29, h
assert not any(x["id"] == "i" for x in g)

# 4. Vraie grosse remise sans preuve contraire : gardée ; ≥ 90 % non vérifiable : retirée
d = [offre("j", "Snipes EU", "Ultraboost 5", 180, 54, marque="adidas"), offre("k", "Sport Outlet FR", "Batte X", 400, 20, marque="adidas")]
g, s, _ = v.verifier(d)
assert [x["id"] for x in g] == ["j"] and g[0]["discount_percent"] == 70
# 5. Même groupe (Direct Running / Basket Center) : pas une preuve
d = [offre("l", "Direct Running FR", "Gazelle", 120, 40, "4066761000000", marque="adidas"), offre("m", "Basket Center FR", "Gazelle", 120, 40, "4066761000000", marque="adidas")]
g, s, _ = v.verifier(d)
assert all("verif" not in x for x in g), g
print("verification-remises : 5 tests OK")
