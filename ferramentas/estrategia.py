"""Análise técnica, pontuação e simulação de operações.
O backtest e o painel ao vivo usam estas mesmas funções."""
import math
from dados import M15

CFG = {
    "capital": 10000.0,       # saldo fictício inicial (USDT)
    "risco_pct": 0.5,         # % do saldo arriscado por operação
    "perda_dia_pct": 1.5,     # para de operar no dia ao perder isto
    "max_trades_dia": 3,
    "alavancagem_max": 1.0,   # posição nunca passa de X vezes o saldo
    "taxa_pct": 0.10,         # corretagem por lado (Binance spot, tabela padrão)
    "slippage_pct": 0.02,     # diferença de preço por lado
    "nota_min": 80,           # nota mínima (0-100) para entrar
    "gatilhos": ["rompimento"],   # "rompimento" e/ou "recuo"
    "stop_atr": 3.0,          # distância do stop em ATR de 1h
    "alvo_r": 4.0,            # alvo = X vezes o risco
    "horas_max": 24,          # fecha a posição depois disto
    "vender": False,          # operações de queda exigem futuros/margem
    "horario": None,          # [início, fim] em horas UTC para abrir; None = sempre
    "fecha_hora": None,       # hora UTC em que toda posição é encerrada
}
# Euro/dólar: compra e venda, sessões de Londres e Nova York, nada aberto à noite.
# Custo estimado de ida e volta: 2 pips (0,02%), em spread e execução.
CFG_EUR = {**CFG, "vender": True, "horario": [7, 17], "fecha_hora": 20, "alavancagem_max": 5.0,
           "taxa_pct": 0.005, "slippage_pct": 0.005, "horas_max": 13,
           "nota_min": 65, "stop_atr": 1.5}
AQUECIMENTO = 8000            # velas de 15 min antes do primeiro sinal


def ema(x, n):
    k, e, r = 2 / (n + 1), x[0], []
    for v in x:
        e += k * (v - e)
        r.append(e)
    return r


def rsi(c, n=14):
    g = p = 0.0
    r = [50.0]
    for a, b in zip(c, c[1:]):
        d = b - a
        g += (max(d, 0) - g) / n
        p += (max(-d, 0) - p) / n
        r.append(100 * g / (g + p) if g + p else 50.0)
    return r


def atr_adx(h, l, c, n=14):
    a = h[0] - l[0]
    dp = dm = dx = 0.0
    atr, adx = [a], [0.0]
    for i in range(1, len(c)):
        tr = max(h[i] - l[i], abs(h[i] - c[i-1]), abs(l[i] - c[i-1]))
        up, dn = h[i] - h[i-1], l[i-1] - l[i]
        a += (tr - a) / n
        dp += ((up if up > dn and up > 0 else 0) - dp) / n
        dm += ((dn if dn > up and dn > 0 else 0) - dm) / n
        dx += ((100 * abs(dp - dm) / (dp + dm) if dp + dm else 0) - dx) / n
        atr.append(a)
        adx.append(dx)
    return atr, adx


def agrupar(velas, minutos):
    """Junta velas de 15 min. ult[i] = última vela maior JÁ FECHADA quando a
    vela i fecha (-1 se nenhuma), para nunca usar informação do futuro."""
    ms = minutos * 60000
    grupos, ult = [], []
    for v in velas:
        t = v[0] - v[0] % ms
        if not grupos or grupos[-1][0] != t:
            grupos.append([t, v[1], v[2], v[3], v[4], v[5]])
        else:
            g = grupos[-1]
            g[2], g[3], g[4], g[5] = max(g[2], v[2]), min(g[3], v[3]), v[4], g[5] + v[5]
        fechou = v[0] + M15 >= t + ms
        ult.append(len(grupos) - (1 if fechou else 2))
    return grupos, ult


