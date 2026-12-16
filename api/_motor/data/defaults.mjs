// Dados padrão do simulador — replicados 1:1 do simulador HTML original
// (RAGAGI CONSULTORIA — configuracao_ragagi_frete_cliente)

export const estados = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG",
  "PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"
];

export const defaultParams = {
  DIESEL: 7.6,
  GASOLINA: 1,
  GAS_NATURAL: 1,
  ETANOL: 1,
  ENERGIA_ELETRICA: 1,
  SELIC_ANUAL_PCT: 14.5,
  MARGEM_MINIMA_PCT: 7.99,
  CUSTO_FINANCEIRO_PAGTO_AUTONOMOS_PCT: 0,
  CESTA_BASICA: 0,
  ALMOCO: 35,
  JANTAR: 35,
  PERNOITE: 50,
  DIAS_DIARIA_MES: 22,
  KM_DIA_REFERENCIA: 500,
  OLEO_LITRO: 20,
  LAVAGEM_VALOR: 250,
  LAVAGEM_KM: 5000,
  VIDA_UTIL_MESES: 60,
  FATOR_DEPRECIACAO_PCT: 30,
  FATOR_MANUTENCAO: 0.8317,
};

export const defaultAdminConfig = {
  faturamentoBase: 1000000,
  despesas: [
    { descricao: "SALARIO_FUNCIONARIOS", valor: 35000 },
    { descricao: "ALUGUEIS", valor: 10000 },
    { descricao: "LUZ", valor: 800 },
    { descricao: "AGUA", valor: 250 },
    { descricao: "TELEFONE", valor: 250 },
    { descricao: "CELULAR", valor: 250 },
    { descricao: "INTERNET", valor: 120 },
    { descricao: "CUSTO FINANCEIRO", valor: 1000 },
    { descricao: "CONSULTORIAS", valor: 1000 },
    { descricao: "RETIRADA SOCIOS", valor: 10000 },
    { descricao: "SEGURO DE CARGAS", valor: 2000 },
    { descricao: "SEGURO DE FROTA", valor: 2000 },
  ],
};

export const defaultRegimeConfig = {
  "SIMPLES NACIONAL": {
    labor: [
      { nome: "FGTS", pct: 8 },
      { nome: "PREVISÃO 13º SALÁRIO", pct: 8.33 },
      { nome: "PROVISÃO DE FÉRIAS + 1/3", pct: 11.11 },
      { nome: "FGTS SOBRE 13º E FÉRIAS", pct: 1.5 },
      { nome: "MULTA FGTS (PROVISÃO)", pct: 4 },
    ],
    simples: [
      { de: 0.01, ate: 180000, aliquota: 6, redutor: 0 },
      { de: 180000.01, ate: 360000, aliquota: 11.2, redutor: 9360 },
      { de: 360000.01, ate: 720000, aliquota: 13.5, redutor: 17640 },
      { de: 720000.01, ate: 1800000, aliquota: 16, redutor: 35640 },
      { de: 1800000.01, ate: 3600000, aliquota: 21, redutor: 125640 },
      { de: 3600000.01, ate: 4800000, aliquota: 33, redutor: 648000 },
    ],
    taxes: [],
  },
  "LUCRO PRESUMIDO": {
    icmsCreditoPresumidoPct: 20,
    labor: [
      { nome: "INSS PATRONAL + FAP", pct: 25.5 },
      { nome: "FGTS", pct: 8 },
      { nome: "PREVISÃO 13º SALÁRIO", pct: 8.33 },
      { nome: "PROVISÃO DE FÉRIAS + 1/3", pct: 11.11 },
      { nome: "FGTS SOBRE 13º E FÉRIAS", pct: 1.5 },
      { nome: "ENCARGOS SOBRE 13º E FÉRIAS", pct: 9 },
      { nome: "MULTA FGTS (PROVISÃO)", pct: 4 },
    ],
    taxes: [
      { nome: "IRPJ", base: "FRETE_TOTAL", pct: 1.2 },
      { nome: "CSLL", base: "FRETE_TOTAL", pct: 1.08 },
      { nome: "PIS", base: "VALOR_COBRADO", pct: 0.65 },
      { nome: "COFINS", base: "VALOR_COBRADO", pct: 3 },
    ],
    simples: [],
  },
  "LUCRO REAL": {
    icmsCreditoPresumidoPct: 20,
    labor: [
      { nome: "INSS PATRONAL + FAP", pct: 25.5 },
      { nome: "FGTS", pct: 8 },
      { nome: "PREVISÃO 13º SALÁRIO", pct: 8.33 },
      { nome: "PROVISÃO DE FÉRIAS + 1/3", pct: 11.11 },
      { nome: "FGTS SOBRE 13º E FÉRIAS", pct: 1.5 },
      { nome: "ENCARGOS SOBRE 13º E FÉRIAS", pct: 9 },
      { nome: "MULTA FGTS (PROVISÃO)", pct: 4 },
    ],
    taxes: [
      { nome: "IRPJ", base: "BASE_LUCRO", pct: 15 },
      { nome: "CSLL", base: "BASE_LUCRO", pct: 9 },
      { nome: "PIS", base: "DEBITO_MENOS_CREDITO", pct: 1.6 },
      { nome: "COFINS", base: "DEBITO_MENOS_CREDITO", pct: 7.65 },
    ],
    simples: [],
  },
};

