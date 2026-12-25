'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.argv[2]||path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'js/auth-flow.js'),'utf8');
const uuid='12345678-1234-4234-8234-123456789abc';
const userA={user:{id:'student-a'},access_token:'synthetic-a'},userB={user:{id:'student-b'},access_token:'synthetic-b'};
const results=[];
async function check(name,run){try{await run();results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:e.message})}}
function client({role='student',identity=userA.user,profileError=null,current=userA,sessionError=null}={}){
 let callback;let queries=0;
 const sb={auth:{
  getUser:async()=>({data:{user:identity},error:null}),
  getSession:async()=>({data:{session:current},error:sessionError}),
  onAuthStateChange:fn=>{callback=fn;return{data:{subscription:{unsubscribe(){}}}}}
 },from:table=>{assert.equal(table,'perfis');queries++;return{select:()=>({eq:()=>({maybeSingle:async()=>({data:role===null?null:{role},error:profileError})})})}}};
 return {sb,emit:(event,session)=>callback(event,session),queries:()=>queries};
}
(async()=>{
 // Import the actual module as a data URL in Node: no browser or network.
 const auth=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 for(const v of ['/trainer-hub','/trainer#/config','/trainer?aufgabe_id='+uuid,'/aufgabe-turma?id='+uuid,'/historico','/minhas-turmas','/vokabeln','/freie-korrektur']){
   await check('allowed intent '+v,()=>assert.equal(auth.safeReturnTo(v),v));
 }
 for(const v of ['https://outside.invalid','//outside.invalid','/\\outside.invalid','/professor','/login','/auth-callback','/trainer?next=evil','/trainer?aufgabe_id=invalid','/trainer#/unknown','/%2f%2foutside.invalid','/historico?token=abc','/aufgabe-turma','/aufgabe-turma?id='+uuid+'&id='+uuid]){
   await check('rejected intent '+v,()=>assert.equal(auth.safeReturnTo(v),null));
 }
 await check('student defaults to hub',()=>assert.equal(auth.roleDestination('student',null),'/trainer-hub'));
 await check('student cannot navigate to teacher',()=>assert.equal(auth.roleDestination('student','/professor'),'/trainer-hub'));
 await check('staff keeps email verification',()=>{for(const r of ['teacher','admin'])assert.equal(auth.roleDestination(r,'/historico'),'/email-verification')});
 await check('unknown role fails',()=>assert.throws(()=>auth.roleDestination(null,null)));
 await check('login preserves only allowed internal link',()=>assert.equal(auth.loginUrl({pathname:'/trainer',search:'?aufgabe_id='+uuid,hash:''}),'/login?next='+encodeURIComponent('/trainer?aufgabe_id='+uuid)));
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 await check('intent storage roundtrip',()=>{auth.rememberReturnTo('/historico',storage,1000);assert.equal(auth.readReturnTo(storage,2000),'/historico')});
 await check('intent expires',()=>assert.equal(auth.readReturnTo(storage,10000000),null));
 await check('intent clears',()=>{auth.clearReturnTo(storage);assert.equal(auth.readReturnTo(storage,2000),null)});
 await check('storage unavailable fails safely',()=>{const bad={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};assert.equal(auth.rememberReturnTo('/historico',bad),'/historico');assert.equal(auth.readReturnTo(bad),null);auth.clearReturnTo(bad)});
 for(const role of ['student','teacher','admin'])await check('confirmed profile '+role,async()=>assert.equal(await auth.readRole(client({role}).sb,userA),role));
 await check('missing profile not student fallback',async()=>assert.rejects(auth.readRole(client({role:null}).sb,userA)));
 await check('profile query failure',async()=>assert.rejects(auth.readRole(client({profileError:{message:'503'}}).sb,userA)));
 await check('auth identity mismatch before query',async()=>{const c=client({identity:userB.user});await assert.rejects(auth.readRole(c.sb,userA));assert.equal(c.queries(),0)});
 await check('account changed after profile query',async()=>assert.rejects(auth.readRole(client({current:userB}).sb,userA)));
 await check('no session',async()=>assert.equal(await auth.getInitialSession(client({current:null}).sb),null));
 await check('session lookup failure',async()=>assert.rejects(auth.getInitialSession(client({sessionError:{message:'network'}}).sb)));
 await check('same user token refresh',()=>{const c=client();let refresh=0,invalid=0;auth.watchSession(c.sb,userA,()=>refresh++,()=>invalid++);c.emit('TOKEN_REFRESHED',{...userA,access_token:'new'});assert.equal(refresh,1);assert.equal(invalid,0)});
 await check('account switch invalidates once',()=>{const c=client();let refresh=0,invalid=0;auth.watchSession(c.sb,userA,()=>refresh++,()=>invalid++);c.emit('SIGNED_IN',userB);c.emit('TOKEN_REFRESHED',userB);assert.equal(refresh,0);assert.equal(invalid,1)});
 await check('sign-out invalidates',()=>{const c=client();let invalid=0;auth.watchSession(c.sb,userA,()=>{},()=>invalid++);c.emit('SIGNED_OUT',null);assert.equal(invalid,1)});
 // Recovery: execute the real event handler in a minimal DOM and fake auth.
 const html=fs.readFileSync(path.join(root,'reset-password.html'),'utf8'),code=html.slice(html.indexOf('let recoveryUser=null;'),html.indexOf('</script>',html.indexOf('let recoveryUser=null;')));
 function recovery(){
  const nodes=new Map();let authEvent,timer,updates=0,logout=0,redirect=null,current=userA;
  const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'synthetic-password',style:{},handlers:{},addEventListener(e,cb){this.handlers[e]=cb}});return nodes.get(id)};
  const ctx=vm.createContext({$,showMsg(){},setTimeout:cb=>{timer=cb},supabase:{auth:{
   onAuthStateChange:fn=>{authEvent=fn},getSession:async()=>({data:{session:current}}),updateUser:async()=>{updates++;return{}},signOut:async()=>{logout++;return{}}
  }},location:{replace:x=>{redirect=x}}});
  vm.runInContext(code,ctx);
  return {$,fire:(e,s)=>authEvent(e,s),timer:()=>timer(),setCurrent:s=>{current=s},click:()=>$('btnSalvar').handlers.click(),stats:()=>({updates,logout,redirect})};
 }
 await check('ordinary session cannot trigger recovery',async()=>{let r=recovery();r.fire('SIGNED_IN',userA);r.timer();await r.click();assert.equal(r.stats().updates,0)});
 await check('recovery event allows update for same account',async()=>{let r=recovery();r.fire('PASSWORD_RECOVERY',userA);await r.click();assert.equal(r.stats().updates,1);assert.equal(r.stats().logout,1);assert.equal(r.stats().redirect,'/login')});
 await check('recovery rejects account change',async()=>{let r=recovery();r.fire('PASSWORD_RECOVERY',userA);r.fire('SIGNED_IN',userB);await r.click();assert.equal(r.stats().updates,0)});
 await check('recovery checks current session',async()=>{let r=recovery();r.fire('PASSWORD_RECOVERY',userA);r.setCurrent(userB);await r.click();assert.equal(r.stats().updates,0)});
 await check('recovery expiry timer does not override success',async()=>{let r=recovery();r.fire('PASSWORD_RECOVERY',userA);await r.click();r.timer();assert.match(r.$('statusMsg').textContent,/Senha alterada/)});
 // Read the actual teacher startup handler with an injected role lookup.
 const teacherHtml=fs.readFileSync(path.join(root,'professor.html'),'utf8');
 const teacherCode=teacherHtml.slice(teacherHtml.indexOf('async function init(){'),teacherHtml.indexOf('async function carregarTurmas(){'));
 function teacherCase(role,fail=false){
   let loads=0,renders=0;
   const node={innerHTML:'',addEventListener(){}};
   const c=vm.createContext({session:userA,supabase:{},ehProfessor:false,$:()=>node,readRole:async()=>{if(fail)throw Error('network');return role},carregarTurmas:async()=>{loads++},renderHome:()=>{renders++}});
   vm.runInContext(teacherCode,c);
   return {run:()=>vm.runInContext('init()',c),counts:()=>({loads,renders}),node};
 }
 await check('teacher page blocks student before data load',async()=>{const t=teacherCase('student');await t.run();assert.equal(t.counts().loads,0);assert.match(t.node.innerHTML,/exclusiva/)});
 await check('teacher page treats lookup failure as retry',async()=>{const t=teacherCase(null,true);await t.run();assert.equal(t.counts().loads,0);assert.match(t.node.innerHTML,/Tentar novamente/)});
 await check('teacher page loads after staff profile',async()=>{const t=teacherCase('teacher');await t.run();assert.deepEqual(t.counts(),{loads:1,renders:1})});
 await check('login and callback share routing contract',()=>{for(const name of ['login.html','auth-callback.html'])assert.match(fs.readFileSync(path.join(root,name),'utf8'),/roleDestination\(role,/);});
 console.log(JSON.stringify({scope:'Injected auth clients and recovery DOM; no real backend or browser',total:results.length,passed:results.filter(x=>x.pass).length,results},null,2));
 if(results.some(x=>!x.pass))process.exitCode=1;
})();
