"""Grava app/noticias.json. Roda no GitHub a cada 30 min. Uma fonte fora do ar não derruba as outras."""
import json, os, time
import noticias

itens, erros = noticias.buscar()
r = {"gerado": int(time.time() * 1000), "itens": itens, "agenda": None, "sentimento": None}
for nome in ("agenda", "sentimento"):
    try:
        r[nome] = getattr(noticias, nome)()
    except Exception as e:
        erros.append(f"{nome}: {e}")
print(len(itens), "notícias;", len(r["agenda"] or []), "eventos; sentimento:", r["sentimento"])
for e in erros:
    print("::warning::" + e)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "noticias.json"), "w", encoding="utf-8") as f:
    json.dump(r, f, ensure_ascii=False)