export const defaultVehicles = [
  { codigo: "CARRO", tipo: "Carro – 2 Eixos", eixos: 2, valorVeiculo: 120000, valorCarroceria: 0, pneusCavalo: 4, pneusCarreta: 0, salarioMotorista: 2200, mediaConsumo: 11, pneuCavalo: 650, pneuCarreta: 0, recape: 0, vidaPneuKm: 50000, litrosOleo: 5, kmDiaReferencia: 700, rastreadorMes: 80, ipvaPct: 4, anttFixo: 0, anttVariavel: 0 },
  { codigo: "VAN CARGO", tipo: "Van Cargo – 2 Eixos", eixos: 2, valorVeiculo: 220000, valorCarroceria: 0, pneusCavalo: 4, pneusCarreta: 0, salarioMotorista: 2400, mediaConsumo: 8.5, pneuCavalo: 950, pneuCarreta: 0, recape: 0, vidaPneuKm: 65000, litrosOleo: 8, kmDiaReferencia: 600, rastreadorMes: 100, ipvaPct: 3, anttFixo: 0, anttVariavel: 0 },
  { codigo: "CAMINHAO 3/4 VUC", tipo: "Caminhão 3/4 – VUC – 2 Eixos", eixos: 2, valorVeiculo: 280000, valorCarroceria: 50000, pneusCavalo: 6, pneusCarreta: 0, salarioMotorista: 2500, mediaConsumo: 6, pneuCavalo: 1400, pneuCarreta: 0, recape: 450, vidaPneuKm: 90000, litrosOleo: 12, kmDiaReferencia: 500, rastreadorMes: 120, ipvaPct: 2, anttFixo: 0, anttVariavel: 0 },
  { codigo: "CAMINHAO TOCO", tipo: "Caminhão Toco – 2 Eixos", eixos: 2, valorVeiculo: 360000, valorCarroceria: 70000, pneusCavalo: 6, pneusCarreta: 0, salarioMotorista: 2600, mediaConsumo: 4.5, pneuCavalo: 1900, pneuCarreta: 0, recape: 600, vidaPneuKm: 120000, litrosOleo: 18, kmDiaReferencia: 500, rastreadorMes: 130, ipvaPct: 2, anttFixo: 0, anttVariavel: 0 },
  { codigo: "TRUCK", tipo: "Truck – 3 Eixos", eixos: 3, valorVeiculo: 200000, valorCarroceria: 60000, pneusCavalo: 10, pneusCarreta: 0, salarioMotorista: 2562, mediaConsumo: 3.5, pneuCavalo: 2300, pneuCarreta: 0, recape: 700, vidaPneuKm: 185000, litrosOleo: 20, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 523.33, anttVariavel: 5.13 },
  { codigo: "BITRUCK", tipo: "Bitruck – 4 Eixos", eixos: 4, valorVeiculo: 350000, valorCarroceria: 80000, pneusCavalo: 12, pneusCarreta: 0, salarioMotorista: 2689.78, mediaConsumo: 3.1, pneuCavalo: 2300, pneuCarreta: 0, recape: 700, vidaPneuKm: 185000, litrosOleo: 20, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 568.72, anttVariavel: 5.82 },
  { codigo: "CARRETA SIMPLES", tipo: "Carreta Simples – 5 Eixos", eixos: 5, valorVeiculo: 450000, valorCarroceria: 150000, pneusCavalo: 6, pneusCarreta: 12, salarioMotorista: 2833.96, mediaConsumo: 2.5, pneuCavalo: 2700, pneuCarreta: 1800, recape: 900, vidaPneuKm: 220000, litrosOleo: 38, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 635.08, anttVariavel: 6.71 },
  { codigo: "CARRETA TRUCADA", tipo: "Carreta Trucada – 6 Eixos", eixos: 6, valorVeiculo: 550000, valorCarroceria: 150000, pneusCavalo: 10, pneusCarreta: 12, salarioMotorista: 2833.96, mediaConsumo: 2.3, pneuCavalo: 2700, pneuCarreta: 1800, recape: 900, vidaPneuKm: 220000, litrosOleo: 38, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 648.95, anttVariavel: 7.41 },
  { codigo: "BITREM", tipo: "Bitrem – 7 Eixos", eixos: 7, valorVeiculo: 650000, valorCarroceria: 280000, pneusCavalo: 10, pneusCarreta: 16, salarioMotorista: 3227.96, mediaConsumo: 1.8, pneuCavalo: 2700, pneuCarreta: 1800, recape: 900, vidaPneuKm: 220000, litrosOleo: 38, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 803.22, anttVariavel: 8.13 },
  { codigo: "RODOTREM", tipo: "Rodotrem – 9 Eixos", eixos: 9, valorVeiculo: 750000, valorCarroceria: 350000, pneusCavalo: 10, pneusCarreta: 24, salarioMotorista: 3227.96, mediaConsumo: 1.5, pneuCavalo: 2700, pneuCarreta: 1800, recape: 900, vidaPneuKm: 220000, litrosOleo: 38, kmDiaReferencia: 500, rastreadorMes: 150, ipvaPct: 1.5, anttFixo: 872.44, anttVariavel: 9.25 },
];

