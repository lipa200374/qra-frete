/* QRA FRETE · Cálculo PRO
 * As mesmas perguntas e opções do Cálculo 1×1 do Simulador PRO, tela por tela,
 * calculadas pelo mesmo motor (pro.ragagiglobal.com/api/qra, via /api/pro).
 * O frete mínimo ANTT do QRA não é alterado: ele só é exibido no resultado.
 * Usa do index.html: sel, fmt, esc, money, km, searchCity, authHeaders, jget, jset, LS.
 */
(function () {
  const CARGAS = ["Carga Geral", "Carga Granel Pressurizada", "Conteinerizada", "Frigorificada ou Aquecida", "Granel Líquido", "Granel Sólido", "Neogranel", "Perigosa — Carga Geral", "Perigosa — Conteinerizada", "Perigosa — Frigorificada ou Aquecida", "Perigosa — Granel Líquido", "Perigosa — Granel Sólido"];
  const REQUISITOS = ["Está em contrato como alto desempenho", "Usa frota dedicada ou fidelizada", "Opera em 2 ou 3 turnos", "Carga e descarga totalizam até 3 horas", "Contratante carrega e descarrega"];
  const REGIMES = ["LUCRO PRESUMIDO", "LUCRO REAL", "SIMPLES NACIONAL"];
  const VEICULOS = [
    ["CARRO", "Carro – 2 Eixos", 2], ["VAN CARGO", "Van Cargo – 2 Eixos", 2], ["CAMINHAO 3/4 VUC", "Caminhão 3/4 – VUC – 2 Eixos", 2],
    ["CAMINHAO TOCO", "Caminhão Toco – 2 Eixos", 2], ["TRUCK", "Truck – 3 Eixos", 3], ["BITRUCK", "Bitruck – 4 Eixos", 4],
    ["CARRETA SIMPLES", "Carreta Simples – 5 Eixos", 5], ["CARRETA TRUCADA", "Carreta Trucada – 6 Eixos", 6], ["BITREM", "Bitrem – 7 Eixos", 7], ["RODOTREM", "Rodotrem – 9 Eixos", 9],
  ];
  const COMBUSTIVEIS = [["DIESEL", "Diesel"], ["GASOLINA", "Gasolina"], ["ETANOL", "Etanol"], ["GAS_NATURAL", "Gás Natural"], ["ENERGIA_ELETRICA", "Energia Elétrica"]];
  const PASSOS = ["Veículo, Empresa e Terceiro", "Rota e Valores", "Resultado"];
  // Cada tela junta blocos de perguntas do Cálculo 1×1 (mesmas perguntas, menos telas).
  const BLOCOS = [["resumo", "veiculo", "empresa", "terceiro"], ["rota", "custos"]];
  const RESULTADO = PASSOS.length - 1, ULTIMA = RESULTADO - 1;
  const LS_PRO = "qra_pro_ultimo";

  const num = (v) => { const s = String(v ?? "").trim(); if (!s) return 0; const t = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s; const n = Number(t.replace(/[^\d.-]/g, "")); return Number.isFinite(n) ? n : 0; };
  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pct = (v) => (Number(v || 0) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
  const campoBR = (v) => (v ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
  const h = (s) => (typeof esc === "function" ? esc(s) : String(s ?? ""));

  let passo = 0, s = null, ultimo = null, ocupado = false;

  function estadoInicial() {
    const salvo = (typeof jget === "function" ? jget(LS_PRO, {}) : {}) || {};
    const q = window.qraLast || {};
    const cargaQRA = String((document.getElementById("carga") || {}).value || q.carga || "Carga Geral");
    const alto = (document.getElementById("alto") || {}).value === "sim";
    const unidade = (document.getElementById("contrCalc") || {}).value === "unidade";
    const eixos = Number(q.eixos || (document.getElementById("eixosCalc") || {}).value || 0);
    const mesmos = VEICULOS.filter((v) => v[2] === eixos);
    const veic = (mesmos.length ? (mesmos.find((v) => v[0] === salvo.vehicleCodigo) || mesmos[mesmos.length - 1]) : null) || VEICULOS.find((v) => v[0] === salvo.vehicleCodigo) || VEICULOS[9];
    const retorno = (document.getElementById("retorno") || {}).value === "sim";
    const reqs = Array.from(document.querySelectorAll("#altoBox .req"));
    const reqOk = alto && reqs.length > 0 && reqs.every((c) => c.checked);
    // "sel" é declarado com let no script principal: existe como variável global, mas não como window.sel.
    let selG = null;
    try { selG = typeof sel !== "undefined" && sel ? sel : (window.sel || null); } catch (_) { selG = window.sel || null; }
    const orig = selG && selG.orig ? selG.orig : null;
    const dest = selG && selG.dests && selG.dests[0] ? selG.dests[0] : null;
    const valorTela = num((document.getElementById("valorResultado") || {}).value) || Number(q.valor || 0);
    return {
      anttTipoCarga: CARGAS.find((c) => c.toLowerCase() === cargaQRA.toLowerCase()) || "Carga Geral",
      anttAltoDesempenho: alto, anttRequisitos: REQUISITOS.map(() => reqOk || alto), eixosFase1: eixos,
      anttContratacao: unidade ? "UNIDADE_TRACAO" : "CONJUNTO",
      regime: salvo.regime || "LUCRO REAL", faturamento12m: salvo.faturamento12m || 0,
      vehicleCodigo: veic[0], combustivelCodigo: salvo.combustivelCodigo || "DIESEL",
      tipoMotorista: salvo.tipoMotorista || "PROPRIO", numeroMotoristas: salvo.numeroMotoristas || 1, diariaMotoristaTerceiro: salvo.diariaMotoristaTerceiro || 0,
      frotaIdaVolta: retorno,
      origem: q.origem || orig, destinos: Array.isArray(q.destinos) && q.destinos.length ? q.destinos.slice(0, 10) : [dest].filter(Boolean),
      km: Number(q.km || 0) ? Math.round(Number(q.km) * 10) / 10 : 0,
      pedagioPorEixo: Number(q.pedagioPorEixo || 0) ? Math.round(Number(q.pedagioPorEixo) * 100) / 100 : 0,
      rotaFonte: q.kmFonte && q.kmFonte !== "geoapify" ? "fase1" : (q.km ? "qra" : ""),
      carga: 0, descarga: 0, extra: 0, agenciamento: 0, valorCobrado: valorTela,
      terceiroTipo: salvo.terceiroTipo || "TAC_PF", terceiroFormaPagamento: "ANTT", terceiroValorNegociado: 0,
    };
  }

  function guardarPreferencias() {
    if (typeof jset !== "function") return;
    jset(LS_PRO, { regime: s.regime, faturamento12m: s.faturamento12m, vehicleCodigo: s.vehicleCodigo, combustivelCodigo: s.combustivelCodigo, tipoMotorista: s.tipoMotorista, numeroMotoristas: s.numeroMotoristas, diariaMotoristaTerceiro: s.diariaMotoristaTerceiro, terceiroTipo: s.terceiroTipo });
  }

  // ---------- montagem ----------
  function raiz() {
    let el = document.getElementById("qraPro");
    if (!el) { el = document.createElement("div"); el.id = "qraPro"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Cálculo PRO"); document.body.appendChild(el); }
    return el;
  }
  const sel_ = (id, opts, val) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${h(v)}"${String(v) === String(val) ? " selected" : ""}>${h(t)}</option>`).join("")}</select>`;
  const campo = (rotulo, html, dica = "") => `<div class="proField"><label>${rotulo}</label>${html}${dica ? `<small>${dica}</small>` : ""}</div>`;
  const dinheiro = (id, v) => `<div class="proMoney"><span>R$</span><input id="${id}" inputmode="decimal" value="${campoBR(v)}" placeholder="0,00"></div>`;

  function bloco(nome) {
    if (nome === "carga") {
      return campo("Tipo de Carga ANTT", `<select id="proCarga"><optgroup label="Operação normal — Tabelas A / B">${CARGAS.map((c) => `<option value="NORMAL::${h(c)}"${!s.anttAltoDesempenho && s.anttTipoCarga === c ? " selected" : ""}>${h(c)} — Normal</option>`).join("")}</optgroup><optgroup label="Alto desempenho — Tabelas C / D">${CARGAS.map((c) => `<option value="ALTO::${h(c)}"${s.anttAltoDesempenho && s.anttTipoCarga === c ? " selected" : ""}>${h(c)} — Alto Desempenho</option>`).join("")}</optgroup></select>`)
        + campo("Contratação para ANTT", sel_("proContr", [["CONJUNTO", "Conjunto completo"], ["UNIDADE_TRACAO", "Somente unidade de tração"]], s.anttContratacao))
        + (s.anttAltoDesempenho ? `<div class="proReq"><b>Confirme os requisitos para utilizar a tabela de Alto Desempenho:</b>${REQUISITOS.map((r, i) => `<label><input type="checkbox" data-req="${i}"${s.anttRequisitos[i] ? " checked" : ""}> ${h(r)}.</label>`).join("")}<small>Sem a confirmação dos cinco requisitos o sistema não utiliza as Tabelas C/D.</small></div>` : "");
    }
    if (nome === "resumo") {
      const contr = s.anttContratacao === "UNIDADE_TRACAO" ? "Só unidade de tração" : "Conjunto completo";
      return `<div class="proResumo"><small>DO SEU CÁLCULO</small><b>${h(s.anttTipoCarga)}${s.anttAltoDesempenho ? " · Alto desempenho" : ""}</b><span>${s.eixosFase1 ? s.eixosFase1 + " eixos · " : ""}${contr} · ${s.frotaIdaVolta ? "com retorno vazio" : "sem retorno vazio"}</span><em>Para mudar carga, eixos ou retorno, volte ao cálculo.</em></div>`;
    }
    if (nome === "veiculo") {
      const lista = VEICULOS.filter((v) => !s.eixosFase1 || v[2] === s.eixosFase1);
      const opcoes = lista.length ? lista : VEICULOS;
      const campoVeic = opcoes.length === 1
        ? campo("Tipo do Veículo", `<input id="proVeicFixo" value="${h(opcoes[0][1])}" disabled><input type="hidden" id="proVeic" value="${h(opcoes[0][0])}">`)
        : campo("Tipo do Veículo", sel_("proVeic", opcoes.map((v) => [v[0], v[1]]), s.vehicleCodigo));
      return `<div class="proSecao">Veículo</div>` + campoVeic
        + campo("Combustível / Energia", sel_("proComb", COMBUSTIVEIS, s.combustivelCodigo));
    }
    if (nome === "empresa") {
      return `<div class="proSecao">Empresa e motorista</div>` + campo("Regime Tributário", sel_("proRegime", REGIMES.map((r) => [r, r]), s.regime))
        + (s.regime === "SIMPLES NACIONAL" ? campo("Faturamento últimos 12 meses", dinheiro("proFat", s.faturamento12m)) : "")
        + campo("Tipo de Motorista", sel_("proMot", [["PROPRIO", "Próprio / CLT"], ["TERCEIRO", "Terceirizado / diária"]], s.tipoMotorista))
        + campo("Nº de Motoristas por Veículo", `<input id="proNMot" type="number" min="1" inputmode="numeric" value="${s.numeroMotoristas}">`)
        + (s.tipoMotorista === "TERCEIRO" ? campo("Diária por Motorista 3º", dinheiro("proDiaria", s.diariaMotoristaTerceiro)) : "");
    }
    if (nome === "rota") {
      const veic = VEICULOS.find((v) => v[0] === s.vehicleCodigo) || VEICULOS[9];
      return `<div class="proRota">
        ${s.origem ? `<div class="proPonto"><span class="dot o"></span><div><small>ORIGEM</small><b>${h(fmt(s.origem))}</b></div></div>` : `<div class="proAdd"><input id="proNovoOrig" placeholder="Cidade de origem" autocomplete="off"><div id="proSugOrig" class="proSug"></div></div>`}
        ${s.destinos.map((d, i) => `<div class="proPonto"><span class="dot d"></span><div><small>${i ? "DESTINO " + (i + 1) : "DESTINO"}</small><b>${h(fmt(d))}</b></div>${i && s.rotaFonte !== "fase1" ? `<button type="button" class="proX" data-rem="${i}" aria-label="Remover destino">×</button>` : ""}</div>`).join("")}
        ${s.destinos.length < 10 && s.rotaFonte !== "fase1" ? `<div class="proAdd"><input id="proNovoDest" placeholder="+ Adicionar destino (até 10)" autocomplete="off"><div id="proSug" class="proSug"></div></div>` : ""}
      </div>
      ${s.destinos.length > 1 ? `<div class="proAviso">Com mais de um destino, o piso mínimo da ANTT não se aplica como obrigatório à operação inteira (Resolução 5.867/2020); o KM total é usado só como referência.</div>` : ""}
      ${s.rotaFonte === "fase1" ? "" : `<button type="button" class="proBtnSec" id="proBuscarRota">${s.rotaFonte === "equalp" ? "↻ Consultar de novo" : "Buscar KM e pedágio"} (${veic[2]} eixos)</button>`}
      <p class="proStatus" id="proRotaStatus">${s.rotaFonte === "fase1" ? "KM e pedágio da mesma rota do cálculo. Você pode corrigir se precisar." : s.rotaFonte === "equalp" ? "KM e pedágio da consulta de rotas. Você pode corrigir." : s.rotaFonte === "qra" ? "KM do cálculo ANTT. Busque o pedágio ou digite à mão." : "Busque ou digite o KM e o pedágio."}</p>`
        + campo("KM Rodado", `<input id="proKm" inputmode="decimal" value="${s.km ? String(s.km).replace(".", ",") : ""}" placeholder="0">`)
        + campo("Pedágio por Eixo", dinheiro("proPed", s.pedagioPorEixo));
    }
    if (nome === "custos") {
      return `<div class="proSecao">Custos e valor do frete</div><div class="proGrid2">${campo("Carga R$", dinheiro("proCargaRS", s.carga))}${campo("Descarga R$", dinheiro("proDescarga", s.descarga))}${campo("Extra R$", dinheiro("proExtra", s.extra))}${campo("Agenc./Comissão R$", dinheiro("proAgenc", s.agenciamento))}</div>`
        + campo("Valor a ser Cobrado", dinheiro("proValor", s.valorCobrado));
    }
    if (nome === "terceiro") {
      return `<div class="proSecao">Contratação de terceiro</div>` + campo("Tipo de Terceiro", sel_("proTerTipo", [["TAC_PF", "TAC / PF"], ["PJ", "Pessoa Jurídica (PJ)"]], s.terceiroTipo))
        + campo("Forma de Pagamento", sel_("proTerPag", [["ANTT", "Frete ANTT"], ["NEGOCIADO", "Valor negociado"]], s.terceiroFormaPagamento))
        + (s.terceiroFormaPagamento === "NEGOCIADO" ? campo("Valor negociado com o terceiro", dinheiro("proTerValor", s.terceiroValorNegociado)) : "");
    }
    return "";
  }

  function tela() {
    if (passo === RESULTADO) return resultadoHTML();
    return BLOCOS[passo].map(bloco).join("");
  }

  function resultadoHTML() {
    if (!ultimo) return `<p class="proStatus">Calculando...</p>`;
    if (ultimo.erro) return `<div class="proAviso bad">${h(ultimo.erro)}</div>`;
    const own = ultimo.frota, third = ultimo.terceiro;
    const temT = !!third;
    const diff = temT ? Number(third.resultadoLiquido || 0) - Number(own.resultadoLiquido || 0) : 0;
    const tMelhor = temT && diff > 0.005, fMelhor = temT && diff < -0.005;
    const melhor = tMelhor ? third : own;
    const nome = tMelhor ? "Terceirizar" : "Frota própria";
    const outro = tMelhor ? "usar a frota própria" : "contratar terceiro";
    const res = Number(melhor.resultadoLiquido || 0);
    const est = res < 0 ? "prejuizo" : melhor.ok ? "ok" : "alerta";
    let rot, tit, frase;
    if (est === "prejuizo") { rot = "ESTA VIAGEM DÁ PREJUÍZO"; tit = "Revise o preço"; frase = temT ? `Nas duas alternativas o resultado é negativo. A que perde menos é <b>${nome.toLowerCase()}</b>.` : "O valor cobrado não cobre o custo total desta viagem."; }
    else if (!temT) { rot = "RESULTADO DA VIAGEM"; tit = "Frota própria"; frase = h(ultimo.terceiroErro || "Sem comparativo com terceiro."); }
    else if (!tMelhor && !fMelhor) { rot = est === "ok" ? "RESULTADOS EQUIVALENTES" : "ATENÇÃO À MARGEM"; tit = "Empate técnico"; frase = "Frota própria e terceiro deixam praticamente o mesmo resultado líquido."; }
    else { rot = est === "ok" ? "MELHOR ALTERNATIVA PARA ESTA VIAGEM" : "MELHOR OPÇÃO, MAS COM MARGEM BAIXA"; tit = nome; frase = `Rende <b>${brl(Math.abs(diff))} a mais</b> por viagem do que ${outro}.`; }
    const selo = est === "ok" ? "DENTRO DA MARGEM" : est === "alerta" ? "MARGEM INFERIOR" : "PREJUÍZO";
    const antt = window.qraLast && window.qraLast.antt && window.qraLast.antt.ok ? window.qraLast.antt.total : null;
    const linha = (r, v1, v2) => `<tr><td>${r}</td><td>${v1}</td><td>${v2}</td></tr>`;
    return `<div class="proVeredito ${est}">
        <small>${rot}</small><strong>${tit}</strong><p>${frase}</p>
        <div class="proVerNum"><span>MARGEM LÍQUIDA · ${nome.toUpperCase()}</span><b>${brl(res)}</b><em>${pct(melhor.margemPct)}</em><i>${selo}</i></div>
      </div>
      <table class="proComp"><thead><tr><th></th><th>Frota própria</th><th>Terceiro</th></tr></thead><tbody>
        ${linha("Receita total", brl(own.freteTotal), temT ? brl(third.freteTotal) : "—")}
        ${linha("Custo total", brl(Number(own.freteTotal || 0) - Number(own.resultadoLiquido || 0)), temT ? brl(Number(third.freteTotal || 0) - Number(third.resultadoLiquido || 0)) : "—")}
        ${linha("Resultado líquido", brl(own.resultadoLiquido), temT ? brl(third.resultadoLiquido) : "—")}
        ${linha("Margem %", pct(own.margemPct), temT ? pct(third.margemPct) : "—")}
      </tbody></table>
      <div class="proAntt"><span>Frete mínimo ANTT</span><b>${antt !== null ? brl(antt) : "não calculado"}</b></div>
      ${ultimo.base === "empresa" ? `<p class="proNota">Calculado com o motor do Simulador PRO e os <b>custos da sua empresa</b>. <a href="#" class="proCustosLink">Ver meus custos</a></p>` : `<p class="proNota">Calculado com o motor do Simulador PRO e a base de <b>preço médio de mercado</b>. Os seus custos reais podem ser diferentes (Cláusula 15-A). <a href="#" class="proCustosLink">Usar os custos da minha empresa</a></p>`}`;
  }

  function render() {
    const el = raiz();
    el.innerHTML = `<div class="proTopo"><button type="button" class="proVoltar" aria-label="${passo ? "Voltar" : "Fechar"}">${passo ? "←" : "×"}</button><div><span>CÁLCULO PRO · ${passo + 1} DE ${PASSOS.length}</span><h3>${PASSOS[passo]}</h3></div></div>
      <div class="proBarra"><i style="width:${((passo + 1) / PASSOS.length) * 100}%"></i></div>
      <div class="proCorpo">${tela()}<p class="proErro" id="proErro" role="alert"></p></div>
      <div class="proRodape">${passo < RESULTADO
        ? `<button type="button" class="btn proAvancar">${passo === ULTIMA ? "CALCULAR" : "CONTINUAR"} <b>→</b></button>`
        : `<button type="button" class="btn sec proRefazer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/></svg>AJUSTAR DADOS</button><button type="button" class="btn proNovo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v4h-4"/></svg>NOVO FRETE</button>`}</div>`;
    el.classList.add("on");
    document.body.classList.add("qraProAberto");
    ligar(el);
    const c = el.querySelector(".proCorpo"); if (c) c.scrollTop = 0;
  }

  function ler() {
    const v = (id) => (document.getElementById(id) || {}).value;
    const tem = (id) => !!document.getElementById(id);
    if (tem("proCarga")) {
      const [modo, carga] = String(v("proCarga") || "NORMAL::Carga Geral").split("::");
      s.anttTipoCarga = carga; s.anttAltoDesempenho = modo === "ALTO"; s.anttContratacao = v("proContr") || "CONJUNTO";
      document.querySelectorAll("#qraPro [data-req]").forEach((c) => { s.anttRequisitos[Number(c.dataset.req)] = c.checked; });
    }
    if (tem("proVeic")) { s.vehicleCodigo = v("proVeic"); s.combustivelCodigo = v("proComb"); }
    if (tem("proIV")) s.frotaIdaVolta = v("proIV") === "SIM";
    if (tem("proRegime")) {
      s.regime = v("proRegime"); if (tem("proFat")) s.faturamento12m = num(v("proFat"));
      s.tipoMotorista = v("proMot"); s.numeroMotoristas = Math.max(1, Math.round(num(v("proNMot")) || 1));
      if (tem("proDiaria")) s.diariaMotoristaTerceiro = num(v("proDiaria"));
    }
    if (tem("proTerTipo")) { s.terceiroTipo = v("proTerTipo"); s.terceiroFormaPagamento = v("proTerPag"); if (tem("proTerValor")) s.terceiroValorNegociado = num(v("proTerValor")); }
    if (tem("proKm")) { s.km = num(v("proKm")); s.pedagioPorEixo = num(v("proPed")); }
    if (tem("proValor")) { s.carga = num(v("proCargaRS")); s.descarga = num(v("proDescarga")); s.extra = num(v("proExtra")); s.agenciamento = num(v("proAgenc")); s.valorCobrado = num(v("proValor")); }
  }

  function validar() {
    const bl = BLOCOS[passo] || [];
    if (bl.includes("carga") && s.anttAltoDesempenho && !s.anttRequisitos.every(Boolean)) return "Confirme os cinco requisitos de alto desempenho ou escolha operação normal.";
    if (bl.includes("empresa") && s.regime === "SIMPLES NACIONAL" && !s.faturamento12m) return "Informe o faturamento dos últimos 12 meses.";
    if (bl.includes("terceiro") && s.terceiroFormaPagamento === "NEGOCIADO" && !(s.terceiroValorNegociado > 0)) return "Informe o valor negociado com o terceiro.";
    if (bl.includes("rota")) { if (!s.origem || !s.destinos.length) return "Faça primeiro o cálculo de origem e destino."; if (!(s.km > 0)) return "Informe o KM rodado."; }
    if (bl.includes("custos") && !(s.valorCobrado > 0)) return "Informe o valor a ser cobrado.";
    return "";
  }

  async function chamar(corpo) {
    const r = await fetch("/api/pro", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(corpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.error || "Falha no cálculo PRO.");
    return d;
  }

  const local = (c) => `${c.nome}-${c.uf}`;

  async function buscarRota() {
    const st = document.getElementById("proRotaStatus");
    const veic = VEICULOS.find((v) => v[0] === s.vehicleCodigo) || VEICULOS[9];
    if (!s.origem || !s.destinos.length) { if (st) st.textContent = "Escolha a origem e pelo menos um destino."; return; }
    if (st) st.textContent = "Consultando rota e pedágio...";
    try {
      const d = await chamar({ acao: "rota", locations: [s.origem, ...s.destinos].map(local), eixos: veic[2] });
      s.km = Math.round(Number(d.km || 0) * 10) / 10; s.pedagioPorEixo = Math.round(Number(d.pedagioPorEixo || 0) * 100) / 100; s.rotaFonte = "equalp";
      render();
    } catch (e) { if (st) st.textContent = e.message + " Você pode digitar KM e pedágio à mão."; }
  }

  async function calcular() {
    ultimo = null; passo = RESULTADO; render();
    const o = s.origem, d = s.destinos[0], extras = s.destinos.slice(1);
    const sim = {
      anttTipoCarga: s.anttTipoCarga, anttAltoDesempenho: s.anttAltoDesempenho, anttContratacao: s.anttContratacao, anttRequisitosAltoDesempenho: s.anttRequisitos,
      regime: s.regime, faturamento12m: s.faturamento12m, vehicleCodigo: s.vehicleCodigo, combustivelCodigo: s.combustivelCodigo,
      tipoMotorista: s.tipoMotorista, numeroMotoristas: s.numeroMotoristas, diariaMotoristaTerceiro: s.diariaMotoristaTerceiro, frotaIdaVolta: s.frotaIdaVolta,
      origemCidade: o.nome, origemUf: o.uf, destinoCidade: d.nome, destinoUf: d.uf, destinosAdicionais: extras.map((x) => ({ cidade: x.nome, uf: x.uf })),
      km: s.km, kmAntt: s.km, destinoAntt: `${(extras[extras.length - 1] || d).nome}-${(extras[extras.length - 1] || d).uf}`, pedagioPorEixo: s.pedagioPorEixo,
      carga: s.carga, descarga: s.descarga, extra: s.extra, agenciamento: s.agenciamento, valorCobrado: s.valorCobrado,
      terceiroTipo: s.terceiroTipo, terceiroFormaPagamento: s.terceiroFormaPagamento, terceiroValorNegociado: s.terceiroValorNegociado,
    };
    try {
      ultimo = await chamar({ acao: "calcular", sim });
      guardarPreferencias();
    } catch (e) { ultimo = { erro: e.message }; }
    if (passo === RESULTADO) render();
  }

  function ligar(el) {
    const erro = (m) => { const p = el.querySelector("#proErro"); if (p) p.textContent = m; };
    el.querySelector(".proVoltar").onclick = () => { if (ocupado) return; if (passo === 0) fechar(); else { if (passo < RESULTADO) ler(); passo -= 1; render(); } };
    const av = el.querySelector(".proAvancar");
    if (av) av.onclick = () => { ler(); const m = validar(); if (m) { erro(m); return; } if (passo === ULTIMA) calcular(); else { passo += 1; render(); } };
    const ref = el.querySelector(".proRefazer"); if (ref) ref.onclick = () => { passo = 0; render(); };
    const fe = el.querySelector(".proFechar"); if (fe) fe.onclick = fechar;
    const nv = el.querySelector(".proNovo"); if (nv) nv.onclick = () => { fechar(); if (typeof novoCalculo === "function") novoCalculo(); };
    const cl = el.querySelector(".proCustosLink"); if (cl) cl.onclick = (e) => { e.preventDefault(); if (window.qraCustos) window.qraCustos.abrir(); };
    ["proCarga", "proRegime", "proMot", "proTerPag"].forEach((id) => { const x = el.querySelector("#" + id); if (x) x.onchange = () => { ler(); render(); }; });
    const br = el.querySelector("#proBuscarRota"); if (br) br.onclick = () => { ler(); buscarRota(); };
    el.querySelectorAll("[data-rem]").forEach((b) => { b.onclick = () => { ler(); s.destinos.splice(Number(b.dataset.rem), 1); s.rotaFonte = ""; render(); }; });
    const no = el.querySelector("#proNovoOrig"), sugO = el.querySelector("#proSugOrig");
    if (no && sugO && typeof searchCity === "function") {
      no.oninput = () => {
        const r = no.value ? searchCity(no.value).slice(0, 8) : [];
        sugO.innerHTML = r.map((c) => `<div data-ibge="${h(c.ibge)}"><b>${h(c.nome)}</b>/${h(c.uf)}</div>`).join("");
        sugO.querySelectorAll("[data-ibge]").forEach((x) => { x.onclick = () => { const c = r.find((y) => String(y.ibge) === x.dataset.ibge); if (c) { ler(); s.origem = c; s.rotaFonte = ""; s.pedagioPorEixo = 0; render(); } }; });
      };
    }
    const nd = el.querySelector("#proNovoDest"), sug = el.querySelector("#proSug");
    if (nd && sug && typeof searchCity === "function") {
      nd.oninput = () => {
        const r = nd.value ? searchCity(nd.value).slice(0, 8) : [];
        sug.innerHTML = r.map((c) => `<div data-ibge="${h(c.ibge)}"><b>${h(c.nome)}</b>/${h(c.uf)}</div>`).join("");
        sug.querySelectorAll("[data-ibge]").forEach((x) => { x.onclick = () => { const c = r.find((y) => String(y.ibge) === x.dataset.ibge); if (c) { ler(); s.destinos.push(c); s.rotaFonte = ""; s.pedagioPorEixo = 0; render(); } }; });
      };
    }
  }

  function fechar() { const el = document.getElementById("qraPro"); if (el) el.classList.remove("on"); document.body.classList.remove("qraProAberto"); }

  window.qraPro = {
    abrir() {
      if (!window.qraLast) { alert("Faça primeiro o cálculo de origem e destino."); return; }
      s = estadoInicial(); ultimo = null; passo = 0; render();
    },
    fechar,
  };
})();
