// Pupil: start, activities, writing for the class, delivering, feedback.
import { h, eu, app, recibo, rota as rotaDe, vai, quando, prazo, dia, plural, palavras, NIVEL, novoId, troca, local, CHEIO, Falha } from './nucleo.js';
import { aviso, botao, acoes, bloco, cartao, colunas, confirma, destaque, etiqueta, vazio, paragrafo, apoio, nome, alemao, lista, marca, folha, legenda, CRITERIO, campo, formulario, diz, titulo } from './pecas.js';
import { mostra, novidades } from './main.js';
import { apaga, arruma, busca, editor, origem, sobra, versoes, confirmaRascunho } from './rascunho.js';
import { pedeTurma } from './entrada.js';
import { CONFERIR } from './acervo.js';

// The teacher's pages borrow parts from here, but not the pages.
const rota = (molde, f) => rotaDe(molde, a => { if (eu.papel !== 'student') throw new Falha(403, 'denied'); return f(a); });

/* ---------- What a task needs from the pupil ---------- */
const acabou = t => t.encerrada_em || t.arquivada_em; // not even a text that was given back goes in any more
export const fase = t => t.status === 'recusada' ? acabou(t) ? 'fechada' : 'devolvida' : t.status === 'corrigida_professora' ? 'retorno' : t.entrega ? 'entregue' : acabou(t) || t.prazo && t.prazo < new Date().toISOString() && !t.aceita_atraso ? 'fechada' : 'fazer';
const novo = t => fase(t) === 'retorno' && !t.lido_em;
const porPrazo = (a, b) => (a.prazo || '9') < (b.prazo || '9') ? -1 : 1;
const ate = t => (t.prova_min ? 'Fazer até ' : 'Entregar até ') + prazo(t.prazo);
const rumo = t => ({ retorno: '#/retorno/', devolvida: '#/tarefa/', fechada: '#/tarefa/' }[fase(t)] || '#/tarefa/') + t.id;
const cartaoTarefa = (t, comTurma = true) => {
  const f = fase(t), turma = comTurma && t.turma;
  return cartao({ href: rumo(t), titulo: nome(t.titulo),
    etiqueta: { devolvida: etiqueta('Para mudar', 'atencao', 'devolver'), retorno: etiqueta(novo(t) ? t.versoes > 1 ? 'Versão nova' : 'Retorno novo' : 'Com retorno', 'sucesso', 'certo'), entregue: etiqueta('Esperando correção', 'info', 'prazo'), fechada: etiqueta('Encerrada', '', 'privado'), fazer: etiqueta('A fazer', '', 'tarefa') }[f],
    detalhe: [turma, { devolvida: t.professor + ' deixou um recado. Mude e entregue de novo.', retorno: 'Publicado ' + quando(t.corrigido_em), entregue: 'Entregue ' + quando(t.enviado_em), fechada: t.prazo ? 'O prazo passou em ' + dia(t.prazo) : 'Não aceita mais textos', fazer: t.prazo ? ate(t) : 'Sem prazo' }[f]].filter(Boolean) });
};
const cartaoRascunho = r => cartao({ href: '#/escrever/' + encodeURIComponent(r.chave), etiqueta: etiqueta('Rascunho', '', 'lapis'), titulo: nome(r.titulo), detalhe: plural(r.palavras, 'palavra', 'palavras') + ' · guardado ' + quando(r.atualizado_em) });

// A draft of something the class handed out, with the id of the task; the exams done alone have short names.
const daTarefa = chave => chave.match(/^(?:tarefa|prova):([0-9a-f-]{36})$/)?.[1];
const semTarefa = p => p.escritos.filter(r => r.palavras && daTarefa(r.chave) && !p.tarefas.some(t => t.id === daTarefa(r.chave)));
// A draft that can no longer be handed in: to read, to copy, or to throw away. Nothing if there is none.
export async function parado(chave) {
  const r = await busca(chave).catch(e => { if (e.rede) return null; throw e; });
  if (!r?.texto?.trim()) return null;
  return [bloco('Seu rascunho, que não foi entregue', alemao(r.texto, { class: 've-leitura ve-papel' })), r.outra?.texto ? bloco('O mesmo rascunho, em outro aparelho ou aba', alemao(r.outra.texto, { class: 've-leitura ve-papel' })) : null, versoes({ chave, agora: () => r.texto }).raiz,
    r.outra ? null : acoes(botao('Apagar este rascunho', async () => { if (await confirma({ titulo: 'Apagar o rascunho?', texto: 'O texto some. Não dá para desfazer.', sim: 'Apagar', nao: 'Ficar com ele', perigo: true })) { await apaga(chave); diz('Rascunho apagado'); vai('/atividades'); } }, { texto: true, icone: 'excluir' }))];
}

