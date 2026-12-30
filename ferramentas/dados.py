"""Preços de 15 min da Binance (BTCUSDT, EURUSDT). Só dados públicos: não usa conta nem chave.
Vela = (abertura_ms, open, high, low, close, volume)"""
import csv, io, json, os, time, urllib.request, zipfile
from datetime import datetime, timezone

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dados")
M15 = 15 * 60 * 1000
S3 = "https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/spot/monthly/klines/{0}/15m/"
APIS = ["https://data-api.binance.vision", "https://api.binance.com"]


def baixar(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (painel-btc)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def historico(ini, fim, par="BTCUSDT"):
    """Velas dos meses 'AAAA-MM' ini..fim, com cache em dados/."""
    os.makedirs(PASTA, exist_ok=True)
    a, m = map(int, ini.split("-"))
    velas = []
    while f"{a}-{m:02d}" <= fim:
        nome = f"{par}-15m-{a}-{m:02d}.zip"
        arq = os.path.join(PASTA, nome)
        if not os.path.exists(arq):
            conteudo = baixar(S3.format(par) + nome, 60)
            with open(arq + ".tmp", "wb") as f:
                f.write(conteudo)
            os.replace(arq + ".tmp", arq)
        with zipfile.ZipFile(arq) as z:
            texto = z.read(z.namelist()[0]).decode()
        for l in csv.reader(io.StringIO(texto)):
            if not l or not l[0].isdigit():
                continue
            t = int(l[0])
            if t > 10**14:  # desde 2025 os arquivos vêm em microssegundos
                t //= 1000
            velas.append((t, *map(float, l[1:6])))
        m += 1
        if m == 13:
            a, m = a + 1, 1
    velas.sort()
    return velas


def ao_vivo(desde_ms, limite_paginas=400):
    """Velas desde desde_ms até agora. A última ainda está em formação."""
    erro = None
    for base in APIS:
        try:
            velas, ini = [], desde_ms
            for _ in range(limite_paginas):
                url = f"{base}/api/v3/klines?symbol=BTCUSDT&interval=15m&startTime={ini}&limit=1000"
                pag = json.loads(baixar(url, 15))
                velas += [(int(k[0]), *map(float, k[1:6])) for k in pag]
                if len(pag) < 1000:
                    break
                ini = int(pag[-1][0]) + 1
                time.sleep(0.1)
            return velas
        except Exception as e:
            erro = e
    raise RuntimeError(f"sem acesso aos preços: {erro}")


def sem_fim_de_semana(velas):
    """Tira sexta 21h a domingo 22h (UTC), quando o Forex está fechado."""
    def aberto(t):
        h = (t // 3600000 + 72) % 168  # horas desde segunda 0h UTC
        return not 117 <= h < 166
    return [v for v in velas if aberto(v[0])]


def data(ms, fmt="%Y-%m-%d %H:%M"):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).strftime(fmt)
