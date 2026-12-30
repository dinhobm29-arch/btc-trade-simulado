"""Testa as estratégias no histórico real. Uso: python3 backtest.py [saida.json]"""
import json, os, sys
import dados, estrategia as E

MERCADOS = {
    "btc": ("BTCUSDT", E.CFG, [("Ajuste (2020-2023)", "2020-01", "2023-12", None),
                               ("Teste (2024 a nov/2026)", "2023-09", "2026-11", "2024-01-01 00:00")]),
    "eur": ("EURUSDT", E.CFG_EUR, [("Ajuste (2021-2023)", "2021-01", "2023-12", None),
                                   ("Teste (2024 a nov/2026)", "2023-08", "2026-11", "2024-01-01 00:00")]),
}


def rodar(par, cfg, periodos):
    saida = []
    for nome, a, b, ini in periodos:
        v = dados.historico(a, b, par)
        if par == "EURUSDT":
            v = dados.sem_fim_de_semana(v)
        t0 = next(x[0] for x in v if dados.data(x[0]) >= ini) if ini else v[E.AQUECIMENTO][0]
        assert v[E.AQUECIMENTO][0] <= t0, "aquecimento insuficiente"
        A = E.analisar(v)
        r = E.simular(A, cfg, t0)
        m = E.metricas(r, cfg)
        m["segurar_pct"] = 100 * (v[-1][4] / next(x[1] for x in v if x[0] >= t0) - 1)
        m["sem_custos_pct"] = E.metricas(E.simular(A, {**cfg, "taxa_pct": 0, "slippage_pct": 0}, t0), cfg)["retorno_pct"]
        saida.append({"periodo": nome, **m, "curva": [[t, round(s, 2)] for t, s in r["curva"][::7]]})
    return saida


if __name__ == "__main__":
    s = {k: rodar(*x) for k, x in MERCADOS.items()}
    with open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(dados.PASTA, "backtest-v2.json"), "w") as f:
        json.dump(s, f)
    for k, ps in s.items():
        for p in ps:
            print(k, {a: round(x, 2) if isinstance(x, float) else x for a, x in p.items() if a != "curva"})
