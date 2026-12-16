// Motor ANTT RAGAGI — derivado do motor homologado do QRA FRETE.
// Server-only: coeficientes e fórmula não são enviados ao navegador.

import { ANTT_COEFFICIENTS, ANTT_TABLE_VERSION } from "./antt-table.mjs";

function norm(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-")
    .trim()
    .toLowerCase();
}

function safeNumber(value) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

export function tabelaAntt({ altoDesempenho = false, somenteUnidadeTracao = false } = {}) {
  if (altoDesempenho && somenteUnidadeTracao) return "D";
  if (altoDesempenho) return "C";
  if (somenteUnidadeTracao) return "B";
  return "A";
}

export function requisitosAltoDesempenhoOk(requisitos) {
  if (!Array.isArray(requisitos) || requisitos.length < 5) return false;
  return requisitos.slice(0, 5).every(Boolean);
}

export function eixosDisponiveisAntt({ tabela, tipoCarga }) {
  return [...new Set(
    ANTT_COEFFICIENTS
      .filter((r) => r.ativo !== false && String(r.tabela).toUpperCase() === String(tabela).toUpperCase() && norm(r.tipo_carga) === norm(tipoCarga))
      .map((r) => Number(r.eixos))
      .filter(Number.isFinite)
  )].sort((a, b) => a - b);
}

export function coeficienteAntt({ tabela, tipoCarga, eixos }) {
  return ANTT_COEFFICIENTS.find(
    (r) =>
      r.ativo !== false &&
      String(r.tabela).toUpperCase() === String(tabela).toUpperCase() &&
      norm(r.tipo_carga) === norm(tipoCarga) &&
      Number(r.eixos) === Number(eixos)
  ) || null;
}

/**
 * Fórmula QRA / ANTT:
 * ida = KM × CCD + CC
 * retorno vazio = KM × CCD × 92%
 * total = ida + retorno vazio
 */
export function calcularFreteMinimoAntt({
  km,
  tipoCarga = "Carga Geral",
  eixos,
  altoDesempenho = false,
  somenteUnidadeTracao = false,
  retornoVazio = false,
  requisitosAltoDesempenho = [],
} = {}) {
  const kmAntt = Math.max(0, safeNumber(km));
  const eixoNum = Math.max(0, Math.round(safeNumber(eixos)));
  const tabela = tabelaAntt({ altoDesempenho, somenteUnidadeTracao });

  if (kmAntt <= 0) {
    return {
      ok: false,
      code: "ANTT_KM_INVALIDO",
      msg: "Calcule a rota para definir o KM ANTT.",
      tabela,
      versao: ANTT_TABLE_VERSION,
      km: kmAntt,
      tipoCarga,
      eixos: eixoNum,
    };
  }

  if (altoDesempenho && !requisitosAltoDesempenhoOk(requisitosAltoDesempenho)) {
    return {
      ok: false,
      code: "ANTT_ALTO_DESEMPENHO_REQUISITOS",
      msg: "Confirme todos os requisitos de alto desempenho para utilizar a Tabela C/D.",
      tabela,
      versao: ANTT_TABLE_VERSION,
      km: kmAntt,
      tipoCarga,
      eixos: eixoNum,
    };
  }

  const coef = coeficienteAntt({ tabela, tipoCarga, eixos: eixoNum });
  const disponiveis = eixosDisponiveisAntt({ tabela, tipoCarga });
  if (!coef) {
    return {
      ok: false,
      code: "ANTT_COMBINACAO_NAO_DISPONIVEL",
      msg: disponiveis.length
        ? `A tabela ANTT não possui coeficiente para ${tipoCarga} com ${eixoNum} eixo(s) na Tabela ${tabela}. Eixos disponíveis: ${disponiveis.join(", ")}.`
        : `Não há coeficientes ANTT carregados para Tabela ${tabela} e ${tipoCarga}.`,
      tabela,
      versao: ANTT_TABLE_VERSION,
      km: kmAntt,
      tipoCarga,
      eixos: eixoNum,
      eixosDisponiveis: disponiveis,
    };
  }

  const ccd = safeNumber(coef.ccd);
  const cc = safeNumber(coef.cc);
  const ida = kmAntt * ccd + cc;
  const retorno = retornoVazio ? kmAntt * ccd * 0.92 : 0;

  return {
    ok: true,
    tabela,
    versao: coef.versao || ANTT_TABLE_VERSION,
    tipoCarga: coef.tipo_carga,
    eixos: eixoNum,
    km: kmAntt,
    ccd,
    cc,
    ida,
    retornoVazio: retorno,
    total: ida + retorno,
    altoDesempenho: Boolean(altoDesempenho),
    somenteUnidadeTracao: Boolean(somenteUnidadeTracao),
    consideraRetornoVazio: Boolean(retornoVazio),
  };
}
