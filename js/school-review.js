// Staging-only review UI; never trust browser state as authorization.
const fields=[['niveau_einschaetzung','Nível estimado',80],['erfuellung','Cumprimento da tarefa',2000],['aufbau','Estrutura',2000],['sprache','Uso do idioma',2000],['tipp','Orientação ao aluno',2000]];
const states={'ai':'Rascunho da IA','draft':'Rascunho docente','approved':'Aprovado · ainda privado','rejected':'Rejeitado · ainda privado','published':'Publicado ao aluno'};
export function createSchoolReview({invoke,currentOwner,uuid=()=>crypto.randomUUID()}){
 return {async perform(row,owner,action,version,extra={}){
  if(!owner||currentOwner()!==owner||!row?.id)return {state:'unavailable'};
  const body={operation:'school_review',delivery_id:row.id,request_id:uuid(),action,...(action==='read'?(version===undefined?{}:{version}):{version,...extra})};
  try{const result=await invoke(body,owner);return currentOwner()===owner?result:{state:'unavailable'};}catch{return {state:'unknown'};}
 }};
}
export async function renderSchoolReview({root,row,owner,controller,visible,onPublished}){
 const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.className='ghost';b.addEventListener('click',fn);return b;};
 const status=el('p','Carregando revisão…');status.setAttribute('role','status');root.replaceChildren(status);
 const model=await controller.perform(row,owner,'read');
 if(!visible())return;
 if(!states[model?.state]||!Number.isInteger(model.version)||!model.feedback){status.textContent='Revisão indisponível. Reabra para verificar; nenhum feedback será liberado automaticamente.';return;}
 const title=el('h3',states[model.state]+' · versão '+model.version);
 const panel=el('div');panel.style.display='grid';panel.style.gap='10px';
 root.replaceChildren(title,status,panel);status.textContent=model.state==='published'?'Feedback liberado.':'Somente o professor pode ver esta revisão até a publicação.';
 const controls={};const frozen=model.state==='published';
 for(const [key,label,max] of fields){
  const l=el('label',label);const input=el('textarea');input.value=model.feedback[key]??'';input.maxLength=max;input.rows=key==='niveau_einschaetzung'?1:3;input.disabled=frozen;input.style.width='100%';l.append(input);panel.append(l);controls[key]=input;
 }
 const statusLabel=el('label','Resultado estimado');const select=el('select');
 for(const value of ['erreicht','knapp erreicht','noch nicht erreicht','übertroffen']){const o=el('option',value);o.value=value;select.append(o);}
 select.value=model.feedback.status;select.disabled=frozen;statusLabel.append(select);panel.append(statusLabel);
 const corrections=el('div');const correctionRows=[];
 function addCorrection(item={}){
  if(correctionRows.length>=6)return;
  const box=el('fieldset');box.append(el('legend','Correção'));
  const inputs={};for(const [key,label] of [['original','Trecho original'],['korrektur','Correção'],['erklaerung','Explicação']]){
   const l=el('label',label);const x=el('textarea');x.value=item[key]??'';x.maxLength=1000;x.rows=2;x.disabled=frozen;x.style.width='100%';l.append(x);box.append(l);inputs[key]=x;
  }
  const rec={box,inputs};correctionRows.push(rec);
  if(!frozen)box.append(button('Remover correção',()=>{correctionRows.splice(correctionRows.indexOf(rec),1);box.remove();}));
  corrections.append(box);
 }
 for(const item of model.feedback.korrekturen??[])addCorrection(item);
 panel.append(corrections);
 if(!frozen)panel.append(button('Adicionar correção',()=>addCorrection()));
 const value=()=>({...Object.fromEntries(fields.map(([key])=>[key,controls[key].value])),status:select.value,korrekturen:correctionRows.map(r=>Object.fromEntries(Object.entries(r.inputs).map(([k,x])=>[k,x.value])))});
 const original=JSON.stringify(value());
 const reason=el('textarea');reason.maxLength=1000;reason.rows=2;reason.placeholder='Motivo interno da rejeição';reason.setAttribute('aria-label','Motivo interno da rejeição');
 if(model.reason)panel.append(el('p','Motivo registrado: '+model.reason));
 const actions=el('div');actions.style.display='flex';actions.style.flexWrap='wrap';actions.style.gap='8px';panel.append(actions);
 let running=false;
 async function execute(action,extra){
  if(running||!visible())return;
  if(['approve','publish'].includes(action)&&JSON.stringify(value())!==original){status.textContent='Salve as alterações antes de aprovar ou publicar.';return;}
  if(action==='save'&&(!fields.every(([k])=>controls[k].value.trim())||!correctionRows.every(r=>Object.values(r.inputs).every(x=>x.value.trim())))){status.textContent='Preencha os campos de feedback e todas as correções.';return;}
  if(action==='reject'&&!reason.value.trim()){status.textContent='Informe o motivo da rejeição.';return;}
  if(action==='approve'&&!confirm('Aprovar esta versão? Ela continuará privada até a publicação.'))return;
  if(action==='publish'&&!confirm('Publicar esta versão ao aluno? O feedback passará a ficar disponível.'))return;
  if(action==='reject'&&!confirm('Rejeitar esta versão sem liberar feedback?'))return;
  running=true;for(const x of panel.querySelectorAll('button,textarea,select'))x.disabled=true;
  const result=await controller.perform(row,owner,action,model.version,extra);
  if(!visible())return;
  if(result?.state==='committed'){
   if(action==='publish')onPublished();
   await renderSchoolReview({root,row,owner,controller,visible,onPublished});return;
  }
  status.textContent=result?.state==='conflict'?'Outra revisão foi salva. Reabra para carregar a versão atual.':'Resultado não confirmado. Reabra e confira a versão salva antes de qualquer nova ação.';
  // Never resend an ambiguous mutation automatically.
  actions.replaceChildren(button('Recarregar revisão',()=>renderSchoolReview({root,row,owner,controller,visible,onPublished})));
 }
 if(!frozen){
  actions.append(button('Salvar rascunho',()=>execute('save',{feedback:value()})));
  if(['ai','draft'].includes(model.state))actions.append(button('Aprovar versão',()=>execute('approve',{confirm:true})));
  if(model.state==='approved')actions.append(button('Publicar ao aluno',()=>execute('publish',{confirm:true})));
  if(['ai','draft','approved'].includes(model.state)){panel.append(reason);actions.append(button('Rejeitar versão',()=>execute('reject',{reason:reason.value})))}
 }
 const history=el('details');history.append(el('summary','Histórico de versões'));
 for(const item of model.history??[]){
  const entry=el('details');entry.append(el('summary','v'+item.version+' · '+(states[item.state]??item.state)+' · '+(item.actor_id===owner?(item.state==='ai'?'IA solicitada por você':'Você'):item.actor_id)+' · '+new Date(item.created_at).toLocaleString('pt-BR')));
  const content=el('div');entry.append(content);history.append(entry);
  entry.addEventListener('toggle',async()=>{
   if(!entry.open||content.dataset.loaded==='1')return;
   content.textContent='Carregando versão…';
   const snapshot=await controller.perform(row,owner,'read',item.version);
   if(!visible()||!content.isConnected)return;
   if(snapshot?.version!==item.version||!snapshot.feedback){content.textContent='Versão indisponível.';return;}
   content.replaceChildren();content.dataset.loaded='1';
   for(const [key,label] of fields)content.append(el('p',label+': '+(snapshot.feedback[key]??'')));
   content.append(el('p','Resultado: '+snapshot.feedback.status));
   for(const k of snapshot.feedback.korrekturen??[])content.append(el('p',k.original+' → '+k.korrektur+' · '+k.erklaerung));
   if(snapshot.reason)content.append(el('p','Motivo: '+snapshot.reason));
  });
 }
 panel.append(history);
}
