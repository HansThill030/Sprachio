// Notices and account, for pupils and staff.
import { h, eu, app, api, rota, vai, quando, dia, prazo, plural, NIVEL, troca, Falha } from './nucleo.js';
import { aviso, botao, acoes, bloco, cartao, colunas, etiqueta, vazio, paragrafo, apoio, lista, campo, codigo6, chave, formulario, reclama, escolha, confirma, diz, titulo, alemao, nome } from './pecas.js';
import { mostra, novidades, sair } from './main.js';
import { chavesIA, chaveQR, pedeTurma } from './entrada.js';

const texto = (...f) => h('div', { class: 've-texto ve-pilha' }, f);
const aluno = () => eu.papel === 'student';
const VOLTA = { voltar: '/conta', menu: '' };

/* ---------- Notices ---------- */
const TIPO = { retorno: ['Retorno', 'sucesso', 'certo'], versao: ['Versão nova', 'sucesso', 'certo'], devolvido: ['Para mudar', 'atencao', 'devolver'], tarefa: ['Tarefa', 'info', 'tarefa'], prazo: ['Prazo', 'info', 'prazo'], entregue: ['Entregue', 'sucesso', 'certo'], entrega: ['Entrega', 'info', 'caixa'], pedido: ['Pedido', 'atencao', 'turma'], aceito: ['Turma', 'sucesso', 'turma'], recusa: ['Turma', 'atencao', 'turma'], conta: ['Conta', 'info', 'perfil'] };
rota('/avisos', async () => {
  const l = await app('avisos'), novos = l.filter(a => !a.visto_em), vistos = l.filter(a => a.visto_em), extra = [];
  if (!aluno() && eu.papel === 'teacher') { const p = await app('painel').catch(() => null), ate = new Date(Date.now() + 36 * 36e5).toISOString(), agora = new Date().toISOString(); for (const a of p?.atividades || []) if (!a.encerrada_em && a.prazo > agora && a.prazo < ate && a.entregues < a.alunos) extra.push(cartao({ href: '#/atividade/' + a.id, etiqueta: etiqueta('Prazo', 'info', 'prazo'), titulo: 'Prazo ' + prazo(a.prazo, true), detalhe: h('span', null, nome(a.titulo), ' · ' + a.entregues + ' de ' + a.alunos + ' entregaram') })); }
  if (novos.length) app('avisos-vistos', { ate: l[0].criado_em }).then(r => novidades(r.novos || 0), () => {});
  const linha = a => { const [t, tom, i] = TIPO[a.tipo] || ['Aviso', 'info', 'info']; return cartao({ href: a.rota ? a.rota : undefined, etiqueta: etiqueta(t, tom, i), titulo: a.titulo, detalhe: h('span', null, /^(entregue|entrega|retorno|versao|devolvido|tarefa|prazo)$/.test(a.tipo) ? [nome(a.texto.split(' · ')[0]), a.texto.replace(/^.*?(?= · |$)/, '')] : a.texto, a.texto && ' · ', quando(a.criado_em)) }); };
  if (!l.length && !extra.length) return { titulo: 'Notificações', voltar: '/', menu: '', corpo: vazio('sino', 'Nada novo', aluno() ? 'Avisamos aqui quando a turma responder ou quando houver um retorno.' : 'Avisamos aqui quando alguém entregar ou pedir para entrar.', botao('Voltar ao Início', '#/', { cheio: true })) };
  return { titulo: 'Notificações', voltar: '/', menu: '', corpo: texto(novos.length || extra.length ? bloco('Novas', lista([...extra, ...novos.map(linha)])) : apoio('Nada novo.'), vistos.length ? bloco('Já vistas', lista(vistos.map(linha))) : null) };
});

