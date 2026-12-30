// The reusable parts of the design system, as functions that return nodes. Looks live in pecas.css.
import { h, por, explica } from './nucleo.js';
import { ICONES } from './icones.js';

export const icone = (nome, classe = '') => h('svg', { class: 've-icone ' + classe, viewBox: '0 0 256 256', 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: ICONES[nome] }));
export const titulo = (t, nivel = 2) => h('h' + nivel, { class: 've-secao' }, t);
export const apoio = (...t) => h('p', { class: 've-apoio' }, t);
export const paragrafo = (...t) => h('p', null, t);
export const pilha = (...f) => h('div', { class: 've-pilha' }, f);
export const acoes = (...f) => h('div', { class: 've-acoes' }, f);
export const bloco = (nome, ...f) => { const id = 's' + ++conta; return h('section', { class: 've-pilha', 'aria-labelledby': id }, h('h2', { class: 've-secao', id }, nome), f); };
export const colunas = (principal, lado) => h('div', { class: 've-colunas' }, pilha(principal), pilha(lado));
export const alemao = (t, props) => h('p', { lang: 'de', class: 've-leitura', ...props }, t);
export const nome = t => h('span', { class: 've-nome', lang: /^(simulado|tarefa|rascunho|texto|escrita)/i.test(t) ? undefined : 'de' }, t);
let conta = 0;

// `ao` is a function (button) or an address (link).
export function botao(texto, ao, { cheio, perigo, texto: soTexto, icone: i, tipo, desligado, ...mais } = {}) {
  const classe = 've-botao' + (cheio ? ' cheio' : '') + (perigo ? ' perigo' : '') + (soTexto ? ' texto' : '');
  if (typeof ao === 'string') return h('a', { class: classe, href: ao, ...mais }, i && icone(i), texto);
  const b = h('button', { class: classe, type: tipo || 'button', disabled: desligado, ...mais }, i && icone(i), texto);
  if (ao) b.addEventListener('click', () => ocupa(b, () => ao(b)));
  return b;
}
// One action at a time: the button shows that it is working and ignores further taps.
export async function ocupa(b, faz) {
  if (b.getAttribute('aria-busy') === 'true') return;
  b.setAttribute('aria-busy', 'true');
  try { return await faz(); } finally { b.removeAttribute('aria-busy'); }
}
export const etiqueta = (texto, tom = '', i) => h('span', { class: 've-etiqueta ' + tom }, i && icone(i), texto);
export function cartao({ etiqueta: e, titulo: t, detalhe, href, ao, i }) {
  const dentro = h('span', { class: 've-corpo' }, e, h('b', null, t), [detalhe].flat().filter(Boolean).map(d => h('span', { class: 've-apoio' }, d)));
  if (href) return h('a', { class: 've-cartao', href }, i && icone(i, 'frente'), dentro, icone('abrir'));
  if (ao) return h('button', { class: 've-cartao', type: 'button', onclick(e) { const b = e.currentTarget; return ocupa(b, () => ao(b)); } }, i && icone(i, 'frente'), dentro, icone('abrir'));
  return h('div', { class: 've-cartao' }, dentro);
}
export const destaque = (...f) => h('section', { class: 've-cartao destaque' }, f);
const SINAL = { sucesso: 'certo', erro: 'erro', atencao: 'erro', info: 'info', ia: 'ia' };
// role=alert only where something just went wrong; the rest is read in its place.
export const aviso = (tom, t, texto, { fala, i } = {}) => h('div', { class: 've-aviso ' + tom, role: fala ? tom === 'erro' ? 'alert' : 'status' : undefined }, icone(i || SINAL[tom]), h('div', null, h('b', null, t), [texto].flat().filter(Boolean).map(x => h('p', null, x))));
export const vazio = (i, t, texto, ...f) => h('div', { class: 've-vazio' }, icone(i, 'grande'), h('h2', { class: 've-secao' }, t), texto && h('p', null, texto), f.length ? acoes(f) : null);
export const espera = texto => h('div', { class: 've-pilha', role: 'status' }, h('p', { class: 've-apoio' }, texto), [100, 80, 92].map(l => h('div', { class: 've-esqueleto', style: 'width:' + l + '%' })));
export const lista = (itens, vazioTexto) => itens.length ? h('ul', { class: 've-lista' }, itens.map(i => h('li', null, i))) : vazioTexto ? apoio(vazioTexto) : null;
// Long lists open in steps.
export function aosPoucos(itens, primeiro = 10, nomeDe = 'os outros') {
  const ul = h('ul', { class: 've-lista' }), caixa = h('div', { class: 've-pilha' }, ul);
  let n = 0;
  const mais = q => { const novo = itens.slice(n, n + q).map(i => h('li', null, typeof i === 'function' ? i() : i)); ul.append(...novo); n += novo.length; caixa.querySelector(':scope>button')?.remove(); if (n < itens.length) caixa.append(h('button', { class: 've-botao', type: 'button', onclick: () => mais(25)?.querySelector('a,button')?.focus() }, 'Mostrar ' + nomeDe + ' ' + Math.min(25, itens.length - n))); return novo[0]; };
  mais(primeiro);
  return caixa;
}

