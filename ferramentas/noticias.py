"""Notícias (RSS), agenda econômica e índice de medo e ganância.
A classificação é por palavras-chave no título: serve de alerta, não entende o contexto."""
import json, re, time
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from dados import baixar

# nome, endereço, mercado (None = os dois), filtro de assunto
MACRO = r"d[óo]lar|euro\b|bce|fed\b|juros|infla[çc][ãa]o|payroll|powell|lagarde|c[âa]mbio|bitcoin|cripto"
FONTES = [
    ("Cointelegraph Brasil", "https://br.cointelegraph.com/rss", "btc", None),
    ("Livecoins", "https://livecoins.com.br/feed/", "btc", None),
    ("Portal do Bitcoin", "https://portaldobitcoin.uol.com.br/feed/", "btc", None),
    ("InfoMoney", "https://www.infomoney.com.br/feed/", "eur", MACRO),
    ("Investing.com Brasil", "https://br.investing.com/rss/news_1.rss", "eur", None),
    ("Agência Brasil", "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml", "eur", MACRO),
    ("Banco Central Europeu", "https://www.ecb.europa.eu/rss/press.html", "eur", None),
    ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_monetary.xml", None, None),
]
ALTO = (r"\bhack|exploit|invas[ãa]o hacker|ataque hacker|roubo de|fal[êe]ncia|bankrupt|insolv|(halts?|suspende\w*) (withdraw|saques)"
        r"|fomc statement|monetary policy decisions?|decis[ãa]o (de|sobre) juros|payroll|\bcrash\b|despenca")
RUIM = (r"hack|exploit|breach|bankrupt|insolv|crash|plunge|plummet|\bban(s|ned)?\b|lawsuit|sues|fraud|outflow|sell-?off|slump|\bfalls?\b|\bdrops?\b"
        r"|\bca(i|em|iu)\b|queda|despenca|recua|perde|fraude|golpe|roubo|fal[êe]ncia|sa[íi]das|liquida[çc]|\bbaixa\b")
BOM = (r"approv|inflow|surge|soar|rall(y|ies)|record high|all-time high|rate cut|jumps?|\bgains?\b|rebound|climbs?"
       r"|\bso(be|bem|biu)\b|dispara|avan[çc]a|aprova|recorde|entradas|valoriza|recupera|\balta\b")


def classificar(titulo):
    t = titulo.lower()
    s = len(re.findall(BOM, t)) - len(re.findall(RUIM, t))
    return "alto" if re.search(ALTO, t) else "normal", "positiva" if s > 0 else "negativa" if s < 0 else "neutra"


def ler_rss(xml, fonte, mercado, filtro):
    itens = []
    for it in ET.fromstring(xml).iter("item"):
        titulo, link = (it.findtext("title") or "").strip(), (it.findtext("link") or "").strip()
        data = it.findtext("pubDate") or it.findtext("{http://purl.org/dc/elements/1.1/}date") or ""
        try:
            t = int((datetime.fromisoformat(data) if data[:4].isdigit() else parsedate_to_datetime(data)).timestamp() * 1000)
        except (TypeError, ValueError):
            continue
        if titulo and link.startswith("https://") and (not filtro or re.search(filtro, titulo.lower())):
            impacto, tom = classificar(titulo)
            itens.append({"t": t, "fonte": fonte, "titulo": titulo, "link": link, "impacto": impacto, "tom": tom, "m": mercado})
    return itens


def buscar():
    itens, erros, desde = [], [], (time.time() - 7 * 86400) * 1000
    for fonte, url, mercado, filtro in FONTES:
        try:
            novos = [x for x in ler_rss(baixar(url, 15), fonte, mercado, filtro) if x["t"] > desde]
            print(f"  {fonte}: {len(novos)}")
            itens += sorted(novos, key=lambda x: -x["t"])[:15]
        except Exception as e:
            erros.append(f"{fonte}: {e}")
    return sorted(itens, key=lambda x: -x["t"]), erros


NOMES = [("Non-Farm Employment Change", "Payroll: vagas de trabalho"), ("Unemployment Rate", "Taxa de desemprego"), ("Unemployment Claims", "Pedidos de auxílio-desemprego"),
         ("Core CPI", "Inflação ao consumidor, núcleo (CPI)"), ("CPI", "Inflação ao consumidor (CPI)"), ("Core PCE", "Inflação PCE, núcleo"), ("Core PPI", "Inflação ao produtor, núcleo (PPI)"),
         ("PPI", "Inflação ao produtor (PPI)"), ("Federal Funds Rate", "Decisão de juros do Fed"), ("FOMC Statement", "Comunicado do Fed"), ("FOMC Press Conference", "Entrevista do Fed"),
         ("FOMC Meeting Minutes", "Ata do Fed"), ("Main Refinancing Rate", "Decisão de juros do BCE"), ("ECB Press Conference", "Entrevista do BCE"), ("Monetary Policy Statement", "Comunicado do BCE"),
         ("Core Retail Sales", "Vendas no varejo, núcleo"), ("Retail Sales", "Vendas no varejo"), ("GDP", "PIB"), ("ISM Manufacturing PMI", "PMI industrial (ISM)"), ("ISM Services PMI", "PMI de serviços (ISM)"),
         ("Flash Manufacturing PMI", "PMI industrial, prévia"), ("Flash Services PMI", "PMI de serviços, prévia"), ("Average Hourly Earnings", "Salário médio por hora"), ("JOLTS Job Openings", "Vagas abertas (JOLTS)"),
         ("ADP Non-Farm", "Vagas no setor privado (ADP)"), ("Consumer Confidence", "Confiança do consumidor"), ("Bank Holiday", "Feriado bancário")]


def agenda():
    r = []
    for e in json.loads(baixar("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 15)):
        if e.get("country") in ("USD", "EUR") and e.get("impact") in ("High", "Medium"):
            nome = e["title"]
            for en, pt in NOMES:
                if en in nome:
                    nome = nome.replace(en, pt)
                    break
            r.append({"t": int(datetime.fromisoformat(e["date"]).timestamp() * 1000), "nome": nome, "moeda": e["country"],
                      "impacto": "alto" if e["impact"] == "High" else "medio", "previsao": e.get("forecast") or "", "anterior": e.get("previous") or ""})
    return sorted(r, key=lambda x: x["t"])


def sentimento():
    d = json.loads(baixar("https://api.alternative.me/fng/?limit=1", 15))["data"][0]
    return {"valor": int(d["value"]), "t": int(d["timestamp"]) * 1000}
