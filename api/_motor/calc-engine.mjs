// Motor proprietário RAGAGI — execução exclusiva no backend.
// Não importar este arquivo no front-end.

export function laborTotalPct(regimeConfig, regime) {
  const cfg = regimeConfig[regime] || { labor: [] };
  return (cfg.labor || []).reduce((sum, item) => sum + Number(item.pct || 0), 0);
}

export function taxTotalPct(regimeConfig, regime) {
  const cfg = regimeConfig[regime] || { taxes: [] };
  return (cfg.taxes || []).reduce((sum, item) => sum + Number(item.pct || 0), 0);
}

export function totalDespesasAdministrativas(adminConfig) {
  return (adminConfig.despesas || []).reduce((sum, item) => sum + Number(item.valor || 0), 0);
}

export function custoAdministrativoPct(adminConfig) {
  const faturamento = Number(adminConfig.faturamentoBase || 0);
  if (!faturamento) return 0;
  return (totalDespesasAdministrativas(adminConfig) / faturamento) * 100;
}

export function effectiveSimplesRate(regimeConfig, faturamento) {
  const faixas = (regimeConfig["SIMPLES NACIONAL"] && regimeConfig["SIMPLES NACIONAL"].simples) || [];
  const f = faixas.find((x) => faturamento <= Number(x.ate || 0)) || faixas[faixas.length - 1];
  if (!f) return 0;
  const aliquota = Number(f.aliquota || 0) / 100;
  const redutor = Number(f.redutor || 0);
  return faturamento ? Math.max(0, (faturamento * aliquota - redutor) / faturamento) : aliquota;
}

export function getIcmsPercent(icmsTable, origem, destino) {
  const key = `${origem}>${destino}`;
  const value = icmsTable && icmsTable[key] !== undefined ? Number(icmsTable[key]) : 0;
  return Number.isFinite(value) ? value : 0;
}

/**
 * Calcula a simulação completa de frete.
 * @param {object} input - todos os dados de entrada da simulação
 * @returns {object} todos os valores calculados, prontos para exibição
 */
