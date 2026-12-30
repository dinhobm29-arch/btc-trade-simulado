"""Grava app/noticias.json. Roda no GitHub a cada 30 min."""
import json, os, time
import noticias
itens, erros = noticias.buscar()
print(len(itens), "notícias;", erros or "sem erros")
arq = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "noticias.json")
with open(arq, "w", encoding="utf-8") as f:
    json.dump({"gerado": int(time.time() * 1000) if itens else 0, "itens": itens}, f, ensure_ascii=False)