def analisar(velas):
    c = [v[4] for v in velas]
    A = {"v": velas, "c": c, "rsi": rsi(c), "ema20": ema(c, 20), "ema50": ema(c, 50)}
    rap, len_ = ema(c, 12), ema(c, 26)
    macd = [a - b for a, b in zip(rap, len_)]
    A["macdh"] = [a - b for a, b in zip(macd, ema(macd, 9))]
    # VWAP do dia (UTC)
    vw, dia, pv, vol = [], None, 0.0, 0.0
    for v in velas:
        d = v[0] // 86400000
        if d != dia:
            dia, pv, vol = d, 0.0, 0.0
        pv += (v[2] + v[3] + v[4]) / 3 * v[5]
        vol += v[5]
        vw.append(pv / vol if vol else v[4])
    A["vwap"] = vw
    for nome, minutos in (("h1", 60), ("h4", 240)):
        g, ult = agrupar(velas, minutos)
        gc = [x[4] for x in g]
        atr, adx = atr_adx([x[2] for x in g], [x[3] for x in g], gc)
        A[nome] = {"g": g, "ult": ult, "c": gc, "e20": ema(gc, 20), "e50": ema(gc, 50),
                   "e200": ema(gc, 200), "rsi": rsi(gc), "atr": atr, "adx": adx}
    g = A["h1"]["g"]
    A["h1"]["max24"] = [max(x[2] for x in g[max(0, i-24):i] or [g[i]]) for i in range(len(g))]
    A["h1"]["min24"] = [min(x[3] for x in g[max(0, i-24):i] or [g[i]]) for i in range(len(g))]
    A["h1"]["volm"] = [sum(x[5] for x in g[max(0, i-24):i]) / max(1, min(i, 24)) for i in range(len(g))]
    return A


def avaliar(A, i, lado):
    """Nota de 0 a 100 no fechamento da vela i. lado: 1 compra, -1 venda.
    Devolve (nota, gatilho ou None, itens explicados)."""
    H, Q = A["h1"], A["h4"]
    j, k = H["ult"][i], Q["ult"][i]
    p, s = A["c"][i], lado
    vol = H["g"][j][5] / H["volm"][j] if H["volm"][j] else 0
    r = H["rsi"][j]
    forca = r if s > 0 else 100 - r
    itens = [
        ("Tendência 4h (EMA50 x EMA200)", 20, s * (Q["e50"][k] - Q["e200"][k]) > 0),
        ("Preço do lado certo da EMA50 de 4h", 15, s * (p - Q["e50"][k]) > 0),
        ("Tendência 1h (EMA20 x EMA50)", 15, s * (H["e20"][j] - H["e50"][j]) > 0),
        ("Força da tendência (ADX 1h acima de 20)", 10, H["adx"][j] > 20),
        ("Preço do lado certo da VWAP do dia", 10, s * (p - A["vwap"][i]) > 0),
        ("Momento 15 min (MACD)", 10, s * A["macdh"][i] > 0),
        ("Volume 1h acima da média", 10, vol > 1.2),
        ("RSI 1h favorável, sem exagero (45 a 75)", 10, 45 < forca < 75),
    ]
    gat = None
    if H["g"][j][0] + 3600000 == A["v"][i][0] + M15:  # gatilhos só no fechamento da hora
        nivel = H["max24"][j] if s > 0 else H["min24"][j]
        ant = H["c"][j-1]
        if s * (p - nivel) > 0:
            gat = "rompimento"
        elif s * (ant - H["e20"][j-1]) < 0 < s * (p - H["e20"][j]) and s * (H["e20"][j] - H["e50"][j]) > 0:
            gat = "recuo"
    return sum(x[1] for x in itens if x[2]), gat, itens


