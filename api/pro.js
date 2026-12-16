const { createClient } = require('@supabase/supabase-js');
const { exigirUsuarioLogado } = require('./_auth');

// QRA FRETE — rota (KM e pedágio) e Cálculo PRO (mesmo motor do Simulador PRO, embutido em api/_motor).
// GET  → informa se o botão PRO está ligado (variável QRA_PRO_ATIVO = "1" na Vercel).
// POST { acao: "rota", locations: ["Cidade-UF", ...], eixos }   → KM + pedágio (cache de 30 dias)
// POST { acao: "calcular", sim, custos? }                      → frota própria × terceiro
// Todas as ações POST exigem login no app.
let motor = null;
async function carregarMotor() {
  if (!motor) motor = await import('./_motor/motor.mjs');
  return motor;
}

const DIAS_CACHE = 30;
function banco() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}
function chaveRota(locais, eixos) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  return locais.map(norm).join('>') + '#' + eixos;
}

async function rota(body) {
  const locais = Array.isArray(body.locations) ? body.locations.map((l) => String(l || '').slice(0, 120)).filter(Boolean) : [];
  if (locais.length < 2 || locais.length > 11) return { status: 400, body: { ok: false, error: 'Informe origem e de 1 a 10 destinos.' } };
  const eixos = Math.max(2, Math.min(9, Math.round(Number(body.eixos)) || 2));
  const chave = chaveRota(locais, eixos);
  const db = banco();

  if (db) {
    try {
      const limite = new Date(Date.now() - DIAS_CACHE * 864e5).toISOString();
      const { data } = await db.from('rotas_cache').select('*').eq('chave', chave).gte('consultado_em', limite).maybeSingle();
      if (data) {
        db.from('rotas_cache').update({ ultimo_uso: new Date().toISOString(), consultas: (data.consultas || 0) + 1 }).eq('chave', chave).then(() => {}, () => {});
        return { status: 200, body: { ok: true, fonte: 'cache', km: Number(data.km), totalPedagio: Number(data.total_pedagio), pedagioPorEixo: Number(data.pedagio_por_eixo), pracas: data.pracas, duracao: data.duracao, eixos } };
      }
    } catch (_) { /* sem cache: segue para a e-QualP */ }
  }

  const m = await carregarMotor();
  const r = await m.executar({ acao: 'rota', locations: locais, eixos });
  if (r.status === 200 && r.body && r.body.ok && db) {
    try {
      await db.from('rotas_cache').upsert({
        chave, locais, eixos, km: r.body.km, total_pedagio: r.body.totalPedagio || 0, pedagio_por_eixo: r.body.pedagioPorEixo || 0,
        pracas: Array.isArray(r.body.pracas) ? r.body.pracas.length : (Number(r.body.pracas) || null),
        duracao: r.body.duracao ? String(r.body.duracao) : null, consultas: 1,
        consultado_em: new Date().toISOString(), ultimo_uso: new Date().toISOString(),
      }, { onConflict: 'chave' });
    } catch (_) { /* cache é opcional */ }
  }
  if (r.body && r.body.ok) r.body.fonte = 'rota';
  return r;
}

module.exports = async function handler(req, res) {
  const ativo = String(process.env.QRA_PRO_ATIVO || '') === '1';
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, ativo, pedagio: !!process.env.EQUALP_API_TOKEN });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método não permitido.' }); return; }
  try {
    await exigirUsuarioLogado(req);
  } catch (e) {
    res.status(e.status || 401).json({ ok: false, error: e.message });
    return;
  }
  const body = req.body || {};
  try {
    if (body.acao === 'rota') {
      const r = await rota(body);
      res.status(r.status).json(r.body);
      return;
    }
    if (body.acao === 'calcular') {
      if (!ativo) { res.status(503).json({ ok: false, error: 'Cálculo PRO ainda não está ligado.' }); return; }
      const m = await carregarMotor();
      const r = await m.executar({ acao: 'calcular', sim: body.sim, custos: body.custos });
      res.status(r.status).json(r.body);
      return;
    }
    res.status(400).json({ ok: false, error: 'Ação inválida.' });
  } catch (e) {
    console.error('api/pro', body.acao, e && e.message);
    res.status(500).json({ ok: false, error: 'Falha ao consultar. Tente de novo.' });
  }
};