/* ---------- Fields ---------- */
export function campo({ rotulo, nome: n, tipo = 'text', valor = '', ajuda, de, opcoes, linhas, ...mais }) {
  const id = 'c' + ++conta, comum = { id, name: n, 'aria-describedby': id + 'a', lang: de ? 'de' : undefined, ...mais };
  const e = opcoes ? h('select', comum, opcoes.map(([v, t]) => h('option', { value: v, selected: v === valor }, t)))
    : linhas ? h('textarea', { rows: linhas, ...comum, value: valor }) : h('input', { type: tipo, ...comum, value: valor });
  const dica = h('small', { id: id + 'a' }, ajuda || '');
  let caixa = e;
  if (tipo === 'password') { // the person may look at what they typed
    const olho = h('button', { type: 'button', class: 've-so-icone', 'aria-label': 'Mostrar a senha', 'aria-pressed': 'false', onclick() { const ver = e.type === 'password'; e.type = ver ? 'text' : 'password'; olho.setAttribute('aria-pressed', ver); olho.replaceChildren(icone(ver ? 'esconder' : 'ver')); } }, icone('ver'));
    caixa = h('span', { class: 've-senha' }, e, olho);
  }
  const raiz = h('div', { class: 've-campo' }, h('label', { for: id }, rotulo), caixa, dica);
  raiz.erro = texto => { e.setAttribute('aria-invalid', texto ? 'true' : 'false'); dica.textContent = texto || ajuda || ''; dica.classList.toggle('erro', !!texto); };
  raiz.entrada = e;
  e.addEventListener('input', () => { if (e.getAttribute('aria-invalid') === 'true') raiz.erro(''); });
  return raiz;
}
export const codigo6 = (rotulo, ajuda, n = 'code') => campo({ rotulo, nome: n, ajuda, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true, class: 've-codigo' });
export function escolha(legenda, n, opcoes, valor, ao) {
  return h('fieldset', { class: 've-escolha' }, h('legend', null, legenda), opcoes.map(([v, t, d, desligado]) => h('label', { class: 've-opcao' }, h('input', { type: 'radio', name: n, value: v, checked: v === valor, disabled: desligado, onchange: () => ao?.(v) }), h('span', null, h('b', null, t), d && h('span', { class: 've-apoio' }, d)))));
}
export const marca = (texto, marcada, ao, props) => h('label', { class: 've-opcao' }, h('input', { type: 'checkbox', checked: marcada, onchange: e => ao?.(e.target.checked), ...props }), h('span', null, texto));
// The state is written out: on and off never depend on colour.
export function chave(t, detalhe, ligada, ao) {
  const id = 'c' + ++conta, estado = h('span', { class: 've-estado', 'aria-hidden': 'true' }), e = h('input', { type: 'checkbox', role: 'switch', checked: ligada, 'aria-describedby': id });
  const mostra = () => { estado.textContent = e.checked ? 'Ligado' : 'Desligado'; };
  e.addEventListener('change', async () => { const quer = e.checked; mostra(); e.disabled = true; try { if (await ao?.(quer) === false) e.checked = !quer; } catch { e.checked = !quer; } finally { e.disabled = false; mostra(); e.focus(); } });
  mostra();
  return h('label', { class: 've-opcao ve-chave' }, h('span', null, h('b', null, t), h('span', { class: 've-apoio', id }, detalhe)), h('span', { class: 've-lado' }, estado, e));
}
export const filtros = (legenda, opcoes, valor, ao) => { const n = 'f' + ++conta; return h('fieldset', { class: 've-filtros' }, h('legend', { class: 've-oculto' }, legenda), opcoes.map(([v, t]) => h('label', null, h('input', { type: 'radio', name: n, value: v, checked: v === valor, onchange: () => ao(v) }), h('span', null, t)))); };
export const nota = (criterio, valor, ao, ate = 4) => { const n = 'n' + ++conta; return h('fieldset', { class: 've-nota' }, h('legend', null, criterio), [...Array(ate + 1).keys()].map(i => h('label', null, h('input', { type: 'radio', name: n, value: i, checked: i === valor, onchange: () => ao(i) }), h('span', null, i)))); };
export const medida = (t, texto, parte) => h('div', { class: 've-medida', style: '--parte:' + Math.max(0, Math.min(1, parte || 0)) }, h('span', null, t), h('b', null, texto), h('i', { 'aria-hidden': 'true' }));

