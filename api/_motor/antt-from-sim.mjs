import { calcularFreteMinimoAntt } from "./antt-engine.mjs";

export function calcularAnttDaSimulacao(sim, vehicle) {
  const kmAnttInformado = Number(sim?.kmAntt || 0);
  const kmOperacional = Number(sim?.km || 0);
  const temKmAnttExplicito = Object.prototype.hasOwnProperty.call(sim || {}, "kmAntt");
  // Em versões R21+, kmAntt=0 significa "rota ANTT ainda não validada" e NÃO deve
  // reaproveitar silenciosamente um KM operacional antigo. O fallback existe só para
  // payloads legados que ainda não possuem o novo campo.
  const kmAntt = temKmAnttExplicito ? kmAnttInformado : kmOperacional;
  return calcularFreteMinimoAntt({
    km: kmAntt,
    tipoCarga: sim?.anttTipoCarga || "Carga Geral",
    eixos: Number(vehicle?.eixos || 0),
    altoDesempenho: Boolean(sim?.anttAltoDesempenho),
    somenteUnidadeTracao: String(sim?.anttContratacao || "CONJUNTO").toUpperCase() === "UNIDADE_TRACAO",
    retornoVazio: Boolean(sim?.frotaIdaVolta),
    requisitosAltoDesempenho: Array.isArray(sim?.anttRequisitosAltoDesempenho)
      ? sim.anttRequisitosAltoDesempenho
      : [],
  });
}