/* ---------- Start ---------- */
rota('/', async () => {
  const p = await app('painel');
  novidades(p.avisos); arruma(p.escritos);
  const T = f => p.tarefas.filter(t => fase(t) === f), fazer = T('fazer').sort(porPrazo), voltou = T('devolvida'), novos = p.tarefas.filter(novo), corpo = [], lado = [];
  for (const r of p.recusas) corpo.push(aviso('atencao', r.titulo, r.texto, { fala: true }));
  if (!p.turmas.length) {
    for (const r of p.pedidos) corpo.push(aviso('info', 'Pedido enviado para a ' + r.nome, r.professor + ' ainda não respondeu. Você recebe um aviso.', { i: 'prazo' }));
    corpo.push(bloco(p.pedidos.length ? 'Entrar em outra turma' : 'Entre na sua turma', pedeTurma(() => { diz('Pedido enviado'); vai('/'); })));
  }
  const primeira = voltou[0] || fazer[0];
  if (primeira) {
    const r = p.escritos.find(x => x.chave === 'tarefa:' + primeira.id), volta = fase(primeira) === 'devolvida';
    corpo.push(destaque(h('span', { class: 've-apoio' }, volta ? 'Texto devolvido' : 'Próxima tarefa'), h('h2', { class: 've-secao' }, nome(primeira.titulo)), paragrafo(volta ? primeira.professor + ' deixou um recado. Mude e entregue de novo.' : [primeira.turma, primeira.prazo ? ate(primeira) : 'sem prazo'].join(' · ')),
      botao(volta ? 'Ver o recado' : r ? 'Continuar a escrever' : 'Abrir a tarefa', r && !volta && !primeira.prova_min ? '#/escrever/' + encodeURIComponent(r.chave) : '#/tarefa/' + primeira.id, { cheio: true })));
  } else if (p.turmas.length) corpo.push(aviso('sucesso', 'Nada para entregar agora', 'Quando seu professor passar uma tarefa, ela aparece aqui.'));
  if (novos.length) corpo.push(bloco(novos.length > 1 ? 'Retornos novos' : 'Retorno novo', lista(novos.slice(0, 3).map(t => cartao({ href: '#/retorno/' + t.id, titulo: nome(t.titulo), detalhe: t.professor + (t.versoes > 1 ? ' publicou uma versão nova, ' : ' publicou ') + quando(t.corrigido_em) })))));
  const esperando = T('entregue');
  if (esperando.length) corpo.push(bloco('Esperando correção', lista(esperando.slice(0, 2).map(t => cartaoTarefa(t)))));
  const aberto = r => !daTarefa(r.chave) || p.tarefas.some(t => t.id === daTarefa(r.chave) && ['fazer', 'devolvida'].includes(fase(t))); // a draft of a delivered task leads nowhere
  const rasc = p.escritos.filter(r => r.palavras && !(primeira && daTarefa(r.chave) === primeira.id) && aberto(r));
  if (rasc.length) corpo.push(bloco('Continuar de onde parou', lista(rasc.slice(0, 2).map(cartaoRascunho))));
  lado.push(bloco(p.turmas.length ? 'Por conta própria' : p.pedidos.length ? 'Enquanto espera' : 'Ou comece por conta própria', lista([
    p.turmas.length ? null : cartao({ href: '#/acervo', titulo: 'Praticar escrita', detalhe: 'Escolha um enunciado do acervo. Sem prazo.', i: 'lapis' }),
    cartao({ href: '#/vocabulario', titulo: 'Vocabulário', detalhe: p.cartoes.hoje ? plural(p.cartoes.hoje, 'palavra', 'palavras') + ' para hoje, uns ' + Math.max(1, Math.ceil(p.cartoes.hoje * 0.6)) + ' minutos' : p.cartoes.total ? 'Nada para rever hoje' : 'Crie seu primeiro cartão' }),
    p.turmas.length ? cartao({ href: '#/acervo', titulo: 'Um enunciado do acervo', detalhe: 'Sem prazo' }) : null].filter(Boolean))));
  return { titulo: 'Olá, ' + eu.nome.split(' ')[0], corpo: colunas(corpo, lado) };
});

