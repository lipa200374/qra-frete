// Motor de cálculo do Simulador PRO, embutido no QRA FRETE (dez/2026).
// Os arquivos desta pasta são cópia fiel do motor do Simulador PRO (api/_lib do simulador);
// só os caminhos de import foram trocados para .mjs. Ao alterar o motor no simulador,
// copie de novo para cá.
//
// executar({ acao: "calcular", sim, custos? }) → { status, body: { ok, frota, terceiro, terceiroErro } }
// executar({ acao: "rota", locations, eixos }) → { status, body: { ok, km, totalPedagio, pedagioPorEixo, pracas, duracao } }
import { demoContext, findVehicle } from "./calc-context.mjs";
import { calcularSimulacao } from "./calc-engine.mjs";
import { calcularOperacaoTerceiro } from "./thirdparty-engine.mjs";
import { calcularAnttDaSimulacao } from "./antt-from-sim.mjs";
import { consultarEqualp } from "./equalp.mjs";

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Preço médio vigente publicado no Painel Master do Simulador PRO (função pública preco_medio_atual).
async function precoMedioVigente() {
  const url = String(process.env.PRECO_MEDIO_SUPABASE_URL || "").replace(/\/$/, "");
  const chave = process.env.PRECO_MEDIO_SUPABASE_ANON_KEY;
  if (!url || !chave) return null;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/preco_medio_atual`, {
      method: "POST",
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!r.ok) return null;
    const d = await r.json();
    return Array.isArray(d) ? d[0] || null : null;
  } catch {
    return null;
  }
}

async function contextoPrecoMedio(custos) {
  const ctx = demoContext();
  const data = await precoMedioVigente();
  if (data) {
    if (Array.isArray(data.vehicles) && data.vehicles.length) ctx.vehicles = data.vehicles;
    ctx.params = { ...ctx.params, ...(data.params || {}) };
    if (data.admin_config) ctx.adminConfig = data.admin_config;
    ctx.referenciaId = data.id;
  }
  // Ajustes do usuário do app (só valores numéricos conhecidos; nada de campos novos).
  if (custos && typeof custos === "object") {
    if (custos.params && typeof custos.params === "object") {
      for (const [k, v] of Object.entries(custos.params)) if (k in ctx.params && Number.isFinite(Number(v)) && Number(v) >= 0) ctx.params[k] = Number(v);
    }
    if (Array.isArray(custos.vehicles)) {
      ctx.vehicles = ctx.vehicles.map((v) => {
        const o = custos.vehicles.find((x) => String(x?.codigo || "").toUpperCase() === String(v.codigo).toUpperCase());
        if (!o) return v;
        const out = { ...v };
        for (const [k, val] of Object.entries(o)) if (k !== "codigo" && k in v && typeof v[k] === "number" && Number.isFinite(Number(val)) && Number(val) >= 0) out[k] = Number(val);
        return out;
      });
    }
    if (custos.adminConfig && Array.isArray(custos.adminConfig.despesas)) {
      ctx.adminConfig = {
        faturamentoBase: n(custos.adminConfig.faturamentoBase) || ctx.adminConfig.faturamentoBase,
        despesas: custos.adminConfig.despesas.slice(0, 60).map((d) => ({ descricao: String(d?.descricao || "").slice(0, 60), valor: Math.max(0, n(d?.valor)) })),
      };
    }
  }
  return ctx;
}

// Base de custos para a tela "Meus custos" do app: preço médio vigente (base) e o que vale hoje
// para o usuário (atual = base + custos salvos dele).
export async function baseCustos(custos) {
  const pega = (c) => ({ vehicles: c.vehicles, params: c.params, adminConfig: c.adminConfig });
  const base = await contextoPrecoMedio(null);
  const atual = custos ? await contextoPrecoMedio(custos) : base;
  return { base: pega(base), atual: pega(atual) };
}

export async function executar(body = {}) {
  try {
    if (body.acao === "rota") {
      const token = process.env.EQUALP_API_TOKEN;
      if (!token) return { status: 503, body: { ok: false, error: "Consulta de pedágio ainda não ligada. Digite o KM e o pedágio à mão." } };
      const locations = Array.isArray(body.locations) ? body.locations.map((l) => String(l || "").slice(0, 120)).filter(Boolean) : [];
      if (locations.length < 2 || locations.length > 11) return { status: 400, body: { ok: false, error: "Informe origem e de 1 a 10 destinos." } };
      const eixos = Math.max(2, Math.min(9, Math.round(n(body.eixos)) || 2));
      const r = await consultarEqualp({ token, authType: process.env.EQUALP_AUTH_TYPE || "access-token", locations, eixos });
      return { status: 200, body: { ok: true, km: r.km, totalPedagio: r.totalPedagio, pedagioPorEixo: eixos ? r.totalPedagio / eixos : 0, pracas: r.pracas, duracao: r.duracao, eixos } };
    }

    if (body.acao === "calcular") {
      const sim = body.sim || {};
      const ctx = await contextoPrecoMedio(body.custos);
      const vehicle = findVehicle(ctx.vehicles, sim.vehicleCodigo);
      if (!vehicle) return { status: 400, body: { ok: false, error: "Veículo não encontrado." } };
      const anttResult = calcularAnttDaSimulacao(sim, vehicle);
      const comum = {
        regime: sim.regime, vehicle, km: n(sim.km), pedagioPorEixo: n(sim.pedagioPorEixo), valorCobrado: n(sim.valorCobrado),
        carga: n(sim.carga), descarga: n(sim.descarga), extra: n(sim.extra), agenciamento: n(sim.agenciamento),
        params: ctx.params, regimeConfig: ctx.regimeConfig, adminConfig: ctx.adminConfig, icmsTable: ctx.icmsTable,
        origemUf: sim.origemUf, destinoUf: sim.destinoUf, faturamento12m: n(sim.faturamento12m), anttResult,
      };
      const frota = calcularSimulacao({
        ...comum,
        numeroMotoristas: Math.max(1, Math.round(n(sim.numeroMotoristas) || 1)),
        tipoMotorista: sim.tipoMotorista,
        diariaMotoristaTerceiro: n(sim.diariaMotoristaTerceiro),
        frotaIdaVolta: Boolean(sim.frotaIdaVolta),
        combustivelCodigo: sim.combustivelCodigo,
      });
      let terceiro = null; let terceiroErro = "";
      if ((sim.terceiroFormaPagamento || "ANTT") === "ANTT" && !anttResult.ok) {
        terceiroErro = anttResult.msg || "Sem coeficiente ANTT para esta combinação.";
      } else {
        terceiro = calcularOperacaoTerceiro({
          ...comum,
          terceiroTipo: sim.terceiroTipo || "TAC_PF",
          terceiroFormaPagamento: sim.terceiroFormaPagamento || "ANTT",
          terceiroValorNegociado: n(sim.terceiroValorNegociado),
          terceiroDesconsiderarCreditoIcms: Boolean(sim.terceiroDesconsiderarCreditoIcms),
        });
      }
      return { status: 200, body: { ok: true, frota, terceiro, terceiroErro, referenciaId: ctx.referenciaId || null, motor: "simulador-pro" } };
    }

    return { status: 400, body: { ok: false, error: "Ação inválida." } };
  } catch (err) {
    console.error("motor", body && body.acao, err && err.message);
    return { status: 500, body: { ok: false, error: err.message || "Falha no motor de cálculo." } };
  }
}
