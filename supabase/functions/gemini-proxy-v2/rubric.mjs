const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const score=x=>Number.isInteger(x)&&x>=0&&x<=3;
export function validRubric(r){
 return exact(r,['version','level','scores','custom'])&&r.version==='sprach-v1'&&['A2','B1','C1'].includes(r.level)&&
 exact(r.scores,['task','structure','accuracy','range'])&&Object.values(r.scores).every(score)&&Array.isArray(r.custom)&&r.custom.length<=2&&
 r.custom.every(x=>exact(x,['label','score','note'])&&typeof x.label==='string'&&x.label.trim().length>0&&x.label.length<=80&&score(x.score)&&typeof x.note==='string'&&x.note.length<=500);
}
