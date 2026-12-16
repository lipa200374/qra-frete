// Motor paralelo RAGAGI — Resultado da Operação com Terceiro.
// R13 — Gabaritos fiscais homologáveis.
// REGRA DE ARQUITETURA: este arquivo NÃO altera o motor da Frota Própria.
// Ele reutiliza somente tabelas/configurações já existentes do simulador.

import {
  custoAdministrativoPct,
  effectiveSimplesRate,
  getIcmsPercent,
} from "./calc-engine.mjs";

function money(value) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function rateByName(taxes, needle) {
  const row = (taxes || []).find((t) => String(t.nome || "").toUpperCase().includes(needle));
  return money(row?.pct) / 100;
}

function safePositive(value) {
  return Math.max(0, money(value));
}

function icmsCreditoPresumidoPct(regimeConfig, regime) {
  const raw = regimeConfig?.[regime]?.icmsCreditoPresumidoPct;
  const pct = raw == null ? 20 : money(raw);
  return Math.min(100, Math.max(0, pct));
}

export function calcularOperacaoTerceiro(input) {
  const {
    regime,
    vehicle,
    km,
    pedagioPorEixo,
    valorCobrado,
    params,
    regimeConfig,
    adminConfig,
    icmsTable,
    origemUf,
    destinoUf,
    faturamento12m,
    terceiroTipo = "TAC_PF",
    terceiroFormaPagamento = "ANTT",
    terceiroValorNegociado = 0,
    terceiroDesconsiderarCreditoIcms = false,
    carga = 0,
    descarga = 0,
    extra = 0,
    agenciamento = 0,
    anttResult = null,
  } = input;

  if (!vehicle) return null;

  // ---------------------------------------------------------------------------
  // BLOCO COMUM — contratação do terceiro
  // ---------------------------------------------------------------------------
  const eixos = safePositive(vehicle.eixos);
  const pedagioTotal = safePositive(pedagioPorEixo) * eixos;
  // R21: ANTT deixa de vir da Base Caminhões e passa a vir do motor ANTT server-side.
  const freteAntt = anttResult?.ok ? safePositive(anttResult.total) : 0;
  const valorFreteTerceiro = terceiroFormaPagamento === "NEGOCIADO"
    ? safePositive(terceiroValorNegociado)
    : freteAntt;
  // Regra oficial: pedágio fica separado do frete, porém integra o total desembolsado
  // e a base do crédito PIS/COFINS no Lucro Real.
  const totalPagarTerceiro = valorFreteTerceiro + pedagioTotal;

  // Custos operacionais digitados na simulação.
  // Mesma composição já usada pelo motor da Frota Própria, sem alterar o motor original.
  const custosOperacionais =
    safePositive(carga) +
    safePositive(descarga) +
    safePositive(extra) +
    safePositive(agenciamento);

  // Mesma % administrativa usada pela Frota Própria, mas conforme gabarito oficial
  // do novo motor a apropriação incide sobre o FRETE TOTAL DA OPERAÇÃO.
  const custoAdmPct = custoAdministrativoPct(adminConfig) / 100;
  const custoFinanceiroPct = safePositive(params.CUSTO_FINANCEIRO_PAGTO_AUTONOMOS_PCT) / 100;
  const custoFinanceiro = totalPagarTerceiro * custoFinanceiroPct;

  // ---------------------------------------------------------------------------
  // RECEITA / ICMS
  // Simples Nacional: sem ICMS destacado no novo motor.
  // Real/Presumido: cálculo por dentro pela tabela Origem x Destino.
  // ---------------------------------------------------------------------------
  const valorCobradoBase = safePositive(valorCobrado);
  const icmsPercent = regime === "SIMPLES NACIONAL" ? 0 : getIcmsPercent(icmsTable, origemUf, destinoUf);
  const icmsRate = money(icmsPercent) / 100;
  const icmsACobrar = regime === "SIMPLES NACIONAL" || icmsRate <= 0 || icmsRate >= 1
    ? 0
    : valorCobradoBase / (1 - icmsRate) - valorCobradoBase;
  const freteTotal = valorCobradoBase + icmsACobrar;
  const custoAdministrativo = freteTotal * custoAdmPct;

  // ---------------------------------------------------------------------------
  // Saídas fiscais comuns
  // ---------------------------------------------------------------------------
  let taxRows = [];
  let pisCofinsDebito = 0;
  let creditoPisCofins = 0;
  let creditoPisCofinsAplicado = 0;
  let pisCofinsLiquido = 0;
  let icmsDebito = icmsACobrar;
  let icmsCredito = 0;
  let icmsLiquido = 0;
  let irpj = 0;
  let csll = 0;
  let impostosFederais = 0;
  let impostosFederaisAntesIrCsll = 0;
  let aliquotaEfetivaSimples = 0;
  let icmsCreditoPresumidoAplicadoPct = 0;

  // "Custo total da operação" segue o gabarito Excel do usuário:
  // no Lucro Real é calculado ANTES de IRPJ/CSLL; depois vem Margem Bruta,
  // IRPJ, CSLL e Margem Líquida.
  let custoOperacaoAntesIrCsll = 0;
  let margemBruta = 0;
  let custoTotalFinal = 0;
  let resultadoLiquido = 0;

  // ---------------------------------------------------------------------------
  // SIMPLES NACIONAL
  // Usa somente a tabela/faixa já existente. Sem ICMS e sem créditos.
  // ---------------------------------------------------------------------------
  if (regime === "SIMPLES NACIONAL") {
    aliquotaEfetivaSimples = effectiveSimplesRate(regimeConfig, safePositive(faturamento12m));
    const simplesNacional = freteTotal * aliquotaEfetivaSimples;
    impostosFederais = simplesNacional;
    impostosFederaisAntesIrCsll = simplesNacional;
    taxRows = [["Simples Nacional", simplesNacional, aliquotaEfetivaSimples]];

    icmsDebito = 0;
    icmsCredito = 0;
    icmsLiquido = 0;

    custoOperacaoAntesIrCsll =
      totalPagarTerceiro +
      simplesNacional +
      custosOperacionais +
      custoAdministrativo +
      custoFinanceiro;
    margemBruta = freteTotal - custoOperacaoAntesIrCsll;
    custoTotalFinal = custoOperacaoAntesIrCsll;
    resultadoLiquido = margemBruta;
  }

  // ---------------------------------------------------------------------------
  // LUCRO PRESUMIDO
  // Usa as alíquotas da tabela fiscal existente.
  // Crédito outorgado de ICMS conforme percentual parametrizado para o regime.
  // Não há crédito de PIS/COFINS.
  // ---------------------------------------------------------------------------
  else if (regime === "LUCRO PRESUMIDO") {
    const cfgTaxes = regimeConfig?.["LUCRO PRESUMIDO"]?.taxes || [];
    impostosFederais = 0;
    taxRows = cfgTaxes.map((t) => {
      const aliquota = safePositive(t.pct) / 100;
      // Gabarito oficial do Lucro Presumido: IRPJ, CSLL, PIS e COFINS
      // usam o VALOR COBRADO sem ICMS como base. Reutilizamos somente
      // as alíquotas cadastradas na tabela vigente.
      const base = valorCobradoBase;
      const valor = base * aliquota;
      impostosFederais += valor;
      return [t.nome, valor, aliquota];
    });
    impostosFederaisAntesIrCsll = impostosFederais;

    // Sem crédito PIS/COFINS no Presumido.
    pisCofinsDebito = taxRows
      .filter(([nome]) => /PIS|COFINS/i.test(String(nome)))
      .reduce((sum, [, valor]) => sum + money(valor), 0);
    creditoPisCofins = 0;
    creditoPisCofinsAplicado = 0;
    pisCofinsLiquido = pisCofinsDebito;
    // Crédito presumido de ICMS é parâmetro fiscal da empresa.
    // Fallback 20% apenas para configurações antigas que ainda não tenham o campo.
    icmsCreditoPresumidoAplicadoPct = icmsCreditoPresumidoPct(regimeConfig, "LUCRO PRESUMIDO");
    icmsCredito = terceiroDesconsiderarCreditoIcms
      ? 0
      : icmsDebito * (icmsCreditoPresumidoAplicadoPct / 100);
    icmsLiquido = icmsDebito - icmsCredito;

    // Lucro Presumido: espelha a planilha do usuário, mas continua ligado à base da empresa.
    // Total a pagar ao terceiro + Débito ICMS - Crédito ICMS
    // + IRPJ + CSLL + PIS + COFINS + Custo da Operação
    // + Custo Administrativo + Custo Financeiro.
    // Não existe uma segunda linha/adição de "Impostos Federais".
    custoOperacaoAntesIrCsll =
      totalPagarTerceiro +
      icmsDebito -
      icmsCredito +
      impostosFederais +
      custosOperacionais +
      custoAdministrativo +
      custoFinanceiro;
    margemBruta = freteTotal - custoOperacaoAntesIrCsll;
    custoTotalFinal = custoOperacaoAntesIrCsll;
    resultadoLiquido = margemBruta;
  }

  // ---------------------------------------------------------------------------
  // LUCRO REAL — fórmula oficial conforme CALCULO CORRETO SIMULADOR.xlsx
  // TAC/PF: crédito 75%; PJ: crédito 100%.
  // Base do crédito: FRETE PAGO AO TERCEIRO + PEDÁGIO (valor efetivamente pago).
  // ICMS crédito: 20% do ICMS a cobrar.
  // Custo Adm: % da empresa sobre Frete Total com ICMS.
  // Custo Financeiro: % sobre Total a Pagar ao Terceiro.
  // IRPJ/CSLL: tabela atual sobre Margem Bruta positiva.
  // ---------------------------------------------------------------------------
  else {
    const cfgTaxes = regimeConfig?.["LUCRO REAL"]?.taxes || [];
    const pisRate = rateByName(cfgTaxes, "PIS");
    const cofinsRate = rateByName(cfgTaxes, "COFINS");
    const irpjRate = rateByName(cfgTaxes, "IRPJ");
    const csllRate = rateByName(cfgTaxes, "CSLL");

    const pisCofinsRate = pisRate + cofinsRate;
    const fatorCredito = terceiroTipo === "PJ" ? 1 : 0.75;

    pisCofinsDebito = valorCobradoBase * pisCofinsRate;
    creditoPisCofins = totalPagarTerceiro * pisCofinsRate * fatorCredito;
    // O gabarito subtrai o crédito integral da operação. Não limitar ao débito.
    creditoPisCofinsAplicado = creditoPisCofins;
    pisCofinsLiquido = pisCofinsDebito - creditoPisCofinsAplicado;

    icmsCreditoPresumidoAplicadoPct = icmsCreditoPresumidoPct(regimeConfig, "LUCRO REAL");
    icmsCredito = terceiroDesconsiderarCreditoIcms
      ? 0
      : icmsDebito * (icmsCreditoPresumidoAplicadoPct / 100);
    icmsLiquido = icmsDebito - icmsCredito;

    // Exatamente como no Excel oficial:
    // Total pago 3º + débito PIS/COFINS - crédito PIS/COFINS
    // + débito ICMS - crédito ICMS + custo adm + custo financeiro.
    custoOperacaoAntesIrCsll =
      totalPagarTerceiro +
      pisCofinsDebito -
      creditoPisCofinsAplicado +
      icmsDebito -
      icmsCredito +
      custosOperacionais +
      custoAdministrativo +
      custoFinanceiro;

    margemBruta = freteTotal - custoOperacaoAntesIrCsll;
    const baseIrCsll = Math.max(0, margemBruta);
    irpj = baseIrCsll * irpjRate;
    csll = baseIrCsll * csllRate;

    impostosFederaisAntesIrCsll = pisCofinsLiquido;
    impostosFederais = pisCofinsLiquido + irpj + csll;
    taxRows = [
      ["Débito PIS/COFINS", pisCofinsDebito, pisCofinsRate],
      [`Crédito PIS/COFINS (${terceiroTipo === "PJ" ? "100%" : "75%"})`, -creditoPisCofinsAplicado, pisCofinsRate * fatorCredito],
      ["IRPJ", irpj, irpjRate],
      ["CSLL", csll, csllRate],
    ];

    custoTotalFinal = custoOperacaoAntesIrCsll + irpj + csll;
    resultadoLiquido = margemBruta - irpj - csll;
  }

  const margemPct = freteTotal ? resultadoLiquido / freteTotal : 0;
  const margemMinimaPct = safePositive(params.MARGEM_MINIMA_PCT);
  const ok = margemPct >= margemMinimaPct / 100;

  return {
    regime,
    terceiroTipo,
    terceiroFormaPagamento,
    freteAntt,
    antt: anttResult || null,
    valorFreteTerceiro,
    pedagioPorEixo: safePositive(pedagioPorEixo),
    pedagioTotal,
    totalPagarTerceiro,
    valorCobrado: valorCobradoBase,
    icmsPercent,
    icmsACobrar,
    icmsDebito,
    freteTotal,
    pisCofinsDebito,
    creditoPisCofins,
    creditoPisCofinsAplicado,
    pisCofinsLiquido,
    icmsCredito,
    icmsCreditoPresumidoPct: icmsCreditoPresumidoAplicadoPct,
    icmsCreditoDesconsiderado: Boolean(terceiroDesconsiderarCreditoIcms) && regime !== "SIMPLES NACIONAL",
    icmsLiquido,
    impostosFederaisAntesIrCsll,
    impostosFederais,
    taxRows,
    custosOperacionais,
    custoAdmAplicadoPct: custoAdmPct * 100,
    custoAdministrativo,
    custoFinanceiroPct: custoFinanceiroPct * 100,
    custoFinanceiro,
    custoOperacaoAntesIrCsll,
    margemBruta,
    irpj,
    csll,
    custoTotalOperacao: custoOperacaoAntesIrCsll,
    custoTotalFinal,
    resultadoLiquido,
    margemPct,
    margemMinimaPct,
    aliquotaEfetivaSimples,
    ok,
  };
}
