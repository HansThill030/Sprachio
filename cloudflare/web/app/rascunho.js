// A text being written. First this device, then the server; the newest one wins when the page opens.
import { h, eu, app, local, palavras, plural, hora, saida, Falha } from './nucleo.js';
import { aviso } from './pecas.js';

const EXTRA = new Map(); // key -> how to send it (feedback uses another route)
export const enviaPor = (chave, f) => EXTRA.set(chave, f);
async function envia(k, v) {
  if (EXTRA.has(k)) return EXTRA.get(k)(v.valor);
  if (k.startsWith('texto:')) return app('escrito-guardar', { chave: k.slice(6), titulo: v.titulo, dados: v.dados, texto: v.texto });
  return null;
}
// What has not reached the server yet. Returns how many are still missing.
let subindo = null;
export const pendentes = () => local.chaves().filter(k => local.ler(k)?.falta);
export function sobe() {
  return subindo ||= (async () => {
    let faltam = 0;
    for (const k of pendentes()) { const v = local.ler(k); try { await envia(k, v); if (local.ler(k)?.em === v.em) local.por(k, { ...v, falta: false }); } catch { faltam++; } }
    return faltam;
  })().finally(() => { subindo = null; });
}
// Newest of the two copies: { titulo, dados, texto } or null.
export async function busca(chave) {
  const c = local.ler('texto:' + chave);
  let s = null;
  try { s = await app('escrito', { chave }); } catch (e) { if (!(e instanceof Falha) || !e.rede) throw e; if (!c) throw e; return c; }
  if (c && (c.falta || !s || c.em >= s.atualizado_em)) return c;
  return s ? { titulo: s.titulo, dados: s.dados, texto: s.texto, em: s.atualizado_em } : null;
}
export const esquece = chave => { local.tirar('texto:' + chave); };
export async function apaga(chave) { esquece(chave); await app('escrito-apagar', { chave }).catch(() => {}); }

// Keeps a value: at once here, some seconds later on the server. `estado` tells the page in words.
export function guarda(k, estado) {
  let relogio, ultimo = null, vivo = true, erroAqui = false;
  const sobeEste = async () => {
    clearTimeout(relogio); relogio = null;
    const v = local.ler(k) || ultimo;
    if (!v?.falta) return true;
    try {
      await envia(k, v);
      const agora = local.ler(k) || ultimo;
      if (agora?.em === v.em) { ultimo = { ...v, falta: false }; local.por(k, ultimo); }
      if (vivo) estado('Guardado às ' + hora(Date.now()), 'ok');
      return true;
    } catch (e) {
      if (vivo) estado(e.rede ? 'Guardado neste aparelho às ' + hora(Date.now()) : erroAqui ? 'Ainda não guardado. Não feche esta página.' : 'Guardado só neste aparelho', e.rede ? 'offline' : 'erro');
      relogio = setTimeout(sobeEste, 20000);
      return false;
    }
  };
  const volta = () => sobeEste(), some = () => { if (document.visibilityState === 'hidden') sobeEste(); };
  addEventListener('online', volta); document.addEventListener('visibilitychange', some);
  const para = () => { vivo = false; clearTimeout(relogio); removeEventListener('online', volta); document.removeEventListener('visibilitychange', some); };
  saida.limpar.push(() => { para(); sobeEste(); });
  return {
    por(v) { ultimo = { ...v, em: new Date().toISOString(), falta: true }; erroAqui = !local.por(k, ultimo); if (!relogio) relogio = setTimeout(sobeEste, 5000); },
    agora: sobeEste, para: () => { para(); ultimo = null; } // called when the text is delivered or thrown away: nothing may go up afterwards
  };
}
export const avisoOffline = () => h('div', { class: 've-offline', hidden: true }, aviso('atencao', 'Sem internet. Pode continuar.', 'Tudo fica guardado neste aparelho e sobe sozinho quando a internet voltar.', { fala: true, i: 'offline' }));

// The writing field, with count and state. Browser corrections are off: the text has to be the pupil's own.
export function editor({ chave, titulo, dados = {}, texto = '', min = 0, rotulo = 'Seu texto', altura = 12, muda }) {
  const id = 'texto', conta = h('span', { id: id + '-conta' }), estado = h('span', { role: 'status', class: 've-guardado' }), faixa = avisoOffline();
  const e = h('textarea', { id, lang: 'de', rows: altura, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'sentences', autocomplete: 'off', maxlength: 20000, 'aria-describedby': id + '-conta', 'data-gramm': 'false', value: texto });
  const contar = () => { const n = palavras(e.value); conta.textContent = plural(n, 'palavra', 'palavras') + (min ? ' · mínimo ' + min : ''); return n; };
  let extra = dados;
  const g = guarda('texto:' + chave, (t, como) => { estado.textContent = t; faixa.hidden = como !== 'offline'; });
  const poe = () => g.por({ titulo, dados: extra, texto: e.value });
  e.addEventListener('input', () => { contar(); poe(); estado.textContent = 'Guardando…'; muda?.(e.value); });
  e.addEventListener('blur', () => g.agora());
  contar();
  const raiz = h('div', { class: 've-pilha' }, faixa, h('div', { class: 've-campo' }, h('label', { for: id }, rotulo), e, h('div', { class: 've-conta' }, conta, estado)));
  return { raiz, entrada: e, palavras: () => palavras(e.value), texto: () => e.value, agora: g.agora, para: g.para, dados(novo) { extra = { ...extra, ...novo }; poe(); }, faixa };
}
