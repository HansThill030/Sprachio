import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHandler} from '../supabase/functions/gemini-proxy-v2/handler.mjs';
import {createServerTeacherCorrection} from '../js/teacher-correction-v2.js';
const actor='11111111-1111-4111-8111-111111111111',delivery='22222222-2222-4222-8222-222222222222',r1='33333333-3333-4333-8333-333333333333',r2='44444444-4444-4444-8444-444444444444';
const feedback={niveau_einschaetzung:'B1',status:'erreicht',erfuellung:'Gut',aufbau:'Klar',sprache:'Gut',tipp:'Üben',korrekturen:[]};
let count=0;async function test(name,fn){await fn();count++;console.log('PASS '+name);}
function fixture(mode='ok'){
 let attempt=null,models=0,calls=[],expired=false,failCount=0;
 const handler=createHandler({privacyGate:async()=> 'allowed',recordUsage:async()=> 'recorded',origins:[],authenticate:async()=>({id:actor,role:'authenticated',is_anonymous:false}),authorizeClass:async()=>false,
 reserve:async()=>{calls.push('quota');return mode==='limit'?'limit':'reserved';},
 generate:async()=>{models++;calls.push('model');if(mode==='provider')throw Error('offline');return JSON.stringify(feedback);},
 schoolAttempt:async(a,d,r,action,fb)=>{
  assert.equal(a,actor);assert.equal(d,delivery);calls.push(action);
  if(action==='inspect'){return attempt?.state==='completed'?{state:'completed'}:attempt?.state==='active'?{state:expired?'recovery_required':'in_progress',request_id:attempt.id}:{state:'ready'};}
  if(action==='claim'){
   if(attempt?.state==='completed')return {state:'completed'};
   if(attempt?.state==='active')return {state:expired?'recovery_required':'in_progress',request_id:attempt.id};
   attempt={id:r,state:'active'};return {state:'claimed',texto:'test',niveau:'B1',aufgabenstellung:'test'};
  }
  if(action==='recover'){if(!expired||attempt.id!==r||attempt.state!=='active')return {state:'in_progress'};attempt.state='expired';return {state:'recovered'};}
  if(action==='fail'){failCount++;if(mode==='ambiguous-fail')throw Error('lost');attempt.state='failed';return {state:'failed'};}
  if(action==='finish'){assert.deepEqual(fb,feedback);attempt.state='completed';if(mode==='lost-finish')throw Error('response lost');return {state:'completed'};}
 }});
 const send=async(operation='school_correction',id=r1,extra={})=>{
  const response=await handler(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},body:JSON.stringify({operation,request_id:id,delivery_id:delivery,...(operation==='school_correction'?{max_tokens:5000}:{}),...extra})}));
  return {status:response.status,...await response.json()};
 };
 return {send,calls,models:()=>models,failCount:()=>failCount,expire:()=>{expired=true;}};
}
await test('concurrent different request IDs produce just one model invocation',async()=>{const f=fixture();const results=await Promise.all([f.send(),f.send('school_correction',r2)]);assert.equal(f.models(),1);assert(results.some(x=>x.state==='completed'));assert(results.some(x=>x.state==='in_progress'));});
await test('lost final response never releases completed write; retry observes completion',async()=>{const f=fixture('lost-finish');assert.equal((await f.send()).status,503);assert.equal((await f.send()).state,'completed');assert.equal(f.models(),1);assert.equal(f.failCount(),0);});
await test('provider failure releases only current attempt',async()=>{const f=fixture('provider');assert.equal((await f.send()).state,'failed');assert.equal(f.failCount(),1);assert.equal(f.models(),1);});
await test('quota limit releases before model call',async()=>{const f=fixture('limit');assert.equal((await f.send()).status,429);assert.equal(f.models(),0);assert.equal(f.failCount(),1);});
await test('status is read-only and does not reserve quota',async()=>{const f=fixture();assert.equal((await f.send('school_status')).state,'ready');assert.deepEqual(f.calls,['inspect']);});
await test('recovery cannot start model or quota; explicit confirmation mandatory',async()=>{const f=fixture();assert.equal((await f.send('school_recovery',r1)).status,400);assert.equal(f.models(),0);assert.equal(f.calls.length,0);});
await test('client cannot send feedback or actor',async()=>{const f=fixture();assert.equal((await f.send('school_correction',r1,{feedback,actor})).status,400);assert.equal(f.calls.length,0);});
const row={id:delivery,turma_id:'class',tarefa_id:'task',aluno_id:'student',status:'enviada'},task={id:'task',turma_id:'class'};
function client(results){let calls=[],owner=actor;const c=createServerTeacherCorrection({currentOwner:()=>owner,uuid:()=>r1,request:async(path,opts)=>{assert.equal(opts,undefined);return Response.json([{...row,status:'corrigida_ia',feedback:null,corrigido_em:null}]);},invoke:async body=>{calls.push(body);const out=results.shift();if(out instanceof Error)throw out;return out;}});return {c,calls,logout:()=>{owner=null;c.clear();}};}
await test('lost client response verifies instead of re-generating',async()=>{const {c,calls}=client([Error('lost'),{state:'completed'}]);assert.equal(await c.run(row,task,actor),'pending');assert.equal((await c.run(row,task,actor)).state,'saved');assert.deepEqual(calls.map(x=>x.operation),['school_correction','school_status']);assert.equal(calls[0].request_id,calls[1].request_id);});
await test('expired attempt requires explicit distinct recovery action',async()=>{const {c,calls}=client([{state:'recovery_required',request_id:r2},{state:'recovered'}]);assert.equal(await c.run({...row,status:'em_correcao_ia'},task,actor),'recovery');assert(c.recoveryRequired(row,actor));assert.equal(await c.run(row,task,actor),'retryable');assert.equal(calls[1].request_id,r2);assert.equal(calls[1].confirm,true);assert.deepEqual(calls.map(x=>x.operation),['school_status','school_recovery']);});
await test('logout prevents new work',async()=>{const {c,calls,logout}=client([]);logout();assert.equal(await c.run(row,task,actor),'blocked');assert.equal(calls.length,0);});
await test('SQL draft constrains active lease, permissions, role and final writes (static)',()=>{const sql=readFileSync(new URL('../supabase/staging/school_correction_candidate.sql',import.meta.url),'utf8');for(const re of [/begin;[\s\S]*commit;/,/unique index school_one_active[\s\S]+where state='active'/,/where id=p_delivery for update/,/owner_now is distinct from p_actor/,/role_now not in \('teacher','admin'\)/,/a.delivery_id<>p_delivery/,/a.lease_until<=pg_catalog.clock_timestamp\(\)/,/revoke all on function[\s\S]+from public,anon,authenticated/,/grant execute on function[\s\S]+to service_role/,/recovered_by=p_actor/])assert.match(sql,re);});
console.log(JSON.stringify({total:count,passed:count,scope:'Simulated gateway/client, static SQL only; no database or provider'}));
