"""Grava app/noticias.json. Roda no GitHub a cada 30 min. Uma fonte fora do ar não derruba as outras."""
import json, os, time
import dados, ibov, noticias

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

# Ibovespa (referência do mini índice). Se a fonte falhar, mantém o último publicado.
arq = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "ibov.json")
try:
    velas, ultimo = ibov.buscar()
    x = {"ultimo": ultimo, "velas": velas[-3500:]}
    print("Ibovespa:", len(velas), "velas até", dados.data(ultimo), "UTC")
except Exception as e:
    print(f"::warning::Ibovespa: {e}")
    try:
        x = json.loads(dados.baixar("https://dinhobm29-arch.github.io/btc-trade-simulado/ibov.json"))
    except Exception:
        x = {"ultimo": 0, "velas": []}
with open(arq, "w", encoding="utf-8") as f:
    json.dump(x, f)
