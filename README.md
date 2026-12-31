# Day trade simulado
App para celular e computador: https://dinhobm29-arch.github.io/btc-trade-simulado/

15 mercados: mini índice, mini dólar, dez criptomoedas, dólar/real, euro/dólar e ouro. Simulador com carteira única em reais. Tudo com dinheiro fictício: não envia ordens nem usa conta de corretora.

- **Início:** saldo, ganhos e perdas em reais, sinais do momento, todos os mercados com a situação do sinal, agenda e notícias. **Conta:** nome, instalação e avisos.
- **Painel do sinal (Análise, Operar e Estratégias):** aguarde, compre/venda agora, segure ou saia agora, com stop, alvo e horário limite.
- **Teste automático (Operar → Automático):** entra e sai sozinho nos sinais, numa conta fictícia separada, e recupera o que aconteceu com o app fechado.
- **Agente (Operar → Agente):** único robô do app. 15 ferramentas votam uma vez por dia em 13 mercados; ele entra com 60% de convicção, sai abaixo de 20% ou no stop móvel e anota cada decisão. Regra escolhida com dados de 2019 a 2023. **De 2024 a dez/2026: −0,2%, com queda máxima de 13,5%** (`ferramentas/profissional.js`). As regras das Tartarugas e os modos automáticos de 1 hora e 5 minutos perderam nos testes e saíram do menu.
- **Análise:** motivo do sinal, faixa projetada, resultado histórico, gráfico e leitura do mercado.
- **Melhor do momento:** classifica o mercado (tendência ou lateral, calmo ou agitado) e usa a estratégia com melhor histórico nessa situação. **No teste mês a mês, não superou o gatilho fixo em nenhum mercado.** Escolha feita com dados até nov/2026 (`ferramentas/adaptativo.js`).
- **Operar:** compra e venda simuladas, soma de ganhos e perdas por período e por mercado, extrato, alertas de preço e avisos no celular pelo ntfy (segredo `NTFY_TOPICO`).
- **Estratégias:** ranking de 26 estratégias com custos e robô simulado. **Nenhuma tem vantagem estatisticamente comprovada.** Robô reprovado de 2024 a nov/2026: Bitcoin −9,0%, euro/dólar −18,6%.

## Limites
- Mini índice: usa o Ibovespa do Yahoo Finance (fonte não oficial), com atraso e só 2 anos de histórico. Mini dólar: usa USDT/BRL da Binance x 1.000. Os contratos reais negociam em níveis um pouco diferentes; os feriados da B3 de 2027 estão em `app/mercados.js` e precisam ser atualizados a cada ano.
- Avisos com o app fechado dependem do agendamento do GitHub e podem atrasar.
- O euro é cotado em USDT (dólar digital), que pode diferir um pouco do Forex das corretoras. Custo simulado: 2 pips ida e volta.
- Alertas só com o app aberto. Ao reabrir, stop e alvo são conferidos minuto a minuto no período fechado.
- Os dados ficam em cada aparelho; celular e computador têm contas separadas.
- As notícias não entram no teste histórico.

## Verificações
`python3 ferramentas/testes.py`, `node ferramentas/teste_conta.js` e `python3 ferramentas/backtest.py` (baixa o histórico). `ferramentas/ranking.js` gera o ranking e a faixa projetada.

Gráficos: [Lightweight Charts](https://www.tradingview.com/), da TradingView, licença Apache 2.0.
