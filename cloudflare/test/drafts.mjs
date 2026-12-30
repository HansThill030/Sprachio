import assert from 'node:assert/strict';
import { once } from 'node:events';
import { eu, local } from '../web/app/nucleo.js';
import { apaga, busca, esquece, guarda, pendentes, sobe } from '../web/app/rascunho.js';

const window = new EventTarget();
globalThis.addEventListener = window.addEventListener.bind(window);
globalThis.removeEventListener = window.removeEventListener.bind(window);
globalThis.document = new EventTarget();
const data = Object.create(null);
let aceitaGravacao = true;
Object.defineProperty(globalThis, 'localStorage', { value: Object.assign(data, {
  getItem: key => data[key] ?? null,
  setItem(key, value) { if (!aceitaGravacao) throw new Error('storage is full'); data[key] = value; },
  removeItem: key => delete data[key]
}) });
eu.id = 'aluno-teste';
const chave = 'texto:livre', gravado = '2026-01-03T10:00:00.000Z';
const rascunho = texto => ({ texto, titulo: 'Meu teste', dados: {} });
const recibo = () => Response.json({ em: gravado });
const gravacoes = new EventTarget(), enviados = [];
const estados = [], editor = guarda(chave, (...args) => estados.push(args));

try {
  globalThis.fetch = (_, request) => new Promise(resolve => {
    enviados.push({ valor: JSON.parse(request.body), resolve });
    gravacoes.dispatchEvent(new Event('enviado'));
  });
  editor.por(rascunho('Texto inicial'));
  const primeiro = editor.agora();
  editor.por(rascunho('Texto mais recente'));
  const segundo = editor.agora(), global = sobe();
  assert.equal(enviados.length, 1, 'editor and reconnect share one in-flight write');
  const novoEnvio = once(gravacoes, 'enviado');
  enviados[0].resolve(recibo());
  await novoEnvio;
  assert.equal(enviados[1].valor.texto, 'Texto mais recente');
  assert.equal(estados.length, 0, 'an earlier receipt does not mark the latest version saved');
  enviados[1].resolve(recibo());
  assert.deepEqual(await Promise.all([primeiro, segundo, global]), [true, true, 0]);
  assert.equal(local.ler(chave).falta, false);

  const correcoes = 'correcao:fixture', atualiza = guarda(correcoes, () => {}, undefined, '2026-01-03T09:00:00.000Z');
  atualiza.por({ valor: { geral: 'Versão escolhida' } });
  const confirma = atualiza.agora(), reaberto = guarda(correcoes, () => {});
  enviados.at(-1).resolve(recibo());
  assert.equal(await confirma, true);
  reaberto.por({ valor: { geral: 'Continuação da versão escolhida' } });
  const confirmaReaberto = reaberto.agora();
  assert.equal(enviados.at(-1).valor.base, gravado, 'a new editor uses the receipt for the exact revision it adopted');
  enviados.at(-1).resolve(recibo());
  assert.equal(await confirmaReaberto, true);
  atualiza.para(); reaberto.para(); local.tirar(correcoes);

  globalThis.fetch = async () => { throw new Error('offline'); };
  aceitaGravacao = false;
  editor.por(rascunho('Texto durante a falha de armazenamento'));
  assert.equal(await editor.agora(), false);
  assert.equal((await busca('livre')).texto, 'Texto durante a falha de armazenamento');
  assert.equal(estados.at(-1)[1], 'erro', 'volatile text must not be presented as saved offline');
  assert.deepEqual(pendentes(), [chave], 'the pending volatile draft is counted before sign-out');
  eu.id = 'outro-aluno';
  assert.deepEqual(pendentes(), []);
  eu.id = 'aluno-teste';

  aceitaGravacao = true;
  globalThis.fetch = async () => Response.json({});
  assert.equal(await editor.agora(), false, 'a successful HTTP status without a receipt is insufficient');
  assert.equal(local.ler(chave).falta, true);
  await assert.rejects(apaga('livre'), { codigo: 'draft_delete_unconfirmed' });
  assert.equal(local.ler(chave).texto, 'Texto durante a falha de armazenamento');

  globalThis.fetch = () => new Promise(resolve => enviados.push({ resolve }));
  const envio = editor.agora();
  esquece('livre');
  enviados.at(-1).resolve(recibo());
  await envio;
  assert.equal(local.ler(chave), null, 'a late receipt does not recreate a removed copy');

  // The page after the editor asks for the text while its first save is still on the way.
  let grava, pergunta = 0;
  globalThis.fetch = url => new Promise(resolve => { if (url.endsWith('escrito-guardar')) grava = resolve; else { pergunta++; resolve(Response.json(null)); } });
  const novo = guarda(chave, () => {});
  novo.por(rascunho('Erste Sätze')); const subindo = novo.agora(), lido = busca('livre');
  await new Promise(r => setTimeout(r, 20)); assert.equal(pergunta, 0, 'the site is asked only after the save has landed');
  globalThis.fetch = async () => Response.json({ titulo: 'x', dados: {}, texto: 'Erste Sätze', atualizado_em: gravado });
  grava(recibo()); await subindo; assert.equal((await lido).texto, 'Erste Sätze', 'and the words are still here');

  // Drawing the same text again stops the clock and the listeners of the one before.
  let pedidos = 0; globalThis.fetch = async () => { pedidos++; throw new Error('offline'); };
  novo.por(rascunho('Zweite Sätze')); const outro = guarda(chave, () => {}); await new Promise(r => setTimeout(r, 20));
  pedidos = 0; window.dispatchEvent(new Event('online')); await new Promise(r => setTimeout(r, 20));
  assert.equal(pedidos, 1, 'one editor answers, not two');
  let relogios = 0; const vero = globalThis.setTimeout; globalThis.setTimeout = (...a) => { relogios++; return vero(...a); };
  novo.por(rascunho('Zu spät')); globalThis.setTimeout = vero; assert.equal(relogios, 0, 'an editor that was left starts no clock');
  outro.para();
} finally {
  editor.para();
}
console.log('PASS draft serialization, receipts, failed device storage, account isolation and deletion');
