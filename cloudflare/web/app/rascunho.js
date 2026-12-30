// A text being written. First this device, then the server; the newest one wins when the page opens.
import { h, eu, app, local, palavras, plural, hora, quando, saida, novoId, troca, por, Falha } from './nucleo.js';
import { aviso, botao, acoes, apoio, diz } from './pecas.js';

// Which device wrote a version: a newer one from another device is shown, never written over.
let este = null;
const aparelho = () => este ||= local.ler('aparelho') || (local.por('aparelho', este = novoId()), este); // goes away with the person when they sign out
export const origem = chave => ({ aparelho: aparelho(), base: local.ler('texto:' + chave)?.base ?? null });
// One at a time, in the order they were written: an old text can never land after a newer one.
let fila = Promise.resolve();
const envia = (k, v) => fila = fila.catch(() => {}).then(() => manda(k, v));
async function manda(k, v) {
  if (k.startsWith('versao:')) return app('versao-guardar', { id: k.slice(7), chave: v.chave, texto: v.texto });
  if (k.startsWith('correcao:')) return app('correcao-guardar', { id: k.slice(9), correcao: v.valor, aparelho: aparelho(), base: v.base ?? null });
  if (k.startsWith('texto:')) return app('escrito-guardar', { chave: k.slice(6), titulo: v.titulo, dados: v.dados, texto: v.texto, aparelho: aparelho(), base: v.base ?? null });
  return null;
}
// What has not reached the server yet. Returns how many are still missing.
let subindo = null;
export const pendentes = () => local.chaves().filter(k => local.ler(k)?.falta);
export function sobe() {
  return subindo ||= (async () => {
    let faltam = 0;
    for (const k of pendentes()) { const v = local.ler(k); try { const r = await envia(k, v), a = local.ler(k); if (k.startsWith('versao:')) local.tirar(k); else if (a) local.por(k, { ...a, falta: a.em !== v.em, base: r?.em ?? a.base }); } catch { faltam++; } }
    return faltam;
  })().finally(() => { subindo = null; });
}
// The copy to go on with: { titulo, dados, texto } or null. With `outra` when both devices have something new.
export async function busca(chave) {
  const c = local.ler('texto:' + chave);
  let s = null;
  try { s = await app('escrito', { chave }); } catch (e) { if (!(e instanceof Falha) || !e.rede) throw e; if (!c) throw e; return c; }
  const v = s && { titulo: s.titulo, dados: s.dados, texto: s.texto, em: s.atualizado_em, base: s.atualizado_em };
  if (c?.falta) return v && v.base !== c.base && s.dados.de !== aparelho() && s.texto !== c.texto ? { ...c, outra: v } : c;
  if (c && v?.base === c.base) return c;
  if (v) local.por('texto:' + chave, { ...v, falta: false }); else esquece(chave); // delivered or thrown away elsewhere
  return v;
}
// The same question for a teacher's remarks: is there something newer from another device?
export const brigam = (k, em, de) => { const c = local.ler(k); return !!c?.falta && !!em && em !== c.base && !!de && de !== aparelho(); };
export const esquece = chave => { local.tirar('texto:' + chave); };
// The text was handed in. What this device still had, if it was another one, stays among the kept versions.
export async function sobra(chave, entregue, guarda_ = chave) {
  const r = await busca(chave).catch(() => null);
  if (r && (r.texto.trim() === entregue.trim() || await separa(guarda_, r.texto))) await apaga(chave);
}
export async function apaga(chave) { await fila.catch(() => {}); const o = origem(chave); esquece(chave); await app('escrito-apagar', { chave, ...o }).catch(() => {}); }

