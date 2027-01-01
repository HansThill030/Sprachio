// Frame of every page: header, menu, addresses, and what to show when something fails.
import { h, troca, eu, api, Falha, explica, achaRota, aqui, vai, local, saida, rota, grava } from './nucleo.js';
import { icone, aviso, botao, acoes, espera, pilha, paragrafo, confirma, apoio, diz } from './pecas.js';
import { sobe, pendentes } from './rascunho.js';

const MENU = {
  student: [['/', 'casa', 'Início'], ['/atividades', 'tarefa', 'Atividades'], ['/praticar', 'lapis', 'Praticar'], ['/progresso', 'analise', 'Progresso']],
  teacher: [['/', 'casa', 'Início'], ['/correcoes', 'caixa', 'Correções'], ['/turmas', 'turma', 'Turmas'], ['/analise', 'analise', 'Análise']],
  admin: [['/', 'conta', 'Contas'], ['/convites', 'carta', 'Convites'], ['/turmas', 'turma', 'Turmas'], ['/pedidos', 'seguro', 'Pedidos'], ['/registro', 'registro', 'Registro']]
};
const palco = document.getElementById('palco');
export const sino = { n: 0 };
export function novidades(n) { sino.n = n; const s = document.querySelector('.ve-sino'); if (s) { s.classList.toggle('tem', n > 0); s.setAttribute('aria-label', n ? 'Notificações, ' + n + ' novas' : 'Notificações'); } }

// The approved C3 wordmark uses outlined vectors, not a font substitution.
function marca() {
  return h('span', { class: 've-marca-visual' },
    h('span', { class: 've-oculto' }, 'Sprachio'),
    h('img', { class: 've-marca-claro', src: '/assets/logo-claro.svg', alt: '', 'aria-hidden': 'true', width: 1248, height: 342 }),
    h('img', { class: 've-marca-escuro', src: '/assets/logo-escuro.svg', alt: '', 'aria-hidden': 'true', width: 1248, height: 342 }));
}

function moldura(p, menuDe) {
  const itens = MENU[eu.papel] || [], grande = !eu.id && p.titulo !== 'Sprachio'; // at the door the name of the site stands above
  const topo = h('header', { class: 've-cabecalho' },
    p.voltar ? h('a', { class: 've-so-icone', href: !eu.id && p.voltar === '/' ? '/' : '#' + p.voltar, 'aria-label': 'Voltar' }, icone('voltar')) : null,
    grande ? h('p', { class: 've-secao' }, marca()) : h('h1', { class: 've-secao', tabindex: '-1', id: 'titulo' }, !eu.id && p.titulo === 'Sprachio' ? marca() : p.titulo),
    eu.id && !p.prova ? [
      eu.papel === 'admin' ? null : h('a', { class: 've-so-icone ve-sino' + (sino.n ? ' tem' : ''), href: '#/avisos', 'aria-label': sino.n ? 'Notificações, ' + sino.n + ' novas' : 'Notificações' }, icone('sino')),
      h('a', { class: 've-so-icone', href: '#/conta', 'aria-label': 'Conta' }, icone('conta'))] : null);
  const corpo = h('main', { class: 've-pagina', id: 'conteudo' }, grande ? h('h1', { class: 've-titulo' + (p.corpo?.classList?.contains('ve-estreito') ? ' ve-estreito' : ''), tabindex: '-1', id: 'titulo' }, p.titulo) : null, p.corpo);
  const semMenu = !eu.id || p.prova || p.semMenu;
  return h('div', { class: semMenu ? 've-sem-menu' : 've-com-menu' }, h('div', { class: 've-tela' }, topo, corpo),
    semMenu ? null : h('nav', { class: 've-menu', 'aria-label': 'Principal' }, itens.map(([r, i, t]) => h('a', { href: '#' + r, 'aria-current': menuDe === r ? 'page' : undefined }, icone(i), h('span', null, t)))));
}
let vez = 0, atual = null, volta = false;
export async function abre(caminho = aqui()) {
  if (saiu) return mostra(fechada());
  const n = ++vez;
  if (atual !== null && atual !== caminho && saida.antes) {
    const pode = await saida.antes(caminho);
    if (n !== vez) return; // another address was opened while the question was on screen
    if (!pode) { vez++; volta = true; history.replaceState(null, '', '#' + atual); volta = false; return; }
  }
  saida.antes = null;
  for (const f of saida.limpar.splice(0)) f();
  const primeira = atual === null, [pagina, args] = achaRota(caminho);
  atual = caminho;
  const demora = setTimeout(() => { if (n === vez) troca(palco, moldura({ titulo: 'Carregando', corpo: espera('Carregando…') }, menuDe(caminho))); }, primeira ? 0 : 250);
  let p;
  try { p = pagina ? await pagina(args) : naoExiste(); } catch (e) { p = problema(e, caminho); }
  clearTimeout(demora);
  if (n !== vez || !p) return;
  mostra(p, caminho, primeira);
}
export function mostra(p, caminho = aqui(), semFoco) {
  if (saiu && !p.fechada) return; // an answer that came after the account had left
  troca(palco, moldura(p, p.menu || menuDe(caminho)));
  document.title = p.titulo === 'Sprachio' ? p.titulo : p.titulo + ' · Sprachio';
  scrollTo(0, 0);
  if (!semFoco) document.getElementById('titulo').focus({ preventScroll: true });
  p.depois?.();
}
const menuDe = c => (MENU[eu.papel] || []).map(m => m[0]).filter(r => r !== '/' && c.startsWith(r)).pop() || { '/tarefa': '/atividades', '/escrever': '/atividades', '/retorno': '/atividades', '/vocabulario': '/praticar', '/simulado': '/praticar', '/folha': '/praticar', '/acervo': '/praticar', '/texto': '/progresso', '/correcao': '/correcoes', '/turma': '/turmas', '/atividade': '/turmas', '/convite': '/convites', '/pedido': '/pedidos' }[c.match(/^\/[a-z]*/)[0]] || (c === '/conta' || c.startsWith('/conta/') || c === '/avisos' ? '' : '/');