/* ---------- Activities ---------- */
rota('/atividades', async () => {
  const p = await app('painel');
  novidades(p.avisos); arruma(p.escritos);
  const soltos = semTarefa(p);
  if (!p.tarefas.length && !soltos.length) return { titulo: 'Atividades', corpo: vazio('tarefa', 'Nenhuma atividade ainda', p.turmas.length ? 'As tarefas da sua turma aparecem aqui.' : 'As tarefas aparecem aqui quando você entrar em uma turma.', p.turmas.length ? null : botao('Entrar em uma turma', '#/conta/turmas/entrar', { cheio: true }), botao('Praticar por conta própria', '#/praticar', { cheio: !!p.turmas.length })) };
  const T = f => p.tarefas.filter(f), a = { volta: T(t => fase(t) === 'devolvida'), novos: T(novo), fazer: T(t => fase(t) === 'fazer').sort(porPrazo), espera: T(t => fase(t) === 'entregue'), lidos: T(t => fase(t) === 'retorno' && !novo(t)), fechadas: T(t => fase(t) === 'fechada') };
  const n = a.volta.length + a.fazer.length, resumo = [n && n + ' para fazer', a.espera.length && plural(a.espera.length, 'entregue', 'entregues'), a.novos.length + a.lidos.length && a.novos.length + a.lidos.length + ' com retorno'].filter(Boolean).join(', ');
  const parte = (t, l) => l.length ? bloco(t, lista(l.map(x => cartaoTarefa(x)))) : null;
  return { titulo: 'Atividades', corpo: [apoio(resumo || 'Nada para fazer agora'), parte('Texto devolvido', a.volta), parte('Retorno novo', a.novos), parte('Para fazer', a.fazer), parte('Entregue', a.espera), parte('Com retorno', a.lidos), parte('Encerradas sem entrega', a.fechadas), soltos.length ? bloco('Rascunhos de tarefas que não existem mais', lista(soltos.map(r => cartao({ href: '#/tarefa/' + daTarefa(r.chave), titulo: nome(r.titulo), detalhe: plural(r.palavras, 'palavra', 'palavras') + ' · guardado ' + quando(r.atualizado_em) })))) : null] };
});