def simular(A, cfg, inicio=0, bloqueios=()):
    """Percorre as velas fechadas. O sinal sai no fechamento e a entrada é na
    abertura seguinte. Se stop e alvo caem na mesma vela, conta o stop."""
    v = A["v"]
    saldo, pos, ops, curva, pend = cfg["capital"], None, [], [], None
    dia, n_dia, saldo_dia = None, 0, saldo
    taxa, sl = cfg["taxa_pct"] / 100, cfg["slippage_pct"] / 100
    lados = (1, -1) if cfg["vender"] else (1,)
    for i in range(max(AQUECIMENTO, 1), len(v)):
        t, o, h, l, c, _ = v[i]
        if t < inicio:
            continue
        d = t // 86400000
        if d != dia:
            dia, n_dia, saldo_dia = d, 0, saldo
            curva.append((t, saldo))
        if pend and not pos:
            s, dist, nota, gat = pend
            e = o * (1 + s * sl)
            custo = 2 * (taxa + sl) * e
            q = min(saldo * cfg["risco_pct"] / 100 / (dist + custo), saldo * cfg["alavancagem_max"] / e)
            pos = {"lado": s, "entrada_t": t, "entrada": e, "stop": e - s * dist,
                   "alvo": e + s * dist * cfg["alvo_r"], "qtd": q, "nota": nota, "gatilho": gat,
                   "risco": q * (dist + custo)}
            n_dia += 1
        pend = None
        if pos:
            s = pos["lado"]
            sai = motivo = None
            if s * ((l if s > 0 else h) - pos["stop"]) <= 0:
                sai, motivo = (min(o, pos["stop"]) if s > 0 else max(o, pos["stop"])), "stop"
            elif s * ((h if s > 0 else l) - pos["alvo"]) >= 0:
                sai, motivo = pos["alvo"], "alvo"
            elif t + M15 - pos["entrada_t"] >= cfg["horas_max"] * 3600000 or (
                    cfg["fecha_hora"] and (t + M15) % 86400000 == cfg["fecha_hora"] * 3600000):
                sai, motivo = c, "tempo"
            if motivo:
                if motivo != "alvo":  # alvo é ordem limitada, sem slippage
                    sai *= 1 - s * sl
                res = pos["qtd"] * (s * (sai - pos["entrada"]) - taxa * (sai + pos["entrada"]))
                saldo += res
                ops.append({**pos, "saida_t": t + M15, "saida": sai, "motivo": motivo,
                            "resultado": res, "r": res / pos["risco"], "saldo": saldo})
                pos = None
        if pos or n_dia >= cfg["max_trades_dia"] or saldo <= saldo_dia * (1 - cfg["perda_dia_pct"] / 100):
            continue
        fecha = t + M15
        if fecha % 3600000 or any(a <= fecha <= b for a, b in bloqueios):
            continue
        if cfg["horario"] and not cfg["horario"][0] <= fecha % 86400000 // 3600000 < cfg["horario"][1]:
            continue
        for s in lados:
            nota, gat, _ = avaliar(A, i, s)
            if gat in cfg["gatilhos"] and nota >= cfg["nota_min"]:
                dist = cfg["stop_atr"] * A["h1"]["atr"][A["h1"]["ult"][i]]
                pend = (s, dist, nota, gat)
                break
    return {"ops": ops, "pos": pos, "saldo": saldo, "curva": curva, "pendente": pend,
            "ops_dia": n_dia, "saldo_dia": saldo_dia}


def metricas(res, cfg):
    ops = res["ops"]
    if not ops:
        return {"operacoes": 0}
    ganhos = sum(o["resultado"] for o in ops if o["resultado"] > 0)
    perdas = -sum(o["resultado"] for o in ops if o["resultado"] <= 0)
    topo, dd = cfg["capital"], 0.0
    for o in ops:
        topo = max(topo, o["saldo"])
        dd = max(dd, 1 - o["saldo"] / topo)
    rs = [o["r"] for o in ops]
    n, m = len(rs), sum(rs) / len(rs)
    dp = math.sqrt(sum((x - m) ** 2 for x in rs) / max(1, n - 1))
    return {"operacoes": n, "acerto_pct": 100 * sum(x > 0 for x in rs) / n,
            "retorno_pct": 100 * (res["saldo"] / cfg["capital"] - 1),
            "fator_lucro": ganhos / perdas if perdas else None, "queda_max_pct": 100 * dd,
            "media_r": m, "t": m / dp * math.sqrt(n) if dp else 0.0}
