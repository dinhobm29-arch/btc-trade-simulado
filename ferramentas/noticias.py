"""Notícias (RSS) e agenda de eventos. A classificação é por palavras-chave:
serve de alerta e de trava, não entende o contexto da notícia."""
import csv, os, re, time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from dados import baixar

FONTES = {"CoinDesk": "https://www.coindesk.com/arc/outboundfeeds/rss/",
          "Cointelegraph": "https://cointelegraph.com/rss"}
AGENDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "eventos.csv")
ALTO = r"hack|exploit|breach|bankrupt|insolven|halts? withdraw|fomc|rate (cut|hike|decision)|\bcpi\b|payroll|\bwar\b|crash|plunge|tariff"
RUIM = r"hack|exploit|breach|bankrupt|insolven|halt|crash|plunge|plummet|\bban(s|ned)?\b|lawsuit|sues|fraud|outflow|sell-?off|liquidat|slump|tumble|\bfalls?\b|\bdrops?\b|rate hike"
BOM = r"approv|inflow|surge|soar|rall(y|ies)|record high|all-time high|adopt|rate cut|\bbuys?\b|jumps?|\bgains?\b|rebound|climbs?"
HORA = 3600000


def classificar(titulo):
    t = titulo.lower()
    saldo = len(re.findall(BOM, t)) - len(re.findall(RUIM, t))
    return ("alto" if re.search(ALTO, t) else "normal",
            "positiva" if saldo > 0 else "negativa" if saldo < 0 else "neutra")


def ler_rss(xml, fonte):
    itens = []
    for it in ET.fromstring(xml).iter("item"):
        titulo, link = (it.findtext("title") or "").strip(), (it.findtext("link") or "").strip()
        try:
            t = int(parsedate_to_datetime(it.findtext("pubDate")).timestamp() * 1000)
        except (TypeError, ValueError):
            continue
        if titulo and link.startswith("https://"):
            impacto, tom = classificar(titulo)
            itens.append({"t": t, "fonte": fonte, "titulo": titulo, "link": link, "impacto": impacto, "tom": tom})
    return itens


def buscar():
    """Devolve (notícias mais recentes primeiro, erros por fonte)."""
    itens, erros = [], []
    for fonte, url in FONTES.items():
        try:
            itens += ler_rss(baixar(url, 15), fonte)
        except Exception as e:
            erros.append(f"{fonte}: {e}")
    return sorted(itens, key=lambda x: -x["t"])[:40], erros


def eventos():
    """eventos.csv: data e hora em UTC, nome. Linhas com # são ignoradas."""
    r = []
    if os.path.exists(AGENDA):
        with open(AGENDA, encoding="utf-8") as f:
            for l in csv.reader(f):
                if len(l) >= 2 and not l[0].startswith("#"):
                    try:
                        d = datetime.strptime(l[0].strip(), "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
                    except ValueError:
                        continue
                    r.append({"t": int(d.timestamp() * 1000), "nome": l[1].strip()})
    return sorted(r, key=lambda x: x["t"])


def travas(noticias, agenda):
    """Períodos sem novas entradas: 1h após notícia de alto impacto e
    1h antes/depois de cada evento da agenda."""
    # vale a partir de quando o painel viu a notícia, nunca para trás
    agora = int(time.time() * 1000)
    b = [[agora, n["t"] + HORA, n["titulo"]] for n in noticias if n["impacto"] == "alto" and n["t"] <= agora < n["t"] + HORA]
    return b + [[e["t"] - HORA, e["t"] + HORA, e["nome"]] for e in agenda]