const dadosTarefa = t => [t.turma, NIVEL[t.nivel], t.prazo ? (t.prova_min ? 'fazer até ' : 'entregar até ') + prazo(t.prazo, true) : 'sem prazo'].join(' · ');
export const caixaEnunciado = (texto, aberto = true) => h('details', { class: 've-enunciado', open: aberto }, h('summary', null, 'Enunciado'), alemao(texto));
// On a text that was handed in: to look at, not to change.
export const guardadas = (t, chave) => versoes({ chave, agora: () => t.texto }).raiz;
rota('/tarefa/:id', async ({ id }) => {
  const t = await app('tarefa', { id }).catch(e => { if (e.status === 404) return null; throw e; });
  if (!t) {
    const resto = [await parado('tarefa:' + id), await parado('prova:' + id)].filter(Boolean);
    if (!resto.length) throw new Falha(404, 'not_found');
    return { titulo: 'Tarefa', voltar: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, aviso('atencao', 'Esta tarefa não existe mais', 'Seu professor a apagou, ou você saiu da turma. O que você escreveu está aqui.'), resto) };
  }
  const f = fase(t);
  if (f === 'retorno') { vai('/retorno/' + id); return null; }
  if (t.prova_min) return (await import('./praticar.js')).tarefaProva(t);
  const topo = [h('h2', { class: 've-titulo' }, nome(t.titulo)), apoio(dadosTarefa(t))], escrever = '#/escrever/' + encodeURIComponent('tarefa:' + id), base = { titulo: 'Tarefa', voltar: '/atividades' };
  if (f === 'entregue') await sobra('tarefa:' + id, t.texto);
  if (f === 'entregue') return { ...base, titulo: 'Meu texto', corpo: h('div', { class: 've-texto ve-pilha' }, topo, aviso('sucesso', 'Entregue ' + quando(t.enviado_em), t.professor + ' ainda não publicou o retorno. Você recebe um aviso.' + (t.atrasada ? ' O texto chegou marcado como atrasado.' : '')), apoio(plural(palavras(t.texto), 'palavra', 'palavras')), alemao(t.texto, { class: 've-leitura ve-papel' }), guardadas(t, 'tarefa:' + id)) };
  if (f === 'fechada') return { ...base, corpo: h('div', { class: 've-texto ve-pilha' }, topo, aviso('atencao', 'Esta tarefa não aceita mais textos', 'O prazo passou, ou seu professor encerrou. Fale com ele.', { fala: true }), t.recado ? aviso('info', 'Recado de ' + t.professor, '“' + t.recado + '”', { i: 'devolver' }) : null, await parado('tarefa:' + id) || (t.texto ? bloco('Seu texto', alemao(t.texto, { class: 've-leitura ve-papel' })) : null), caixaEnunciado(t.enunciado, false), acoes(botao('Ver as atividades', '#/atividades', { cheio: true }), botao('Praticar por conta própria', '#/praticar'))) };
  const r = await busca('tarefa:' + id), atrasou = t.prazo && t.prazo < new Date().toISOString();
  return { ...base, corpo: h('div', { class: 've-texto ve-pilha' }, topo,
    f === 'devolvida' ? aviso('atencao', t.professor + ' devolveu seu texto', '“' + t.recado + '”', { i: 'devolver' }) : null,
    atrasou && f === 'fazer' ? aviso('atencao', 'O prazo passou em ' + dia(t.prazo), 'Você ainda pode entregar. Seu texto chega com a marca “atrasado”.') : null,
    bloco('Enunciado', alemao(t.enunciado, { class: 've-leitura ve-papel' })), t.min_palavras ? apoio('Mínimo de ' + t.min_palavras + ' palavras') : null,
    bloco('O que vai ser olhado', paragrafo('Conteúdo, estrutura, vocabulário e gramática.'), apoio('Você pode escrever aos poucos. O texto fica guardado.')),
    acoes(botao(r?.texto || f === 'devolvida' ? 'Continuar a escrever' : 'Começar a escrever', escrever, { cheio: true }))) };
});

