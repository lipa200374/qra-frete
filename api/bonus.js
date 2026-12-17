const crypto=require('crypto');
const {createClient}=require('@supabase/supabase-js');

// Licenças bônus do app RAGAGI PRO (até 3 celulares por empresa com plano anual do Simulador PRO).
// Só o servidor do Simulador PRO chama esta rota, com a chave secreta RAGAGI_BONUS_KEY no cabeçalho x-ragagi-bonus.
// Ações:
//   listar   { empresa_id }                                     → celulares cadastrados e se já têm conta no app
//   salvar   { empresa_id, empresa_nome, telefones[], valido_ate } → grava a lista (até 3) e libera/retira o acesso
//   validade { empresa_id, valido_ate }                          → renovação/vencimento do plano: muda a data de todos
const MAX=3;

function service(){
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Object.assign(new Error('Servidor sem configuração do banco.'),{status:503});
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function chaveOk(req){
  const esperada=String(process.env.RAGAGI_BONUS_KEY||''),recebida=String(req.headers['x-ragagi-bonus']||'');
  if(!esperada||esperada.length<24||recebida.length!==esperada.length)return false;
  return crypto.timingSafeEqual(Buffer.from(esperada),Buffer.from(recebida));
}
function tel(v){
  let d=String(v||'').replace(/\D/g,'');
  if(d.length===13&&d.startsWith('55'))d=d.slice(2);
  if(d.length===12&&d.startsWith('55'))d=d.slice(2);
  return /^\d{10,11}$/.test(d)?d:null;
}
function dataOk(v){const d=new Date(v);return isNaN(d)?null:d.toISOString();}

async function listar(sb,empresa){
  const {data,error}=await sb.from('qra_bonus_licencas').select('telefone,valido_ate,criado_em').eq('empresa_id',empresa).order('criado_em');
  if(error)throw error;
  const tels=(data||[]).map(r=>r.telefone);
  let comConta=new Set();
  if(tels.length){
    const {data:p}=await sb.rpc('qra_bonus_tem_conta',{p_telefones:tels});
    for(const r of p||[])comConta.add(r.telefone);
  }
  return (data||[]).map(r=>({telefone:r.telefone,valido_ate:r.valido_ate,tem_conta:comConta.has(r.telefone)}));
}

module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({ok:false,error:'Método não permitido.'});
  if(!chaveOk(req))return res.status(401).json({ok:false,error:'Não autorizado.'});
  try{
    const b=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});
    const empresa=String(b.empresa_id||'').trim();
    if(!empresa)return res.status(400).json({ok:false,error:'Empresa não informada.'});
    const sb=service();

    if(b.acao==='listar')return res.status(200).json({ok:true,max:MAX,telefones:await listar(sb,empresa)});
    if(b.acao==='todas'){
      const {data,error}=await sb.from('qra_bonus_licencas').select('telefone,empresa_id,empresa_nome,valido_ate').order('empresa_nome').limit(2000);
      if(error)throw error;
      const tels=(data||[]).map(r=>r.telefone);
      const com=new Set();
      if(tels.length){const {data:p}=await sb.rpc('qra_bonus_tem_conta',{p_telefones:tels});for(const r of p||[])com.add(r.telefone);}
      return res.status(200).json({ok:true,telefones:(data||[]).map(r=>({...r,tem_conta:com.has(r.telefone)}))});
    }

    if(b.acao==='validade'){
      const ate=dataOk(b.valido_ate);
      if(!ate)return res.status(400).json({ok:false,error:'Data inválida.'});
      const {data,error}=await sb.from('qra_bonus_licencas').update({valido_ate:ate,atualizado_em:new Date().toISOString()}).eq('empresa_id',empresa).select('telefone');
      if(error)throw error;
      const tels=(data||[]).map(r=>r.telefone);
      if(tels.length)await sb.rpc('qra_aplicar_bonus_telefones',{p_telefones:tels});
      return res.status(200).json({ok:true,atualizados:tels.length});
    }

    if(b.acao==='salvar'){
      const ate=dataOk(b.valido_ate);
      if(!ate)return res.status(400).json({ok:false,error:'Data inválida.'});
      const brutos=Array.isArray(b.telefones)?b.telefones:[];
      const novos=[...new Set(brutos.map(tel).filter(Boolean))];
      if(brutos.filter(x=>String(x||'').trim()).length!==novos.length)return res.status(400).json({ok:false,error:'Confira os celulares: use DDD + número (ex.: 11 99999-9999), sem repetir.'});
      if(novos.length>MAX)return res.status(400).json({ok:false,error:`No máximo ${MAX} celulares.`});

      if(novos.length){
        const {data:outros,error:e0}=await sb.from('qra_bonus_licencas').select('telefone').in('telefone',novos).neq('empresa_id',empresa);
        if(e0)throw e0;
        if(outros&&outros.length)return res.status(409).json({ok:false,error:`O celular ${outros.map(o=>o.telefone).join(', ')} já está liberado por outra empresa.`});
      }
      const {data:antes,error:e1}=await sb.from('qra_bonus_licencas').select('telefone').eq('empresa_id',empresa);
      if(e1)throw e1;
      const antigos=(antes||[]).map(r=>r.telefone);
      const sair=antigos.filter(t=>!novos.includes(t));
      if(sair.length){const {error}=await sb.from('qra_bonus_licencas').delete().eq('empresa_id',empresa).in('telefone',sair);if(error)throw error;}
      if(novos.length){
        const agora=new Date().toISOString();
        const linhas=novos.map(t=>({telefone:t,empresa_id:empresa,empresa_nome:String(b.empresa_nome||'').slice(0,120)||null,valido_ate:ate,atualizado_em:agora}));
        const {error}=await sb.from('qra_bonus_licencas').upsert(linhas,{onConflict:'telefone'});
        if(error)throw error;
      }
      const afetados=[...new Set([...sair,...novos])];
      if(afetados.length){const {error}=await sb.rpc('qra_aplicar_bonus_telefones',{p_telefones:afetados});if(error)throw error;}
      return res.status(200).json({ok:true,max:MAX,telefones:await listar(sb,empresa)});
    }
    return res.status(400).json({ok:false,error:'Ação inválida.'});
  }catch(e){
    return res.status(e.status||500).json({ok:false,error:e.status?e.message:'Erro ao atualizar as licenças do app.'});
  }
};
