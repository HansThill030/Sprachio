import assert from 'node:assert/strict';
import {createHandler,LIMITS,validateInput} from '../supabase/functions/gemini-proxy-v2/handler.mjs';
import {createAdapters} from '../supabase/functions/gemini-proxy-v2/adapters.mjs';
import {readFileSync} from 'node:fs';
const user='11111111-1111-4111-8111-111111111111',reqId='22222222-2222-4222-8222-222222222222',delivery='33333333-3333-4333-8333-333333333333',classId='44444444-4444-4444-8444-444444444444',taskId='55555555-5555-4555-8555-555555555555';
const origin='https://staging.example.test';
const input={request_id:reqId,operation:'practice',max_tokens:2000,prompt:'Ein Beispiel'};
const school={request_id:reqId,operation:'school_correction',max_tokens:5000,delivery_id:delivery};
const feedback={niveau_einschaetzung:'B1',status:'erreicht',erfuellung:'Gut',aufbau:'Klar',sprache:'Gut',tipp:'Üben',korrekturen:[]};
let count=0;
const test=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
const request=(body=input,headers={})=>new Request('https://staging.example.test/api',{method:'POST',headers:{origin,authorization:'Bearer test-token','content-type':'application/json',...headers},body:JSON.stringify(body)});
const make=(mode='ok')=>{
 let calls=[],reserved=new Set();
 const handler=createHandler({privacyGate:async()=> 'allowed',recordUsage:async()=> 'recorded',origins:[origin],authenticate:async token=>{calls.push('auth');if(mode==='auth-error')throw Error('offline');return mode==='unauth'?null:{id:user,role:mode==='role-invalid'?'service_role':'authenticated',is_anonymous:mode==='anonymous'};},
 schoolAttempt:async(id,d,r,action,fb)=>{calls.push(action);assert.equal(id,user);assert.equal(d,delivery);assert.equal(r,reqId);
   if(mode==='denied')return {state:'unavailable'};
   if(action==='claim')return {state:'claimed',texto:mode==='invalid-delivery'?'':'Schülertext.',niveau:'B1',aufgabenstellung:'Schreibe.'};
   if(action==='finish'){assert.deepEqual(fb,feedback);return {state:'completed'};}
   if(action==='fail')return {state:'failed'};
   return {state:'unavailable'};
 },
 authorizeClass:async()=>{calls.push('class');return mode!=='denied';},
 reserve:async(id,rid)=>{calls.push('reserve');assert.equal(id,user);if(mode==='quota-error')throw Error('offline');if(mode==='quota-unknown')return {ok:true};if(mode==='limit')return 'limit';if(reserved.has(rid))return 'duplicate';reserved.add(rid);return 'reserved';},
 generate:async x=>{calls.push('model');if(mode==='provider-error')throw Error('private upstream details');if(mode==='bad-school')return '{}';if(x.prompt.includes('Schülertext'))return JSON.stringify(feedback);return 'Feedback';}});
 return {handler,calls};
};
async function expect(mode,status,body=input,headers={},forbidden=[]){const x=make(mode);const r=await x.handler(request(body,headers));assert.equal(r.status,status);for(const c of forbidden)assert(!x.calls.includes(c),c);return {x,r};}
await test('practice valid and no-store',async()=>{const {x,r}=await expect('ok',200);assert.deepEqual(x.calls,['auth','reserve','model']);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).text,'Feedback');});
await test('missing auth blocks before any call',()=>expect('ok',401,input,{authorization:''},['auth','reserve','model']));
for(const mode of ['unauth','anonymous','role-invalid'])await test(mode+' rejected',()=>expect(mode,401,input,{},['reserve','model']));
await test('auth outage fails closed',()=>expect('auth-error',503,input,{},['reserve','model']));
await test('origin denied',()=>expect('ok',403,input,{origin:'https://other.example.test'},['auth','model']));
await test('preflight approved origin',async()=>{const x=make();const r=await x.handler(new Request(origin,{method:'OPTIONS',headers:{origin}}));assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(x.calls.length,0);});
await test('invalid JSON content type',()=>expect('ok',415,input,{'content-type':'text/plain'},['reserve','model']));
await test('invalid request ID',()=>expect('ok',400,{...input,request_id:'x'},{},['reserve','model']));
await test('unknown operation',()=>expect('ok',400,{...input,operation:'unknown'},{},['reserve','model']));
await test('client role rejected',()=>expect('ok',400,{...input,role:'teacher'},{},['reserve','model']));
await test('invalid output budget',()=>expect('ok',400,{...input,max_tokens:8001},{},['reserve','model']));
await test('oversize prompt',()=>expect('ok',400,{...input,prompt:'x'.repeat(LIMITS.prompt+1)},{},['reserve','model']));
await test('stream size cap',async()=>{const x=make();const r=await x.handler(request({...input,prompt:'x'.repeat(LIMITS.body)}));assert.equal(r.status,413);assert(!x.calls.includes('model'));});
await test('declared size cap',()=>expect('ok',413,input,{'content-length':String(LIMITS.body+1)},['reserve','model']));
await test('fake image type rejected',()=>expect('ok',400,{...input,images:[{mimeType:'image/jpeg',data:btoa('not jpeg')}]},{},['reserve','model']));
await test('unsupported mime rejected',()=>expect('ok',400,{...input,images:[{mimeType:'image/svg+xml',data:btoa('<svg/>')}]},{},['reserve','model']));
await test('JPEG signature accepted (full decode intentionally not asserted)',()=>{const data=btoa(String.fromCharCode(255,216,255,1,255,217));assert.equal(validateInput({...input,images:[{mimeType:'image/jpeg',data}]}).images.length,1);});
await test('school role denied',()=>expect('denied',403,school,{},['reserve','model']));
await test('school input cannot include supplied text',()=>expect('ok',400,{...school,prompt:'forged'},{},['reserve','model']));
await test('school malformed data denied',()=>expect('invalid-delivery',409,school,{},['reserve','model']));
await test('school authorised output validated',async()=>{const {x,r}=await expect('ok',200,school);assert.deepEqual(x.calls,['auth','claim','reserve','model','finish']);assert.deepEqual(await r.json(),{state:'completed'});});
await test('invalid feedback does not return success',()=>expect('bad-school',502,school));
await test('class generation requires ownership',()=>expect('denied',403,{...input,operation:'assignment_generation',class_id:classId},{},['reserve','model']));
await test('class generation accepted',()=>expect('ok',200,{...input,operation:'assignment_generation',class_id:classId}));
for(const mode of ['quota-error','quota-unknown'])await test(mode+' fails closed',()=>expect(mode,503,input,{},['model']));
await test('limit blocks model',()=>expect('limit',429,input,{},['model']));
await test('duplicate concurrent request only one model call',async()=>{const x=make();const results=await Promise.all([x.handler(request()),x.handler(request())]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(x.calls.filter(c=>c==='model').length,1);});
await test('provider error not retried and no upstream detail',async()=>{const {x,r}=await expect('provider-error',503);assert.equal(x.calls.filter(c=>c==='model').length,1);assert(!JSON.stringify(await r.json()).includes('private upstream'));});
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function adapters(mode='ok'){
 const calls=[];
 const a=createAdapters({url:'https://staging-db.example.test/',anonKey:'public-test',serviceKey:'server-test',geminiKey:'model-test',model:'gemini-test',fetchImpl:async(url,opts)=>{
  const u=new URL(url);calls.push({u,opts});
  if(u.pathname==='/auth/v1/user')return reply({id:user,role:'authenticated',is_anonymous:false});
  if(u.pathname.endsWith('/perfis'))return reply([{user_id:user,role:mode==='student'?'student':'teacher'}]);
  if(u.pathname.endsWith('/entregas_turma'))return reply([{id:delivery,turma_id:classId,tarefa_id:taskId,status:'em_correcao_ia',texto:'Ein Text'}]);
  if(u.pathname.endsWith('/turmas'))return reply(mode==='other-class'?[]:[{id:classId,professor_id:user}]);
  if(u.pathname.endsWith('/aufgabas_turma'))return reply([{id:taskId,turma_id:mode==='wrong-task'?'wrong':classId,niveau:'B1',aufgabenstellung:'Schreibe'}]);
  if(u.pathname.endsWith('/sprach_school_attempt'))return reply({state:'claimed',texto:'Ein Text',niveau:'B1',aufgabenstellung:'Schreibe'});
  if(u.pathname.endsWith('/sprach_reserve_ai_quota'))return reply(mode==='rpc-failure'?{}:'reserved',mode==='rpc-failure'?500:200);
  if(u.hostname==='generativelanguage.googleapis.com')return reply({candidates:[{finishReason:mode==='truncated'?'MAX_TOKENS':'STOP',content:{parts:[{thought:true,text:'hidden'},{text:'Antwort'}]}}]});
  throw Error('unexpected path');
 }});
 return {a,calls};
}
await test('school adapter sends only verified actor and operation to service RPC',async()=>{const {a,calls}=adapters();assert.deepEqual(await a.schoolAttempt(user,delivery,reqId,'claim'),{state:'claimed',texto:'Ein Text',niveau:'B1',aufgabenstellung:'Schreibe'});assert.equal(calls[0].opts.headers.Authorization,'Bearer server-test');assert.deepEqual(JSON.parse(calls[0].opts.body),{p_actor:user,p_delivery:delivery,p_request:reqId,p_action:'claim',p_feedback:null});});
for(const mode of ['student','other-class'])await test('class adapter '+mode+' denied',async()=>{const {a}=adapters(mode);assert.equal(await a.authorizeClass(user,classId,'token'),false);});
await test('school recovery rejects missing confirmation',()=>expect('ok',400,{operation:'school_recovery',request_id:reqId,delivery_id:delivery}));
await test('static public/service keys rejected as user credentials',async()=>{const {a,calls}=adapters();assert.equal(await a.authenticate('public-test'),null);assert.equal(await a.authenticate('server-test'),null);assert.equal(calls.length,0);});
await test('quota RPC restricted credentials',async()=>{const {a,calls}=adapters();assert.equal(await a.reserve(user,reqId,'practice',2000),'reserved');assert.equal(calls[0].opts.headers.Authorization,'Bearer server-test');assert.equal(JSON.parse(calls[0].opts.body).p_user,user);});
await test('quota RPC failure throws',async()=>{const {a}=adapters('rpc-failure');await assert.rejects(a.reserve(user,reqId,'practice',2000));});
await test('provider secret only in header and model output only',async()=>{const {a,calls}=adapters();assert.equal(await a.generate({prompt:'test',images:[],maxTokens:2000}),'Antwort');assert.equal(calls[0].opts.headers['x-goog-api-key'],'model-test');assert(!calls[0].u.toString().includes('model-test'));});
await test('truncated model output rejected',async()=>{const {a}=adapters('truncated');await assert.rejects(a.generate({prompt:'test',images:[],maxTokens:2000}));});
await test('SQL draft has explicit transaction, lock, grants and RLS (static only)',()=>{const sql=readFileSync(new URL('../supabase/staging/ai_quota_candidate.sql',import.meta.url),'utf8');assert.match(sql,/begin;[\s\S]*commit;/);assert.match(sql,/global_day where day=today for update/);assert.match(sql,/primary key\(user_id,request_id\)/);assert.equal((sql.match(/enable row level security/g)||[]).length,3);assert.match(sql,/security invoker set search_path = ''/i);assert.match(sql,/revoke all on function[\s\S]+from public, anon, authenticated/);assert.match(sql,/grant execute on function[\s\S]+to service_role/);});
console.log(JSON.stringify({total:count,passed:count,scope:'Mock HTTP adapters, request contracts and SQL static assertions; no database or provider'}));