// Keeps a value: at once here, some seconds later on the server. `estado` tells the page in words.
export function guarda(k, estado, briga, base0) {
  let relogio, ultimo = null, vivo = true, erroAqui = false, parado = false;
  const sobeEste = async () => {
    clearTimeout(relogio); relogio = null;
    const v = local.ler(k) || ultimo;
    if (!v?.falta) { if (vivo && ultimo) estado('Guardado às ' + hora(Date.now()), 'ok'); return true; } // it went up with the others
    if (parado) return false;
    try {
      const r = await envia(k, v), agora = local.ler(k) || ultimo;
      if (agora) { ultimo = { ...agora, falta: agora.em !== v.em, base: r?.em ?? agora.base }; local.por(k, ultimo); }
      if (vivo) estado('Guardado às ' + hora(Date.now()), 'ok');
      return true;
    } catch (e) {
      if (e.codigo === 'conflict' && (ultimo || local.ler(k))?.base !== v.base) return sobeEste(); // sent before the person chose; the choice goes now
      if (e.codigo === 'conflict' && briga) { if (!vivo) return false; parado = true; estado('Guardado só neste aparelho', 'erro'); if (await briga() !== false) return false; parado = false; }
      if (e.status === 401) { if (vivo) estado('Guardado neste aparelho. Entre de novo para continuar.', 'erro'); return false; }
      if (vivo) estado(e.rede ? 'Guardado neste aparelho às ' + hora(Date.now()) : erroAqui ? 'Ainda não guardado. Não feche esta página.' : 'Guardado só neste aparelho', e.rede ? 'offline' : 'erro');
      if (vivo || erroAqui) relogio = setTimeout(sobeEste, 20000); // after leaving, what is on this device goes up with sobe(); a clock of its own could bring back a text already handed in
      return false;
    }
  };
  const volta = () => sobeEste(), some = () => { if (document.visibilityState === 'hidden') sobeEste(); };
  addEventListener('online', volta); document.addEventListener('visibilitychange', some);
  const para = () => { vivo = false; clearTimeout(relogio); removeEventListener('online', volta); document.removeEventListener('visibilitychange', some); };
  saida.limpar.push(() => { para(); sobeEste(); });
  return {
    por(v) { ultimo = { ...v, base: (ultimo || local.ler(k))?.base ?? base0, em: new Date().toISOString(), falta: true }; erroAqui = !local.por(k, ultimo); if (!relogio) relogio = setTimeout(sobeEste, 5000); },
    // The person has chosen between two versions: from here on this is the base.
    adota(v) { ultimo = v; }, // written by another tab of this device
    segue(base) { parado = false; ultimo = { ...(ultimo || local.ler(k)), base }; local.por(k, ultimo); },
    agora: sobeEste, para: () => { para(); ultimo = null; erroAqui = false; } // called when the text is delivered or thrown away: nothing may go up afterwards
  };
}
export const avisoOffline = () => h('div', { class: 've-offline', hidden: true }, aviso('atencao', 'Sem internet. Pode continuar.', 'Tudo fica guardado neste aparelho e sobe sozinho quando a internet voltar.', { fala: true, i: 'offline' }));

