// A text being written. First this device, then the server; the newest one wins when the page opens.
import { h, eu, app, local, palavras, plural, hora, saida, novoId, troca, Falha } from './nucleo.js';
import { aviso, botao, acoes, alemao } from './pecas.js';

// Which device wrote a version: a newer one from another device is shown, never written over.
let este = null;
const aparelho = () => este ||= local.ler('aparelho') || (local.por('aparelho', este = novoId()), este); // goes away with the person when they sign out
export const origem = chave => ({ aparelho: aparelho(), base: local.ler('texto:' + chave)?.base ?? null });
const EXTRA = new Map(); // key -> how to send it (feedback uses another route)
export const enviaPor = (chave, f) => EXTRA.set(chave, f);
async function envia(k, v) {
  if (EXTRA.has(k)) return EXTRA.get(k)(v.valor);
  if (k.startsWith('texto:')) return app('escrito-guardar', { chave: k.slice(6), titulo: v.titulo, dados: v.dados, texto: v.texto, aparelho: aparelho(), base: v.base ?? null });
  return null;
}
// What has not reached the server yet. Returns how many are still missing.
let subindo = null;
export const pendentes = () => local.chaves().filter(k => local.ler(k)?.falta);
export function sobe() {
  return subindo ||= (async () => {
    let faltam = 0;
    for (const k of pendentes()) { const v = local.ler(k); try { const r = await envia(k, v), a = local.ler(k); if (a) local.por(k, { ...a, falta: a.em !== v.em, base: r?.em ?? a.base }); } catch { faltam++; } }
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
export const esquece = chave => { local.tirar('texto:' + chave); };
export async function apaga(chave) { const o = origem(chave); esquece(chave); await app('escrito-apagar', { chave, ...o }).catch(() => {}); }

// Keeps a value: at once here, some seconds later on the server. `estado` tells the page in words.
export function guarda(k, estado, briga) {
  let relogio, ultimo = null, vivo = true, erroAqui = false, parado = false;
  const sobeEste = async () => {
    clearTimeout(relogio); relogio = null;
    const v = local.ler(k) || ultimo;
    if (!v?.falta) return true;
    if (parado) return false;
    try {
      const r = await envia(k, v), agora = local.ler(k) || ultimo;
      if (agora) { ultimo = { ...agora, falta: agora.em !== v.em, base: r?.em ?? agora.base }; local.por(k, ultimo); }
      if (vivo) estado('Guardado às ' + hora(Date.now()), 'ok');
      return true;
    } catch (e) {
      if (e.codigo === 'conflict' && briga) { if (!vivo) return false; parado = true; estado('Guardado só neste aparelho', 'erro'); if (await briga() !== false) return false; parado = false; }
      if (e.status === 401) { if (vivo) estado('Guardado neste aparelho. Entre de novo para continuar.', 'erro'); return false; }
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
    por(v) { ultimo = { ...v, base: (ultimo || local.ler(k))?.base, em: new Date().toISOString(), falta: true }; erroAqui = !local.por(k, ultimo); if (!relogio) relogio = setTimeout(sobeEste, 5000); },
    // The person has chosen between two versions: from here on this is the base.
    segue(base) { parado = false; ultimo = { ...(ultimo || local.ler(k)), base }; local.por(k, ultimo); },
    agora: sobeEste, para: () => { para(); ultimo = null; } // called when the text is delivered or thrown away: nothing may go up afterwards
  };
}
export const avisoOffline = () => h('div', { class: 've-offline', hidden: true }, aviso('atencao', 'Sem internet. Pode continuar.', 'Tudo fica guardado neste aparelho e sobe sozinho quando a internet voltar.', { fala: true, i: 'offline' }));

// The writing field, with count and state. Browser corrections are off: the text has to be the pupil's own.
export function editor({ chave, titulo, dados = {}, texto = '', min = 0, rotulo = 'Seu texto', altura = 12, muda, outra }) {
  const id = 'texto', conta = h('span', { id: id + '-conta' }), estado = h('span', { role: 'status', class: 've-guardado' }), faixa = avisoOffline();
  const e = h('textarea', { id, lang: 'de', rows: altura, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'sentences', autocomplete: 'off', maxlength: 20000, 'aria-describedby': id + '-conta', 'data-gramm': 'false', value: texto });
  const contar = () => { const n = palavras(e.value); conta.textContent = plural(n, 'palavra', 'palavras') + (min ? ' · mínimo ' + min : ''); return n; };
  let extra = dados;
  const duas = h('div', { hidden: true });
  const briga = async v => {
    if (!v) { const s = await app('escrito', { chave }).catch(() => null); if (!s) return false; v = { ...s, base: s.atualizado_em }; }
    const fecha = () => { duas.hidden = true; duas.replaceChildren(); contar(); poe(); g.agora(); e.focus(); };
    duas.hidden = false;
    troca(duas, h('div', { class: 've-pilha' }, aviso('atencao', 'Este texto também mudou em outro aparelho', 'Nenhum dos dois se perdeu. Escolha com qual você continua.', { fala: true }),
      h('details', { class: 've-enunciado' }, h('summary', null, 'Ver o texto do outro aparelho'), alemao(v.texto || '—')),
      acoes(botao('Continuar com este', () => { g.segue(v.base); fecha(); }), botao('Usar o do outro aparelho', () => { e.value = v.texto; extra = v.dados; g.segue(v.base); fecha(); }))));
  };
  const g = guarda('texto:' + chave, (t, como) => { estado.textContent = t; faixa.hidden = como !== 'offline'; }, briga);
  const poe = () => g.por({ titulo, dados: extra, texto: e.value });
  e.addEventListener('input', () => { contar(); poe(); estado.textContent = 'Guardando…'; muda?.(e.value); });
  e.addEventListener('blur', () => g.agora());
  contar();
  if (outra) briga(outra);
  const raiz = h('div', { class: 've-pilha' }, faixa, duas, h('div', { class: 've-campo' }, h('label', { for: id }, rotulo), e, h('div', { class: 've-conta' }, conta, estado)));
  return { raiz, entrada: e, palavras: () => palavras(e.value), texto: () => e.value, agora: g.agora, para: g.para, dados(novo) { extra = { ...extra, ...novo }; poe(); }, faixa };
}
