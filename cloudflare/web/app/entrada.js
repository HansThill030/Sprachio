// Entry: start, sign in, invitation, new password, second step. Lives at /login, /convite and /reset-password only.
import { h, eu, api, app, rota, vai, dia, troca, saida, Falha } from './nucleo.js';
import { aviso, botao, acoes, campo, codigo6, escolha, chave, formulario, reclama, pilha, paragrafo, apoio, etiqueta, titulo } from './pecas.js';
import { abre, mostra, problema, sair } from './main.js';
import { desenho } from './qr.js';

const SENHA = 'Pelo menos 12 caracteres. Uma frase serve. Pode colar.';
const novaSenha = (n = 'password', rotulo = 'Senha') => campo({ rotulo, nome: n, tipo: 'password', ajuda: SENHA, autocomplete: 'new-password', minlength: 12, maxlength: 128, required: true });
const email = (valor = '', ajuda, mais) => campo({ rotulo: 'E-mail', nome: 'email', tipo: 'email', valor, ajuda, autocomplete: 'username', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', required: true, maxlength: 254, ...mais });
const passo = (n, t) => h('p', { class: 've-passo' }, h('b', null, 'Passo ' + n + ' de 4'), h('span', null, t));

/* ---------- Check against robots (only where the server asks for it) ---------- */
let robo = null;
async function conferencia() {
  eu.config = await api('auth/config').catch(() => ({}));
  if (!eu.config.turnstile) return null;
  const lugar = h('div', { class: 've-robo' }), este = robo = { lugar, id: null };
  saida.limpar.push(() => { if (este.id != null) window.turnstile.remove(este.id); s.remove(); if (robo === este) robo = null; });
  const s = h('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' });
  s.onload = () => { if (lugar.isConnected) este.id = window.turnstile.render(lugar, { sitekey: eu.config.turnstile, language: 'pt-br', theme: getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'dark' : 'light' }); };
  s.onerror = () => troca(lugar, aviso('erro', 'A conferência contra robôs não carregou', 'Confira a internet ou um bloqueador e abra a página de novo.', { fala: true }));
  document.head.append(s);
  return lugar;
}
const humano = () => robo?.id != null ? window.turnstile.getResponse(robo.id) || undefined : undefined;
const outraVez = () => { if (robo?.id != null) window.turnstile.reset(robo.id); };

/* ---------- Start and sign in ---------- */
rota('/', () => ({ titulo: 'Sprachio', corpo: h('div', { class: 've-porta ve-porta-c3' },
  h('section', { class: 've-pilha ve-porta-intro', 'aria-labelledby': 'boas-vindas' },
    h('h2', { id: 'boas-vindas', class: 've-porta-titulo' }, 'Escreva em alemão. Evolua a cada texto.'),
    paragrafo('Pratique escrita, prepare-se para IVA e DSD e acompanhe seu aprendizado com o apoio da sua escola.'),
    acoes(botao('Entrar', '#/entrar', { cheio: true }), botao('Tenho um convite', '#/convite')),
    h('p', null, h('a', { href: '#/privacidade' }, 'Privacidade e termos'))),
  h('section', { class: 've-porta-recursos', 'aria-label': 'O que você pode fazer' },
    ...[
      ['Praticar escrita', 'Exercícios e simulados no seu nível.'],
      ['Aprender com o retorno', 'Veja as correções do professor e revise seus textos.'],
      ['Acompanhar seu progresso', 'Revise vocabulário e veja o que já aprendeu.']
    ].map(([t, d]) => h('div', { class: 've-porta-recurso' }, h('h3', { class: 've-secao' }, t), paragrafo(d))),
    apoio('A correção automática começa desligada.'))) }));

rota('/entrar', async () => {
  const caixa = await conferencia(), e = email('', 'O mesmo do convite.'), s = campo({ rotulo: 'Senha', nome: 'password', tipo: 'password', ajuda: 'Pode colar a senha ou usar a que o aparelho guardou.', autocomplete: 'current-password', required: true, maxlength: 128 });
  const f = formulario(async d => {
    try {
      const r = await api('auth/login', { email: d.email, password: d.password, human: humano() });
      location.replace(r.user.role === 'student' ? '/' : '/login#/segundo-passo');
      if (r.user.role !== 'student') location.reload();
    } catch (x) {
      outraVez();
      if (x.codigo === 'invalid_credentials') { s.entrada.value = ''; f.falha('E-mail ou senha não conferem', 'Por segurança, não dizemos qual dos dois. Confira e tente de novo.'); return s.entrada.focus(); }
      if (x.codigo === 'account_suspended') return mostra(suspensa());
      if (x.codigo === 'too_many_attempts') return mostra(demais());
      throw x;
    }
  }, e, s, caixa, acoes(botao('Entrar', null, { cheio: true, tipo: 'submit' }), eu.config.google ? botao('Entrar com Google', google) : null, botao('Esqueci a senha', '#/senha', { texto: true })));
  return { titulo: 'Entrar', voltar: '/', corpo: estreito(f) };
});
async function google() { const r = await api('auth/google', {}); location.href = r.url; }
const estreito = (...f) => h('div', { class: 've-estreito ve-pilha' }, f);
const suspensa = () => ({ titulo: 'Conta suspensa', corpo: estreito(aviso('erro', 'Esta conta está suspensa', 'Seus textos estão guardados. Fale com a escola para saber o motivo.', { fala: true }), acoes(botao('Voltar ao começo', '#/'))) });
const demais = () => ({ titulo: 'Entrar', corpo: estreito(aviso('erro', 'Muitas tentativas. Espere 15 minutos.', 'É para proteger sua conta. Depois, tente de novo.', { fala: true }), acoes(botao('Criar senha nova', '#/senha', { cheio: true }), botao('Voltar ao começo', '#/'))) });
rota('/convite', () => ({ titulo: 'Convite', voltar: '/', corpo: estreito(paragrafo('O convite chega por e-mail, da sua escola. Abra o link que está nele: ele leva direto para a sua conta.'), aviso('info', 'Não achou o e-mail?', 'Olhe também o spam. O link vale 3 dias. Venceu? Peça outro à escola.'), acoes(botao('Já tenho conta', '#/entrar', { cheio: true }))) }));
rota('/sessao', () => ({ titulo: 'Entre de novo', corpo: estreito(aviso('info', 'Sua sessão terminou', 'Entre com a mesma conta. Se havia um rascunho neste aparelho, ele abre de novo.'), acoes(botao('Entrar', '#/entrar', { cheio: true }))) }));
rota('/google', () => ({ titulo: 'Entrar com Google', corpo: estreito(aviso('erro', 'Ainda não há conta para este Google', 'A conta começa por um convite da escola. Não criamos nada com seu Google.'), acoes(botao('Voltar para Entrar', '#/entrar', { cheio: true }))) }));

/* ---------- New password ---------- */
rota('/senha', async () => {
  const caixa = await conferencia();
  if (!eu.config.mail) return { titulo: 'Nova senha', voltar: '/entrar', corpo: estreito(aviso('atencao', 'O envio de e-mail ainda não está ligado', 'Peça um link de senha à administração da sua escola.'), acoes(botao('Voltar para Entrar', '#/entrar', { cheio: true }))) };
  const f = formulario(async d => { try { await api('auth/forgot', { email: d.email, human: humano() }); } catch (x) { outraVez(); throw x; } mostra(pedida()); }, email('', 'Vamos enviar um link para criar a senha nova.'), caixa, acoes(botao('Enviar o link', null, { cheio: true, tipo: 'submit' }), botao('Voltar para Entrar', '#/entrar')));
  return { titulo: 'Nova senha', voltar: '/entrar', corpo: estreito(f) };
});
const pedida = () => ({ titulo: 'Veja seu e-mail', corpo: estreito(aviso('sucesso', 'Se existir uma conta com este e-mail, o link já saiu', 'Ele vale 1 hora e uma vez só. Olhe também o spam.', { fala: true, i: 'carta' }), acoes(botao('Voltar para Entrar', '#/entrar', { cheio: true })), apoio('Dá para pedir outro depois de 1 minuto.')) });
// The address already lost its secret; a link that is used or dead leaves the history entry too.
const solta = () => history.replaceState(null, '', location.pathname);
const vencido = () => (solta(), { titulo: 'Link vencido', corpo: estreito(aviso('erro', 'Este link não vale mais', 'Ele vence, ou para depois de usado.', { fala: true }), acoes(botao('Pedir outro link', '/login#/senha', { cheio: true }), botao('Entrar', '/login#/entrar'))) });
async function trocaSenha(token) {
  try { await api('auth/reset-check', { token }); } catch (e) { if (e.codigo === 'invalid_token') return vencido(); throw e; }
  return { titulo: 'Escolher senha', corpo: estreito(formulario(async d => {
    try { await api('auth/reset', { token, password: d.password }); } catch (x) { if (x.codigo === 'invalid_token') return mostra(vencido()); throw x; }
    solta();
    mostra({ titulo: 'Senha guardada', corpo: estreito(aviso('sucesso', 'Sua senha mudou', 'Sua conta saiu de todos os aparelhos. Entre de novo com a senha nova.', { fala: true }), acoes(botao('Entrar', '/login#/entrar', { cheio: true }))) });
  }, novaSenha('password', 'Senha nova'), apoio('Ao trocar, sua conta sai de todos os aparelhos.'), acoes(botao('Guardar a senha', null, { cheio: true, tipo: 'submit' })))) };
}

/* ---------- Invitation: age, account, choices, class ---------- */
const conviteVencido = () => (solta(), { titulo: 'Convite vencido', corpo: estreito(aviso('erro', 'Este convite não vale mais', 'Ele vale 3 dias. Venceu, foi usado ou foi cancelado. Peça outro à escola.', { fala: true }), acoes(botao('Já tenho conta', '/login#/entrar', { cheio: true }), botao('Voltar ao começo', '/login'))) });
async function convite(token) {
  let c;
  try { c = await api('auth/invite-check', { token }); } catch (e) { if (e.codigo === 'invalid_token') return conviteVencido(); throw e; }
  const aluno = c.papel === 'student';
  const entrada = () => ({ titulo: 'Convite', corpo: estreito(etiqueta('Vale até ' + dia(c.vence_em), 'info', 'prazo'), h('h2', { class: 've-titulo' }, 'Sua escola convidou você'), paragrafo('Para ', h('b', null, c.email), aluno ? ', como aluno ou aluna.' : ', para dar aula.'), paragrafo(aluno ? 'Com a conta, você entrega as tarefas da turma e pratica por conta própria.' : 'Com a conta, você cria turmas, passa tarefas e corrige os textos.'),
    acoes(botao('Criar minha conta', () => mostra(aluno ? idade() : conta()), { cheio: true }), botao('Já tenho conta', '/login#/entrar')), h('p', null, h('a', { href: '/login#/privacidade', target: '_blank', rel: 'noopener' }, 'Ler a política de privacidade'))) });
  let faixa = null;
  const idade = () => {
    const op = escolha('Qual é a sua idade?', 'faixa', [['adulto', 'Tenho 18 anos ou mais', 'Você pode continuar'], ['menor', 'Tenho menos de 18', 'Um responsável precisa autorizar antes']], faixa, v => { faixa = v; });
    const f = formulario(async () => {
      if (!faixa) { f.falha('Escolha uma das duas', 'Precisamos da faixa de idade para continuar.'); return op.querySelector('input').focus(); }
      mostra(faixa === 'menor' && !c.autorizado ? falta() : conta());
    }, passo(1, 'Idade'), paragrafo('Perguntamos antes de guardar qualquer coisa. Não pedimos a data de nascimento.'), op, acoes(botao('Continuar', null, { cheio: true, tipo: 'submit' }), botao('Voltar', () => mostra(entrada()))));
    return { titulo: 'Sua idade', corpo: estreito(f) };
  };
  const falta = () => ({ titulo: 'Falta a autorização', corpo: estreito(aviso('atencao', 'Um responsável precisa autorizar', 'Só temos o e-mail que a escola usou no convite. Nada mais foi guardado. Fale com a escola: ela registra a autorização no convite. Depois, abra o link do convite de novo.', { fala: true }), aviso('info', 'Regra ainda em aberto', 'Quem autoriza, como conferir e o que funciona antes disso dependem da escola e da revisão jurídica.'), acoes(botao('Voltar ao começo', '/login'), botao('Mudar a resposta', () => mostra(idade()), { texto: true }))) });
  const conta = () => ({ titulo: 'Criar conta', corpo: estreito(formulario(async d => {
    try {
      const r = await api('auth/invite-accept', { token, name: d.name, password: d.password, ...(aluno ? { faixa } : {}) });
      solta();
      Object.assign(eu, { nome: r.user.name, email: r.user.email });
      if (aluno) mostra(privacidade()); else { location.replace('/login#/segundo-passo'); }
    } catch (x) { if (x.codigo === 'invalid_token') return mostra(conviteVencido()); if (x.codigo === 'guardian_required') return mostra(falta()); throw x; }
  }, aluno && passo(2, 'Seus dados'), campo({ rotulo: 'Nome', nome: 'name', ajuda: aluno ? 'Seu professor vê este nome.' : 'Seus alunos veem este nome.', autocomplete: 'name', required: true, maxlength: 80 }),
  email(c.email, 'Vem do convite.', { readonly: true }), novaSenha(), acoes(botao('Criar conta', null, { cheio: true, tipo: 'submit' }), aluno && botao('Voltar', () => mostra(idade()))))) });
  const privacidade = () => {
    const ia = { pratica: false, fotos: false, escola: false };
    return { titulo: 'Privacidade', corpo: estreito(passo(3, 'Você escolhe'), titulo('Correção automática'), chavesIA(ia, async novo => { Object.assign(ia, await app('ia-guardar', novo)); }), paragrafo('Tudo funciona com as três desligadas. Você muda quando quiser, em Conta.'), faixa === 'menor' ? aviso('info', 'Ainda em aberto', 'Se a autorização do responsável vale também para a correção automática depende da revisão jurídica. Na dúvida, deixe desligada.') : null, acoes(botao('Continuar', () => mostra(turma()), { cheio: true }))) };
  };
  const turma = () => ({ titulo: 'Entrar na turma', corpo: estreito(passo(4, 'Turma'), pedeTurma(() => mostra({ titulo: 'Pedido enviado', corpo: estreito(aviso('sucesso', 'Seu professor vai ver seu pedido', 'Ele vê seu nome e seu e-mail. A turma aparece no Início quando ele aceitar.', { fala: true }), acoes(botao('Ir para o Início', '/', { cheio: true }))) }), botao('Fazer isto depois', '/'))) });
  return entrada();
}
export function chavesIA(ia, guarda) {
  const uma = (k, t, d) => chave(t, d, ia[k], async on => { await guarda({ ...ia, [k]: on }); });
  return pilha(uma('pratica', 'Na minha prática', 'Um serviço externo lê seu texto e sugere melhorias'), uma('fotos', 'Ler as fotos da minha folha', 'Um serviço externo recebe a foto e devolve o texto'), uma('escola', 'Nas tarefas da escola', 'O professor pode pedir um rascunho automático. Só ele vê, até aprovar'));
}
export function pedeTurma(feito, ...outros) {
  const c = campo({ rotulo: 'Código da turma', nome: 'codigo', ajuda: '6 letras ou números. Maiúscula ou minúscula, tanto faz.', required: true, maxlength: 6, minlength: 6, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', class: 've-codigo' });
  const f = formulario(async d => {
    const r = await app('turma-pedir', { codigo: d.codigo.trim() });
    if (r.estado === 'requested') return feito();
    if (r.estado === 'already_member') return f.falha('Você já está nesta turma', 'As tarefas dela estão em Atividades.');
    if (r.estado === 'limit') return f.falha('Chega de tentativas por hoje', 'Confira o código com seu professor e tente amanhã.');
    f.falha('Nenhuma turma aberta com este código', 'Confira com seu professor. O código pode ter mudado.');
    c.erro('Restam ' + r.restam + ' tentativas hoje.');
    c.entrada.focus();
  }, paragrafo('Digite o código que seu professor passou. Ele ainda precisa aceitar você.'), c, acoes(botao('Pedir para entrar', null, { cheio: true, tipo: 'submit' }), outros));
  return f;
}

/* ---------- Second step of the staff ---------- */
export const chaveQR = (uri, segredo) => { const q = desenho(uri); return h('div', { class: 've-pilha' }, h('svg', { class: 've-qr', viewBox: `0 0 ${q.lado} ${q.lado}`, role: 'img', 'aria-label': 'Código para ler com o aplicativo' }, h('path', { d: `M0 0h${q.lado}v${q.lado}H0z`, fill: '#fff' }), h('path', { d: q.d, fill: '#000' })), h('p', null, 'Ou digite esta chave:'), h('code', { class: 've-chave-texto' }, segredo.match(/.{1,4}/g).join(' ')), apoio('Ela só aparece aqui, uma vez.'), h('p', null, h('a', { href: uri }, 'Abrir no aplicativo deste aparelho'))); };
// The code, and then the proof: the page changes only when the server says that this same person passed the second step.
async function segundo(quem, code) {
  try { await api('auth/totp-verify', { code: limpo(code) }); } catch (e) { if (!e.rede) throw e; } // the answer may be lost, not the step
  for (let i = 0; i < 10; i++) {
    const s = await api('auth/session').catch(e => { if (!e.rede) throw e; });
    if (s && s.user?.id !== quem) return location.replace('/login#/sessao');
    if (s?.aal === 2) return location.replace('/');
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Falha(503, 'step_unconfirmed');
}
rota('/segundo-passo', async () => {
  const s = await api('auth/session');
  if (!s.user) { vai('/entrar'); return null; }
  if (s.user.role === 'student' || s.aal === 2) { location.replace('/'); return null; }
  const sai = async () => { eu.id = s.user.id; await sair(); eu.id = null; }; // what this person has on this device goes with them
  if (s.enrolled) {
    const c = codigo6('Código de 6 números', 'Abra o aplicativo no seu celular. Pode colar.');
    const f = formulario(async d => { try { await segundo(s.user.id, d.code); } catch (x) { if (x.codigo === 'invalid_code') { c.entrada.value = ''; c.entrada.focus(); } throw x; } }, paragrafo('A equipe confirma a entrada com o aplicativo autenticador.'), c, acoes(botao('Entrar', null, { cheio: true, tipo: 'submit' }), botao('Sair', sai, { texto: true })), apoio('Perdeu o celular? Peça a um administrador para zerar o segundo passo.'));
    return { titulo: 'Segundo passo', corpo: estreito(f), depois: () => c.entrada.focus() };
  }
  const liga = e => mostra({ titulo: 'Ligar o autenticador', corpo: estreito(formulario(d => segundo(s.user.id, d.code),
    h('h2', { class: 've-secao' }, '1. Leia o código com o aplicativo'), chaveQR(e.uri, e.secret), h('h2', { class: 've-secao' }, '2. Confirme'), codigo6('Código de 6 números', 'O aplicativo troca o código a cada 30 segundos.'), aviso('info', 'Qualquer aplicativo serve', 'Procure por “autenticador” na loja do seu celular.'), acoes(botao('Confirmar e entrar', null, { cheio: true, tipo: 'submit' }), botao('Sair', sai, { texto: true })))) });
  const primeira = await api('auth/totp-enroll', {});
  if (!primeira.mailed) { liga(primeira); return null; }
  const f = formulario(async d => liga(await api('auth/totp-enroll', { mailCode: limpo(d.code) })), paragrafo('Antes de ligar o autenticador, enviamos um código para o seu e-mail da escola.'), codigo6('Código do e-mail', 'Vale 15 minutos. Pode colar.'), acoes(botao('Confirmar', null, { cheio: true, tipo: 'submit' }), botao('Enviar outro código', async () => { try { await api('auth/totp-enroll', {}); f.falha('Outro código saiu', 'Só o mais novo vale. Olhe também o spam.'); } catch (x) { f.falha('Não saiu outro código', x.codigo === 'too_many_attempts' ? 'Espere 15 minutos.' : 'Tente de novo.'); } }), botao('Sair', sai, { texto: true })), apoio('Assim, só a senha não basta para ligar um autenticador na sua conta.'));
  return { titulo: 'Confirme que é você', corpo: estreito(f) };
});
const limpo = c => c.replace(/\D/g, '');

/* ---------- Links that arrive by mail ---------- */
async function confirmaConta(token) {
  const s = campo({ rotulo: 'Senha', nome: 'password', tipo: 'password', ajuda: 'A que você escolheu ao criar a conta.', autocomplete: 'current-password', required: true });
  return { titulo: 'Confirme seu e-mail', corpo: estreito(formulario(async d => { try { await api('auth/verify-email', { token, password: d.password }); location.replace('/'); } catch (x) { if (x.codigo === 'invalid_token') return mostra(vencido()); if (x.codigo === 'signup_password_mismatch') return reclama(s.entrada, 'Não é a senha escolhida para esta conta.'); throw x; } }, paragrafo('Falta só a senha para abrir a sua conta.'), s, acoes(botao('Entrar', null, { cheio: true, tipo: 'submit' })))) };
}
async function confirmaEmail(token) {
  try { await api('auth/email-confirm', { token }); } catch (e) { if (e.codigo === 'invalid_token') return solta(), { titulo: 'Link vencido', corpo: estreito(aviso('erro', 'Este link não vale mais', 'O e-mail da conta não mudou. Peça outro link em Conta, Perfil.', { fala: true }), acoes(botao('Ir para o Início', '/', { cheio: true }))) }; throw e; }
  solta();
  return { titulo: 'E-mail trocado', corpo: estreito(aviso('sucesso', 'O e-mail novo já vale', 'Use este endereço para entrar daqui em diante.', { fala: true }), acoes(botao('Continuar', '/', { cheio: true }))) };
}
rota('/privacidade', async () => ({ titulo: 'Privacidade', voltar: '/', corpo: (await import('./privacidade.js')).texto() }));

export async function comeca(s) {
  const lugar = location.pathname.replace(/\.html$/, ''), [tipo, token] = !location.hash && history.state?.link || []; // main.js took it out of the address
  eu.id = null; // no menu and no notices here
  const ja = s.user && (s.user.role === 'student' || s.aal === 2);
  if (lugar === '/auth-callback') return location.replace(ja ? '/' : s.user ? '/login#/segundo-passo' : '/login#/google');
  if (lugar === '/email-verification' || lugar === '/mfa') return location.replace('/login#/segundo-passo');
  if (new URLSearchParams(location.search).has('error')) { history.replaceState(null, '', '/login#/google'); }
  if (tipo) {
    let p;
    try { p = await (tipo === 'verify' ? confirmaConta(token) : tipo === 'email' ? confirmaEmail(token) : lugar === '/convite' ? convite(token) : trocaSenha(token)); }
    catch (e) { p = problema(e, '/', () => location.reload()); } // the link is still good: trying again means this page, not the start
    return p && mostra(p, '/', true);
  }
  if (lugar === '/convite') return mostra(conviteVencido(), '/', true);
  if (lugar === '/reset-password') return mostra(vencido(), '/', true);
  if (ja && !location.hash.startsWith('#/privacidade')) return location.replace('/');
  if (s.user && !/^#\/(segundo-passo|privacidade)/.test(location.hash)) location.hash = '#/segundo-passo';
  await abre();
}
