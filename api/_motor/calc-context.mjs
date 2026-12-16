import { defaultParams, defaultRegimeConfig, defaultAdminConfig, defaultVehicles } from "./data/defaults.mjs";
import { defaultIcmsTable } from "./data/icmsTable.mjs";

function clone(v) { return JSON.parse(JSON.stringify(v)); }

export function demoContext() {
  return {
    vehicles: defaultVehicles.map((v) => ({ ...v })),
    params: { ...defaultParams },
    regimeConfig: clone(defaultRegimeConfig),
    adminConfig: clone(defaultAdminConfig),
    icmsTable: { ...defaultIcmsTable },
  };
}

export async function loadOrganizationContext(client, access) {
  if (access.license_plan === "trial") return demoContext();
  const { data, error } = await client
    .from("organization_configs")
    .select("vehicles,icms_table,params,regime_config,admin_config")
    .eq("organization_id", access.organization_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("A base da empresa ainda não foi configurada.");
  return {
    vehicles: data.vehicles || [],
    icmsTable: data.icms_table || {},
    params: data.params || {},
    regimeConfig: data.regime_config || {},
    adminConfig: data.admin_config || { faturamentoBase: 0, despesas: [] },
  };
}

export function findVehicle(vehicles, code) {
  const q = String(code || "").trim().toUpperCase();
  return vehicles.find((v) => String(v.codigo || "").toUpperCase() === q) || vehicles[0] || null;
}