/* ---------- Two versions of one text: nothing that was written is thrown away by a choice ---------- */
// What both have, in order: [piece, side], side 0 in both, 1 only in a, 2 only in b.
function partes(a, b) {
  const saiu = []; let i = 0, n = a.length, m = b.length;
  while (i < n && i < m && a[i] === b[i]) saiu.push([a[i++], 0]);
  const fim = []; while (n > i && m > i && a[n - 1] === b[m - 1]) { fim.unshift([a[--n], 0]); m--; }
  const N = n - i, M = m - i, t = N * M > 4e6 ? null : new Uint16Array((N + 1) * (M + 1)), W = M + 1; // shortcut: two long texts with nothing alike count as all different
  if (t) for (let x = N - 1; x >= 0; x--) for (let y = M - 1; y >= 0; y--) t[x * W + y] = a[i + x] === b[i + y] ? t[(x + 1) * W + y + 1] + 1 : Math.max(t[(x + 1) * W + y], t[x * W + y + 1]);
  let x = 0, y = 0;
  while (x < N || y < M) {
    if (t && x < N && y < M && a[i + x] === b[i + y]) { saiu.push([a[i + x++], 0]); y++; }
    else if (x < N && (!t || y >= M || t[(x + 1) * W + y] >= t[x * W + y + 1])) saiu.push([a[i + x++], 1]);
    else saiu.push([b[i + y++], 2]);
  }
  return saiu.concat(fim);
}
const PALAVRA = /[^\s]+|\s+/g, FRASE = /[^.!?\n]+[.!?]*[^\S\n]*|[.!?]+[^\S\n]*|\n+/g;
const LONGO = 'Juntos, os dois passam do tamanho máximo. Escolha um.';
// Every sentence of both, once, in order. What differs stands one after the other, for the person to tidy up.
export function junta(a, b) {
  let saiu = '';
  const so = s => s.match(FRASE)?.map(x => x.replace(/[^\S\n]+$/, '')).filter(Boolean) || [];
  for (const [x] of partes(so(a), so(b))) saiu += (saiu && !/\n$/.test(saiu) && !/^\n/.test(x) ? ' ' : '') + x;
  return saiu.length > 20000 ? null : saiu;
}
// Side by side; what only one of them has is marked, and counted in words for who does not see the mark.
function compara(a, b, nomeA, nomeB, lang = 'de') {
  const p = partes(a.match(PALAVRA) || [], b.match(PALAVRA) || []);
  const lado = (nome, n) => { const t = h('p', { lang, class: 've-leitura ve-papel ve-versao', tabindex: '0', role: 'group', 'aria-label': nome }); let so = 0, junto = ''; const solta = () => { if (junto) por(t, [h('mark', null, junto)]); junto = ''; };
    for (const [x, de] of p) { if (de && de !== n) continue; if (de && x.trim()) { junto += x; so++; } else if (junto && !x.trim()) junto += x; else { const e = junto.match(/\s+$/)?.[0] || ''; junto = junto.trimEnd(); solta(); por(t, [e, x]); } }
    solta();
    return h('div', { class: 've-pilha' }, h('p', { class: 've-parte', 'aria-hidden': 'true' }, nome), t.firstChild ? t : apoio('Vazio'), apoio(so ? plural(so, 'palavra só aqui', 'palavras só aqui') : 'Nada que falte no outro')); };
  return h('div', { class: 've-lado-a-lado' }, lado(nomeA, 1), lado(nomeB, 2));
}
// Puts a text aside before it leaves the screen. False: neither this device nor the server took it, so nothing may change.
export async function separa(chave, texto) {
  if (!texto.trim()) return true;
  const k = 'versao:' + novoId(), v = { chave, texto, em: new Date().toISOString(), falta: true };
  if (local.por(k, v)) { sobe(); return true; }
  try { await envia(k, v); return true; } catch { diz('Não deu para guardar a outra versão. Nada mudou.'); return false; }
}
/* `agora()` is the text on screen and `usa(texto)` puts another one there; `mostra` turns a stored text into words, `une` joins two.
   Without `usa` the page only shows. */
export function versoes({ chave, agora, usa, mostra = t => t, une = junta, lang }) {
  const lugar = h('details', { class: 've-enunciado ve-versoes', hidden: true });
  const poe = async (texto, dito) => { const antes = agora(); if (texto === null) return diz(LONGO); if (texto !== antes && !await separa(chave, antes)) return; usa(texto); diz(dito); lugar.open = false; await ve(); };
  const uma = v => {
    const dentro = h('div', { class: 've-pilha' }), d = h('details', { ontoggle() {
      if (!d.open) return dentro.replaceChildren();
      troca(dentro, compara(mostra(v.texto), mostra(agora()), 'Guardada', usa ? 'Texto de agora' : 'Texto entregue', lang),
        usa ? acoes(botao('Voltar a esta versão', () => poe(v.texto, 'Versão recuperada. O texto de antes está em Versões guardadas.')), botao('Juntar com o texto de agora', () => poe(une(agora(), v.texto), 'Textos juntos. Releia e tire o que sobrou.'))) : null);
    } }, h('summary', null, 'De ' + quando(v.em) + ', ' + plural(palavras(mostra(v.texto)), 'palavra', 'palavras')), dentro);
    return h('li', null, d);
  };
  const ve = async () => {
    const daqui = local.chaves().filter(k => k.startsWith('versao:')).map(k => ({ id: k.slice(7), ...local.ler(k) })).filter(v => v.chave === chave);
    let l = await app('versoes', { chave }).catch(() => []);
    l = [...daqui.filter(v => !l.some(x => x.id === v.id)), ...l].filter((v, i, t) => mostra(v.texto) !== mostra(agora()) && t.findIndex(x => x.texto === v.texto) === i);
    lugar.hidden = !l.length;
    troca(lugar, h('summary', null, 'Versões guardadas (' + l.length + ')'), h('div', { class: 've-pilha' }, apoio('Textos seus que ficaram de fora. Somem depois de 30 dias.'), h('ul', { class: 've-lista' }, l.map(uma))));
  };
  ve();
  return { raiz: lugar, ve };
}
// Both devices have something new. All three answers keep the text that was not chosen.
export function duas({ chave, agora, outra, segue, usa, mostra = t => t, une = junta, lang }) {
  const troca_ = async (texto, junto) => { if (texto === null) return diz(LONGO); if (await separa(chave, agora())) { usa(texto, junto); segue(); } };
  return h('div', { class: 've-pilha' }, aviso('atencao', 'Este texto também mudou em outro aparelho', 'Compare e escolha. O que ficar de fora continua em Versões guardadas por 30 dias.', { fala: true }),
    compara(mostra(agora()), mostra(outra), 'Este aparelho', 'Outro aparelho', lang),
    acoes(botao('Ficar com este', segue), botao('Usar o outro', () => troca_(outra)), botao('Juntar os dois', () => troca_(une(agora(), outra), true))));
}

