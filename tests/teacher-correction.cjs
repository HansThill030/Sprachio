'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../js/teacher-correction.js'),'utf8');
const task={id:'task-a',turma_id:'class-a',nivel:'B1',niveau:'B1',aufgabenstellung:'Schreibe einen Text.'};
const row={id:'delivery-a',turma_id:'class-a',tarefa_id:'task-a',aluno_id:'student-a',status:'enviada',texto:'Ein Beispiel.',feedback:null,corrigido_em:null};
const feedback={niveau_einschaetzung:'B1',status:'erreicht',erfuellung:'Gut',aufbau:'Klar',sprache:'Gut',tipp:'Üben',korrekturen:[{original:'a',korrektur:'b',erklaerung:'c'}]};
const res=(ok,data)=>({ok,json:async()=>data});
(async()=>{
 const {createTeacherCorrection,parseTeacherFeedback}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 let count=0;
 const test=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
 const make=(mode='ok')=>{
  let db={...row},owner='teacher-a',calls=[],ai=0,failSave=mode==='save-fail',badRead=mode==='save-read-fail',resolveAI;
  const controller=createTeacherCorrection({
   currentOwner:()=>owner,authorize:async()=>mode!=='denied',now:()=> '2026-01-01T00:00:00.000Z',
   generate:async(prompt)=>{
    ai++;assert(!prompt.includes('student-a'));assert(!prompt.includes('teacher-a'));assert(prompt.includes('Ein Beispiel.'));
    if(mode==='ai-fail'||mode==='undo-fail')throw Error('AI unavailable');
    if(mode==='invalid')return '{"status":"approved"}';
    if(mode==='logout'){owner=null;return JSON.stringify(feedback);}
    if(mode==='busy')await new Promise(r=>resolveAI=r);
    if(mode==='review-concurrent')db.status='corrigida_professora';
    return JSON.stringify(feedback);
   },
   request:async(url,opt)=>{
    assert.match(url,/id=eq.delivery-a/);assert.match(url,/turma_id=eq.class-a/);assert.match(url,/tarefa_id=eq.task-a/);assert.match(url,/aluno_id=eq.student-a/);
    const method=opt?.method||'GET';calls.push([method,url,opt?.body]);
    if(method==='GET'){if(badRead)throw Error('network');return res(true,[{...db}]);}
    assert.equal(opt.headers.Prefer,'return=representation');
    const body=JSON.parse(opt.body),from=url.match(/&status=eq.([^&]+)/)[1];
    if(body.status==='em_correcao_ia'){
      if(mode==='claim-reject')return res(false,[]);
      if(mode==='claim-empty')return res(true,[]);
      if(mode==='claim-lost'){db={...db,...body};throw Error('network');}
    }
    if(body.status==='enviada'&&mode==='undo-fail')return res(false,[]);
    if(from!==db.status)return res(true,[]);
    if(body.status==='corrigida_ia'&&(failSave||badRead))return res(false,[]);
    db={...db,...body};
    if(body.status==='corrigida_ia'&&mode==='save-lost')throw Error('network');
    return res(true,[{...db}]);
   }
  });
  return {controller,calls,get ai(){return ai},get db(){return db},set owner(o){owner=o},allowSave(){failSave=false;badRead=false;},resolve(){resolveAI()}};
 };
 const run=(r,delivery=row,t=task)=>r.controller.run(delivery,t,'teacher-a');
 await test('valid feedback',()=>assert.deepEqual(parseTeacherFeedback(JSON.stringify(feedback)),feedback));
 await test('fenced feedback',()=>assert.deepEqual(parseTeacherFeedback('```json\n'+JSON.stringify(feedback)+'\n```'),feedback));
 await test('unknown status rejected',()=>assert.throws(()=>parseTeacherFeedback(JSON.stringify({...feedback,status:'approved'}))));
 await test('malformed response rejected',()=>assert.throws(()=>parseTeacherFeedback('not json')));
 await test('oversize corrections rejected',()=>assert.throws(()=>parseTeacherFeedback(JSON.stringify({...feedback,korrekturen:Array(7).fill(feedback.korrekturen[0])}))));
 await test('unknown fields discarded',()=>assert(!('role' in parseTeacherFeedback(JSON.stringify({...feedback,role:'admin'})))));
 await test('success verified',async()=>{const r=make();assert.equal((await run(r)).state,'saved');assert.equal(r.ai,1);assert.equal(r.db.status,'corrigida_ia');});
 for(const mode of ['denied','claim-reject','claim-empty','claim-lost'])await test(mode+' no AI or undo',async()=>{const r=make(mode);assert.equal(await run(r),'blocked');assert.equal(r.ai,0);assert(r.calls.length<=1);});
 await test('wrong class task',async()=>{const r=make();assert.equal(await run(r,row,{...task,turma_id:'wrong'}),'blocked');assert.equal(r.calls.length,0);});
 await test('wrong account',async()=>{const r=make();r.owner='other';assert.equal(await run(r),'blocked');assert.equal(r.calls.length,0);});
 await test('already corrected',async()=>{const r=make();assert.equal(await run(r,{...row,status:'corrigida_professora'}),'blocked');assert.equal(r.calls.length,0);});
 for(const mode of ['ai-fail','invalid'])await test(mode+' restores only claimed status',async()=>{const r=make(mode);assert.equal(await run(r),'retryable');assert.equal(r.db.status,'enviada');assert.match(r.calls[1][1],/status=eq.em_correcao_ia/);});
 await test('undo failure blocked',async()=>{const r=make('undo-fail');assert.equal(await run(r),'blocked');assert.equal(r.db.status,'em_correcao_ia');});
 await test('logout prevents write',async()=>{const r=make('logout');assert.equal(await run(r),'blocked');assert.equal(r.calls.length,1);});
 await test('lost final response reconciled',async()=>{const r=make('save-lost');assert.equal((await run(r)).state,'saved');assert.equal(r.ai,1);assert.equal(r.calls.length,3);});
 for(const mode of ['save-fail','save-read-fail'])await test(mode+' retains same AI response',async()=>{const r=make(mode);assert.equal(await run(r),'pending');assert.equal(r.controller.hasPending(row,'teacher-a'),true);r.allowSave();assert.equal((await run(r)).state,'saved');assert.equal(r.ai,1);assert.equal(r.controller.hasPending(row,'teacher-a'),false);});
 await test('concurrent human correction never overwritten',async()=>{const r=make('review-concurrent');assert.equal(await run(r),'blocked');assert.equal(r.db.status,'corrigida_professora');});
 await test('double click no duplicate AI',async()=>{const r=make('busy');const p=run(r);while(!r.ai)await new Promise(setImmediate);assert.equal(await run(r),'busy');r.resolve();assert.equal((await p).state,'saved');assert.equal(r.ai,1);});
 console.log(JSON.stringify({total:count,passed:count,scope:'Mock REST/AI, no real backend or browser'}));
})().catch(e=>{console.error(e);process.exitCode=1;});
