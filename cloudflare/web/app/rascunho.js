// A text being written. First this device, then the server; the newest one wins when the page opens.
import { h, eu, app, local, palavras, plural, hora, quando, saida, novoId, troca, por, Falha } from './nucleo.js';
import { aviso, botao, acoes, apoio, diz } from './pecas.js';

// Which device wrote a version: a newer one from another device is shown, never written over.
let este = null, dono = null;
function aparelho() {
  if (dono !== eu.id) { dono = eu.id; este = null; }
  return este ||= local.ler('aparelho') || (local.por('aparelho', este = novoId()), este);
}
export const origem = (chave, base = local.ler('texto:' + chave)?.base ?? null) => ({ aparelho: aparelho(), base, revisao: novoId() });
function envia(k, v) {
  if (k.startsWith('versao:')) return app('versao-guardar', { id: k.slice(7), chave: v.chave, texto: v.texto });
  if (k.startsWith('correcao:')) return app('correcao-guardar', { id: k.slice(9), correcao: v.valor, ...origem(k, v.base ?? null) });
  if (k.startsWith('texto:')) return app('escrito-guardar', { chave: k.slice(6), titulo: v.titulo, dados: v.dados, texto: v.texto, aparelho: aparelho(), base: v.base ?? null, revisao: v.revisao ?? novoId(), anterior: v.anterior });
  throw new Falha(400, 'invalid_draft');
}
// A copy without a revision (a new exam, or one kept by an older page) gets it before anybody goes on from it.
function comRevisao(k) {
  const v = local.ler(k);
  if (!v || v.revisao || k.startsWith('versao:')) return v;
  const novo = { ...v, revisao: novoId() };
  local.por(k, novo);
  return novo;
}
const revisao = v => v?.revisao;
const fila = (conta, chave) => conta + ':' + chave;
const enviando = new Map();
function sobeChave(k) {
  const conta = eu.id, id = fila(conta, k);
  if (enviando.has(id)) return enviando.get(id);
  const pronto = (async () => {
    let recibo = null, v, atual;
    while (conta === eu.id && (atual = comRevisao(k))?.falta) {
      // An answer that got lost: the same text goes again first. Only its receipt tells which version to go on from.
      v = atual.semRecibo ?? atual;
      if (!atual.semRecibo && !k.startsWith('versao:')) local.por(k, { ...atual, semRecibo: v });
      try { recibo = await envia(k, v); }
      catch (e) {
        atual = conta === eu.id && local.ler(k);
        if (atual && e.status >= 400 && e.status < 500) local.por(k, { ...atual, semRecibo: undefined });
        if (e.codigo === 'conflict' && atual?.falta && revisao(atual) !== revisao(v)) continue;
        throw e;
      }
      if (k.startsWith('versao:')) {
        if (recibo?.ok !== true) throw new Falha(502, 'draft_unconfirmed');
        if (conta === eu.id) local.tirar(k);
        return recibo;
      }
      if (typeof recibo?.em !== 'string' || !Number.isFinite(Date.parse(recibo.em))) throw new Falha(502, 'draft_unconfirmed');
      if (conta !== eu.id) break;
      atual = local.ler(k);
      if (atual && revisao(atual) === revisao(v)) local.por(k, { ...atual, falta: false, base: recibo.em, semRecibo: undefined });
      else if (atual?.falta) local.por(k, { ...atual, semRecibo: undefined, ...((atual.editor === v.editor || atual.anterior === revisao(v)) && atual.base === v.base ? { base: recibo.em } : {}) });
    }
    return recibo;
  })().finally(() => enviando.delete(id));
  enviando.set(id, pronto);
  return pronto;
}
// What has not reached the server yet. Returns how many are still missing.
let subindo = null;
export const pendentes = () => local.chaves().filter(k => local.ler(k)?.falta);
export function sobe() {
  return subindo ||= (async () => {
    const conta = eu.id;
    for (const k of pendentes()) {
      if (conta !== eu.id) break;
      try { await sobeChave(k); } catch { /* still pending */ }
    }
    return conta === eu.id ? pendentes().length : 0;
  })().finally(() => { subindo = null; });
}
// The copy to go on with: { titulo, dados, texto } or null. With `outra` when both devices have something new.
export async function busca(chave) {
  const k = 'texto:' + chave;
  let s = null;
  await aguardaRascunho(chave); // a save on its way: asked before it lands, the site would answer with the older text
  try { s = await app('escrito', { chave }); }
  catch (e) { const c = local.ler(k); if (!(e instanceof Falha) || !e.rede || !c) throw e; return c; }
  const c = local.ler(k);
  const v = s && { titulo: s.titulo, dados: s.dados, texto: s.texto, em: s.atualizado_em, base: s.atualizado_em };
  if (c?.falta) return v && v.base !== c.base && s.texto !== c.texto && !(c.semRecibo && c.semRecibo.revisao === s.dados?.revisao) ? { ...c, outra: v } : c;
  if (c && v?.base === c.base) return c;
  if (v) local.por('texto:' + chave, { ...v, falta: false }); else esquece(chave); // delivered or thrown away elsewhere
  return v;
}
// A pending teacher's correction can also conflict with the current server version.
export const brigam = (k, em) => { const c = local.ler(k); return !!c?.falta && !!em && em !== c.base; };
// Preserve an outstanding copy after a confirmed submission, including a different text from this tab.
export async function sobra(chave, entregue, guarda_ = chave) {
  const k = 'texto:' + chave, r = local.ler(k);
  if (!r) return;
  if (r.texto !== entregue && !await separa(guarda_, r.texto)) return;
  if (revisao(local.ler(k)) === revisao(r)) esquece(chave);
}
export function esquece(chave, texto) {
  const k = 'texto:' + chave;
  if (texto === undefined || local.ler(k)?.texto === texto) local.tirar(k);
}
const aguardaRascunho = chave => enviando.get(fila(eu.id, 'texto:' + chave))?.catch(() => {});
// Before a text is finished: the last words go up, so that the site drops this draft and not an older one.
export const confirmaRascunho = chave => sobeChave('texto:' + chave).catch(() => {});
// The start page knows every draft of the site. A copy here that the site no longer has was finished or thrown away elsewhere.
export function arruma(escritos) {
  if (escritos.length >= 30) return; // the list may go on
  for (const k of local.chaves()) {
    const v = k.startsWith('texto:') && local.ler(k);
    if (v && !v.falta && !(Date.now() - Date.parse(v.base) < 60000) && !escritos.some(r => 'texto:' + r.chave === k)) local.tirar(k);
  }
}
export async function apaga(chave, base) {
  const k = 'texto:' + chave;
  await aguardaRascunho(chave);
  const v = local.ler(k), resposta = await app('escrito-apagar', { chave, ...origem(chave, base) });
  if (resposta?.ok !== true) throw new Falha(502, 'draft_delete_unconfirmed');
  if (revisao(local.ler(k)) === revisao(v)) esquece(chave);
}

