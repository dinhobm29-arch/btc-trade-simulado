"""Ibovespa pelo Yahoo Finance (fonte não oficial, com atraso). Referência para o mini índice.
Antes dos últimos 60 dias só há velas de 1 h: cada uma vira 4 de 15 min, com a oscilação toda na primeira."""
import json
from dados import baixar

Q = 900000


def ler(intervalo, faixa):
    r = json.loads(baixar(f"https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?interval={intervalo}&range={faixa}", 20))["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    return [(t * 1000, *x) for t, *x in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"]) if None not in x]


def montar(horas, quartos):
    velas = {}
    ini = min(x[0] for x in quartos)
    ini -= ini % 86400000
    for t, o, h, l, c in horas:
        t -= t % (4 * Q)
        if t < ini:
            velas[t] = [t, o, h, l, c, 0]
            for k in (1, 2, 3):
                velas[t + k * Q] = [t + k * Q, c, c, c, c, 0]
    for t, o, h, l, c in quartos:
        t -= t % Q  # o último ponto vem fora da grade: junta na vela dele
        v = velas.get(t)
        velas[t] = [t, v[1], max(v[2], h), min(v[3], l), c, 0] if v else [t, o, h, l, c, 0]
    return [[v[0], *(round(x, 1) for x in v[1:5]), 0] for _, v in sorted(velas.items())]


def buscar():
    q = ler("15m", "60d")
    return montar(ler("60m", "730d"), q), q[-1][0]
