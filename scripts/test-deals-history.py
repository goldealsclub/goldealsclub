# Contrôle des règles de comptage de scripts/deals-history.py (lancé chaque nuit avant la mise à jour).
import importlib.util
spec = importlib.util.spec_from_file_location("dh", __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "deals-history.py")); dh = importlib.util.module_from_spec(spec); spec.loader.exec_module(dh)
PS = "https://images2.productserve.com/?w=1200&url=ssl%3Aasset.snipes.com%2F{img}&feedId=1&k={k}"
def d(i, m, img, p=50, k="a"):
    return {"id": i, "title": "Dunk", "brand": "Nike", "merchant": m, "category": "sneakers", "sale_price": p, "original_price": 100,
            "discount_percent": 100 - p, "product_url": "https://x/" + i, "image_url": PS.format(img=img, k=k)}
h = dh.vide()
dh.releve(h, [d("awin-1-1", "A", "noir")], 1000)                                         # relevé initial
dh.releve(h, [d("awin-1-2", "A", "noir", k="b"), d("awin-1-1", "A", "noir"),               # autre taille + signature d'image différente
              d("awin-2-1", "B", "noir"), d("awin-1-9", "A", "blanc")], 2000)              # même produit autre marchand ; autre couleur
dh.releve(h, [d("awin-1-3", "A", "noir"), d("awin-2-1", "B", "noir", 40)], 2001)           # même nuit relancée, encore une autre taille
dh.releve(h, [d("awin-1-1", "A", "noir")], 3000)                                           # B disparaît
dh.releve(h, [d("awin-1-1", "A", "noir"), d("awin-2-7", "B", "noir", 30)], 4000)           # B revient sous un autre identifiant
o = {v["cle"]: v for v in h["offres"].values()}
assert len(o) == 3, list(o)                                    # A noir, A blanc, B noir
a = next(v for v in o.values() if v["marchand"] == "A" and "noir" in v["cle"])
b = next(v for v in o.values() if v["marchand"] == "B")
assert a["ini"] == 1 and a["vu_1"] == 1000 and set(a["ids"]) == {"awin-1-1", "awin-1-2", "awin-1-3"}
assert b["ini"] == 0 and b["vu_1"] == 2000 and b["vu_n"] == 4000 and set(b["ids"]) == {"awin-2-1", "awin-2-7"} and b["remise"] == 70
dh.ecrire(h, "/tmp/test-historique.json.gz"); h2 = dh.charger("/tmp/test-historique.json.gz"); assert h2["offres"] == h["offres"]
print("OK : tailles regroupées, couleurs séparées, deux marchands, réapparition sous un autre identifiant, relecture")
