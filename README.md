# Day trade simulado
App para celular e computador: https://dinhobm29-arch.github.io/btc-trade-simulado/

Bitcoin e euro/dólar com preços públicos da Binance, ao vivo. Tudo com dinheiro fictício: não envia ordens nem usa conta de corretora.

- **Indicação:** comprar, vender ou esperar, com entrada, stop, alvo, faixa projetada e o acerto real desse sinal no histórico.
- **Ranking:** 26 estratégias (14 clássicas e 12 agressivas), 130 combinações por mercado. **Com custos, só 1 das 260 ficou positiva nos dois períodos, com 165 operações e resultado indistinguível de sorte.**
- **Mercado:** gráfico (15m, 1h, 4h, 1D), tendência por tempo, suportes e resistências.
- **Operar:** compra e venda simuladas com risco definido, stop, alvo e estatísticas.
- **Robô:** estratégia automática simulada. **Reprovada no teste de 2024 a nov/2026: Bitcoin −9,0%, euro/dólar −18,6%, com custos.** Não copie com dinheiro real.
- **Notícias:** manchetes, agenda econômica e pausa automática do robô em eventos de alto impacto.

## Limites
- O euro é cotado em USDT (dólar digital), que pode diferir um pouco do Forex das corretoras. Custo simulado: 2 pips ida e volta.
- Alertas só com o app aberto. Ao reabrir, stop e alvo são conferidos minuto a minuto no período fechado.
- Os dados ficam em cada aparelho; celular e computador têm contas separadas.
- As notícias não entram no teste histórico.

## Verificações
`python3 ferramentas/testes.py`, `node ferramentas/teste_conta.js` e `python3 ferramentas/backtest.py` (baixa o histórico). `calibrar.js` e `ranking.js` geram o acerto dos sinais e o ranking.

Gráficos: [Lightweight Charts](https://www.tradingview.com/), da TradingView, licença Apache 2.0.
