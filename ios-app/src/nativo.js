// RAGAGI PRO · ponte com o iPhone (Capacitor + RevenueCat).
// Gerado em www/nativo.js pelo scripts/montar-www.mjs (esbuild). Só age dentro do app iOS.
import { Capacitor } from "@capacitor/core";
import { Purchases } from "@revenuecat/purchases-capacitor";
import { StatusBar, Style } from "@capacitor/status-bar";

const RC_IOS_KEY = "__RC_IOS_KEY__";
const ehIOS = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
let pronto = null;

async function usuarioId() {
  try { const { data } = await window.sb.auth.getUser(); return data && data.user ? data.user.id : null; } catch (_) { return null; }
}
async function iniciar() {
  if (pronto) return pronto;
  pronto = (async () => {
    await Purchases.configure({ apiKey: RC_IOS_KEY });
    const uid = await usuarioId();
    if (uid) await Purchases.logIn({ appUserID: uid });
    return true;
  })();
  return pronto;
}
async function pacote(plano) {
  await iniciar();
  const off = await Purchases.getOfferings();
  const lista = (off && off.current && off.current.availablePackages) || [];
  const tipo = plano === "mensal" ? "MONTHLY" : "ANNUAL";
  return lista.find((p) => p.packageType === tipo) || lista.find((p) => (p.identifier || "").includes(plano === "mensal" ? "month" : "annual")) || null;
}
async function sincronizar() {
  const h = await window.authHeaders();
  const r = await fetch("/api/apple-purchase", { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: "{}" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.ok === false) throw new Error(d.error || "Não foi possível validar a assinatura.");
  try { await window.atualizarContadorCreditos(); } catch (_) {}
  return d;
}
async function carregarPrecos() {
  try {
    for (const plano of ["mensal", "anual"]) {
      const p = await pacote(plano);
      if (p && p.product && p.product.priceString) window.qraPrecos[plano] = p.product.priceString;
    }
    try { window.atualizarContadorCreditos(); } catch (_) {}
  } catch (e) { console.warn("Preços da App Store indisponíveis:", e); }
}

if (ehIOS) {
  document.documentElement.classList.add("qraIOS");
  document.addEventListener("DOMContentLoaded", () => document.body.classList.add("qraIOS"));
  try { StatusBar.setStyle({ style: Style.Light }); } catch (_) {}
  window.qraComprarNaApple = async function (plano = "anual") {
    const uid = await usuarioId();
    if (!uid) throw new Error("Entre na sua conta antes de assinar.");
    await iniciar();
    await Purchases.logIn({ appUserID: uid });
    const p = await pacote(plano);
    if (!p) throw new Error("Este plano ainda não está disponível na App Store.");
    try { await Purchases.purchasePackage({ aPackage: p }); }
    catch (e) { if (e && (e.userCancelled || e.code === "1" || /cancel/i.test(e.message || ""))) return; throw e; }
    const d = await sincronizar();
    alert(`Pronto! Sua assinatura RAGAGI PRO está ativa até ${new Date(d.acesso_ate).toLocaleDateString("pt-BR")} e renova sozinha pela App Store.`);
  };
  window.qraRestaurarApple = async function () {
    try {
      const uid = await usuarioId();
      if (!uid) { alert("Entre na sua conta antes de restaurar."); return; }
      await iniciar(); await Purchases.logIn({ appUserID: uid });
      await Purchases.restorePurchases();
      const d = await sincronizar();
      alert(d.ativo ? `Assinatura restaurada. Acesso ativo até ${new Date(d.acesso_ate).toLocaleDateString("pt-BR")}.` : "Não encontramos assinatura ativa nesta conta da Apple.");
    } catch (e) { alert(e.message || "Não foi possível restaurar agora."); }
  };
  // Na abertura: preços da loja e renovação/cancelamento da assinatura.
  window.addEventListener("load", () => setTimeout(async () => {
    carregarPrecos();
    try { if (await usuarioId()) await sincronizar(); } catch (_) {}
  }, 1500));
}
