const { createClient } = require('@supabase/supabase-js');
const { exigirUsuarioLogado } = require('./_auth');

// QRA FRETE — rota (KM e pedágio) e Cálculo PRO (mesmo motor do Simulador PRO, embutido em api/_motor).
// GET  → informa se o botão PRO está ligado (variável QRA_PRO_ATIVO = "1" na Vercel).
// POST { acao: "rota", locations: ["Cidade-UF", ...], eixos }   → KM + pedágio (cache de 30 dias)
// POST { acao: "calcular", sim }                               → frota própria × terceiro (usa os custos da empresa, se o assinante enviou)
// POST { acao: "custos_base" }                                 → preço médio + base atual do usuário (tela Meus custos)
// POST { acao: "custos_ler", fileBase64 }                      → lê a ficha .xlsx preenchida (CHAVE + SEU NÚMERO)
// POST { acao: "custos_salvar", custos, arquivo } / "custos_limpar" → só assinante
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

async function assinante(db, userId) {
  if (!db) return false;
  try {
    const { data } = await db.from('acessos_qra').select('status,acesso_ate').eq('user_id', userId).maybeSingle();
    return !!(data && data.acesso_ate && new Date(data.acesso_ate) > new Date() && data.status !== 'cancelado');
  } catch (_) { return false; }
}
async function custosSalvos(db, userId) {
  if (!db) return null;
  try {
    const { data } = await db.from('qra_custos').select('custos,arquivo,atualizado_em').eq('user_id', userId).maybeSingle();
    return data || null;
  } catch (_) { return null; }
}
function limparCustos(c) {
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined);
  const out = { params: {}, vehicles: [], adminConfig: null };
  if (c && c.params && typeof c.params === 'object') for (const [k, v] of Object.entries(c.params).slice(0, 80)) { const n = num(v); if (n !== undefined && /^[A-Z_0-9]{2,40}$/.test(k)) out.params[k] = n; }
  if (c && Array.isArray(c.vehicles)) for (const v of c.vehicles.slice(0, 30)) {
    const o = { codigo: String(v && v.codigo || '').slice(0, 40) };
    for (const [k, val] of Object.entries(v || {})) { const n = num(val); if (k !== 'codigo' && n !== undefined && /^[A-Za-z0-9]{2,40}$/.test(k)) o[k] = n; }
    if (o.codigo) out.vehicles.push(o);
  }
  if (c && c.adminConfig && Array.isArray(c.adminConfig.despesas)) out.adminConfig = {
    faturamentoBase: num(c.adminConfig.faturamentoBase) || 0,
    despesas: c.adminConfig.despesas.slice(0, 60).map((d) => ({ descricao: String(d && d.descricao || '').slice(0, 60), valor: num(d && d.valor) || 0 })),
  };
  return out;
}
function normH(h) {
  return String(h || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
}
async function lerFicha(body) {
  const encoded = String(body.fileBase64 || '');
  if (!encoded) return { status: 400, body: { ok: false, error: 'Arquivo não recebido.' } };
  if (encoded.length > 3000000) return { status: 400, body: { ok: false, error: 'Arquivo muito grande. Use a planilha baixada pelo app.' } };
  const { readWorksheets } = await import('./_motor/xlsx-reader.mjs');
  let sheets;
  try { sheets = readWorksheets(Buffer.from(encoded, 'base64')); }
  catch (e) { return { status: 400, body: { ok: false, error: 'Não consegui ler o arquivo. Salve como .xlsx e tente de novo.' } }; }
  for (const sheet of sheets) {
    const matrix = sheet.rows || [];
    const hi = matrix.findIndex((row) => (row || []).map(normH).includes('CHAVE') && (row || []).map(normH).includes('SEU_NUMERO'));
    if (hi < 0) continue;
    const header = matrix[hi].map(normH);
    const iChave = header.indexOf('CHAVE'), iValor = header.indexOf('SEU_NUMERO');
    const linhas = matrix.slice(hi + 1).map((cols, k) => ({ linha: hi + k + 2, chave: String((cols && cols[iChave]) ?? '').trim(), valor: (cols && cols[iValor]) ?? '' })).filter((l) => l.chave);
    return { status: 200, body: { ok: true, linhas } };
  }
  return { status: 400, body: { ok: false, error: 'Não encontrei a ficha de custos neste arquivo. Baixe a planilha pelo app e preencha a coluna SEU NÚMERO.' } };
}

module.exports = async function handler(req, res) {
  const ativo = String(process.env.QRA_PRO_ATIVO || '') === '1';
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, ativo, pedagio: !!process.env.EQUALP_API_TOKEN });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Método não permitido.' }); return; }
  let usuario;
  try {
    usuario = await exigirUsuarioLogado(req);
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
      const db = banco();
      const salvo = (await assinante(db, usuario.id)) ? await custosSalvos(db, usuario.id) : null;
      const m = await carregarMotor();
      const r = await m.executar({ acao: 'calcular', sim: body.sim, custos: salvo ? salvo.custos : null });
      if (r.body && r.body.ok) r.body.base = salvo ? 'empresa' : 'medio';
      res.status(r.status).json(r.body);
      return;
    }
    if (body.acao === 'custos_base') {
      const db = banco();
      const ehAssinante = await assinante(db, usuario.id);
      const salvo = await custosSalvos(db, usuario.id);
      const m = await carregarMotor();
      const b = await m.baseCustos(salvo ? salvo.custos : null);
      res.status(200).json({ ok: true, assinante: ehAssinante, temCustos: !!salvo, emUso: !!(salvo && ehAssinante), arquivo: salvo ? salvo.arquivo : null, atualizadoEm: salvo ? salvo.atualizado_em : null, base: b.base, atual: b.atual });
      return;
    }
    if (body.acao === 'custos_ler') {
      const r = await lerFicha(body);
      res.status(r.status).json(r.body);
      return;
    }
    if (body.acao === 'custos_salvar' || body.acao === 'custos_limpar') {
      const db = banco();
      if (!db) { res.status(500).json({ ok: false, error: 'Servidor sem banco configurado.' }); return; }
      if (body.acao === 'custos_limpar') {
        await db.from('qra_custos').delete().eq('user_id', usuario.id);
        res.status(200).json({ ok: true });
        return;
      }
      if (!(await assinante(db, usuario.id))) { res.status(403).json({ ok: false, error: 'Usar os custos da sua empresa é um recurso para assinantes. Assine o RAGAGI PRO para liberar.' }); return; }
      const custos = limparCustos(body.custos);
      const { error } = await db.from('qra_custos').upsert({ user_id: usuario.id, custos, arquivo: String(body.arquivo || '').slice(0, 120) || null, atualizado_em: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
      res.status(200).json({ ok: true });
      return;
    }
    res.status(400).json({ ok: false, error: 'Ação inválida.' });
  } catch (e) {
    console.error('api/pro', body.acao, e && e.message);
    res.status(500).json({ ok: false, error: 'Falha ao consultar. Tente de novo.' });
  }
};
