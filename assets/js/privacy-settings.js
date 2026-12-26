export function createPrivacySettings({invoke,currentOwner,uuid=()=>crypto.randomUUID()}){
 return {async perform(owner,action,values={}){
  if(!owner||currentOwner()!==owner)return {state:'unavailable'};
  const body={operation:'privacy',request_id:uuid(),action,...(action==='set'?{policy_version:'staging-v1',practice_enabled:values.practice_enabled,school_enabled:values.school_enabled}:['export','delete'].includes(action)?{confirm:true}:{})};
  try{const result=await invoke(body,owner);return currentOwner()===owner?result:{state:'unavailable'};}catch{return {state:'unknown'};}
 }};
}
export async function renderPrivacySettings({root,controller,owner,visible}){
 const el=(tag,txt)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;return x;};
 const status=el('p','Carregando preferências…');status.setAttribute('role','status');root.replaceChildren(status);
 const result=await controller.perform(owner,'read');
 if(!visible())return;
 if(result?.state!=='ready'){status.textContent='Preferências indisponíveis. Nenhuma permissão de IA é presumida.';return;}
 const title=el('h3','Privacidade e IA');
 const desc=el('p','Ambiente de testes: use apenas dados fictícios. Com a permissão ligada, seu texto ou foto é enviado ao Workers AI, da Cloudflare, para gerar a resposta. E-mails, links e telefones são retirados do texto antes; fotos vão inteiras, então não fotografe nomes. A Cloudflare declara não guardar nem treinar modelos com esse conteúdo. A IA pode errar. Isto não substitui autorizações legais ou escolares, e você pode desligar quando quiser.');
 const make=(label,checked)=>{const l=el('label');l.style.display='block';const c=el('input');c.type='checkbox';c.checked=checked;l.append(c,document.createTextNode(' '+label));return {l,c};};
 const practice=make('Permitir IA na prática individual',result.practice_enabled===true);
 const school=make('Permitir IA nas atividades escolares',result.school_enabled===true);
 const actions=el('div');actions.style.display='flex';actions.style.flexWrap='wrap';actions.style.gap='8px';
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.className='ghost';b.addEventListener('click',fn);actions.append(b);};
 let busy=false;
 async function execute(action,values){
  if(busy||!visible())return;
  busy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;practice.c.disabled=true;school.c.disabled=true;
  const r=await controller.perform(owner,action,values);
  if(!visible())return;
  if(r?.state==='ready'||r?.state==='requested'){
   await renderPrivacySettings({root,controller,owner,visible});
   return;
  }
  status.textContent='Não foi possível confirmar a operação. Recarregue esta página antes de tentar novamente.';
 }
 button('Salvar preferências',()=>execute('set',{practice_enabled:practice.c.checked,school_enabled:school.c.checked}));
 button('Baixar meus dados',async()=>{const r=await fetch('/api/v1/export',{cache:'no-store'});if(!r.ok){status.textContent='Não foi possível baixar os dados. Tente novamente.';return;}const a=el('a');a.href=URL.createObjectURL(await r.blob());a.download='meus-dados-sprachio.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);});
 button('Solicitar exclusão',()=>{if(confirm('Registrar pedido de exclusão? Isso não apaga dados imediatamente; o responsável deve avaliar o pedido.'))execute('delete');});
 status.textContent='Preferências atuais carregadas. Alterações só valem após salvar.';
 root.replaceChildren(title,desc,practice.l,school.l,actions,status);
 const details=el('details');details.append(el('summary','Meus pedidos de dados'));
 for(const item of result.requests??[])details.append(el('p',(item.kind==='export'?'Acesso/cópia':'Exclusão')+' · '+({pending:'Pendente',completed:'Concluído',denied:'Não atendido'}[item.state]??'Indisponível')+' · '+new Date(item.created_at).toLocaleDateString('pt-BR')));
 if(!result.requests?.length)details.append(el('p','Nenhum pedido registrado.'));
 root.append(details);
}