/* ---------- Form: sends once, shows trouble next to the button, moves the focus there ---------- */
export function formulario(enviar, ...filhos) {
  const recado = h('div', { class: 've-recado' });
  const f = h('form', { class: 've-pilha', novalidate: true, onsubmit(ev) {
    ev.preventDefault();
    const b = ev.submitter || f.querySelector('[type=submit]');
    if (b.getAttribute('aria-disabled') === 'true') return;
    recado.replaceChildren();
    for (const c of f.querySelectorAll('.ve-campo')) c.erro?.('');
    const falta = [...f.querySelectorAll('input,textarea,select')].find(e => !e.disabled && !e.checkValidity());
    if (falta) return reclama(falta);
    ocupa(b, async () => {
      try { await enviar(Object.fromEntries(new FormData(f)), f); } catch (e) { f.falha(...explica(e)); }
    });
  } }, filhos);
  f.falha = (t, texto) => { recado.replaceChildren(aviso('erro', t, texto, { fala: true })); recado.scrollIntoView({ block: 'nearest' }); };
  const ancora = f.querySelector('[type=submit]')?.closest('.ve-acoes') || f.querySelector('[type=submit]');
  if (ancora) ancora.before(recado); else f.append(recado);
  return f;
}
export function reclama(e, texto) {
  const v = e.validity, c = e.closest('.ve-campo');
  c?.erro?.(texto || (v.valueMissing ? 'Falta preencher.' : v.typeMismatch ? 'Confira o endereço.' : v.tooShort ? 'Curto demais.' : v.badInput || v.rangeUnderflow || v.rangeOverflow ? 'Confira este valor.' : 'Confira este campo.'));
  e.focus();
}
// Asks before something that cannot be taken back. Resolves to true or false.
export function confirma({ titulo: t, texto, sim, nao = 'Cancelar', perigo, i }) {
  return new Promise(pronto => {
    const id = 'p' + ++conta, d = h('dialog', { class: 've-pergunta', 'aria-labelledby': id }, h('div', { class: 've-pilha' }, h('h2', { class: 've-secao', id }, t), [texto].flat().map(x => h('p', null, x)),
      acoes(h('button', { class: 've-botao', type: 'button', autofocus: true, onclick: () => d.close('nao') }, nao), h('button', { class: 've-botao ' + (perigo ? 'perigo' : 'cheio'), type: 'button', onclick: () => d.close('sim') }, i ? icone(i) : null, sim))));
    d.addEventListener('close', () => { d.remove(); pronto(d.returnValue === 'sim'); });
    document.body.append(d);
    d.showModal();
  });
}
// A short message that does not take the focus.
export function diz(texto) {
  const a = document.getElementById('fala');
  a.textContent = '';
  setTimeout(() => { a.textContent = texto; }, 60);
}

/* ---------- The corrected sheet: strike, underline, number and margin say it together ---------- */
export function folha(texto, frases, { bem, ao } = {}) {
  const t = h('p', { lang: 'de' }), m = h('ol', { class: 've-margem' }), pre = 'f' + ++conta + '-';
  let fim = 0;
  frases.forEach((f, i) => {
    const n = i + 1, id = pre + n;
    por(t, [texto.slice(fim, f.inicio)]);
    const errado = f.melhor ? h('del', { 'aria-describedby': id }, f.trecho) : h('mark', { 'aria-describedby': id }, f.trecho);
    por(t, [errado, f.melhor && ' ', f.melhor && h('ins', null, f.melhor), h('a', { class: 'ref', href: '#' + id, 'aria-label': 'Comentário ' + n, onclick(e) { e.preventDefault(); const alvo = document.getElementById(id); alvo.focus(); alvo.scrollIntoView({ block: 'center' }); } }, '(' + n + ')')]);
    fim = f.inicio + f.trecho.length;
    m.append(h('li', { id, tabindex: '-1' }, h('span', { class: 've-numero', 'aria-hidden': 'true' }, n), h('div', null, h('b', null, f.tipo || CRITERIO[f.categoria]), f.comentario && h('p', null, f.comentario), ao && ao(f, i))));
  });
  por(t, [texto.slice(fim)]);
  if (bem) m.append(h('li', null, h('span', { class: 've-numero certo', 'aria-hidden': 'true' }, '✓'), h('div', null, h('b', null, 'O que foi bem'), h('p', null, bem))));
  return h('article', { class: 've-folha' + (m.children.length ? '' : ' so-texto') }, t, m.children.length ? m : null);
}
export const legenda = () => h('p', { class: 've-legenda' }, h('span', null, h('del', { lang: 'de' }, 'ich habe'), ' riscado: trocar'), h('span', null, h('ins', { lang: 'de' }, 'habe ich'), ' sublinhado: assim fica certo'));
export const CRITERIO = { conteudo: 'Conteúdo', estrutura: 'Estrutura', vocabulario: 'Vocabulário', gramatica: 'Gramática' };
export const tabela = (cabeca, linhas, legendaTexto) => h('div', { class: 've-rola', tabindex: '0', role: 'region', 'aria-label': legendaTexto }, h('table', { class: 've-tabela' }, h('caption', { class: 've-oculto' }, legendaTexto), h('thead', null, h('tr', null, cabeca.map(c => h('th', { scope: 'col' }, c)))), h('tbody', null, linhas.map(l => h('tr', null, l.map(c => h('td', null, c)))))));