/* ---------- When it does not work ---------- */
const inicio = () => botao('Ir para o Início', eu.id ? '#/' : '/', { cheio: true });
export const naoExiste = () => ({ titulo: 'Não achamos esta página', corpo: [paragrafo('O endereço pode ter mudado. Seus textos não foram afetados.'), acoes(inicio())] });
export function problema(e, caminho = aqui(), denovo = () => abre(caminho)) {
  const parte = (e instanceof TypeError || e instanceof SyntaxError) && /module|import/i.test(e.message); // a piece of the page did not arrive; only a reload asks for it again
  if (parte) e = new Falha(0, 'sem_rede');
  if (e instanceof Falha) {
    if (e.status === 401) { try { localStorage.removeItem('sprachio:eu'); } catch { /* private window */ } location.replace('/login#/sessao'); return null; }
    if (e.codigo === 'mfa_required') { location.replace('/login#/segundo-passo'); return null; }
    if (e.status === 403) return { titulo: 'Esta parte não é sua', corpo: [paragrafo('Se você entrou com outra conta, troque.'), acoes(inicio(), botao('Trocar de conta', sair))] };
    if (e.status === 404) return naoExiste();
  }
  const [t, x] = explica(e), guardados = local.chaves().filter(k => k.startsWith('texto:'));
  return { titulo: e.rede ? 'Sem internet' : 'Algo deu errado', corpo: [aviso('erro', t, x, { i: e.rede ? 'offline' : undefined }), acoes(botao('Tentar de novo', () => parte ? location.reload() : denovo(), { cheio: true }), eu.id ? botao('Sair da conta', sair, { icone: 'sair', texto: true }) : null),
    guardados.length ? pilha(h('h2', { class: 've-secao' }, 'Enquanto isso'), h('ul', { class: 've-lista' }, guardados.map(k => { const r = local.ler(k), c = k.slice(6); return h('li', null, h('a', { class: 've-cartao', href: '#/escrever/' + encodeURIComponent(c) }, h('span', { class: 've-corpo' }, h('b', { lang: 'de', class: 've-nome' }, r?.titulo || 'Texto'), h('span', { class: 've-apoio' }, 'Guardado neste aparelho')), icone('abrir'))); }))) : null] };
}
// Leaves nothing readable behind on a school computer, but never drops a text that has not reached the server.
export async function sair() {
  const faltam = await sobe();
  if (faltam && !await confirma({ titulo: 'Há texto que ainda não subiu', texto: 'Sem internet, ele só existe neste aparelho. Se sair agora, ele some daqui.', sim: 'Sair e perder', nao: 'Ficar', perigo: true })) return;
  try {
    if ((await api('auth/logout', {}))?.ok !== true) throw new Falha(502, 'logout_unconfirmed');
  } catch (e) {
    if (e.rede) { saiu = true; larga(); esvazia(eu.id); eu.id = null; return mostra(fechada()); }
    if (e.status !== 401) {
      troca(palco, moldura({ titulo: 'Você ainda não saiu', corpo: [aviso('erro', 'A conta pode continuar aberta', 'Tente sair de novo antes de deixar o aparelho.', { fala: true }), acoes(botao('Tentar de novo', sair, { cheio: true }), botao('Voltar', () => abre()))] }));
      return;
    }
  }
  saiu = true; larga(); esvazia();
  location.replace('/login');
}
// Without internet the session itself stays until the site can be asked: the device remembers whose it was, and ends it first of all.
let saiu = false;
// Takes the account off this page: clocks, questions on top of it, photos, the last line that was read out. Writes nothing new on the device.
function larga() {
  const tinha = new Set(local.chaves());
  saida.antes = null;
  for (const f of [...saida.limpar.splice(0), ...saida.conta]) f();
  for (const d of document.querySelectorAll('dialog')) { d.close(); d.remove(); }
  diz('');
  troca(palco); document.title = 'Sprachio';
  for (const k of local.chaves()) if (!tinha.has(k)) local.tirar(k);
}
function esvazia(falta) {
  for (const k of local.chaves()) local.tirar(k); // first, so that a full device has room for the mark
  try { if (falta) localStorage.setItem('sprachio:saida', falta); else localStorage.removeItem('sprachio:saida'); } catch { /* private window */ }
  try { localStorage.removeItem('sprachio:eu'); sessionStorage.clear(); } catch { /* private window */ }
}
let tenta = null;
function fechada() {
  if (!tenta) {
    tenta = setInterval(() => api('auth/session').then(() => { clearInterval(tenta); location.reload(); }, () => {}), 15000); // a network without internet never says when it is back
    addEventListener('online', () => location.reload());
  }
  return { fechada: true, titulo: 'Sem internet', corpo: [aviso('atencao', 'Seus textos saíram deste aparelho', 'A conta termina de fechar quando a internet voltar. Deixe esta página aberta até lá.', { fala: true, i: 'offline' }), acoes(botao('Tentar de novo', () => location.reload(), { cheio: true }))] };
}
// Texts of whoever is not signed in here now: only what the site does not have yet may stay.
function soPendentes(fica) {
  try {
    for (const nome of Object.keys(localStorage)) {
      const de = nome.match(/^sprachio:([\w-]{36}):(texto|correcao|tarefa|entrega|versao):/)?.[1];
      if (de && de !== fica && !JSON.parse(localStorage.getItem(nome))?.falta) localStorage.removeItem(nome);
    }
  } catch { /* private window */ }
}
async function terminaSaida(s, quem) { // `quem` as it was before the site was asked: another tab may have finished in between
  if (s.user?.id === quem) {
    await api('auth/logout', {}).catch(() => {}); // two tabs may ask at once; what counts is what the site says after
    s.user = (await api('auth/session')).user;
    if (s.user?.id === quem) throw new Falha(502, 'logout_unconfirmed');
  }
  localStorage.removeItem('sprachio:saida');
}

