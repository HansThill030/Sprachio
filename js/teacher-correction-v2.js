// Staging-only controller: all delivery writes belong to the server.
export function createServerTeacherCorrection({request,invoke,currentOwner,uuid=()=>crypto.randomUUID()}){
 const pending=new Map(),running=new Set();
 const key=(row,owner)=>owner+':'+row.turma_id+':'+row.id;
 const active=owner=>!!owner&&currentOwner()===owner;
 const scope=(a,b)=>a&&['id','turma_id','tarefa_id','aluno_id'].every(k=>a[k]===b[k]);
 function get(row,owner){return pending.get(key(row,owner));}
 return {
  hasPending:(row,owner)=>!!get(row,owner),
  isRunning:(row,owner)=>running.has(key(row,owner)),
  recoveryRequired:(row,owner)=>get(row,owner)?.recover===true,
  clear:()=>pending.clear(),
  async run(row,task,owner){
   if(!active(owner)||!row?.id||task?.id!==row.tarefa_id||task?.turma_id!==row.turma_id)return 'blocked';
   const id=key(row,owner);
   if(running.has(id))return 'busy';
   running.add(id);
   try{
    const previous=get(row,owner);
    const checking=!!previous||row.status==='em_correcao_ia';
    if(!checking&&row.status!=='enviada')return 'blocked';
    const request_id=previous?.request_id??uuid();
    const operation=previous?.recover?'school_recovery':checking?'school_status':'school_correction';
    pending.set(id,{request_id});
    const body={operation,delivery_id:row.id,request_id,...(operation==='school_correction'?{max_tokens:5000}:operation==='school_recovery'?{confirm:true}:{})};
    let result;
    try{result=await invoke(body,owner);}catch{return 'pending';}
    if(!active(owner))return 'blocked';
    if(result?.state==='manual_review'){pending.delete(id);return 'manual';}
    if(result?.state==='permission'||result?.error==='privacy_permission_required'){pending.delete(id);return 'permission';}
    if(result?.state==='completed'){
     try{
      const path='entregas_turma?'+['id','turma_id','tarefa_id','aluno_id'].map(k=>k+'=eq.'+encodeURIComponent(row[k])).join('&')+'&select=id,turma_id,tarefa_id,aluno_id,status,texto,feedback,corrigido_em&limit=2';
      const response=await request(path);if(!response.ok)return 'pending';
      const rows=await response.json();
      if(!active(owner))return 'blocked';
      if(rows.length===1&&scope(rows[0],row)&&((rows[0].status==='corrigida_ia'&&rows[0].feedback===null&&rows[0].corrigido_em===null)||(rows[0].status==='corrigida_professora'&&rows[0].feedback&&rows[0].corrigido_em))){pending.delete(id);return {state:'saved',row:rows[0]};}
     }catch{}
     return 'pending';
    }
    if(['ready','failed','recovered'].includes(result?.state)){
     pending.delete(id);return 'retryable';
    }
    if(result?.state==='recovery_required'&&typeof result.request_id==='string'){
     pending.set(id,{request_id:result.request_id,recover:true});return 'recovery';
    }
    if(result?.state==='in_progress'&&typeof result.request_id==='string')pending.set(id,{request_id:result.request_id});
    return 'pending';
   }finally{running.delete(id);}
  }
 };
}
