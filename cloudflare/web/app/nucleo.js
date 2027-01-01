// Page builder, server calls, addresses and dates. No library, and no text ever becomes HTML: h() only makes nodes.
export function h(tag, props, ...filhos) {
  const e = tag === 'svg' || tag === 'path' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v; // allowed by the policy, unlike the attribute
    else if (k === 'value' || k === 'checked' || k === 'indeterminate') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  return por(e, filhos);
}
export function por(e, filhos) {
  for (const f of [filhos].flat(9)) if (f !== null && f !== undefined && f !== false && f !== '') e.append(f.nodeType ? f : String(f));
  return e;
}
export const troca = (e, ...filhos) => { e.replaceChildren(); return por(e, filhos); };

/* ---------- Server ---------- */
export const eu = { id: null, nome: '', email: '', papel: null, aal: 0, config: {}, offline: false };
export class Falha extends Error { constructor(status, codigo) { super(codigo); this.status = status; this.codigo = codigo; } get rede() { return this.status === 0; } }
export async function api(caminho, corpo, tempo = 25000, para) {
  let r;
  try {
    r = await fetch('/api/v1/' + caminho, { cache: 'no-store', signal: para && AbortSignal.any ? AbortSignal.any([para, AbortSignal.timeout(tempo)]) : AbortSignal.timeout(tempo), headers: { ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }), ...(eu.id ? { 'X-Conta': eu.id } : {}) }, ...(corpo === undefined ? {} : { method: 'POST', body: JSON.stringify(corpo) }) });
  } catch { throw new Falha(0, 'sem_rede'); }
  const d = await r.json().catch(() => { if (r.ok && r.status !== 204) throw new Falha(0, 'sem_rede'); return null; }); // cut off half-way: no answer, not an empty one
  if (d?.error === 'account_changed') location.replace('/'); // somebody else signed in in another tab
  if (!r.ok) throw new Falha(r.status, d?.error || 'erro');
  return d;
}
export const app = (nome, dados = {}) => api('app/' + nome, dados);
// "It arrived" only with a receipt from the server; anything else counts as an answer that got lost.
export const recibo = async (nome, dados, estado) => { const r = await app(nome, dados); if (r?.estado !== estado) throw new Falha(0, 'sem_rede'); return r; };
export const admin = (nome, dados = {}) => api('admin/' + nome, dados);
export const novoId = () => crypto.randomUUID();
// Same words everywhere for the same trouble.
export function explica(e) {
  if (!(e instanceof Falha)) { console.error(e); return ['Algo deu errado', 'Tente de novo em alguns minutos.']; }
  if (e.rede) return ['Sem internet', (local.cheio() ? CHEIO : 'O que você escreveu está guardado neste aparelho.') + ' Tente de novo quando a internet voltar.'];
  return {
    too_many_attempts: ['Muitas tentativas. Espere 15 minutos.', 'É para proteger a conta. Depois, tente de novo.'],
    daily_limit_reached: ['Limite do dia', 'Esta conta já guardou muita coisa hoje. Amanhã volta ao normal.'],
    email_unavailable: ['O envio de e-mail não está ligado', 'Nada foi mudado. Fale com quem cuida do site.'],
    human_check_failed: ['Confirme que você é uma pessoa', 'Marque a caixa de conferência e tente de novo.'],
    human_check_unavailable: ['A conferência contra robôs não respondeu', 'Espere um minuto e tente de novo.'],
    invalid_password: ['Senha curta demais', 'Use pelo menos 12 caracteres. Uma frase serve.'],
    invalid_email: ['E-mail incompleto', 'Confira o endereço.'],
    invalid_code: ['Este código não vale', 'Cada código vale uma vez e muda a cada 30 segundos. Espere o próximo e confira se a hora do celular está certa.'],
    step_unconfirmed: ['A entrada não foi confirmada', 'O site não confirmou o segundo passo. Espere o próximo código e tente de novo.'],
    conflict: ['Mudou em outro lugar', 'Alguém, ou outra aba sua, já guardou uma versão mais nova. Abra de novo para ver.'],
    task_closed: ['Não aceita mais textos', 'O prazo passou, ou seu professor encerrou. Seu texto continua guardado.'],
    account_exists: ['Já existe conta com este e-mail', 'Entre com ela, ou crie uma senha nova.'],
    service_unavailable: ['O site não respondeu', 'O problema é do nosso lado. Tente de novo em alguns minutos.']
  }[e.codigo] || ['Não deu certo', 'Nada foi mudado. Tente de novo.'];
}