// A button whose request failed and that has no words of its own for it.
addEventListener('unhandledrejection', e => {
  if (!(e.reason instanceof Falha)) return;
  document.getElementById('falhou')?.remove();
  const lugar = h('div', { id: 'falhou' }, aviso('erro', ...explica(e.reason), { fala: true }));
  document.getElementById('conteudo')?.prepend(lugar); lugar.scrollIntoView({ block: 'nearest' });
});

/* ---------- Start ---------- */
const LINK = /^#(verify|email|token)=([0-9a-f]{64})$/;
async function comeca() {
  // The secret of a mail link leaves the address bar before anything else happens. A reload still finds it, in this entry of the history only.
  const link = location.hash.match(LINK);
  if (link) history.replaceState({ link: link.slice(1) }, '', location.pathname);
  addEventListener('hashchange', () => { if (LINK.test(location.hash)) location.reload(); }); // another link opened in the same tab
  addEventListener('hashchange', () => { if (!volta && (!location.hash || location.hash.startsWith('#/'))) abre(); });
  document.querySelector('.ve-pula').addEventListener('click', e => { e.preventDefault(); const c = document.getElementById('conteudo'); if (c) { c.tabIndex = -1; c.focus(); } });
  addEventListener('online', () => sobe());
  setInterval(() => { if (eu.id && pendentes().length) sobe(); }, 20000);
  // Signed out, or signed in as somebody else, in another tab: this page is not theirs.
  addEventListener('storage', e => {
    if (e.key !== 'sprachio:eu' || !eu.id) return;
    let agora = null;
    try { agora = JSON.parse(e.newValue)?.user?.id; } catch { /* signed out */ }
    if (agora === eu.id) return;
    // Off the screen first: without internet Safari stays on the old page when the next one does not come.
    const quem = eu.id;
    saiu = true; larga();
    if (!agora && localStorage.getItem('sprachio:saida')) { esvazia(quem); eu.id = null; return mostra(fechada()); }
    location.replace(agora ? '/' : '/login#/sessao');
  });
  // The browser may bring this page back as it was, also after somebody signed out.
  addEventListener('pageshow', e => { let quem; try { quem = JSON.parse(localStorage.getItem('sprachio:eu'))?.user?.id; } catch { return; } if (e.persisted && eu.id && quem !== eu.id) { saiu = true; larga(); location.reload(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  const portaria = /^\/(login|convite|reset-password|auth-callback|email-verification|mfa)$/.test(location.pathname.replace(/\.html$/, ''));
  if (/^\/(datenschutz|nutzungsbedingungen)/.test(location.pathname)) return location.replace('/login#/privacidade');
  let s, antes = null;
  let saindo = null;
  try { antes = localStorage.getItem('sprachio:eu'); saindo = localStorage.getItem('sprachio:saida'); } catch { /* private window */ }
  try { s = await api('auth/session'); if (saindo) await terminaSaida(s, saindo); soPendentes(s.user?.id); try { if (s.user) grava('sprachio:eu', JSON.stringify(s)); else localStorage.removeItem('sprachio:eu'); } catch { /* private window */ } }
  catch (e) {
    if (saindo) { saiu = true; return mostra(fechada(), '/', true); }
    if (!e.rede && e.status === 503) return mostra({ titulo: 'Voltamos já', corpo: [aviso('atencao', 'O site está em manutenção', 'Volte em alguns minutos. O que você já entregou está seguro.'), acoes(botao('Tentar de novo', () => location.reload(), { cheio: true }))] }, '/', true);
    if (!e.rede) {
      const falha = problema(e);
      if (falha) mostra(falha, '/', true);
      return;
    }
    try { s = JSON.parse(localStorage.getItem('sprachio:eu')); } catch { /* nothing kept */ }
    if (!s?.user || portaria) return mostra({ titulo: 'Sem internet', corpo: [aviso('erro', 'Não deu para abrir', 'Confira a internet e tente de novo.', { i: 'offline' }), acoes(botao('Tentar de novo', () => location.reload(), { cheio: true }))] }, '/', true);
    eu.offline = true;
  }
  if (s.user) Object.assign(eu, { id: s.user.id, nome: s.user.name, email: s.user.email, papel: s.user.role, aal: s.aal, ligado: s.enrolled });
  if (portaria) return (await import('./entrada.js')).comeca(s);
  if (!s.user) return location.replace(antes ? '/login#/sessao' : '/login'); // it ended by itself, or there never was one
  if (eu.papel !== 'student' && eu.aal < 2) return location.replace('/login#/segundo-passo');
  // The text faces first, for a moment at most: a page that changes its letters while someone reads it jumps.
  const letras = Promise.race([Promise.all(['Atkinson Hyperlegible Next', 'Source Serif 4'].map(f => document.fonts.load("1rem '" + f + "'"))).catch(() => {}), new Promise(r => setTimeout(r, 600))]);
  const partes = { student: ['./aluno.js', './praticar.js'], teacher: ['./professor.js'], admin: ['./admin.js'] }[eu.papel];
  for (const p of ['./conta.js', ...partes]) await import(p); // in this order: the role has the last word on '/'
  await letras;
  sobe();
  await abre();
}
export { apoio, rota, vai, pendentes };
comeca().catch(e => mostra(problema(e) || { titulo: 'Entre de novo', corpo: null }, '/', true));
