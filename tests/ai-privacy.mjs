import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHandler} from '../supabase/functions/gemini-proxy-v2/handler.mjs';
import {minimizePrompt,mockGenerate} from '../supabase/functions/gemini-proxy-v2/privacy.mjs';
import {createPrivacySettings} from '../js/privacy-settings.js';
const actor='11111111-1111-4111-8111-111111111111',rid='22222222-2222-4222-8222-222222222222',delivery='33333333-3333-4333-8333-333333333333';
let count=0;async function test(name,fn){await fn();count++;console.log('PASS '+name);}
function fixture(mode='ok'){
 let calls=[],gates=0;
 const h=createHandler({origins:[],authenticate:async()=>({id:actor,role:'authenticated',is_anonymous:false}),privacyGate:async(...a)=>{calls.push(['gate',...a]);gates++;if(mode==='outage')throw Error('offline');return mode==='denied'||(mode==='withdrawn'&&gates===2)?'denied':'allowed';},
 privacyPreferences:async(...a)=>{calls.push(['prefs',...a]);return {state:a[2]==='delete'?'requested':'ready'};},
 schoolAttempt:async(a,d,r,action)=>{calls.push([action]);return action==='claim'?{state:'claimed',texto:'Email a@example.test',aufgabenstellung:'Schreibe.',niveau:'B1'}:{state:action==='finish'?'completed':'failed'};},
 authorizeClass:async()=>true,reserve:async()=>{calls.push(['reserve']);return 'reserved';},
 recordUsage:async(...a)=>{calls.push(['usage',...a]);return mode==='ledger-fail'?'unconfirmed':'recorded';},
 generate:async x=>{calls.push(['model',x]);if(mode==='provider-error')throw Error('private data');return x.operation==='school_correction'?mockGenerate(x):'Mock';}});
 const send=async(operation='practice',extra={})=>{const generation=['practice','school_correction','assignment_generation'].includes(operation);
 const body={operation,request_id:rid,...(generation?{max_tokens:1000}:{}),...(operation==='practice'?{prompt:'Contact demo@example.test at https://example.test/abc'}:operation==='school_correction'?{delivery_id:delivery}:{}),...extra};
 const r=await h(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,...await r.json()};};
 return {send,calls};
}
await test('pattern minimization strips common identifiers, does not claim anonymization',()=>{const r=minimizePrompt('a@example.test https://example.test/foo 123.456.789-10 (51) 99999-1234 Anna');assert.equal(r.count,4);assert(!r.prompt.includes('example.test'));assert(r.prompt.includes('Anna'));});
await test('default denied policy stops before quota or model',async()=>{const f=fixture('denied');assert.equal((await f.send()).status,403);assert.deepEqual(f.calls.map(x=>x[0]),['gate']);});
await test('policy outage fails closed',async()=>{const f=fixture('outage');assert.equal((await f.send()).status,503);assert.equal(f.calls.length,1);});
await test('school gate occurs before claim, receives only delivery ID',async()=>{const f=fixture('denied');assert.equal((await f.send('school_correction')).status,403);assert.deepEqual(f.calls,[['gate',actor,'school_correction',delivery]]);});
await test('withdrawal after reservation prevents dispatch and releases school attempt',async()=>{const f=fixture('withdrawn');assert.equal((await f.send('school_correction')).state,'failed');assert.deepEqual(f.calls.map(x=>x[0]),['gate','claim','reserve','gate','fail']);});
await test('telemetry dispatch must be confirmed before model',async()=>{const f=fixture('ledger-fail');assert.equal((await f.send()).status,503);assert(!f.calls.some(c=>c[0]==='model'));});
await test('provider receives sanitized text, metadata ledger receives only count',async()=>{const f=fixture();assert.equal((await f.send()).status,200);const model=f.calls.find(c=>c[0]==='model')[1];assert(!model.prompt.includes('example.test'));assert.deepEqual(f.calls.filter(c=>c[0]==='usage'),[['usage',actor,rid,'dispatch',2],['usage',actor,rid,'success',null]]);});
await test('provider failure metadata contains no upstream data',async()=>{const f=fixture('provider-error');const result=await f.send();assert.equal(result.status,503);assert(!JSON.stringify(result).includes('private data'));assert.equal(f.calls.at(-1)[3],'failure');});
await test('valid photo fails before any quota or provider',async()=>{const f=fixture();const data=btoa(String.fromCharCode(255,216,255,1,255,217));assert.equal((await f.send('practice',{images:[{mimeType:'image/jpeg',data}]})).error,'images_temporarily_disabled');assert.equal(f.calls.length,0);});
await test('preference self-service rejects actor and obsolete policy',async()=>{const f=fixture();assert.equal((await f.send('privacy',{action:'set',policy_version:'old',practice_enabled:true,school_enabled:false})).status,400);assert.equal((await f.send('privacy',{action:'read',user_id:actor})).status,400);assert.equal(f.calls.length,0);});
await test('preferences save and request do not call provider',async()=>{const f=fixture();assert.equal((await f.send('privacy',{action:'set',policy_version:'staging-v1',practice_enabled:false,school_enabled:false})).state,'ready');assert.equal((await f.send('privacy',{action:'delete',confirm:true})).state,'requested');assert.equal((await f.send('privacy',{action:'delete'})).status,400);assert(f.calls.every(c=>c[0]==='prefs'));});
await test('client does not retry unknown or operate with stale session',async()=>{let owner=actor,calls=0;const c=createPrivacySettings({currentOwner:()=>owner,uuid:()=>rid,invoke:async()=>{calls++;throw Error('lost');}});assert.equal((await c.perform(actor,'delete')).state,'unknown');assert.equal(calls,1);owner=null;assert.equal((await c.perform(actor,'read')).state,'unavailable');assert.equal(calls,1);});
await test('configured index mock-only and real provider unreachable',()=>{const s=readFileSync(new URL('../supabase/functions/gemini-proxy-v2/index.ts',import.meta.url),'utf8');assert.match(s,/SPRACH_AI_PROVIDER_MODE'\)!=='mock'/);assert.match(s,/generate:mockGenerate/);assert.doesNotMatch(s,/env\('GEMINI_API_KEY'\)/);assert.throws(()=>mockGenerate({operation:'practice'}));});
await test('SQL candidate scoped preference, private grants, student and class gates, retention inventory only',()=>{const s=readFileSync(new URL('../supabase/staging/ai_privacy_candidate.sql',import.meta.url),'utf8');for(const r of [/where user_id=student_now and policy_version='staging-v1' and school_enabled/,/professor_id=p_actor/,/expires_at>pg_catalog.clock_timestamp/,/user_id=p_actor and request_id=p_request and dispatch_at is null/,/where user_id=p_actor and kind=p_action and state='pending'/,/enable row level security/,/revoke all on function[\s\S]+from public,anon,authenticated/,/sprach_privacy_retention_inventory/])assert.match(s,r);assert.doesNotMatch(s,/delete from/i);});
console.log(JSON.stringify({total:count,passed:count,scope:'Mock HTTP, client and static SQL; no real database/provider'}));
