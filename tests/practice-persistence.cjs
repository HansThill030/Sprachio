'use strict';
// Synthetic contract tests, no network or private records.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
function between(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j);}
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),free=fs.readFileSync(path.join(root,'freie-korrektur.html'),'utf8'),vocab=fs.readFileSync(path.join(root,'vokabeln.html'),'utf8');
let count=0;
const res=(ok,rows=[])=>({ok,json:async()=>rows});
async function history(source,freeMode,mode){
 const texts=[],calls=[];let ctx;
 const owner={user:{id:'student-a'}};
 ctx=vm.createContext({state:{niveau:'B1',schwierigkeit:4,aufgabaObj:{thema:'test'}},session:owner,_session:owner,
 currentMeta:()=>({label:'test'}),contextoEnvio:()=>({user:'student-a'}),contextoAindaAtivo:()=>ctx._session===owner,
 $:()=>({set textContent(v){texts.push(v)}}),sbFetch:async(table)=>{
 calls.push(table);if(mode==='lost'&&table==='historico')throw Error('network');
 if(mode==='change'&&table==='historico'){ctx._session=null;ctx.session=null;}
 return res(!(mode===table));}});
 const code=between(source,'function mostrarEstadoPersistencia',freeMode?'</script>':'async function carregarHistorico');
 vm.runInContext(code,ctx);
 const cards=[{wort:'Wort',bedeutung:'meaning'}];
 await (freeMode?ctx.salvarHistorico('task','text',{vokabelkarten:cards}):ctx.salvarHistorico('text',{},cards));
 if(mode==='historico'||mode==='lost'){assert.deepEqual(calls,['historico']);assert.match(texts.at(-1),/não foi confirmada/);}
 else if(mode==='change'){assert.deepEqual(calls,['historico']);assert.equal(texts.length,0);}
 else if(mode==='vocabulario'){assert.deepEqual(calls,['historico','vocabulario']);assert.match(texts.at(-1),/novos cartões não foram confirmados/);}
 else {assert.deepEqual(calls,['historico','vocabulario']);assert.equal(texts.at(-1),'Feedback salvo no histórico.');}
 count++;
}
async function rating(mode){
 const card={id:'card-a',user_id:'student-a',intervalo_dias:2,fator_facilidade:2.5,proxima_revisao:'2026-01-01'},queue=[card];let remote={...card},calls=[],status={},render=0;
 const buttons=['schwer','mittel','leicht'].map(r=>({dataset:{r},disabled:false}));
 const ctx=vm.createContext({cartaAtual:card,revelada:true,session:{user:{id:'student-a'}},filaRevisao:queue,
 document:{querySelectorAll:()=>buttons,createElement:()=>({setAttribute(){}})},$:()=>status,
 renderStats(){},renderReview(){render++},renderList(){},sbFetch:async(url,opt)=>{
 const method=opt?.method||'GET';calls.push([method,url,opt?.body]);if(method==='PATCH'){
 assert.match(url,/user_id=eq.student-a/);assert.match(url,/intervalo_dias=eq.2/);
 if(mode==='reject'||mode==='conflict')return res(false);
 if(mode==='empty')return res(true,[]);
 remote={...remote,...JSON.parse(opt.body)};if(mode==='lost')throw Error('network');
 return res(true,[remote]);}
 return res(mode!=='reject',[remote]);}});
 vm.runInContext(between(vocab,'let ratingBusy = false;','function renderList'),ctx);
 await ctx.avaliar('leicht');
 if(['reject','conflict','empty'].includes(mode)){assert.equal(queue.length,1);assert.equal(render,0);assert.match(status.textContent,/não confirmada/);assert.equal(buttons[0].disabled,true);await ctx.avaliar('schwer');assert.equal(calls.length,2);}
 else{assert.equal(queue.length,0);assert.equal(render,1);assert.equal(card.intervalo_dias,5);assert.equal(card.fator_facilidade,2.6);}
 count++;
}
(async()=>{for(const mode of ['ok','historico','vocabulario','lost','change']){await history(app,false,mode);await history(free,true,mode);}
for(const mode of ['ok','lost','reject','conflict','empty'])await rating(mode);
console.log(JSON.stringify({scope:'synthetic VM contracts',total:count,passed:count}));})().catch(e=>{console.error(e);process.exitCode=1;});