// Keeps a value: at once here, some seconds later on the server. `estado` tells the page in words.
const abertas = new Map();
export function guarda(k, estado, briga, base0, outraAba) {
  abertas.get(k)?.(); // the same text drawn again on this page: the one before stops
  const editor = novoId();
  const inicial = comRevisao(k);
  let base = inicial?.base ?? base0, anterior = inicial?.revisao;
  let relogio, vivo = true, parado = false, encerrado = false, minha = null;
  const sobeEste = async () => {
    clearTimeout(relogio); relogio = null;
    if (encerrado) return true;
    const salvo = local.ler(k);
    if (!salvo?.falta) {
      if (vivo && salvo?.editor === editor && salvo.base) estado('Guardado às ' + hora(salvo.base), 'ok');
      return true;
    }
    if (parado) return false;
    try {
      const recibo = await sobeChave(k), agora = local.ler(k);
      if (vivo && agora && (agora.editor === editor || agora.revisao === anterior) && !agora.falta && recibo) estado('Guardado às ' + hora(recibo.em), 'ok');
      return true;
    } catch (e) {
      if (!vivo || !local.ler(k)?.falta) return false;
      const duravel = local.persistiu(k), avisoAqui = duravel ? 'Guardado só neste aparelho' : 'Ainda não guardado. Não feche esta página.';
      if (parado) return false;
      if (e.codigo === 'conflict' && briga) {
        parado = true;
        estado(avisoAqui, 'erro');
        if (await briga() !== false) return false;
        parado = false;
      }
      if (e.status === 401) { estado(avisoAqui + ' Entre de novo para continuar.', 'erro'); return false; }
      estado(e.rede && duravel ? 'Guardado neste aparelho às ' + hora(Date.now()) : avisoAqui, e.rede && duravel ? 'offline' : 'erro');
      clearTimeout(relogio);
      relogio = setTimeout(sobeEste, 20000);
      return false;
    }
  };
  const volta = () => sobeEste(), some = () => { if (document.visibilityState === 'hidden') sobeEste(); };
  // The same text open in two tabs: the one behind follows, so that it never writes an old text over the new one.
  const ouve = ev => { if (ev.key === 'sprachio:' + eu.id + ':' + k && ev.newValue) outraAba?.(JSON.parse(ev.newValue)); };
  addEventListener('online', volta); addEventListener('storage', ouve); document.addEventListener('visibilitychange', some);
  const para = () => { vivo = false; clearTimeout(relogio); removeEventListener('online', volta); removeEventListener('storage', ouve); document.removeEventListener('visibilitychange', some); if (abertas.get(k) === larga) abertas.delete(k); saida.limpar = saida.limpar.filter(f => f !== larga); };
  const larga = () => { para(); sobeEste(); };
  abertas.set(k, larga); saida.limpar.push(larga);
  return {
    por(v) {
      if (encerrado) return;
      const atual = local.ler(k), segue = atual?.editor === editor || atual?.revisao === anterior;
      if (atual?.editor === editor || anterior && atual?.revisao === anterior && !atual.falta) base = atual.base;
      // Another tab wrote here and this one did not hear of it: its words stay among the kept versions.
      if (atual?.falta && !segue) separa(k.replace('texto:', ''), atual.texto ?? JSON.stringify(atual.valor));
      local.por(k, { ...v, base, anterior, editor, revisao: minha = novoId(), em: new Date().toISOString(), falta: true, semRecibo: segue ? atual?.semRecibo : undefined });
      if (vivo && !relogio) relogio = setTimeout(sobeEste, 5000);
    },
    // The person has chosen between two versions: from here on this is the base.
    segue(novaBase) {
      parado = false; base = novaBase; anterior = undefined;
      const atual = local.ler(k);
      if (atual?.editor === editor) local.por(k, { ...atual, base, anterior });
    },
    adota(v) { base = v.base; anterior = v.revisao; minha = null; },
    // Two tabs in the same instant: the other one wrote without having seen what was written here.
    cruzou: v => !!minha && v.editor !== editor && v.anterior !== minha,
    pausa() { parado = true; },
    agora: sobeEste, para: () => { encerrado = true; para(); }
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
  try { if ((await envia(k, v))?.ok === true) return true; } catch { /* neither copy was saved */ }
  diz('Não deu para guardar a outra versão. Nada mudou.'); return false;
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
  return h('div', { class: 've-pilha' }, aviso('atencao', 'Este texto também mudou em outro aparelho ou aba', 'Compare e escolha. O que ficar de fora continua em Versões guardadas por 30 dias.', { fala: true }),
    compara(mostra(agora()), mostra(outra), 'Esta página', 'Outro aparelho ou aba', lang),
    acoes(botao('Ficar com este', segue), botao('Usar o outro', () => troca_(outra)), botao('Juntar os dois', () => troca_(une(agora(), outra), true))));
}

// The writing field, with count and state. Browser corrections are off: the text has to be the pupil's own.
export function editor({ chave, titulo, dados = {}, texto = '', min = 0, rotulo = 'Seu texto', altura = 12, muda, outra, trava }) {
  const id = 'texto', conta = h('span', { id: id + '-conta' }), estado = h('span', { role: 'status', class: 've-guardado' }), faixa = avisoOffline();
  const e = h('textarea', { id, lang: 'de', rows: altura, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'sentences', autocomplete: 'off', maxlength: 20000, 'aria-describedby': id + '-conta', 'data-gramm': 'false', value: texto });
  const contar = () => { const n = palavras(e.value); conta.textContent = plural(n, 'palavra', 'palavras') + (min ? ' · mínimo ' + min : ''); return n; };
  let extra = dados, fechado = false;
  const lugar = h('div', { hidden: true });
  const poeTexto = t => { e.value = t; contar(); poe(); g.agora(); muda?.(t); };
  const guardadas = versoes({ chave, agora: () => e.value, usa: poeTexto });
  const briga = async v => {
    if (!v) { const s = await app('escrito', { chave }).catch(() => null); if (!s) return false; v = { ...s, base: s.atualizado_em }; }
    if (lugar.hidden) { lugar.hidden = false; fechado = e.readOnly; if (trava) e.readOnly = true; }
    troca(lugar, duas({ chave, agora: () => e.value, outra: v.texto, usa(t, junto) { e.value = t; if (!junto) extra = v.dados; },
      async segue() { lugar.hidden = true; lugar.replaceChildren(); e.readOnly = fechado; g.segue(v.base); contar(); poe(); e.focus(); await g.agora(); guardadas.ve(); } }));
  };
  const outraAba = v => { if (g.cruzou(v) && !v.texto.startsWith(e.value)) separa(chave, e.value).then(guardadas.ve); g.adota(v); extra = v.dados; if (v.texto !== e.value) { e.value = v.texto; contar(); } };
  const g = guarda('texto:' + chave, (t, como) => { estado.textContent = t; faixa.hidden = como !== 'offline'; }, briga, undefined, outraAba);
  const poe = () => g.por({ titulo, dados: extra, texto: e.value });
  e.addEventListener('input', () => { contar(); poe(); estado.textContent = 'Guardando…'; muda?.(e.value); });
  e.addEventListener('blur', () => g.agora());
  contar();
  if (outra) { g.pausa(); briga(outra); }
  const raiz = h('div', { class: 've-pilha' }, faixa, lugar, h('div', { class: 've-campo' }, h('label', { for: id }, rotulo), e, h('div', { class: 've-conta' }, conta, estado)));
  return {
    raiz, guardadas: guardadas.raiz, entrada: e, palavras: () => palavras(e.value), texto: () => e.value, agora: g.agora, para: g.para, faixa,
    emDisputa: () => !lugar.hidden,
    escolhaPendente() {
      if (lugar.hidden) return false;
      lugar.querySelector('button')?.focus();
      return true;
    },
    // The site has another version of this text: both side by side, and the person chooses.
    async disputa() { if (await briga() !== false) g.pausa(); },
    dados(novo) { extra = { ...extra, ...novo }; poe(); }
  };
}