// The writing field, with count and state. Browser corrections are off: the text has to be the pupil's own.
export function editor({ chave, titulo, dados = {}, texto = '', min = 0, rotulo = 'Seu texto', altura = 12, muda, outra }) {
  const id = 'texto', conta = h('span', { id: id + '-conta' }), estado = h('span', { role: 'status', class: 've-guardado' }), faixa = avisoOffline();
  const e = h('textarea', { id, lang: 'de', rows: altura, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'sentences', autocomplete: 'off', maxlength: 20000, 'aria-describedby': id + '-conta', 'data-gramm': 'false', value: texto });
  const contar = () => { const n = palavras(e.value); conta.textContent = plural(n, 'palavra', 'palavras') + (min ? ' · mínimo ' + min : ''); return n; };
  let extra = dados;
  const lugar = h('div', { hidden: true });
  const poeTexto = t => { e.value = t; contar(); poe(); g.agora(); muda?.(t); };
  const guardadas = versoes({ chave, agora: () => e.value, usa: poeTexto });
  const briga = async v => {
    if (!v) { const s = await app('escrito', { chave }).catch(() => null); if (!s) return false; v = { ...s, base: s.atualizado_em }; }
    lugar.hidden = false;
    troca(lugar, duas({ chave, agora: () => e.value, outra: v.texto, usa(t, junto) { e.value = t; if (!junto) extra = v.dados; },
      async segue() { lugar.hidden = true; lugar.replaceChildren(); g.segue(v.base); contar(); poe(); e.focus(); await g.agora(); guardadas.ve(); } }));
  };
  const g = guarda('texto:' + chave, (t, como) => { estado.textContent = t; faixa.hidden = como !== 'offline'; }, briga);
  const poe = () => g.por({ titulo, dados: extra, texto: e.value });
  e.addEventListener('input', () => { contar(); poe(); estado.textContent = 'Guardando…'; muda?.(e.value); });
  e.addEventListener('blur', () => g.agora());
  contar();
  if (outra) briga(outra);
  // The same text open in two tabs: the one behind follows, so that it never writes an old text over the new one.
  const outraAba = ev => { if (ev.key !== 'sprachio:' + eu.id + ':texto:' + chave || !ev.newValue) return; const v = JSON.parse(ev.newValue); g.adota(v); extra = v.dados; if (v.texto !== e.value) { e.value = v.texto; contar(); } };
  addEventListener('storage', outraAba); saida.limpar.push(() => removeEventListener('storage', outraAba));
  const raiz = h('div', { class: 've-pilha' }, faixa, lugar, h('div', { class: 've-campo' }, h('label', { for: id }, rotulo), e, h('div', { class: 've-conta' }, conta, estado)));
  return { raiz, guardadas: guardadas.raiz, entrada: e, palavras: () => palavras(e.value), texto: () => e.value, agora: g.agora, para: g.para, dados(novo) { extra = { ...extra, ...novo }; poe(); }, faixa };
}
