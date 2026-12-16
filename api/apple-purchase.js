const {createClient}=require('@supabase/supabase-js');
const {exigirUsuarioLogado}=require('./_auth');

// RAGAGI PRO no iPhone (App Store): a compra é feita pela Apple através da RevenueCat.
// O app chama este endpoint depois de comprar/restaurar e na abertura; aqui o servidor
// confirma na RevenueCat (chave secreta REVENUECAT_SECRET_KEY) e atualiza acessos_qra.
// O ID do usuário na RevenueCat é o mesmo ID do usuário no Supabase (Purchases.logIn).
const ENTITLEMENT=process.env.REVENUECAT_ENTITLEMENT||'pro';

async function consultarRevenueCat(userId){
  const chave=process.env.REVENUECAT_SECRET_KEY;
  if(!chave)throw Object.assign(new Error('Assinatura da App Store ainda não configurada no servidor.'),{status:503});
  const r=await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,{headers:{Authorization:`Bearer ${chave}`,'Content-Type':'application/json'}});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error('Não foi possível consultar a assinatura na App Store.'),{status:502});
  const sub=d.subscriber||{};
  const ent=(sub.entitlements||{})[ENTITLEMENT]||null;
  const expira=ent&&ent.expires_date?ent.expires_date:null;
  const ativo=!!(ent&&(!expira||new Date(expira)>new Date()));
  const produto=ent?ent.product_identifier:null;
  const info=produto&&sub.subscriptions?sub.subscriptions[produto]:null;
  return {ativo,expira,produto,loja:info?info.store:null,original:info?info.original_purchase_date:null};
}

module.exports=async function handler(req,res){
  if(req.method!=='POST')return res.status(405).json({ok:false,error:'Método não permitido.'});
  let user;
  try{user=await exigirUsuarioLogado(req)}catch(e){return res.status(e.status||401).json({ok:false,error:e.message})}
  const supabase=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
  try{
    const info=await consultarRevenueCat(user.id);
    if(!info.ativo){
      const {data:cur}=await supabase.from('acessos_qra').select('acesso_ate,origem').eq('user_id',user.id).maybeSingle();
      return res.status(200).json({ok:true,ativo:false,acesso_ate:cur?cur.acesso_ate:null});
    }
    const {data:cur}=await supabase.from('acessos_qra').select('acesso_ate,origem').eq('user_id',user.id).maybeSingle();
    // Não encurta um acesso maior que já exista (cortesia, Google Play etc.).
    const atual=cur&&cur.acesso_ate?new Date(cur.acesso_ate):null;
    const novo=info.expira?new Date(info.expira):new Date(Date.now()+30*864e5);
    if(!atual||novo>atual){
      const {error}=await supabase.from('acessos_qra').upsert({user_id:user.id,status:'ativo',acesso_ate:novo.toISOString(),origem:'app_store',produto_id:info.produto,observacao:`Assinatura RAGAGI PRO (App Store via RevenueCat) — ${info.produto||''}`,atualizado_em:new Date().toISOString()},{onConflict:'user_id'});
      if(error)throw error;
      return res.status(200).json({ok:true,ativo:true,acesso_ate:novo.toISOString()});
    }
    return res.status(200).json({ok:true,ativo:true,acesso_ate:atual.toISOString()});
  }catch(e){
    console.error('apple-purchase',e&&e.message);
    return res.status(e.status||500).json({ok:false,error:e.message||'Falha ao validar a assinatura.'});
  }
};
