const { exigirUsuarioLogado } = require('./_auth');

// Cálculo PRO do QRA FRETE: mesmo motor do Simulador PRO, embutido em api/_motor.
// GET  → informa se o PRO está ligado (variável QRA_PRO_ATIVO = "1" na Vercel).
// POST { acao: "calcular", sim, custos? } | { acao: "rota", locations, eixos } (exige login no app).
let motor = null;
async function carregarMotor() {
  if (!motor) motor = await import('./_motor/motor.mjs');
  return motor;
}

module.exports = async function handler(req, res) {
  const ativo = String(process.env.QRA_PRO_ATIVO || '') === '1';
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, ativo });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método não permitido.' }); return; }
  try {
    await exigirUsuarioLogado(req);
  } catch (e) {
    res.status(e.status || 401).json({ ok: false, error: e.message });
    return;
  }
  if (!ativo) { res.status(503).json({ ok: false, error: 'Cálculo PRO ainda não está ligado.' }); return; }
  const body = req.body || {};
  if (!['calcular', 'rota'].includes(body.acao)) { res.status(400).json({ ok: false, error: 'Ação inválida.' }); return; }
  try {
    const m = await carregarMotor();
    const r = await m.executar({ acao: body.acao, sim: body.sim, custos: body.custos, locations: body.locations, eixos: body.eixos });
    res.status(r.status).json(r.body);
  } catch (e) {
    res.status(500).json({ ok: false, error: 'Falha no motor de cálculo. Tente de novo.' });
  }
};
