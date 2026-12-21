/*
 * Health score de clientes
 * Calcula uma nota de 0 a 100 por cliente a partir de cinco sinais com pesos
 * ajustáveis, monta a fila de prioridade e desenha a tela.
 */
(function () {
  "use strict";

  const SINAIS = [
    { chave: "adocao", nome: "Adoção", peso: 30 },
    { chave: "tendencia", nome: "Tendência de uso", peso: 20 },
    { chave: "suporte", nome: "Suporte", peso: 20 },
    { chave: "relacionamento", nome: "Relacionamento", peso: 15 },
    { chave: "maturidade", nome: "Módulos em uso", peso: 15 },
  ];
  const PESOS_PADRAO = Object.fromEntries(SINAIS.map((s) => [s.chave, s.peso]));
  const CHAVE_STORAGE = "health-score-pesos";

  const FAIXAS = {
    saudavel: { rotulo: "Saudável" },
    atencao: { rotulo: "Atenção" },
    risco: { rotulo: "Em risco" },
  };

  const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const limitar = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v));
  const media = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
  const dias = (n) => (n === 1 ? "1 dia" : `${n} dias`);

  /* ---------- sinais ---------- */

  function sinais(c) {
    const adocao = limitar((c.ativos / c.licencas) * 100);

    const anteriores = media(c.logins.slice(0, 4));
    const recentes = media(c.logins.slice(4));
    const variacao = anteriores ? recentes / anteriores - 1 : 0;
    // Estável vale 70; 10% de alta já vale 100; 30% de queda chega a 0.
    const tendencia = limitar(variacao >= 0 ? 70 + variacao * 300 : 70 + variacao * (70 / 0.3));

    const suporte = limitar(100 - 10 * c.chamadosAbertos - 30 * c.chamadosCriticos - Math.max(0, c.chamados90d - 6) * 3);

    const contato = c.ultimoContato <= 30 ? 100 : c.ultimoContato <= 60 ? 65 : c.ultimoContato <= 90 ? 35 : 10;
    const npsNota = c.nps === null ? 50 : (c.nps + 100) / 2;
    const relacionamento = (contato + npsNota) / 2;

    const maturidade = limitar((c.modulos[0] / c.modulos[1]) * 100);

    return { valores: { adocao, tendencia, suporte, relacionamento, maturidade }, variacao };
  }

  function faixa(score) {
    return score >= 75 ? "saudavel" : score >= 50 ? "atencao" : "risco";
  }

  function urgencia(renovacao) {
    return renovacao <= 30 ? 2 : renovacao <= 60 ? 1.6 : renovacao <= 90 ? 1.3 : 1;
  }

  function acoes(c) {
    const v = c.valores;
    const lista = [];
    if (c.renovacao <= 60 && c.score < 75)
      lista.push("Preparar a conversa de renovação com um plano de recuperação por escrito.");
    if (v.suporte < 60)
      lista.push(
        c.chamadosCriticos
          ? "Alinhar com o suporte uma data para o chamado crítico e avisar o cliente antes que ele pergunte."
          : "Revisar os chamados abertos com o suporte e combinar prazos com o cliente."
      );
    if (v.adocao < 60)
      lista.push(`Descobrir quem não está usando (${c.licencas - c.ativos} licenças paradas) e marcar retreinamento com os usuários-chave.`);
    if (v.tendencia < 35) lista.push("O uso vem caindo há semanas: ligar para o responsável e entender o que mudou na operação.");
    if (c.ultimoContato > 60) lista.push(`Marcar uma reunião de acompanhamento. A última conversa foi há ${dias(c.ultimoContato)}.`);
    else if (c.nps !== null && c.nps < 0) lista.push("Ouvir o detrator: perguntar o que faria a nota subir e devolver um plano.");
    if (v.maturidade < 60)
      lista.push(`Apresentar os ${c.modulos[1] - c.modulos[0]} módulos contratados que ainda não estão em uso.`);
    if (!lista.length && c.score < 75)
      lista.push(`Conversar com o cliente sobre ${c.fraco.nome.toLowerCase()}, hoje o sinal mais fraco da nota.`);
    if (!lista.length) lista.push("Manter a cadência de acompanhamento e procurar uma oportunidade de case ou indicação.");
    return lista;
  }

  /* ---------- estado ---------- */

  let pesos = carregarPesos();
  let ordem = { campo: "score", direcao: 1 };
  let busca = "";
  let carteira = [];

  function carregarPesos() {
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_STORAGE));
      if (salvo && SINAIS.every((s) => Number.isFinite(salvo[s.chave]))) return salvo;
    } catch (e) {
      /* sem localStorage: segue com o padrão */
    }
    return { ...PESOS_PADRAO };
  }

  function salvarPesos() {
    try {
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(pesos));
    } catch (e) {
      /* ignora */
    }
  }

  function calcular() {
    const totalPesos = SINAIS.reduce((s, x) => s + pesos[x.chave], 0) || 1;
    const maxMrr = Math.max(...window.CLIENTES.map((c) => c.mrr));
    carteira = window.CLIENTES.map((c) => {
      const { valores, variacao } = sinais(c);
      const score = Math.round(SINAIS.reduce((s, x) => s + valores[x.chave] * pesos[x.chave], 0) / totalPesos);
      const prioridade = (75 - score) * urgencia(c.renovacao) * (1 + (c.mrr / maxMrr) * 0.5);
      const fraco = SINAIS.map((s) => ({ ...s, valor: valores[s.chave] }))
        .filter((s) => pesos[s.chave] > 0)
        .sort((a, b) => a.valor - b.valor)[0];
      const cli = { ...c, valores, variacao, score, faixa: faixa(score), prioridade, fraco, adocao: c.ativos / c.licencas };
      cli.acoes = acoes(cli);
      return cli;
    });
  }

  /* ---------- DOM ---------- */

  function el(tag, attrs, ...filhos) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") n.className = v;
        else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const f of filhos.flat()) {
      if (f === null || f === undefined || f === false) continue;
      n.append(f instanceof Node ? f : document.createTextNode(String(f)));
    }
    return n;
  }

  const SVG = "http://www.w3.org/2000/svg";
  function svg(tag, attrs) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }

  function faixaTag(f) {
    return el("span", { class: `faixa faixa--${f}` }, el("i", { "aria-hidden": "true" }), FAIXAS[f].rotulo);
  }

  function nota(c, grande) {
    return el(
      "span",
      { class: `nota nota--${c.faixa}${grande ? " nota--grande" : ""}`, "aria-label": `Nota ${c.score} de 100, ${FAIXAS[c.faixa].rotulo}` },
      String(c.score)
    );
  }

  function sparkline(valores, largura, altura, rotulo) {
    const max = Math.max(...valores);
    const min = Math.min(...valores);
    const amp = max - min || 1;
    const passo = largura / (valores.length - 1);
    const pontos = valores.map((v, i) => [i * passo, altura - 3 - ((v - min) / amp) * (altura - 6)]);
    const s = svg("svg", { viewBox: `0 0 ${largura} ${altura}`, width: largura, height: altura, role: "img", "aria-label": rotulo, class: "spark" });
    s.append(svg("polyline", { points: pontos.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" "), fill: "none" }));
    const [ux, uy] = pontos[pontos.length - 1];
    s.append(svg("circle", { cx: ux.toFixed(1), cy: uy.toFixed(1), r: 2.5 }));
    return s;
  }

  function variacaoTexto(v) {
    const p = Math.round(v * 100);
    if (Math.abs(p) < 3) return "estável";
    return p > 0 ? `+${p}%` : `${p}%`;
  }

  /* ---------- resumo ---------- */

  function desenharResumo() {
    const contar = (f) => carteira.filter((c) => c.faixa === f).length;
    const mrrRisco = carteira.filter((c) => c.faixa === "risco").reduce((s, c) => s + c.mrr, 0);
    const mrrTotal = carteira.reduce((s, c) => s + c.mrr, 0);
    const itens = [
      ["Nota média", Math.round(media(carteira.map((c) => c.score))), ""],
      ["Saudáveis", contar("saudavel"), "saudavel"],
      ["Atenção", contar("atencao"), "atencao"],
      ["Em risco", contar("risco"), "risco"],
      ["Receita mensal em risco", `${reais.format(mrrRisco)}`, "risco", `${Math.round((mrrRisco / mrrTotal) * 100)}% da carteira`],
    ];
    document.getElementById("resumo").replaceChildren(
      ...itens.map(([r, v, tom, sub]) =>
        el("div", { class: `resumo__item${tom ? " resumo__item--" + tom : ""}` }, el("dt", null, r), el("dd", null, String(v), sub ? el("small", null, sub) : null))
      )
    );
  }

  /* ---------- distribuição ---------- */

  function desenharDistribuicao() {
    const box = document.getElementById("dist");
    // Faixas de 10 pontos; a última vai de 90 a 100.
    const faixasNota = Array.from({ length: 10 }, (_, k) => ({ de: k * 10, ate: k === 9 ? 100 : k * 10 + 9, clientes: [] }));
    carteira.forEach((c) => faixasNota[Math.min(9, Math.floor(c.score / 10))].clientes.push(c));
    faixasNota.forEach((f) => f.clientes.sort((a, b) => a.score - b.score));
    const maior = Math.max(...faixasNota.map((f) => f.clientes.length), 1);

    const colunas = faixasNota.map((f) =>
      el(
        "li",
        { class: "hist__col", style: `--linhas:${maior}` },
        el(
          "div",
          { class: "hist__pilha" },
          f.clientes.map((c) =>
            el(
              "button",
              {
                type: "button",
                class: `hist__bloco hist__bloco--${c.faixa}`,
                "aria-label": `${c.nome}, nota ${c.score}`,
                title: `${c.nome}: ${c.score}`,
                onclick: () => abrirFicha(c.id),
              },
              String(c.score)
            )
          )
        ),
        el("span", { class: "hist__rotulo" }, String(f.de), el("span", { class: "hist__ate" }, `–${f.ate}`))
      )
    );

    const contar = (fx) => carteira.filter((c) => c.faixa === fx).length;
    const legenda = el(
      "ul",
      { class: "hist__legenda" },
      ["risco", "atencao", "saudavel"].map((fx) =>
        el("li", null, el("i", { class: `hist__cor hist__bloco--${fx}`, "aria-hidden": "true" }), `${FAIXAS[fx].rotulo}: ${contar(fx)}`)
      )
    );

    box.replaceChildren(el("ol", { class: "hist", "aria-label": "Clientes por faixa de nota" }, colunas), legenda);
  }

  /* ---------- fila ---------- */

  function desenharFila() {
    const fila = carteira.filter((c) => c.score < 75).sort((a, b) => b.prioridade - a.prioridade);
    const ol = document.getElementById("fila");
    const cont = document.getElementById("lado-fila");
    if (cont) cont.textContent = fila.length ? String(fila.length) : "";
    if (!fila.length) {
      ol.replaceChildren(el("li", { class: "vazio" }, "Nenhum cliente abaixo de 75 com esses pesos."));
      return;
    }
    ol.replaceChildren(
      ...fila.map((c) =>
        el(
          "li",
          { class: `fila__item fila__item--${c.faixa}` },
          nota(c),
          el(
            "div",
            { class: "fila__corpo" },
            el("button", { type: "button", class: "nome", onclick: () => abrirFicha(c.id) }, c.nome),
            el(
              "p",
              { class: "fila__fatos" },
              el("span", { class: c.renovacao <= 60 ? "urgente" : "" }, `Renova em ${dias(c.renovacao)}`),
              el("span", null, `${reais.format(c.mrr)}/mês`),
              el("span", null, `Ponto mais fraco: ${c.fraco.nome.toLowerCase()} (${Math.round(c.fraco.valor)})`)
            ),
            el("p", { class: "fila__acao" }, c.acoes[0])
          )
        )
      )
    );
  }

  /* ---------- tabela ---------- */

  function valorOrdem(c, campo) {
    if (campo === "nome") return c.nome;
    return c[campo];
  }

  function desenharTabela() {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const lista = carteira
      .filter((c) => !termo || c.nome.toLocaleLowerCase("pt-BR").includes(termo))
      .sort((a, b) => {
        const va = valorOrdem(a, ordem.campo);
        const vb = valorOrdem(b, ordem.campo);
        const r = typeof va === "string" ? va.localeCompare(vb, "pt-BR") : va - vb;
        return r * ordem.direcao || a.nome.localeCompare(b.nome, "pt-BR");
      });

    document.querySelectorAll("#tabela th[data-ordem]").forEach((th) => {
      if (th.dataset.ordem === ordem.campo) th.setAttribute("aria-sort", ordem.direcao === 1 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    });

    const tbody = document.getElementById("linhas");
    if (!lista.length) {
      tbody.replaceChildren(el("tr", null, el("td", { colspan: "8", class: "vazio" }, "Nenhum cliente com esse nome.")));
      return;
    }
    const rotulos = [...document.querySelectorAll("#tabela thead th")].map((th) => th.textContent.trim());
    tbody.replaceChildren(
      ...lista.map((c) =>
        rotular(el(
          "tr",
          null,
          el("td", null, el("button", { type: "button", class: "nome", onclick: () => abrirFicha(c.id) }, c.nome), el("span", { class: "suave" }, `${c.segmento} · ${c.plano}`)),
          el("td", null, nota(c)),
          el("td", { class: "num" }, `${Math.round(c.adocao * 100)}%`),
          el(
            "td",
            null,
            el(
              "div",
              { class: "celula-uso" },
              sparkline(c.logins, 64, 22, `Logins por semana, de ${c.logins[0]} para ${c.logins[c.logins.length - 1]}`),
              el("span", { class: c.variacao <= -0.1 ? "queda" : "suave" }, variacaoTexto(c.variacao))
            )
          ),
          el("td", { class: "num" }, c.chamadosCriticos ? el("span", { class: "queda" }, `${c.chamadosAbertos} (${c.chamadosCriticos} crít.)`) : String(c.chamadosAbertos)),
          el("td", { class: "num" + (c.ultimoContato > 60 ? " queda" : "") }, dias(c.ultimoContato)),
          el("td", { class: "num" + (c.renovacao <= 60 ? " urgente" : "") }, dias(c.renovacao)),
          el("td", { class: "num" }, reais.format(c.mrr))
        ), rotulos)
      )
    );
  }

  // Cada célula leva o nome da coluna, usado no layout empilhado do celular.
  function rotular(tr, rotulos) {
    [...tr.children].forEach((td, k) => td.setAttribute("data-l", rotulos[k] || ""));
    return tr;
  }

  /* ---------- pesos ---------- */

  function desenharPesos() {
    const form = document.getElementById("form-pesos");
    form.replaceChildren(
      ...SINAIS.map((s) => {
        const id = `peso-${s.chave}`;
        const saida = el("output", { for: id, id: `${id}-saida` }, String(pesos[s.chave]));
        const input = el("input", {
          type: "range",
          id,
          min: "0",
          max: "50",
          step: "5",
          value: String(pesos[s.chave]),
          oninput: (e) => {
            pesos[s.chave] = Number(e.target.value);
            saida.textContent = e.target.value;
            salvarPesos();
            tudo();
          },
        });
        return el("div", { class: "peso" }, el("label", { for: id }, s.nome), saida, input);
      })
    );
    atualizarTotal();
  }

  function atualizarTotal() {
    const total = SINAIS.reduce((s, x) => s + pesos[x.chave], 0);
    const partes = SINAIS.filter((s) => pesos[s.chave] > 0).map((s) => `${s.nome.toLowerCase()} ${Math.round((pesos[s.chave] / total) * 100)}%`);
    document.getElementById("pesos-total").textContent = total ? `Peso efetivo: ${partes.join(", ")}.` : "Com todos os pesos em zero, todas as notas ficam iguais.";
  }

  /* ---------- ficha ---------- */

  const dialogo = document.getElementById("ficha");
  let fichaAberta = null;

  function abrirFicha(id) {
    const c = carteira.find((x) => x.id === id);
    if (!c) return;
    fichaAberta = id;
    const totalPesos = SINAIS.reduce((s, x) => s + pesos[x.chave], 0) || 1;
    const corpo = document.getElementById("ficha-corpo");
    corpo.replaceChildren(
      el(
        "header",
        { class: "ficha__topo" },
        el("div", null, el("p", { class: "sobretitulo" }, `${c.id} · ${c.segmento} · plano ${c.plano}`), el("h2", { id: "ficha-titulo" }, c.nome)),
        el("button", { type: "button", class: "botao", onclick: () => dialogo.close() }, "Fechar")
      ),
      el("div", { class: "ficha__nota" }, nota(c, true), el("div", null, faixaTag(c.faixa), el("p", null, `Responsável em CS: ${c.csm}`))),
      el("h3", null, "Composição da nota"),
      el(
        "ul",
        { class: "sinais" },
        SINAIS.map((s) => {
          const v = Math.round(c.valores[s.chave]);
          return el(
            "li",
            null,
            el("span", { class: "sinais__nome" }, s.nome),
            el("span", { class: "regua regua--larga", "aria-hidden": "true" }, el("span", { class: `regua__valor regua__valor--${faixa(v)}`, style: `width:${v}%` })),
            el("span", { class: "sinais__valor" }, String(v)),
            el("span", { class: "sinais__peso" }, `peso ${Math.round((pesos[s.chave] / totalPesos) * 100)}%`)
          );
        })
      ),
      el("h3", null, "Logins por semana"),
      el("div", { class: "ficha__spark" }, sparkline(c.logins, 320, 64, `Logins nas últimas 8 semanas: ${c.logins.join(", ")}`), el("span", null, `${c.logins[0]} → ${c.logins[c.logins.length - 1]} (${variacaoTexto(c.variacao)})`)),
      el(
        "dl",
        { class: "fatos" },
        fato("Usuários ativos", `${c.ativos} de ${c.licencas}`),
        fato("Módulos em uso", `${c.modulos[0]} de ${c.modulos[1]}`),
        fato("Chamados", `${c.chamadosAbertos} abertos, ${c.chamados90d} em 90 dias`),
        fato("NPS", c.nps === null ? "sem resposta" : String(c.nps)),
        fato("Última conversa", `há ${dias(c.ultimoContato)}`),
        fato("Renovação", `em ${dias(c.renovacao)}, ${reais.format(c.mrr)}/mês`)
      ),
      el("h3", null, "Próximas ações sugeridas"),
      el("ol", { class: "acoes" }, c.acoes.map((a) => el("li", null, a)))
    );
    if (!dialogo.open) dialogo.showModal();
  }

  function fato(r, v) {
    return el("div", null, el("dt", null, r), el("dd", null, v));
  }

  dialogo.addEventListener("click", (e) => {
    if (e.target === dialogo) dialogo.close();
  });
  dialogo.addEventListener("close", () => (fichaAberta = null));

  /* ---------- montagem ---------- */

  function tudo() {
    calcular();
    desenharResumo();
    desenharDistribuicao();
    desenharFila();
    desenharTabela();
    atualizarTotal();
    if (fichaAberta) abrirFicha(fichaAberta);
  }

  document.querySelectorAll("#tabela th[data-ordem] button").forEach((b) =>
    b.addEventListener("click", () => {
      const campo = b.parentElement.dataset.ordem;
      ordem = ordem.campo === campo ? { campo, direcao: -ordem.direcao } : { campo, direcao: 1 };
      desenharTabela();
    })
  );

  document.getElementById("busca").addEventListener("input", (e) => {
    busca = e.target.value;
    desenharTabela();
  });

  document.getElementById("restaurar").addEventListener("click", () => {
    pesos = { ...PESOS_PADRAO };
    salvarPesos();
    desenharPesos();
    tudo();
  });

  desenharPesos();
  tudo();
})();
