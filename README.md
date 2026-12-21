# Health score de clientes

Uma nota de 0 a 100 para cada cliente de um software por assinatura, feita de cinco sinais que dá para explicar numa reunião, e uma fila que mostra com quem conversar primeiro.

**[Ver funcionando](https://codifica-solucoes.github.io/health-score-clientes/)** · dados 100% fictícios

![Tela do health score com resumo da carteira, distribuição das notas e fila de prioridade](docs/tela.png)

## O que ele faz

- **Nota por cliente** a partir de adoção, tendência de uso, suporte, relacionamento (NPS e última conversa) e módulos em uso.
- **Pesos ajustáveis**: mude a importância de cada sinal e veja a carteira se reorganizar na hora. A fórmula de cada sinal está escrita na página.
- **Fila de prioridade** com quem está abaixo de 75 pontos, ordenada pela nota, pela proximidade da renovação e pela receita.
- **Próxima ação sugerida** para cada cliente, ligada ao sinal que puxou a nota para baixo.
- **Distribuição da carteira** em faixas de 10 pontos, para ver de relance quantos clientes estão em risco, em atenção e saudáveis.
- **Ficha do cliente** com a composição da nota, o uso semana a semana e os fatos que importam para a conversa de renovação.

## O que este projeto mostra sobre o meu trabalho

Clientes me procuram primeiro quando algo dá errado, mesmo depois da entrega. Com o tempo aprendi a enxergar os sinais antes do problema: uso caindo, chamado crítico parado, gente que nunca foi treinada, renovação chegando sem conversa recente. Este projeto organiza esses sinais numa nota simples e transforma a nota em ação.

## Como rodar

Não precisa instalar nada. Abra o `index.html` no navegador ou use o link acima.

- `data.js`: 16 clientes fictícios.
- `app.js`: cálculo dos sinais, nota, fila, ações sugeridas e tela. Os pesos ficam salvos no seu navegador.
- `styles.css` e `tema.css`: visual, com faixas indicadas por cor, forma e texto.

Feito com HTML, CSS e JavaScript, sem bibliotecas.

---

### En español

Puntaje de salud de 0 a 100 por cliente, calculado a partir de adopción, tendencia de uso, soporte, relación y módulos en uso, con pesos ajustables y una cola de prioridad según la renovación. Los datos son ficticios. Muestra cómo trabajo Customer Success: detectar el riesgo antes del problema y convertirlo en una acción concreta.

## Licença

MIT