/* ---------- Account ---------- */
rota('/conta', async () => {
  const c = await app('conta'), ligadas = Object.values(c.ia).filter(Boolean).length;
  const item = (rotaDe, i, t, d) => cartao({ href: '#/conta/' + rotaDe, i, titulo: t, detalhe: d });
  return { titulo: 'Conta', voltar: '/', menu: '', corpo: [h('div', null, h('h2', { class: 've-titulo' }, c.nome), apoio({ student: 'Conta de aluno', teacher: 'Conta de professor', admin: 'Administração' }[c.papel])), colunas(lista([
    item('perfil', 'perfil', 'Perfil', aluno() ? 'Nome, e-mail, nível' : 'Nome, e-mail'),
    aluno() ? item('turmas', 'turma', 'Turmas', [c.turmas.map(t => t.nome).join(', ') || 'Nenhuma turma', c.pedidos.length ? plural(c.pedidos.length, 'pedido', 'pedidos') : null].filter(Boolean).join(' · ')) : null,
    eu.papel === 'admin' ? null : item('privacidade', 'esconder', 'Privacidade e IA', aluno() ? 'Correção automática ' + (ligadas ? 'ligada em ' + ligadas + ' de 3' : 'desligada') : 'Rascunho automático ' + (c.ia.escola ? 'ligado' : 'desligado'))].filter(Boolean)), lista([
    item('seguranca', 'seguro', 'Segurança', aluno() ? 'Senha e onde está aberta' : 'Autenticador ligado, senha'), item('aparencia', 'tema', 'Aparência e leitura', 'Tema, letra, movimento'),
    item('dados', 'baixar', 'Meus dados', c.exclusao ? 'Exclusão pedida em ' + dia(c.exclusao) : aluno() ? 'Baixar ou excluir' : 'Baixar uma cópia')])), acoes(botao('Sair da conta', sair, { icone: 'sair' }))] };
});
rota('/conta/perfil', async () => {
  const c = await app('conta'); let nivel = c.nivel || c.turmas[0]?.nivel || 'A2';
  const f = formulario(async d => { await app('perfil-guardar', { nome: d.nome, ...(aluno() ? { nivel } : {}) }); eu.nome = d.nome.trim(); try { const s = JSON.parse(localStorage.getItem('sprachio:eu')); s.user.name = eu.nome; localStorage.setItem('sprachio:eu', JSON.stringify(s)); sessionStorage.setItem('sprachio:nivel:' + eu.id, nivel); } catch { /* not kept here */ } diz('Perfil guardado'); vai('/conta'); },
    campo({ rotulo: 'Nome', nome: 'nome', valor: c.nome, ajuda: aluno() ? 'Seu professor vê este nome.' : 'Seus alunos veem este nome.', required: true, maxlength: 80, autocomplete: 'name' }),
    aluno() ? escolha('Nível que você treina', 'nivel', Object.entries(NIVEL).map(([k, t]) => [k, t, c.turmas.some(x => x.nivel === k) ? 'O nível da sua turma' : null]), nivel, v => { nivel = v; }) : null, acoes(botao('Guardar', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', '#/conta')));
  const mail = !aluno() ? bloco('E-mail', paragrafo(c.email), apoio('Para trocar, fale com o administrador.')) : bloco('E-mail', paragrafo(c.email), c.email_ligado && c.senha ? h('details', { class: 've-enunciado' }, h('summary', null, 'Trocar o e-mail'), formulario(async d => {
    try { await api('auth/email-change', { email: d.email, password: d.senha }); } catch (e) { if (e.codigo === 'invalid_credentials') return reclama(mail.querySelector('[name=senha]'), 'Senha errada.'); throw e; }
    mostra({ titulo: 'Confirme o e-mail novo', ...VOLTA, voltar: '/conta/perfil', corpo: texto(aviso('sucesso', 'Enviamos um link para ' + d.email, 'Abra o link em até 1 hora. Até lá, vale o e-mail antigo.', { fala: true, i: 'carta' }), acoes(botao('Voltar para Conta', '#/conta', { cheio: true }))) });
  }, campo({ rotulo: 'E-mail novo', nome: 'email', tipo: 'email', required: true, autocapitalize: 'none', maxlength: 254, ajuda: 'Você confirma pelo e-mail novo.' }), campo({ rotulo: 'Sua senha', nome: 'senha', tipo: 'password', required: true, autocomplete: 'current-password' }), acoes(botao('Enviar o link', null, { tipo: 'submit' })))) : apoio('A troca de e-mail precisa do envio de e-mails, que ainda não está ligado.'));
  return { titulo: 'Perfil', ...VOLTA, corpo: texto(f, mail) };
});
rota('/conta/privacidade', async () => {
  const c = await app('conta'), falha = h('div');
  const guardaIA = async novo => { try { Object.assign(c.ia, await app('ia-guardar', novo)); troca(falha); } catch (e) { troca(falha, aviso('erro', 'A escolha não foi guardada', 'Continua como estava. Tente de novo.', { fala: true })); throw e; } };
  if (!aluno()) return { titulo: 'Privacidade e IA', ...VOLTA, corpo: texto(titulo('Correção automática'), falha, chave('Rascunho nas minhas correções', 'Um serviço externo lê o texto do aluno e sugere um retorno. Só você vê, até aprovar', c.ia.escola, async on => { await guardaIA({ pratica: false, fotos: false, escola: on }); }), paragrafo('Só funciona se a escola, você e o aluno permitirem. O aluno pode desligar quando quiser.'), apoio('Você corrige e publica tudo sem ele, do mesmo jeito.'), h('p', null, h('a', { href: '#/politica' }, 'Ler a política de privacidade'))) };
  return { titulo: 'Privacidade e IA', ...VOLTA, corpo: texto(titulo('Correção automática'), falha, chavesIA(c.ia, guardaIA), bloco('Bom saber', h('ul', { class: 've-pontos' }, h('li', null, 'Tudo funciona com as três desligadas.'), h('li', null, 'Se desligar, o que já foi feito fica. Nada novo é enviado.'), h('li', null, 'A correção automática erra. Não é nota.'))), h('p', null, h('a', { href: '#/politica' }, 'Ler a política de privacidade'))) };
});
rota('/politica', async () => ({ titulo: 'Privacidade', voltar: '/conta/privacidade', menu: '', corpo: (await import('./privacidade.js')).texto() }));
rota('/conta/seguranca', async () => {
  const c = await app('conta'), outros = c.aberta.filter(s => !s.aqui);
  const senha = c.senha ? bloco('Trocar a senha', formulario(async (d, f) => {
    try { await api('auth/password-change', { current: d.atual, password: d.nova }); } catch (e) { if (e.codigo === 'invalid_credentials') return reclama(f.querySelector('[name=atual]'), 'Não é a senha de agora.'); throw e; }
    mostra({ titulo: 'Segurança', ...VOLTA, corpo: texto(aviso('sucesso', 'Senha trocada', 'Os outros aparelhos saíram da conta. Um aviso vai para o seu e-mail. Não foi você? Fale com a escola na hora.', { fala: true }), acoes(botao('Voltar para Conta', '#/conta', { cheio: true }))) });
  }, h('input', { type: 'text', autocomplete: 'username', value: c.email, readonly: true, class: 've-oculto', tabindex: '-1', 'aria-hidden': 'true' }), campo({ rotulo: 'Senha de agora', nome: 'atual', tipo: 'password', ajuda: 'Para ter certeza de que é você.', autocomplete: 'current-password', required: true, maxlength: 128 }), campo({ rotulo: 'Senha nova', nome: 'nova', tipo: 'password', ajuda: 'Pelo menos 12 caracteres. Uma frase serve. Pode colar.', autocomplete: 'new-password', required: true, minlength: 12, maxlength: 128 }), acoes(botao('Trocar a senha', null, { cheio: true, tipo: 'submit' })))) : bloco('Senha', apoio('Esta conta entra pelo Google.'));
  return { titulo: 'Segurança', ...VOLTA, corpo: texto(aluno() ? null : bloco('Aplicativo autenticador', h('p', null, etiqueta('Protegida', 'sucesso', 'seguro')), paragrafo((c.autenticador?.desde ? 'Ligado desde ' + dia(c.autenticador.desde) + '. ' : 'Ligado. ') + 'Obrigatório para professores e administradores.'), acoes(botao('Trocar de aparelho', '#/conta/autenticador')), apoio('Vamos pedir o código do aparelho de agora. Perdeu o aparelho? Peça a um administrador.')), senha,
    bloco('Onde sua conta está aberta', h('ul', { class: 've-lista' }, c.aberta.map(s => h('li', { class: 've-cartao' }, h('b', null, s.aqui ? 'Aqui' : 'Outro lugar'), h('span', { class: 've-apoio' }, s.aqui ? 'Em uso agora' : 'Última vez ' + quando(s.em))))), outros.length ? acoes(botao('Sair dos outros lugares', async () => { const r = await api('auth/sessions-close', {}); diz(plural(r.closed, 'lugar fechado', 'lugares fechados')); vai('/conta/seguranca'); })) : null, apoio('Mostramos só a hora. Não guardamos aparelho, endereço nem cidade.'))) };
});
rota('/conta/autenticador', () => {
  const c = codigo6('Código de 6 números', 'Do autenticador que já está ligado.');
  const novo_ = e => ({ titulo: 'Aparelho novo', ...VOLTA, voltar: '/conta/seguranca', corpo: texto(formulario(async d => { await api('auth/totp-change', { confirm: d.code.replace(/\D/g, '') }); mostra({ titulo: 'Segurança', ...VOLTA, corpo: texto(aviso('sucesso', 'O aparelho novo já vale', 'O antigo parou. Um aviso vai para o seu e-mail. Não foi você? Fale com o administrador na hora.', { fala: true }), acoes(botao('Voltar para Segurança', '#/conta/seguranca', { cheio: true }))) }); }, titulo('1. Leia o código com o aplicativo'), chaveQR(e.uri, e.secret), titulo('2. Confirme'), codigo6('Código de 6 números do aparelho novo', 'O aplicativo troca o código a cada 30 segundos.'), acoes(botao('Confirmar a troca', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', '#/conta/seguranca')))) });
  return { titulo: 'Trocar de aparelho', ...VOLTA, voltar: '/conta/seguranca', corpo: texto(formulario(async d => { mostra(novo_(await api('auth/totp-change', { code: d.code.replace(/\D/g, '') }))); }, paragrafo('Primeiro, o código do aparelho de agora.'), c, acoes(botao('Continuar', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', '#/conta/seguranca')), apoio('Perdeu o aparelho? Peça a um administrador.'))) };
});
rota('/conta/aparencia', () => {
  let a = {}; try { a = JSON.parse(localStorage.getItem('sprachio:aparencia')) || {}; } catch { /* first time */ }
  const poe = x => { a = { ...a, ...x }; window.sprachioAparencia(a); };
  return { titulo: 'Aparência e leitura', ...VOLTA, corpo: texto(escolha('Tema', 'tema', [['aparelho', 'Igual ao aparelho', 'Muda sozinho'], ['claro', 'Claro', 'Fundo claro sempre'], ['escuro', 'Escuro', 'Fundo escuro sempre']], a.tema || 'aparelho', v => poe({ tema: v })), titulo('Leitura'), chave('Letra maior', 'Aumenta 25% em todas as telas', !!a.letra, on => { poe({ letra: on }); }), chave('Mais espaço entre linhas', 'Ajuda em textos longos', !!a.linhas, on => { poe({ linhas: on }); }), chave('Menos movimento', 'Sem animação. O site já segue o que o aparelho pede', !!a.parado, on => { poe({ parado: on }); }), bloco('Exemplo', alemao('So sieht ein Text aus. Meiner Meinung nach ist das gut zu lesen.', { class: 've-leitura ve-papel' })), apoio('Vale para este aparelho.')) };
});

/* ---------- My data ---------- */
rota('/conta/dados', async () => {
  const c = await app('conta');
  const pede = () => mostra({ titulo: 'Excluir a conta', ...VOLTA, voltar: '/conta/dados', corpo: texto(aviso('atencao', 'Depois que a escola confirmar, não tem volta', 'Você perde textos, retornos, cartões e o lugar na turma. Até lá, pode cancelar o pedido.'), cartao({ ao: baixa, titulo: 'Antes, baixe seus dados', detalhe: 'Depois da exclusão não dá mais', i: 'baixar' }), formulario(async (d, f) => { if (d.confirmar.trim().toUpperCase() !== 'EXCLUIR') return reclama(f.querySelector('[name=confirmar]'), 'Escreva EXCLUIR.'); await app('exclusao-pedir', { confirmar: 'EXCLUIR' }); mostra({ titulo: 'Exclusão pedida', ...VOLTA, corpo: texto(aviso('info', 'Pedido enviado ' + quando(Date.now()), 'Sua conta funciona até a escola confirmar.', { fala: true }), acoes(botao('Voltar para Conta', '#/conta', { cheio: true }), botao('Cancelar o pedido', cancela))) }); }, campo({ rotulo: 'Digite EXCLUIR para confirmar', nome: 'confirmar', ajuda: 'Assim evitamos um toque sem querer.', required: true, autocomplete: 'off', autocapitalize: 'characters' }), acoes(botao('Pedir a exclusão', null, { perigo: true, tipo: 'submit' }), botao('Manter minha conta', '#/conta/dados')))) });
  return { titulo: 'Meus dados', ...VOLTA, corpo: texto(c.exclusao ? [aviso('info', 'Exclusão pedida em ' + dia(c.exclusao), 'A escola ainda não confirmou. Sua conta funciona até lá.'), acoes(botao('Cancelar o pedido', cancela, { cheio: true }))] : null,
    bloco('Baixar', paragrafo(aluno() ? 'Um arquivo com seus textos, retornos, cartões e escolhas.' : 'Um arquivo com seu perfil, suas atividades e seus retornos.'), acoes(botao('Baixar meus dados', baixa, { cheio: !c.exclusao, icone: 'baixar' })), apoio('Em computador da escola, apague o arquivo depois.')),
    aluno() ? c.exclusao ? null : bloco('Excluir a conta', paragrafo('Você pede, a escola confirma. Só então seus textos e cartões são apagados.'), acoes(botao('Quero excluir', pede))) : bloco('Encerrar a conta', paragrafo('Peça ao administrador. Antes, as turmas passam para outra pessoa.'))) };
});
async function cancela() { await app('exclusao-cancelar'); diz('Pedido cancelado'); vai('/conta/dados'); }
async function baixa() {
  let r; try { r = await fetch('/api/v1/export', { cache: 'no-store', headers: { 'X-Conta': eu.id } }); } catch { return diz('Sem internet. Tente de novo.'); }
  if (!r.ok) return diz('Não deu para preparar o arquivo. Tente de novo.');
  const u = URL.createObjectURL(await r.blob()), a = h('a', { href: u, download: 'meus-dados-sprachio.json' });
  a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); diz('Arquivo baixado');
}

/* ---------- Classes of a pupil ---------- */
rota('/conta/turmas', async () => {
  if (!aluno()) throw new Falha(403, 'denied');
  const c = await app('conta');
  const sai = t => async () => { if (!await confirma({ titulo: 'Sair da ' + t.nome + '?', texto: 'Você não vê mais as tarefas dela. Seus textos continuam com você. Para voltar, seu professor precisa aceitar de novo.', sim: 'Sair da turma', nao: 'Continuar na turma', perigo: true })) return; await app('turma-sair', { turma: t.id }); diz('Você saiu da ' + t.nome); vai('/conta/turmas'); };
  return { titulo: 'Turmas', ...VOLTA, corpo: texto(c.turmas.length ? bloco('Você participa', h('ul', { class: 've-lista' }, c.turmas.map(t => h('li', { class: 've-cartao' }, h('b', null, t.nome), h('span', { class: 've-apoio' }, t.professor + (t.nivel ? ' · ' + NIVEL[t.nivel] : '')), acoes(botao('Sair da turma', sai(t), { 'aria-label': 'Sair da ' + t.nome })))))) : null,
    c.pedidos.length ? bloco('Esperando resposta', h('ul', { class: 've-lista' }, c.pedidos.map(t => h('li', { class: 've-cartao' }, h('b', null, t.nome), h('span', { class: 've-apoio' }, 'Pedido enviado ' + quando(t.created_at)), acoes(botao('Cancelar o pedido', async () => { await app('turma-cancelar', { turma: t.id }); diz('Pedido cancelado'); vai('/conta/turmas'); })))))) : null, !c.turmas.length && !c.pedidos.length ? paragrafo('Você ainda não está em nenhuma turma.') : null, acoes(botao(c.turmas.length ? 'Entrar em outra turma' : 'Entrar em uma turma', '#/conta/turmas/entrar', { cheio: true }))) };
});
rota('/conta/turmas/entrar', () => ({ titulo: 'Entrar em uma turma', ...VOLTA, voltar: '/conta/turmas', corpo: texto(pedeTurma(() => { diz('Pedido enviado'); vai('/conta/turmas'); }, botao('Cancelar', '#/conta/turmas'))) }));
