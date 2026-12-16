export const EQUALP_API_URL = process.env.EQUALP_API_URL || "https://api.qualp.com.br/rotas/v4";

export function buildHeaders(token, authType = "access-token") {
  const headers = { "Content-Type": "application/json" };
  const clean = String(token || "").trim();
  if (!clean) return headers;
  if (authType === "bearer") headers.Authorization = `Bearer ${clean}`;
  else if (authType === "x-api-key") headers["x-api-key"] = clean;
  else if (authType === "accesstoken") headers.AccessToken = clean;
  else headers["Access-Token"] = clean;
  return headers;
}

export function montarPayload(locations, eixos) {
  return {
    locations,
    config: {
      route: {
        type_route: "efficient",
        calculate_return: false,
        alternative_routes: "0",
        optimized_route: false,
        optimized_route_destination: "last",
        avoid_locations: false,
        avoid_locations_key: "",
      },
      vehicle: { type: "truck", axis: String(eixos), top_speed: "" },
      freight_table: { category: "all", freight_load: "all", axis: String(eixos) },
      tolls: { retroactive_date: "" },
      fuel_consumption: { fuel_price: "", km_fuel: "" },
      private_places: {
        max_distance_from_location_to_route: "1000",
        areas: true,
        categories: true,
        contacts: true,
        products: true,
        services: true,
      },
    },
    show: {
      freight_table: false,
      tolls: true,
      fuel_consumption: false,
      maneuvers: false,
      truck_scales: false,
      ufs: false,
      segments_information: false,
      private_places: false,
      static_image: false,
      link_to_qualp: false,
      link_to_qualp_report: false,
      polyline: false,
      simplified_polyline: false,
    },
    exception_key: "",
  };
}

function numeroSeguro(v) {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const clean = v.trim();
    const normalized = clean.includes(",")
      ? clean.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")
      : clean.replace(/[^\d.-]/g, "");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function somarTarifas(resp, eixo) {
  function valor(item) {
    if (!item) return 0;
    if (["number", "string"].includes(typeof item.tarifa)) return numeroSeguro(item.tarifa);
    if (item.tarifa && typeof item.tarifa === "object") return numeroSeguro(item.tarifa[eixo] ?? item.tarifa[String(eixo)]);
    if (item.tarifa_tag && typeof item.tarifa_tag === "object") return numeroSeguro(item.tarifa_tag[eixo] ?? item.tarifa_tag[String(eixo)]);
    return 0;
  }
  let total = 0;
  if (Array.isArray(resp?.pedagios)) resp.pedagios.forEach((p) => (total += valor(p)));
  if (total > 0) return total;
  if (Array.isArray(resp?.informacao_trechos)) {
    resp.informacao_trechos.forEach((t) => {
      if (Array.isArray(t?.pracas)) t.pracas.forEach((p) => (total += valor(p)));
    });
  }
  return total;
}

export function extrairResultado(resp, eixo) {
  const km = numeroSeguro(resp?.distancia?.valor) || numeroSeguro(resp?.distancia_km) || numeroSeguro(resp?.distancia) || 0;
  const totalPedagio =
    numeroSeguro(resp?.pedagio_total) ||
    numeroSeguro(resp?.pedagioTotal) ||
    numeroSeguro(resp?.total_pedagio) ||
    numeroSeguro(resp?.totalPedagio) ||
    numeroSeguro(resp?.valor_pedagio) ||
    numeroSeguro(resp?.valorPedagio) ||
    somarTarifas(resp, eixo);
  return {
    km: Number(km || 0),
    totalPedagio: Number(totalPedagio || 0),
    duracao: resp?.duracao?.valor || 0,
    pracas: Array.isArray(resp?.pedagios) ? resp.pedagios.length : 0,
    origem: resp?.endereco_inicio || "-",
    destino: resp?.endereco_fim || "-",
  };
}

export async function consultarEqualp({ token, authType = "access-token", locations, eixos }) {
  const upstream = await fetch(EQUALP_API_URL, {
    method: "POST",
    headers: buildHeaders(token, authType),
    body: JSON.stringify(montarPayload(locations, eixos)),
  });
  const text = await upstream.text();
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!upstream.ok || !data) {
    const detalhe = data?.message || data?.error || text.slice(0, 200) || "Resposta inválida";
    console.error('rota upstream', detalhe);
    throw new Error("Não foi possível consultar a rota agora.");
  }
  return extrairResultado(data, eixos);
}
