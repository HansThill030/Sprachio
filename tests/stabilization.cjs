'use strict';
// Node-only contract tests for selected real source handlers; no actual network or browser.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const root=process.argv[2]||path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),prof=fs.readFileSync(path.join(root,'professor.html'),'utf8');
function section(s,start,end){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);assert(i>=0&&j>i,[start,end].join(' / '));return s.slice(i,j)}
const draft=section(app,"const DRAFT_KEY =","function mostrarAvisoRascunho(){");
const send=section(app,"let envioEmAndamento =","/* ---------- Page: korrektur ---------- */");
const teacher=section(prof,"const pendingCreates =","async function abrirTurma(turmaId){");
const publish=section(prof,"  $('btnPostarAtividade').addEventListener('click', async () => {","  const aufgabenEl");
const text='Ein synthetischer Text.',user='student-a',teacherId='teacher-a',classId='turma-a',taskId='task-a';
function make(mode='ok',shared){
  const values=new Map(),storage=shared?.local||new Map(),session=shared?.session||new Map(),rows=shared?.rows||new Map(),calls=[],alerts=[];
  const storageApi=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
  const $=id=>{if(!values.has(id))values.set(id,{value:['textInput','inputNomeTurma','aufgabeTurmaInput'].includes(id)?text:'',textContent:'',style:{},handlers:{},addEventListener(n,f){this.handlers[n]=f},setAttribute(){},insertAdjacentElement(_,el){values.set(el.id,el)},querySelectorAll:()=>[]});return values.get(id)};
  const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body,text:async()=>String(status)});
  const r={mode,postCount:0,getCount:0,cleanup:0,AI:0,rows,storage,session,calls,alerts,$};
  let remote={user_id:user,niveau:'B1',tipo_key:'brief',aufgaba_obj:{classroom:true,turma_id:classId,aufgabe_id:taskId},texto:text,atualizado_em:'2026-01-01T00:00:00Z'};
  const ctx=vm.createContext({
    $,crypto,TextEncoder,AbortController,setTimeout,localStorage:storageApi(storage),sessionStorage:storageApi(session),
    _session:{user:{id:user,email:'example@example.invalid'}},session:{user:{id:teacherId}},
    state:{niveau:'B1',tipoKey:'brief',aufgabaObj:{classroom:true,turma_id:classId,aufgabe_id:taskId,thema:'Probe'},classroomSubmission:true,maxPage:2},
    turmaId:classId,turmaAtual:{id:classId},niveauSelecionado:'B1',row:{querySelectorAll:()=>[]},
    document:{createElement:()=>({setAttribute(){},textContent:''})},console:{warn(){},error(){}},alert:m=>alerts.push(m),
    clearTimeout,updateWordCount(){},mostrarAvisoRascunho(){},pararCronometro(){},pararSalvamentoNuvemPeriodico(){},iniciarSalvamentoNuvemPeriodico(){},
    goToPage:p=>calls.push('navigate:'+p),runKorrektur:async()=>{r.AI++},verificarRascunhoNuvem:async()=>remote,
    gerarCodigo:()=> 'ABC123',carregarTurmas:async()=>calls.push('reloadClasses'),renderHome:()=>calls.push('renderHome'),abrirTurma:async()=>calls.push('openClass'),
    sbFetch:async(endpoint,options={})=>{
      const method=options.method||'GET',table=endpoint.split('?')[0];calls.push(method+':'+table);
      if(method==='DELETE'){r.cleanup++;remote=null;return response(204,null)}
      if(method==='GET'){
        r.getCount++;
        if(r.mode==='offline'||(r.mode==='timeoutUnverified'&&r.postCount>0))throw Error('offline synthetic');
        if(r.mode==='get403')return response(403,[]);
        if(table==='rascunhos')return response(200,remote?[remote]:[]);
        const all=[...rows.values()].filter(x=>x.table===table).map(x=>x.row);
        let id=new URLSearchParams(endpoint.split('?')[1]).get('id');
        if(id) return response(200,all.filter(x=>x.id===id.slice(3)));
        return response(200,all.filter(x=>x.aluno_id===user&&x.tarefa_id===taskId));
      }
      r.postCount++;
      const body=JSON.parse(options.body),key=table==='entregas_turma'?table+':'+body.tarefa_id+':'+body.aluno_id:table+':'+body.id;
      if(r.mode==='403'||r.mode==='500') return response(+r.mode,null);
      if(r.mode==='timeoutBefore') throw Error('timeout before');
      if(rows.has(key))return response(409,null);
      const row={...body,id:body.id||'receipt-a'};
      rows.set(key,{table,row});
      if(r.mode.startsWith('timeout'))throw Error('timeout after');
      return response(201,[row]);
    }
  },{codeGeneration:{strings:false,wasm:false}});
  r.ctx=ctx;r.eval=code=>vm.runInContext(code,ctx,{timeout:1000});r.student=()=>{r.eval(draft);r.eval(send);return $ ('btnSenden').handlers.click};r.teacher=()=>{r.eval(teacher);r.eval(publish);return $('btnPostarAtividade').handlers.click};
  r.retained=()=>storage.has('sprachio_draft:'+user);
  r.confirmed=()=>$('entregaEnviada').style.display==='block';
  r.setRemote=x=>remote=x;return r;
}
const results=[];
async function check(name,run){try{await run();results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
(async()=>{
 for(const mode of ['403','500','offline','timeoutBefore','timeoutUnverified','get403']){
   await check('A01 keep draft on '+mode,async()=>{const r=make(mode);await r.student()();assert(r.retained());assert(!r.confirmed());assert.equal(r.cleanup,0);assert.equal(r.$('textInput').value,text);assert.equal(r.AI,0)});
 }
 for(const mode of ['ok','timeoutAfter']){
   await check('A01 confirmed '+mode,async()=>{const r=make(mode);await r.student()();assert(r.confirmed());assert(!r.retained());assert.equal(r.cleanup,1);assert.equal(r.postCount,1);assert.equal(r.AI,0)});
 }
 await check('A01 duplicate click',async()=>{const r=make(),click=r.student();await Promise.all([click(),click()]);assert.equal(r.postCount,1)});
 await check('A01 ambiguous retry uses existing receipt',async()=>{const r=make('timeoutUnverified'),click=r.student();await click();assert(r.retained());r.mode='ok';await click();assert(r.confirmed());assert.equal(r.postCount,1)});
 await check('A01 existing different submission is not overwritten',async()=>{const r=make(),click=r.student();r.rows.set('entregas_turma:task-a:student-a',{table:'entregas_turma',row:{id:'old',tarefa_id:taskId,turma_id:classId,aluno_id:user,texto:'other',status:'corrigida_ia'}});await click();assert(!r.confirmed());assert(r.retained());assert.equal(r.postCount,0)});
 await check('A01 other device draft not deleted',async()=>{const r=make(),click=r.student();r.setRemote({user_id:user,texto:'different',atualizado_em:'x',aufgaba_obj:{classroom:true,turma_id:classId,aufgabe_id:'another'}});await click();assert(r.confirmed());assert.equal(r.cleanup,0)});
 await check('A01 account isolation',()=>{const r=make();r.eval(draft);r.eval('salvarRascunho()');r.ctx._session={user:{id:'student-b'}};r.$('textInput').value='';r.eval('restaurarRascunho()');assert.equal(r.$('textInput').value,'');r.ctx._session={user:{id:user}};r.eval('restaurarRascunho()');assert.equal(r.$('textInput').value,text)});
 await check('A01 different task isolation',()=>{const r=make();r.eval(draft);r.eval('salvarRascunho()');r.ctx.state.aufgabaObj.aufgabe_id='different';r.$('textInput').value='';r.eval('restaurarRascunho()');assert.equal(r.$('textInput').value,'')});
 await check('A01 legacy draft not restored',()=>{const r=make();r.storage.set('sprachio_draft',JSON.stringify({id:'B1|brief|Probe',text}));r.eval(draft);r.$('textInput').value='';r.eval('restaurarRascunho()');assert.equal(r.$('textInput').value,'')});
 for(const mode of ['403','500','offline','timeoutBefore','timeoutUnverified','get403']){
   await check('A02 keep publication on '+mode,async()=>{const r=make(mode);await r.teacher()();assert.equal(r.$('aufgabeTurmaInput').value,text);assert(!r.calls.includes('openClass'));assert.equal(r.alerts.length,1)});
 }
 for(const mode of ['ok','timeoutAfter']){
   await check('A02 confirmed publication '+mode,async()=>{const r=make(mode);await r.teacher()();assert.equal(r.$('aufgabeTurmaInput').value,'');assert(r.calls.includes('openClass'));assert.equal(r.postCount,1);assert.equal(r.alerts.length,0)});
 }
 await check('A02 duplicate click',async()=>{const r=make(),click=r.teacher();await Promise.all([click(),click()]);assert.equal(r.postCount,1)});
 await check('A02 ambiguous publication across reload',async()=>{const r=make('timeoutUnverified');await r.teacher()();assert.equal(r.$('aufgabeTurmaInput').value,text);const next=make('ok',{session:r.session,rows:r.rows});await next.teacher()();assert.equal(next.$('aufgabeTurmaInput').value,'');assert.equal(next.postCount,0);assert.equal(next.rows.size,1)});
 for(const mode of ['500','offline','timeoutUnverified','ok','timeoutAfter']){
   await check('A02 create class '+mode,async()=>{const r=make(mode);r.eval(teacher);await r.eval('criarTurma()');const good=['ok','timeoutAfter'].includes(mode);assert.equal(r.calls.includes('renderHome'),good);assert.equal(r.$('inputNomeTurma').value,good?'':text)});
 }
 console.log(JSON.stringify({scope:'Extracted handlers in Node VM, synthetic REST responses, no browser/real database',total:results.length,passed:results.filter(x=>x.pass).length,results},null,2));
 if(results.some(x=>!x.pass))process.exitCode=1;
})();
