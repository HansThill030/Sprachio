// The 30 prompts and 6 mock exams. What a program can check is required; what needs a German teacher is only listed, never counted as approved.
import { ACERVO, PROVAS, lista, LIVRE, CONFERIR } from '../../web/app/acervo.js';

const erros = [], professor = [], conta = l => l.reduce((n, x) => ({ ...n, [x.nivel]: (n[x.nivel] || 0) + 1 }), {});
const exige = (ok, texto) => { if (!ok) erros.push(texto); }, pergunta = (id, texto) => professor.push([id, texto]);
exige(JSON.stringify(conta(ACERVO)) === '{"A2":10,"B1":10,"C1":10}' && JSON.stringify(conta(PROVAS)) === '{"A2":2,"B1":2,"C1":2}', 'ten prompts and two exams for each level');
const todos = [...ACERVO, ...PROVAS];
exige(new Set(todos.map(x => x.id)).size === todos.length && new Set(todos.map(x => x.titulo)).size === todos.length, 'no name twice');
for (const x of todos) {
  exige(Number(x.texto.match(/mindestens (\d+) Wörter/)?.[1]) === x.min, x.id + ': the minimum in the text is the minimum that is counted');
  exige(x.nivel === 'C1' ? !/\b(du|dich|dir|dein\w*)\b/.test(x.texto) : !/\b(Sie möchten|Schreiben Sie|Ihnen)\b/.test(x.texto), x.id + ': one form of address');
  if (x.nivel === 'C1' && !/Grafik|Statistik|Diagramm|Tabelle|\d+ ?(%|Prozent)/.test(x.texto)) pergunta(x.id, 'Sem gráfico nem dados. Serve de treino para o DSD II da escola?');
}
for (const x of ACERVO) {
  const pontos = lista(x.forma);
  exige(x.dicas.filter(Boolean).length >= 2 && pontos.length >= 3 && pontos.every(p => p.length === 2 && p.every(Boolean)), x.id + ': hints and points to check');
  if (x.forma === 'formal') exige(pontos.some(p => /Mit freundlichen Grüßen/.test(p[1])) && !pontos.some(p => /Viele Grüße|\bHallo\b/.test(p[1])) && /\bSie\b/.test(JSON.stringify([x.texto, x.dicas, pontos])), x.id + ': a formal letter has a formal greeting, Sie and a formal end');
  if (x.forma === 'artigo') exige(!pontos.some(p => /laut,/.test(p[1])), x.id + ': laut needs its source');
  if (x.forma === 'bilhete') pergunta(x.id, 'du ou Sie para o treinador? O enunciado deixa em aberto.');
  if (x.forma === 'opiniao' && /Schreib einen Text\./.test(x.texto)) pergunta(x.id, 'Pede “einen Text”, sem dizer o gênero. Está bem assim?');
  if (x.forma === 'artigo' && /Internetforum/.test(x.texto)) pergunta(x.id, 'Aparece como artigo, mas pede um texto para fórum.');
  if (x.nivel === 'B1' && x.min !== 120) pergunta(x.id, 'Mínimo de ' + x.min + ' palavras; os outros B1 pedem 120.');
}
pergunta('b1-reise', 'A dica sobre Perfekt, war e hatte está boa?');
for (const x of PROVAS) {
  exige(x.texto.includes('•') && x.minutos > 0, x.id + ': points to answer and a time');
  if (x.nivel === 'B1') exige((x.texto.match(/^[A-ZÄÖÜ][a-zäöüß]+: „/gm) || []).length === 4, x.id + ': four voices');
  pergunta(x.id, `${x.min} palavras em ${x.minutos} minutos. O formato confere com a prova de hoje?`);
}
exige(LIVRE.length >= 3 && CONFERIR.length >= 3, 'lists to check a text');
for (const e of erros) console.log('FAIL', e);
console.log(`${todos.length} prompts and exams, ${erros.length} errors. Waiting for a German teacher: ${professor.length} questions, none approved here.`);
if (process.argv.includes('--lista')) for (const [id, t] of professor) console.log('- ' + id + ': ' + t);
process.exitCode = erros.length ? 1 : 0;