/* ---------- Writing ---------- */
rota('/escrever/:chave', async ({ chave }) => {
  const [tipo, id] = chave.split(':');
  if (tipo !== 'tarefa') return (await import('./praticar.js')).escrever(chave);
  let t;
  try { t = await app('tarefa', { id }); local.por('tarefa:' + id, t); } catch (e) { if (!e.rede || !(t = local.ler('tarefa:' + id))) throw e; }
  if (!['fazer', 'devolvida'].includes(fase(t)) || t.prova_min) { vai('/tarefa/' + id); return null; }
  const r = await busca(chave).catch(e => { if (e.rede) return null; throw e; }), ed = editor({ chave, titulo: t.titulo, texto: r?.texto ?? t.texto ?? '', min: t.min_palavras || 0, outra: r?.outra });
  const segue = botao('Conferir e entregar', () => {
    if (ed.escolhaPendente()) return;
    if (!ed.palavras()) { diz('Escreva o texto primeiro.'); return ed.entrada.focus(); }
    ed.agora(); vai('/entregar/' + id);
  }, { cheio: true });
  return { titulo: 'Escrever', voltar: '/tarefa/' + id, semMenu: true, corpo: h('div', { class: 've-escrever' }, h('div', { class: 've-pilha' }, h('h2', { class: 've-secao ve-nome-tarefa' }, nome(t.titulo)), t.recado ? aviso('atencao', 'Recado de ' + t.professor, '“' + t.recado + '”', { i: 'devolver' }) : null, caixaEnunciado(t.enunciado)),
    h('div', { class: 've-pilha' }, ed.raiz, acoes(segue, botao('Usar foto da folha', '#/folha/' + encodeURIComponent(chave), { icone: 'camera', texto: true }), botao('Sair e guardar', async () => { await ed.agora(); vai('/'); }, { texto: true })), ed.guardadas)) };
});
export async function mandaEntrega(id, chave, texto) {
  await confirmaRascunho(chave);
  const r = await recibo('entregar', { tarefa: id, texto, ...origem(chave) }, 'entregue');
  if (r?.estado !== 'entregue' || typeof r.id !== 'string' || typeof r.em !== 'string' || !Number.isFinite(Date.parse(r.em))) throw new Falha(0, 'delivery_unconfirmed');
  if (typeof r.mesmo_texto !== 'boolean') throw new Falha(0, 'delivery_unconfirmed');
  return r;
}
rota('/entregar/:id', async ({ id }) => {
  const chave = 'tarefa:' + id, r = await busca(chave), t = await app('tarefa', { id }).catch(e => { if (e.rede) return local.ler('tarefa:' + id); throw e; });
  if (!r?.texto?.trim()) { vai('/tarefa/' + id); return null; }
  if (r.outra) { vai('/escrever/' + encodeURIComponent(chave)); return null; } // two versions: choose first
  const n = palavras(r.texto), falta = (t.min_palavras || 0) - n;
  const envia = async () => {
    let r_;
    try { r_ = await mandaEntrega(id, chave, r.texto); }
    catch (e) {
      if (e.rede) return mostra(incerto());
      if (['task_closed', 'not_found'].includes(e.codigo)) { vai('/tarefa/' + id); return; } // that page says why and shows the text
      if (e.codigo === 'draft_conflict') { vai('/escrever/' + encodeURIComponent(chave)); diz('Este texto mudou em outro aparelho ou aba. Escolha com qual continua.'); return; }
      throw e;
    }
    await sobra(chave, r.texto); local.tirar('tarefa:' + id);
    mostra(chegou(t, r_.outra));
  };
  const incerto = () => ({ titulo: 'Envio', menu: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, aviso('atencao', 'Não sabemos se chegou', 'A internet caiu durante o envio. ' + (local.cheio() ? CHEIO : 'Seu texto está guardado neste aparelho. Nada se perdeu.'), { fala: true, i: 'offline' }), paragrafo('Verifique antes de enviar de novo. Assim o texto não vai duas vezes.'),
    acoes(botao('Verificar a entrega', async () => { try { const agora = await app('tarefa', { id }); if (agora.entrega && agora.status !== 'recusada') { await sobra(chave, agora.texto); mostra(chegou(agora, agora.texto !== r.texto)); } else mostra(naoChegou()); } catch (e) { if (!e.rede) throw e; diz('Ainda sem internet. Tente de novo em um minuto.'); } }, { cheio: true }), botao('Ver meu texto', '#/escrever/' + encodeURIComponent(chave)))) });
  const naoChegou = () => ({ titulo: 'Envio', menu: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, aviso('erro', 'Seu texto não chegou', (local.cheio() ? CHEIO : 'Ele está guardado neste aparelho.') + ' Pode entregar de novo: não vai duplicar.', { fala: true }), acoes(botao('Entregar de novo', envia, { cheio: true }), botao('Ver meu texto', '#/escrever/' + encodeURIComponent(chave)))) });
  return { titulo: 'Conferir e entregar', voltar: '/escrever/' + encodeURIComponent(chave), menu: '/atividades', corpo: colunas([
    bloco('Seu texto', apoio(plural(n, 'palavra', 'palavras') + (t.min_palavras ? ' · mínimo ' + t.min_palavras : '')), alemao(r.texto, { class: 've-leitura ve-papel' })), falta > 0 ? aviso('atencao', plural(falta, 'palavra falta', 'palavras faltam') + ' para o mínimo', 'Você pode voltar ao texto ou entregar assim.') : null], [
    bloco('Antes de entregar', CONFERIR.map(x => marca(x)), apoio('Só para você. Seu professor não vê esta lista.')),
    aviso('info', 'Depois de entregar, o texto não muda', 'Se precisar corrigir algo, fale com ' + t.professor + '.'),
    acoes(botao('Entregar', envia, { cheio: true }), botao('Voltar ao texto', '#/escrever/' + encodeURIComponent(chave)))]) };
});
export const chegou = (t, outra) => ({ titulo: 'Entregue', menu: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, aviso('sucesso', 'Seu texto chegou', t.professor + ' já pode ler.', { fala: true }), outra ? [aviso('atencao', 'Chegou a versão de outro aparelho ou aba', 'Este texto já tinha sido entregue de lá. O daqui ficou em Versões guardadas, junto do texto entregue, por 30 dias.'), acoes(botao('Ver as duas versões', '#/tarefa/' + t.id))] : null,
  bloco('O que acontece agora', h('ol', { class: 've-passos' }, h('li', null, t.professor + ' lê e comenta.'), h('li', null, 'Você recebe uma notificação.'), h('li', null, 'O retorno aparece em Atividades.'))), acoes(botao('Ir para o Início', '#/', { cheio: true }), botao('Ver atividades', '#/atividades'))) });