/* ---------- Addresses: #/parte/:id ---------- */
const fixas = [], moldes = [];
// The last one wins: a role replaces the start page of the parts it builds on.
export const rota = (molde, pagina) => (molde.includes(':') ? moldes : fixas).unshift([new RegExp('^' + molde.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), pagina]);
export function achaRota(caminho) {
  for (const [r, pagina] of [...fixas, ...moldes]) { const m = caminho.match(r); if (m) return [pagina, Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]))]; }
  return [null, {}];
}
export const aqui = () => location.hash.startsWith('#/') ? location.hash.slice(1).split('?')[0] : '/';
export const pergunta = nome => new URLSearchParams(location.hash.split('?')[1] || '').get(nome);
export const vai = caminho => { if (location.hash === '#' + caminho) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = caminho; };
// A page that must not be left silently (unsaved text, running exam) puts a function here. It answers true when leaving is fine.
// `limpar` runs once, when the page is left; `conta` every time an account leaves this tab.
export const saida = { antes: null, limpar: [], conta: [] };

/* ---------- Device memory: each key belongs to one account ---------- */
const emMemoria = new Map();
export const CHEIO = 'Este aparelho está sem espaço: seu texto só existe nesta página. Não feche.';
// On a full device the copies that the site can send again give way to what was written here.
export function grava(nome, valor) {
  try { localStorage.setItem(nome, valor); return true; } catch { /* full, or a private window */ }
  try {
    for (const k of Object.keys(localStorage)) if (/^sprachio:[\w-]{36}:(tarefa|entrega):/.test(k)) localStorage.removeItem(k);
    localStorage.setItem(nome, valor); return true;
  } catch { return false; }
}
// Only while something exists nowhere but in this page.
const segura = e => { if (local.cheio()) e.preventDefault(); };
saida.conta.push(() => removeEventListener('beforeunload', segura)); // the account is closed: nothing is left to hold on to
const prefixoLocal = () => 'sprachio:' + eu.id + ':';
export const local = {
  ler(k) {
    const nome = prefixoLocal() + k;
    try { return JSON.parse(emMemoria.get(nome) ?? localStorage.getItem(nome)); } catch { return null; }
  },
  por(k, v) {
    const nome = prefixoLocal() + k, valor = JSON.stringify(v);
    if (grava(nome, valor)) { emMemoria.delete(nome); return true; }
    if (/^(texto|correcao):|^atividade-nova$/.test(k)) { emMemoria.set(nome, valor); addEventListener('beforeunload', segura); }
    return false;
  },
  tirar(k) {
    const nome = prefixoLocal() + k;
    emMemoria.delete(nome);
    try { localStorage.removeItem(nome); } catch { /* nothing to remove */ }
  },
  persistiu(k) { return !emMemoria.has(prefixoLocal() + k); },
  cheio() { return [...emMemoria].some(([k, v]) => k.endsWith(':atividade-nova') || JSON.parse(v).falta); },
  chaves() {
    const p = prefixoLocal(), nomes = new Set(emMemoria.keys());
    try { for (const nome of Object.keys(localStorage)) nomes.add(nome); } catch { /* memory-only drafts */ }
    return [...nomes].filter(k => k.startsWith(p)).map(k => k.slice(p.length));
  }
};

/* ---------- Words and dates ---------- */
export const palavras = t => (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
export const plural = (n, um, muitos) => n + ' ' + (n === 1 ? um : muitos);
const F = o => new Intl.DateTimeFormat('pt-BR', o), HORA = F({ hour: '2-digit', minute: '2-digit' }), DIA = F({ day: '2-digit', month: '2-digit' }), ANO = F({ day: '2-digit', month: '2-digit', year: 'numeric' }), SEMANA = F({ weekday: 'long' }), MES = F({ month: 'long' });
const meiaNoite = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dias = d => Math.round((meiaNoite(new Date()) - meiaNoite(d)) / 86400000);
export const hora = v => HORA.format(new Date(v));
export const dia = v => { const d = new Date(v); return (Math.abs(dias(d)) < 200 ? DIA : ANO).format(d); };
export const mes = v => MES.format(new Date(v));
export function quando(v) {
  if (!v) return '';
  const d = new Date(v), n = dias(d);
  return n === 0 ? 'hoje, ' + HORA.format(d) : n === 1 ? 'ontem, ' + HORA.format(d) : n === -1 ? 'amanhã, ' + HORA.format(d) : dia(v);
}
export const faz = v => { const n = dias(new Date(v)); return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : 'há ' + n + ' dias'; };
export function prazo(v, comHora) {
  if (!v) return 'sem prazo';
  const d = new Date(v), n = dias(d), base = n === 0 ? 'hoje' : n === -1 ? 'amanhã' : (n < 0 && n > -8 ? SEMANA.format(d).replace('-feira', '') + ', ' : '') + dia(v);
  return base + (comHora || n === 0 || n === -1 ? ', ' + HORA.format(d) : '');
}
export const paraCampo = v => { if (!v) return ''; const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const NIVEL = { A2: 'IVA 2 (A2)', B1: 'DSD I (B1)', C1: 'DSD II (B2/C1)' };
export const PROVA = { A2: 45, B1: 75, C1: 120 };
