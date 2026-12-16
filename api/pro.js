const { exigirUsuarioLogado } = require('./_auth');

// Ponte do app QRA FRETE para o motor do Simulador PRO (pro.ragagiglobal.com/api/qra).
// O usuário precisa estar logado no QRA; a chave secreta RAGAGI_QRA_KEY nunca vai para o navegador.
// POST { acao: "calcular", sim, custos? } | { acao: "rota", locations, eixos }
module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    // Só informa se o Cálculo PRO está ligado no servidor (sem revelar nada sensível).
    res.status(200).json({ ok: true, ativo: !!(process.env.RAGAGI_PRO_URL && process.env.RAGAGI_QRA_KEY) });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método não permitido.' }); return; }
  try {
    await exigirUsuarioLogado(req);
  } catch (e) {
    res.status(e.status || 401).json({ ok: false, error: e.message });
    return;
  }
  const base = String(process.env.RAGAGI_PRO_URL || '').replace(/\/$/, '');
  const chave = process.env.RAGAGI_QRA_KEY;
  if (!base || !chave) { res.status(503).json({ ok: false, error: 'Cálculo PRO ainda não configurado no servidor.' }); return; }
  const body = req.body || {};
  if (!['calcular', 'rota'].includes(body.acao)) { res.status(400).json({ ok: false, error: 'Ação inválida.' }); return; }
  try {
    const r = await fetch(`${base}/api/qra`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-qra-key': chave },
      body: JSON.stringify({ acao: body.acao, sim: body.sim, custos: body.custos, locations: body.locations, eixos: body.eixos }),
    });
    const d = await r.json().catch(() => ({ ok: false, error: 'Resposta inválida do motor.' }));
    res.status(r.status).json(d);
  } catch (e) {
    res.status(502).json({ ok: false, error: 'Não consegui falar com o motor do Simulador PRO. Tente de novo.' });
  }
};