/* ---------- Feedback ---------- */
// Feedback stored before the new screens has another shape; both are shown the same way.
export function retorno(f, texto) {
  if (!f) return null;
  if (f.v === 2) return { bem: f.geral, frases: f.frases, pontos: Object.keys(CRITERIO).map(k => [CRITERIO[k], f.pontos[k], f.notas[k]]), soltas: [] };
  const frases = [], soltas = [];
  for (const k of f.korrekturen || []) {
    const inicio = typeof k?.original === 'string' && k.original ? texto.indexOf(k.original) : -1, x = { inicio, trecho: k?.original || '', melhor: k?.korrektur || '', comentario: k?.erklaerung || '', categoria: 'gramatica', tipo: 'Correção' };
    if (inicio >= 0 && !frases.some(y => inicio < y.inicio + y.trecho.length && y.inicio < inicio + x.trecho.length)) frases.push(x); else if (x.trecho) soltas.push(x);
  }
  const R = f.rubric?.scores;
  return { bem: f.tipp, frases: frases.sort((a, b) => a.inicio - b.inicio), soltas, ate: 3, pontos: [['Conteúdo', R?.task, f.erfuellung], ['Estrutura', R?.structure, f.aufbau], ['Linguagem', R?.accuracy, f.sprache], ...(R ? [['Vocabulário', R.range, '']] : [])] };
}
export const pontos = r => bloco('Pontos de estudo', h('dl', { class: 've-pontuacao' }, r.pontos.map(([c, n, x]) => h('div', null, h('dt', null, c), h('dd', null, n === undefined || n === null ? null : h('b', null, n + ' de ' + (r.ate || 4)), x && h('p', null, x))))), apoio('Os pontos são para estudar. Não são nota oficial.'));
export const soltas = r => r.soltas.length ? bloco('Outras correções', lista(r.soltas.map(x => h('div', { class: 've-cartao' }, h('span', { class: 've-corpo' }, h('span', { lang: 'de' }, h('del', null, x.trecho), ' ', h('ins', null, x.melhor)), h('span', { class: 've-apoio' }, x.comentario)))))) : null;
rota('/retorno/:id', async ({ id }) => {
  const t = await app('tarefa', { id, lido: true });
  if (!t.feedback) { vai('/tarefa/' + id); return null; }
  const r = retorno(t.feedback, t.texto);
  return { titulo: 'Retorno', voltar: '/atividades', menu: '/atividades', corpo: [h('h2', { class: 've-titulo' }, nome(t.titulo)),
    apoio((t.versoes > 1 ? 'Versão nova de ' : 'Escrito por ') + t.professor + ', ' + quando(t.corrigido_em) + '. Entregue ' + quando(t.enviado_em) + (t.prova_min ? '. Simulado, não é resultado oficial.' : '.')),
    r.frases.length ? legenda() : null, folha(t.texto, r.frases, { bem: r.bem }), soltas(r), pontos(r),
    acoes(r.frases.length ? botao('Rever um erro', '#/rever/' + id + '/0', { cheio: true }) : botao('Praticar escrita', '#/acervo', { cheio: true }), botao('Ver só o meu texto', () => mostra({ titulo: 'Meu texto', voltar: '/', menu: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, h('h2', { class: 've-secao' }, nome(t.titulo)), apoio('Entregue ' + quando(t.enviado_em) + ' · ' + plural(palavras(t.texto), 'palavra', 'palavras')), alemao(t.texto, { class: 've-leitura ve-papel' }), acoes(botao('Voltar ao retorno', () => vai('/retorno/' + id)))) })))] };
});
// The pupil writes the sentence again and compares. Nothing judges it.
rota('/rever/:id/:n', async ({ id, n }) => {
  const t = await app('tarefa', { id }), r = retorno(t.feedback, t.texto), i = +n, f = r?.frases[i];
  if (!f) { vai('/retorno/' + id); return null; }
  const ini = Math.max(0, ...['.', '!', '?', '\n'].map(c => t.texto.lastIndexOf(c, f.inicio - 1) + 1)), fins = ['.', '!', '?', '\n'].map(c => t.texto.indexOf(c, f.inicio + f.trecho.length)).filter(x => x >= 0), frase = t.texto.slice(ini, fins.length ? Math.min(...fins) + 1 : undefined).trim();
  const resposta = h('div', { class: 've-pilha' }), tenta = campo({ rotulo: 'Sua frase', nome: 'frase', de: true, linhas: 3, required: true, spellcheck: 'false', autocorrect: 'off' });
  const compara = formulario(async () => {
    troca(resposta, aviso('info', f.melhor ? 'Compare' : 'Compare com o comentário', f.comentario || 'Veja o que mudou.', { fala: true }), f.melhor ? h('p', { lang: 'de', class: 've-leitura ve-papel' }, h('ins', null, f.melhor)) : null, guarda());
  }, bloco('Tente de novo', paragrafo('Escreva esta frase do jeito certo:'), h('p', { lang: 'de', class: 've-leitura ve-papel' }, frase), tenta), acoes(botao('Comparar', null, { cheio: true, tipo: 'submit' }), botao('Agora não', '#/retorno/' + id)));
  const guarda = () => formulario(async d => { await app('cartao-guardar', { id: novo_, wort: d.wort, bedeutung: d.bedeutung, beispiel: d.beispiel }); diz('Cartão guardado'); vai(r.frases[i + 1] ? '/rever/' + id + '/' + (i + 1) : '/vocabulario'); },
    titulo('Guardar no vocabulário'), campo({ rotulo: 'Palavra ou frase', nome: 'wort', de: true, valor: (f.melhor || f.trecho).slice(0, 200), required: true, maxlength: 200 }), campo({ rotulo: 'Significado', nome: 'bedeutung', ajuda: 'Em português, do jeito que você entende.', required: true, maxlength: 1000 }), campo({ rotulo: 'Uma frase sua (opcional)', nome: 'beispiel', de: true, maxlength: 1000 }),
    acoes(botao('Guardar', null, { tipo: 'submit' }), botao(r.frases[i + 1] ? 'Próximo erro' : 'Terminar', '#' + (r.frases[i + 1] ? '/rever/' + id + '/' + (i + 1) : '/retorno/' + id), { texto: true })));
  const novo_ = novoId();
  return { titulo: 'Rever um erro', voltar: '/retorno/' + id, menu: '/atividades', corpo: h('div', { class: 've-texto ve-pilha' }, apoio((i + 1) + ' de ' + r.frases.length + ' · ' + (f.tipo || CRITERIO[f.categoria])), compara, resposta) };
});