// Colunas da tabela "Base Caminhões" — [chave, rótulo, tipo, formatoMonetario]
export const baseColumns = [
  ["codigo", "CÓDIGO", "text", false],
  ["tipo", "TIPO_VEÍCULO", "text", false],
  ["eixos", "EIXOS", "number", false],
  ["kmDiaReferencia", "KM_REFERÊNCIA_DIA", "number", false],
  ["valorVeiculo", "VALOR_VEÍCULO", "number", true],
  ["valorCarroceria", "VALOR_CARROCERIA", "number", true],
  ["pneusCavalo", "Nº_PNEUS_CAVALO", "number", false],
  ["pneusCarreta", "Nº_PNEUS_CARRETA", "number", false],
  ["salarioMotorista", "SALÁRIO_MOTORISTA", "number", true],
  ["mediaConsumo", "MÉDIA_DE_CONSUMO", "number", false],
  ["pneuCavalo", "R$_PNEU_CAVALO", "number", true],
  ["pneuCarreta", "R$_PNEU_CARRETA", "number", true],
  ["recape", "R$_RECAPE_PNEU", "number", true],
  ["vidaPneuKm", "VIDA_ÚTIL_PNEU_KM", "number", false],
  ["litrosOleo", "LITROS_ÓLEO", "number", false],
  ["rastreadorMes", "R$_RASTREADOR/MÊS", "number", true],
  ["ipvaPct", "IPVA %", "number", false],
];

export function novoVeiculo(indice) {
  return {
    codigo: "NOVO_" + indice,
    tipo: "Novo Veículo " + indice,
    eixos: 2,
    valorVeiculo: 0,
    valorCarroceria: 0,
    pneusCavalo: 0,
    pneusCarreta: 0,
    salarioMotorista: 0,
    mediaConsumo: 1,
    pneuCavalo: 0,
    pneuCarreta: 0,
    recape: 0,
    vidaPneuKm: 1,
    litrosOleo: 0,
    kmDiaReferencia: 500,
    rastreadorMes: 0,
    ipvaPct: 0,
    anttFixo: 0,
    anttVariavel: 0,
  };
}