export function calcularSimulacao(input) {
  const {
    regime,
    vehicle: v,
    km,
    pedagioPorEixo,
    valorCobrado,
    carga,
    descarga,
    extra,
    agenciamento,
    params,
    regimeConfig,
    adminConfig,
    icmsTable,
    numeroMotoristas,
    tipoMotorista,
    diariaMotoristaTerceiro,
    frotaIdaVolta,
    combustivelCodigo,
    origemUf,
    destinoUf,
    faturamento12m,
    diasCircuito,
    icmsPercentOverride,
    anttResult = null,
  } = input;

  if (!v) return null;

  const p = (key) => Number(params[key] || 0) / 100;

  const selicMensal = p("SELIC_ANUAL_PCT") / 12;
  const encargo = laborTotalPct(regimeConfig, regime) / 100;
  const custoAdmPercent = custoAdministrativoPct(adminConfig) / 100;
  const custoFinanceiroPct = p("CUSTO_FINANCEIRO_PAGTO_AUTONOMOS_PCT");
  const cesta = Number(params.CESTA_BASICA || 0);
  const motoristaTerceiro = tipoMotorista === "TERCEIRO";
  const multiplicadorFrota = frotaIdaVolta ? 2 : 1;
  const refeicoesPorMotorista =
    (Number(params.ALMOCO || 0) + Number(params.JANTAR || 0) + Number(params.PERNOITE || 0)) *
    Number(params.DIAS_DIARIA_MES || 0);
  const refeicoes = motoristaTerceiro ? 0 : refeicoesPorMotorista * numeroMotoristas;

  // Valor do combustível selecionado (cai para DIESEL se zerado)
  const valorCombustivelBruto = Number(params[combustivelCodigo] || 0);
  const diesel = valorCombustivelBruto > 0 ? valorCombustivelBruto : Number(params.DIESEL || 0);

  const valorConjunto = Number(v.valorVeiculo || 0) + Number(v.valorCarroceria || 0);
  const totalPneusSemRecape =
    Number(v.pneusCavalo || 0) * Number(v.pneuCavalo || 0) +
    Number(v.pneusCarreta || 0) * Number(v.pneuCarreta || 0);
  const remuneracaoCapital = valorConjunto * selicMensal;
  const custoMotoristaUnitario =
    Number(v.salarioMotorista || 0) + Number(v.salarioMotorista || 0) * encargo + cesta;
  const custoMotorista = motoristaTerceiro ? 0 : custoMotoristaUnitario * numeroMotoristas;
  const depreciacao =
    ((valorConjunto - totalPneusSemRecape) * p("FATOR_DEPRECIACAO_PCT")) /
    Math.max(1, Number(params.VIDA_UTIL_MESES || 1));
  const licenciamento = (Number(v.valorVeiculo || 0) * (Number(v.ipvaPct || 0) / 100) + 270) / 12;
  const seguro = (Number(v.valorVeiculo || 0) * 0.01 + valorConjunto * 0.01) / 12;
  const custoFixoMes =
    remuneracaoCapital +
    custoMotorista +
    Number(v.rastreadorMes || 0) +
    depreciacao +
    licenciamento +
    seguro +
    refeicoes;
  const custoFixoMesAdm = custoFixoMes * (1 + custoAdmPercent);

  const manutencaoKm = ((valorConjunto - totalPneusSemRecape) * Number(params.FATOR_MANUTENCAO || 0)) / 1000000;
  const combustivelKm = Number(v.mediaConsumo || 0) ? diesel / Number(v.mediaConsumo || 0) : 0;
  const arlaKm = combustivelKm * 0.05;
  const oleoKm = (Number(params.OLEO_LITRO || 0) * Number(v.litrosOleo || 0)) / 30000;
  const lavagemKm = Number(params.LAVAGEM_KM || 0)
    ? Number(params.LAVAGEM_VALOR || 0) / Number(params.LAVAGEM_KM || 0)
    : 0;
  const pneusKm =
    ((Number(v.pneuCavalo || 0) + Number(v.recape || 0)) * Number(v.pneusCavalo || 0) +
      Number(v.pneuCarreta || 0) * Number(v.pneusCarreta || 0)) /
    Math.max(1, Number(v.vidaPneuKm || 1));
  const custoVariavelKm = manutencaoKm + combustivelKm + arlaKm + oleoKm + lavagemKm + pneusKm;
  const custoVariavelKmAdm = custoVariavelKm * (1 + custoAdmPercent);

  const kmReferenciaDia = Math.max(1, Number(v.kmDiaReferencia || 500));
  const kmCustoFrota = Number(km || 0) * multiplicadorFrota;
  const diasCircuitoNum = Number(diasCircuito || 0);
  // Bidding Circuito: quando informado, o custo fixo passa a usar
  // custoFixoMensal/30 × dias do circuito, em vez de KM/dia de referência.
  const tempoViagem =
    diasCircuitoNum > 0 ? Math.max(1, Math.ceil(diasCircuitoNum)) : Math.max(1, Math.ceil(kmCustoFrota / kmReferenciaDia));
  const custoFixoTrecho = (custoFixoMesAdm / 30) * tempoViagem;
  const custoVariavelTrecho = custoVariavelKmAdm * kmCustoFrota;
  const pedagioTotal = pedagioPorEixo * Number(v.eixos || 0);
  const pedagioTotalFrota = pedagioTotal * multiplicadorFrota;
  const custosOperacionais = carga + descarga + extra + agenciamento;
  const custoMotoristaTerceiroTrecho = motoristaTerceiro
    ? diariaMotoristaTerceiro * numeroMotoristas * tempoViagem
    : 0;
  const custoFinanceiroMotoristaTerceiro = custoMotoristaTerceiroTrecho * custoFinanceiroPct;
  const custoTotalViagemFrota =
    custoFixoTrecho + custoVariavelTrecho + pedagioTotalFrota + custosOperacionais + custoMotoristaTerceiroTrecho + custoFinanceiroMotoristaTerceiro;

  // R21: no cálculo 1x1 o Frete Mínimo ANTT vem do novo motor regulatório server-side (QRA),
  // independente da Base Caminhões. O fallback legado existe SOMENTE para fluxos ainda não
  // migrados (Bidding), que serão ligados ao mesmo motor após a homologação do 1x1.
  const freteAntt = anttResult?.ok
    ? Number(anttResult.total || 0)
    : anttResult === null
      ? Number(v.anttFixo || 0) + Number(km || 0) * Number(v.anttVariavel || 0)
      : 0;
  const valorMinimoTerceiro = freteAntt + pedagioTotal;

  const icmsPercent =
    icmsPercentOverride !== undefined && icmsPercentOverride !== null && icmsPercentOverride !== ""
      ? Number(icmsPercentOverride)
      : getIcmsPercent(icmsTable, origemUf, destinoUf);
  const icmsRate = regime === "SIMPLES NACIONAL" ? 0 : icmsPercent / 100;
  const icmsACobrar = regime === "SIMPLES NACIONAL" ? 0 : valorCobrado / (1 - icmsRate) - valorCobrado;
  const freteTotal = valorCobrado + icmsACobrar;

  let impostosFederais = 0;
  let taxRows = [];

  if (regime === "SIMPLES NACIONAL") {
    const aliq = effectiveSimplesRate(regimeConfig, faturamento12m);
    impostosFederais = freteTotal * aliq;
    taxRows = [["Simples Nacional", impostosFederais, aliq]];
  } else if (regime === "LUCRO PRESUMIDO") {
    const cfgTaxes = (regimeConfig["LUCRO PRESUMIDO"] && regimeConfig["LUCRO PRESUMIDO"].taxes) || [];
    impostosFederais = 0;
    taxRows = cfgTaxes.map((t) => {
      const aliquota = Number(t.pct || 0) / 100;
      const base = t.base === "VALOR_COBRADO" ? valorCobrado : freteTotal;
      const valor = base * aliquota;
      impostosFederais += valor;
      return [t.nome, valor, aliquota];
    });
  } else {
    const cfgTaxes = (regimeConfig["LUCRO REAL"] && regimeConfig["LUCRO REAL"].taxes) || [];
    const find = (nome) => (cfgTaxes.find((t) => String(t.nome).toUpperCase().includes(nome))?.pct || 0) / 100;
    const pisRate = find("PIS");
    const cofinsRate = find("COFINS");
    const irpjRate = find("IRPJ");
    const csllRate = find("CSLL");
    const pisDeb = freteTotal * pisRate;
    const cofDeb = freteTotal * cofinsRate;
    const pis = Math.max(0, pisDeb - custoVariavelKm * kmCustoFrota * pisRate);
    const cofins = Math.max(0, cofDeb - custoVariavelKm * kmCustoFrota * cofinsRate);
    const baseLucro = Math.max(0, freteTotal - custoTotalViagemFrota - pis - cofins);
    const irpj = baseLucro * irpjRate;
    const csll = baseLucro * csllRate;
    impostosFederais = irpj + csll + pis + cofins;
    taxRows = [
      ["IRPJ", irpj, irpjRate],
      ["CSLL", csll, csllRate],
      ["PIS líquido", pis, pisRate],
      ["COFINS líquido", cofins, cofinsRate],
    ];
  }

  let icmsLiquido = 0;
  if (regime === "LUCRO PRESUMIDO") icmsLiquido = freteTotal * icmsRate * 0.8;
  if (regime === "LUCRO REAL")
    icmsLiquido = Math.max(0, freteTotal * icmsRate - custoVariavelKm * kmCustoFrota * icmsRate);

  const resultadoLiquido = freteTotal - impostosFederais - icmsLiquido - custoTotalViagemFrota;
  const margemLiquida = freteTotal ? resultadoLiquido / freteTotal : 0;
  const rentabilidade = valorConjunto ? resultadoLiquido / valorConjunto : 0;
  const ok = margemLiquida >= p("MARGEM_MINIMA_PCT");
  const aliquotaEfetivaSimples = effectiveSimplesRate(regimeConfig, faturamento12m);

  return {
    // KPIs topo
    freteAntt,
    antt: anttResult || null,
    valorMinimoTerceiro,
    custoTotalFrota: custoTotalViagemFrota,
    margemPct: margemLiquida,
    ok,

    // Resultado da operação
    valorCobrado,
    icmsACobrar,
    freteTotal,
    impostosFederais,
    icmsLiquido,
    custoTotalViagemFrota,
    resultadoLiquido,
    km,
    pedagioPorEixo,
    pedagioTotal,
    tempoViagem,
    kmReferenciaDia,
    investimento: valorConjunto,
    rentabilidade,
    regime,
    aliquotaEfetivaSimples,

    // Custo da frota
    encargosPct: laborTotalPct(regimeConfig, regime),
    custoAdmAplicadoPct: custoAdministrativoPct(adminConfig),
    custoFixoMes,
    custoFixoMesAdm,
    custoFixoTrecho,
    custoVariavelKm,
    custoVariavelKmAdm,
    custoVariavelTrecho,
    kmCustoFrota,
    pedagioTotalFrota,
    custoMotoristaTerceiroTrecho,
    custoFinanceiroPct: custoFinanceiroPct * 100,
    custoFinanceiroMotoristaTerceiro,
    custosOperacionais,

    // Impostos federais (linhas)
    taxRows,
    taxTotal: impostosFederais,

    // Composição do custo variável por km
    manutencaoKm,
    combustivelKm,
    arlaKm,
    oleoKm,
    lavagemKm,
    pneusKm,

    // Painel resumo/config
    dieselValor: Number(params.DIESEL || 0),
    selicAnual: Number(params.SELIC_ANUAL_PCT || 0),
    icmsPercent,
    taxTotalPct: taxTotalPct(regimeConfig, regime),
    margemMinimaPct: Number(params.MARGEM_MINIMA_PCT || 0),
    frotaIdaVolta,
  };
}
