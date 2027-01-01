// Teacher: queue, feedback, classes, activities, analysis.
import { h, eu, app, recibo, api, rota, vai, quando, prazo, dia, faz, plural, palavras, NIVEL, novoId, troca, local, saida, paraCampo, Falha, explica } from './nucleo.js';
import { aviso, botao, acoes, bloco, cartao, colunas, etiqueta, vazio, paragrafo, apoio, nome, alemao, lista, marca, medida, folha, nota, campo, chave, formulario, diz, titulo, escolha, filtros, aosPoucos, confirma, espera, tabela, ocupa, CRITERIO } from './pecas.js';
import { mostra, novidades } from './main.js';
import { guarda, avisoOffline, brigam, duas, junta, separa, versoes } from './rascunho.js';
import { retorno, soltas, pontos as mostraPontos } from './aluno.js';
import { caixaAcervo } from './praticar.js';
import { PROVAS, prova } from './acervo.js';

const texto = (...f) => h('div', { class: 've-texto ve-pilha' }, f);
const papel = t => alemao(t, { class: 've-leitura ve-papel' });
const feitas = a => a.alunos ? a.entregues + ' de ' + a.alunos + (a.prova_min ? ' fizeram' : ' entregaram') : 'turma ainda sem alunos';
// "All corrected" is only true where something was handed in.
const nadaNaFila = p => p.atividades.some(a => a.entregues) ? 'Tudo corrigido' : 'Nenhum texto para corrigir ainda';
const atividadeDe = a => cartao({ href: '#/atividade/' + a.id, titulo: nome(a.titulo), etiqueta: a.encerrada_em ? etiqueta('Encerrada', '', 'privado') : a.prazo && a.prazo < new Date().toISOString() ? etiqueta('Prazo passou', 'atencao', 'prazo') : etiqueta(a.prazo ? 'No prazo' : 'Sem prazo', 'info', 'prazo'), detalhe: [a.turma, (a.encerrada_em ? 'encerrada em ' + dia(a.encerrada_em) : a.prazo ? 'até ' + prazo(a.prazo) : null), feitas(a), a.corrigir ? a.corrigir + ' para corrigir' : null].filter(Boolean).join(' · ') });
const cartaoFila = e => cartao({ href: '#/correcao/' + e.id, titulo: h('span', null, e.aluno, ' · ', nome(e.titulo)), etiqueta: e.comecada ? etiqueta('Correção começada', 'info', 'lapis') : etiqueta('Para corrigir', '', 'caixa'), detalhe: [e.turma, e.prova_min ? 'simulado' : null, 'entregue ' + quando(e.enviado_em), e.atrasada ? 'atrasado' : null].filter(Boolean).join(' · ') });

/* ---------- Start and queue ---------- */
rota('/', async () => {
  const p = await app('painel');
  novidades(p.avisos);
  if (!p.turmas.length) return { titulo: 'Olá, ' + eu.nome.split(' ')[0], corpo: vazio('turma', 'Comece pela primeira turma', 'Você cria a turma, passa o código e aceita quem pediu para entrar.', botao('Criar turma', '#/turma-nova', { cheio: true })) };
  const agora = new Date().toISOString(), semana = new Date(Date.now() + 8 * 864e5).toISOString(), pedidos = p.turmas.filter(t => t.pedidos), prazos = p.atividades.filter(a => !a.encerrada_em && a.prazo > agora && a.prazo < semana).sort((a, b) => a.prazo < b.prazo ? -1 : 1);
  return { titulo: 'Olá, ' + eu.nome.split(' ')[0], corpo: colunas([
    bloco('Esperando você', p.fila.length ? [h('div', { class: 've-cartao destaque' }, h('b', null, plural(p.fila.length, 'texto', 'textos') + ' para corrigir'), h('span', { class: 've-apoio' }, 'O mais antigo chegou ' + faz(p.fila[0].enviado_em) + '.'), botao('Corrigir o mais antigo', '#/correcao/' + p.fila[0].id, { cheio: true })), lista(p.fila.slice(0, 3).map(cartaoFila))] : aviso(p.atividades.some(a => a.entregues) ? 'sucesso' : 'info', nadaNaFila(p), 'Quando alguém entregar, o texto aparece aqui.')),
    pedidos.length ? bloco('Pedidos para entrar', lista(pedidos.map(t => cartao({ href: '#/turma/' + t.id + '/pedidos', titulo: plural(t.pedidos, 'pedido', 'pedidos') + ' na ' + t.nome, detalhe: 'Você decide quem entra na turma', i: 'turma' })))) : null], [
    bloco('Prazos desta semana', lista(prazos.map(atividadeDe), 'Nenhum prazo nos próximos dias.')), acoes(botao('Nova atividade', '#/atividade-nova', { cheio: !p.fila.length, icone: 'mais' }))]) };
});
rota('/correcoes', async () => {
  const p = await app('painel');
  novidades(p.avisos);
  if (!p.fila.length) return { titulo: 'Correções', corpo: vazio('certo', nadaNaFila(p), 'Quando alguém entregar, o texto aparece aqui.', botao('Ver as turmas', '#/turmas', { cheio: true }), botao('Análise', '#/analise')) };
  const f = { turma: '', situacao: '' }, saida_ = h('div', { class: 've-pilha' });
  const desenha = () => { const l = p.fila.filter(e => (!f.turma || e.turma_id === f.turma) && (!f.situacao || !!e.comecada === (f.situacao === 'comecada'))); troca(saida_, h('p', { class: 've-apoio', role: 'status' }, plural(l.length, 'texto', 'textos') + ', mais antigos primeiro'), aosPoucos(l.map(e => () => cartaoFila(e)), 20)); };
  const com = [...new Map(p.fila.map(e => [e.turma_id, e.turma]))], t = campo({ rotulo: 'Turma', nome: 'turma', opcoes: [['', 'Todas'], ...com] }), s = campo({ rotulo: 'Situação', nome: 'situacao', opcoes: [['', 'Todas'], ['nova', 'Para corrigir'], ['comecada', 'Correção começada']] });
  t.entrada.addEventListener('change', e => { f.turma = e.target.value; desenha(); }); s.entrada.addEventListener('change', e => { f.situacao = e.target.value; desenha(); });
  desenha();
  return { titulo: 'Correções', corpo: [h('div', { class: 've-lado-a-lado' }, t, s), saida_] };
});

/* ---------- One text ---------- */
const VAZIA = () => ({ geral: '', pontos: { conteudo: null, estrutura: null, vocabulario: null, gramatica: null }, notas: { conteudo: '', estrutura: '', vocabulario: '', gramatica: '' }, frases: [] });
const daPublicada = (f, t) => { if (f?.v === 2) return structuredClone({ geral: f.geral, pontos: f.pontos, notas: f.notas, frases: f.frases }); const r = retorno(f, t), c = VAZIA(); if (!r) return c; c.geral = r.bem || ''; c.frases = r.frases; c.notas.conteudo = f.erfuellung || ''; c.notas.estrutura = f.aufbau || ''; c.notas.gramatica = f.sprache || ''; return c; };
export const TIPOS = { gramatica: ['Lugar do verbo', 'Caso (Akkusativ, Dativ)', 'Artigo', 'Letra maiúscula', 'Tempo do verbo', 'Preposição', 'Concordância'], vocabulario: ['Palavra errada', 'Repetição', 'Tom formal ou informal', 'Ortografia'], estrutura: ['Conectivo', 'Parágrafo', 'Saudação ou despedida', 'Frase longa demais'], conteudo: ['Falta um ponto do enunciado', 'Pouco claro', 'Fora do tema'] };
// A real button cannot break across lines like text does.
const frase = (classe, ao, props, ...f) => h('span', { role: 'button', tabindex: '0', class: classe, onclick: ao, onkeydown(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ao(); } }, ...props }, f);
// Sentences and line breaks, so that a remark can start with a tap.
const pedacos = t => { const p = []; let i = 0; for (const m of t.matchAll(/[^.!?\n]+[.!?]*|\n+|[.!?]+/g)) { p.push([m.index, m[0]]); i = m.index + m[0].length; } if (i < t.length) p.push([i, t.slice(i)]); return p; };
rota('/correcao/:id', async ({ id }) => {
  const kLocal = 'correcao:' + id;
  let d;
  try { d = await app('entrega', { id }); local.por('entrega:' + id, d); } catch (e) { if (!e.rede || !(d = local.ler('entrega:' + id))) throw e; }
  saida.limpar.push(() => { if (!local.ler(kLocal)?.falta) { local.tirar('entrega:' + id); local.tirar(kLocal); } });
  if (d.status === 'recusada') return { titulo: 'Devolvido', voltar: '/correcoes', corpo: texto(aviso('info', 'Este texto está com ' + d.aluno, 'Ele volta para a fila quando for entregue de novo.'), d.recado ? bloco('Seu recado', paragrafo(d.recado)) : null, acoes(botao('Voltar para a fila', '#/correcoes', { cheio: true }))) };
  const daqui = local.ler(kLocal), publicado = d.status === 'corrigida_professora', c = daqui?.falta ? daqui.valor : d.rascunho || daPublicada(d.feedback, d.texto);
  if (publicado && !d.rascunho && !daqui?.falta) return lida(d);
  if (daqui && !daqui.falta) local.tirar(kLocal); // the server has it, or something newer
  return corrige(d, c, publicado, d.rascunho && brigam(kLocal, d.guardado_em) && ![c, daqui.semRecibo?.valor].some(x => x && porExtenso(x) === porExtenso(d.rascunho)) ? { texto: JSON.stringify(d.rascunho), base: d.guardado_em } : null);
});
// Remarks in words, to compare two versions of them, and both put together. Where both speak of the same words, the first one counts.
const porExtenso = c => [c.geral, ...Object.keys(CRITERIO).filter(k => c.pontos[k] != null || c.notas[k]).map(k => CRITERIO[k] + ': ' + [c.pontos[k] == null ? '' : c.pontos[k] + ' de 4.', c.notas[k]].filter(Boolean).join(' ')), ...c.frases.map(f => '„' + f.trecho + '“' + (f.melhor ? ' → ' + f.melhor : '') + (f.tipo ? ' (' + f.tipo + ')' : '') + (f.comentario ? ': ' + f.comentario : ''))].filter(Boolean).join('\n');
const uneFrases = (a, b) => [...a, ...b.filter(f => !a.some(o => f.inicio < o.inicio + o.trecho.length && o.inicio < f.inicio + f.trecho.length))].sort((x, y) => x.inicio - y.inicio).slice(0, 40);
const uneCorrecao = (x, y) => { const a = JSON.parse(x), b = JSON.parse(y), nas = f => Object.fromEntries(Object.keys(CRITERIO).map(k => [k, f(k)])); return JSON.stringify({ geral: junta(a.geral, b.geral).slice(0, 4000), pontos: nas(k => a.pontos[k] ?? b.pontos[k] ?? null), notas: nas(k => junta(a.notas[k], b.notas[k]).slice(0, 1000)), frases: uneFrases(a.frases, b.frases) }); };
let ouveAba = null;
const cabeca = (d, fim) => apoio([nome(d.titulo), ' · ' + d.turma + ' · ' + (d.prova_min ? 'simulado · ' : '') + 'entregue ' + quando(d.enviado_em) + (d.atrasada ? ', atrasado' : '') + ' · ' + plural(palavras(d.texto), 'palavra', 'palavras') + (d.min_palavras ? ', mínimo ' + d.min_palavras : ''), fim]);
function lida(d) {
  const r = retorno(d.feedback, d.texto);
  return { titulo: d.aluno, voltar: '/turma/' + d.turma_id + '/aluno/' + d.aluno_id, menu: '/correcoes', corpo: [cabeca(d), apoio('Publicado ' + quando(d.corrigido_em) + (d.publicadas > 1 ? ' · versão ' + d.publicadas : '')), folha(d.texto, r.frases, { bem: r.bem }), soltas(r), mostraPontos(r), acoes(botao('Corrigir o retorno', () => mostra(corrige(d, daPublicada(d.feedback, d.texto), true)), { cheio: true }), botao('Voltar para a fila', '#/correcoes'))] };
}
function corrige(d, c, publicado, outra) {
  const k = 'correcao:' + d.id, estado = h('span', { role: 'status', class: 've-guardado' }, d.guardado_em ? 'Guardado ' + quando(d.guardado_em) : ''), faixa = avisoOffline(), folhaLugar = h('div', { class: 've-pilha' }), pub = { b: null };
  const lugar = h('div', { hidden: true }), agora = () => JSON.stringify(c), poe = t => { g.por({ valor: JSON.parse(t) }); g.agora(); mostra(corrige(d, JSON.parse(t), publicado)); };
  const ver = { chave: k, agora, mostra: t => porExtenso(JSON.parse(t)), une: uneCorrecao, lang: null }, guardadas = versoes({ ...ver, usa: poe });
  const briga = async v => {
    if (!v) { const r = await app('entrega', { id: d.id }).catch(() => null); if (!r?.rascunho) return false; v = { texto: JSON.stringify(r.rascunho), base: r.guardado_em }; }
    let fica = agora();
    lugar.hidden = false;
    troca(lugar, duas({ ...ver, outra: v.texto, usa: t => { fica = t; }, segue() { g.segue(v.base); poe(fica); } }));
  };
  const g = guarda(k, (t, como) => { estado.textContent = t; faixa.hidden = como !== 'offline'; }, briga, d.guardado_em);
  if (outra) { g.pausa(); briga(outra); }
  // The same text open in two tabs: the one behind follows.
  removeEventListener('storage', ouveAba);
  addEventListener('storage', ouveAba = ev => { const o = ev.key === 'sprachio:' + eu.id + ':' + k && ev.newValue && JSON.parse(ev.newValue), v = o?.valor; if (v && JSON.stringify(v) !== agora() && g.cruzou(o)) separa(k, agora()); if (v && JSON.stringify(v) !== agora()) mostra(corrige(d, v, publicado)); });
  saida.limpar.push(() => removeEventListener('storage', ouveAba));
  const mexeu = () => { g.por({ valor: c }); estado.textContent = 'Guardando…'; libera(); };
  const faltam = () => Object.values(c.pontos).filter(p => p === null || p === undefined).length;
  const libera = () => { if (!pub.b) return; pub.b.toggleAttribute('aria-disabled', false); if (faltam()) pub.b.setAttribute('aria-disabled', 'true'); else pub.b.removeAttribute('aria-disabled'); pub.dica.textContent = faltam() ? 'Dê os quatro pontos para publicar.' : ''; };
  const desenhaFolha = () => {
    const p = h('p', { lang: 'de' });
    let fim = 0;
    // A full stop left over behind a remark is nothing to tap.
    const solto = (a, b) => { for (const [i, s] of pedacos(d.texto.slice(a, b))) { if (!/[\p{L}\p{N}]/u.test(s)) { p.append(s); continue; } p.append(frase('ve-frase', () => comenta({ inicio: a + i + (s.length - s.trimStart().length), trecho: s.trim() }), {}, s)); } };
    c.frases.forEach((f, i) => { solto(fim, f.inicio); p.append(frase('ve-marcado', () => comenta(f, i), { 'aria-label': 'Mudar o comentário ' + (i + 1) + ': ' + f.trecho }, f.melhor ? h('del', null, f.trecho) : h('mark', null, f.trecho), f.melhor && ' ', f.melhor && h('ins', null, f.melhor), h('span', { class: 'ref' }, '(' + (i + 1) + ')'))); fim = f.inicio + f.trecho.length; });
    solto(fim, d.texto.length);
    const m = h('ol', { class: 've-margem' }, c.frases.map((f, i) => h('li', null, h('span', { class: 've-numero', 'aria-hidden': 'true' }, i + 1), h('div', null, h('b', null, f.tipo || CRITERIO[f.categoria]), f.comentario && h('p', null, f.comentario), h('button', { type: 'button', class: 've-ligacao', onclick: () => comenta(f, i) }, 'Mudar', h('span', { class: 've-oculto' }, ' o comentário ' + (i + 1)))))));
    troca(folhaLugar, h('article', { class: 've-folha' + (c.frases.length ? '' : ' so-texto') }, p, c.frases.length ? m : null));
  };
  // Remark on a sentence; the piece can be made shorter by typing exactly what is wrong.
  const comenta = (f, i) => {
    const novo_ = i === undefined;
    let categoria = f.categoria || 'gramatica';
    const antes = c.frases[i ?? -1], trecho = campo({ rotulo: 'Trecho do texto', nome: 'trecho', de: true, valor: f.trecho, linhas: 2, ajuda: 'Pode encurtar para só a parte que muda.', required: true }), tipo = campo({ rotulo: 'O que é (opcional)', nome: 'tipo', valor: f.tipo || '', list: 'tipos', ajuda: 'Aparece na margem e conta na Análise.', maxlength: 60 }), sugere = h('datalist', { id: 'tipos' });
    const poeTipos = () => troca(sugere, TIPOS[categoria].map(t => h('option', { value: t })));
    poeTipos();
    const d_ = h('dialog', { class: 've-pergunta ve-larga', 'aria-label': 'Comentar' });
    const fecha = () => d_.close();
    const form = formulario(async v => {
      const t = v.trecho.trim(), base = novo_ ? f.inicio : antes.inicio, volta = d.texto.slice(Math.max(0, base - 200), base + f.trecho.length + 200).indexOf(t);
      let inicio = d.texto.slice(base, base + f.trecho.length).indexOf(t); inicio = inicio >= 0 ? base + inicio : volta >= 0 ? Math.max(0, base - 200) + volta : -1;
      if (!t || inicio < 0) { trecho.erro('Este trecho não está no texto. Copie igual.'); return trecho.entrada.focus(); }
      const outros = c.frases.filter((_, j) => j !== i);
      if (outros.some(o => inicio < o.inicio + o.trecho.length && o.inicio < inicio + t.length)) { trecho.erro('Já há um comentário nesta parte. Encurte o trecho.'); return trecho.entrada.focus(); }
      if (!v.melhor.trim() && !v.comentario.trim()) return form.falha('Falta o comentário', 'Escreva como ficaria certo, ou o que observar.');
      c.frases = [...outros, { inicio, trecho: t, melhor: v.melhor.trim(), comentario: v.comentario.trim(), categoria, tipo: v.tipo.trim() }].sort((a, b) => a.inicio - b.inicio);
      mexeu(); desenhaFolha(); fecha(); diz('Comentário guardado');
    }, titulo('Comentar'), trecho, filtros('Sobre o quê', Object.entries(CRITERIO), categoria, v => { categoria = v; poeTipos(); }), tipo, sugere, campo({ rotulo: 'Melhor assim (opcional)', nome: 'melhor', de: true, valor: f.melhor || '', maxlength: 1000, spellcheck: 'false' }), campo({ rotulo: 'Comentário', nome: 'comentario', valor: f.comentario || '', linhas: 3, ajuda: d.aluno + ' só lê depois de você publicar.', maxlength: 1000 }),
      acoes(botao('Guardar comentário', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', fecha), novo_ ? null : botao('Tirar o comentário', () => { c.frases.splice(i, 1); mexeu(); desenhaFolha(); fecha(); diz('Comentário tirado'); }, { texto: true, icone: 'excluir' })));
    d_.append(form); d_.addEventListener('close', () => { d_.remove(); (folhaLugar.querySelector('[role=button]'))?.focus(); });
    document.body.append(d_); d_.showModal();
  };
  const geral = campo({ rotulo: 'Comentário geral', nome: 'geral', valor: c.geral, linhas: 2, ajuda: d.aluno + ' lê este texto primeiro.', maxlength: 4000 });
  geral.entrada.addEventListener('input', () => { c.geral = geral.entrada.value; mexeu(); });
  const criterios = Object.entries(CRITERIO).map(([q, t]) => { const obs = campo({ rotulo: 'Comentário sobre ' + t.toLowerCase(), nome: 'n-' + q, valor: c.notas[q] || '', linhas: 2, maxlength: 1000 }); obs.entrada.addEventListener('input', () => { c.notas[q] = obs.entrada.value; mexeu(); }); return h('div', { class: 've-criterio' }, nota(t, c.pontos[q], v => { c.pontos[q] = v; mexeu(); }), h('details', { open: !!c.notas[q] }, h('summary', null, c.notas[q] ? 'Comentário' : 'Comentar'), obs)); });
  pub.dica = h('p', { class: 've-apoio', id: 'falta-ponto' });
  pub.b = h('button', { class: 've-botao cheio', type: 'button', 'aria-describedby': 'falta-ponto', onclick() { return ocupa(pub.b, () => { if (escolher()) return; if (faltam()) { diz('Dê os quatro pontos para publicar.'); return [...document.querySelectorAll('.ve-nota')].find(f => !f.querySelector(':checked'))?.querySelector('input').focus(); } g.agora(); mostra(conferir()); }); } }, 'Conferir e publicar');
  const pedido = novoId();
  // Two versions side by side: nothing is published before the teacher has chosen.
  const escolher = () => { if (lugar.hidden) return false; lugar.scrollIntoView({ block: 'nearest' }); lugar.querySelector('button')?.focus(); diz('Escolha primeiro com qual versão continua.'); return true; };
  const conferir = () => {
    const r = retorno({ v: 2, ...c }, d.texto), falha = h('div');
    const publica = async () => {
      try {
        if (!await g.agora()) { if (!lugar.hidden) { mostra(tela()); escolher(); return; } throw new Falha(0, 'sem_rede'); }
        const salvo = local.ler(k);
        await recibo('publicar', { id: d.id, pedido, versao: d.versao ?? -1, base: (salvo ? salvo.base : d.guardado_em) ?? null, correcao: c }, 'publicado');
      } catch (e) {
        if (e.codigo === 'draft_conflict' && await briga() !== false) { g.pausa(); mostra(tela()); escolher(); return; }
        if (e.codigo === 'conflict') { troca(falha, aviso('erro', ...explica(e), { fala: true })); return; }
        troca(falha, aviso('erro', 'O retorno não foi publicado', [d.aluno + ' ainda não vê nada de novo. Sua correção está guardada.', e.rede ? 'Publicar espera a internet voltar.' : 'Tente de novo.'], { fala: true })); return falha.scrollIntoView({ block: 'nearest' });
      }
      g.para(); local.tirar(k); local.tirar('entrega:' + d.id);
      const resto = await app('painel').then(p => p.fila, () => null);
      mostra({ titulo: 'Publicado', menu: '/correcoes', corpo: texto(aviso('sucesso', publicado ? d.aluno + ' vai ver a versão nova' : d.aluno + ' já pode ler o retorno', publicado ? 'A anterior fica só no registro.' : 'Um aviso já saiu.', { fala: true }), resto ? paragrafo(resto.length ? 'Na fila: ' + plural(resto.length, 'texto', 'textos') + '.' : 'A fila está vazia.') : null, acoes(resto?.length ? botao('Corrigir o próximo', '#/correcao/' + resto[0].id, { cheio: true }) : botao('Ir para o Início', '#/', { cheio: true }), botao('Voltar para a fila', '#/correcoes'), botao('Corrigir este retorno', () => vai('/correcao/' + d.id), { texto: true }))) });
    };
    return { titulo: 'Conferir e publicar', menu: '/correcoes', corpo: [paragrafo('É isto que ' + d.aluno + ' vai ver:'), folha(d.texto, r.frases, { bem: r.bem }), mostraPontos(r), aviso('info', d.aluno + ' recebe um aviso', publicado ? 'A versão nova entra no lugar da anterior, com a data.' : 'Você ainda pode corrigir o retorno depois de publicar.'), falha, acoes(botao(publicado ? 'Publicar a correção' : 'Publicar', publica, { cheio: true }), botao('Voltar à revisão', () => { mostra(tela()); }))] };
  };
  const devolve = () => { const dl = h('dialog', { class: 've-pergunta ve-larga', 'aria-label': 'Devolver o texto' }); dl.append(formulario(async v => { await app('devolver', { id: d.id, recado: v.recado }); g.para(); local.tirar(k); local.tirar('entrega:' + d.id); dl.close(); mostra({ titulo: 'Devolvido', menu: '/correcoes', corpo: texto(aviso('sucesso', 'O texto voltou para ' + d.aluno, 'Ele sai da sua fila até ser entregue de novo.', { fala: true }), acoes(botao('Voltar para a fila', '#/correcoes', { cheio: true }))) }); }, titulo('Devolver o texto?'), paragrafo(d.aluno + ' pode mudar e entregar de novo. Pontos e comentários que você ainda não publicou são apagados.'), campo({ rotulo: 'Recado para ' + d.aluno, nome: 'recado', linhas: 3, required: true, maxlength: 1000, ajuda: 'Vai junto do texto.' }), acoes(botao('Devolver', null, { cheio: true, tipo: 'submit' }), botao('Ficar com o texto', () => dl.close())))); dl.addEventListener('close', () => dl.remove()); document.body.append(dl); dl.showModal(); };
  const automatico = h('div', { class: 've-pilha' });
  const tela = () => {
    desenhaFolha(); libera(); mostraAutomatico();
    return { titulo: 'Correção: ' + d.aluno, voltar: '/correcoes', menu: '/correcoes', corpo: [faixa, lugar, cabeca(d, '. Toque em uma frase para comentar.'), publicado ? aviso('atencao', d.aluno + ' já pode ter lido', 'A versão nova só aparece depois de você publicar. A antiga fica guardada.') : null, d.prova_min ? aviso('info', 'É treino', 'Seu retorno não vira nota nem certificado.') : null,
      h('div', { class: 've-corrigir' }, h('div', { class: 've-pilha' }, h('details', { class: 've-enunciado' }, h('summary', null, 'Enunciado'), alemao(d.enunciado)), folhaLugar, automatico), h('div', { class: 've-pilha ve-ao-lado' }, h('div', null, titulo('Pontos de estudo, de 0 a 4'), apoio('Não é nota oficial.')), criterios, geral),
      h('div', { class: 've-pilha' }, pub.dica, acoes(pub.b, botao('Guardar e sair', async () => { await g.agora(); vai('/correcoes'); }), publicado || d.proprio ? null : botao('Devolver o texto', devolve, { icone: 'devolver', texto: true })), h('p', { class: 've-apoio' }, estado, ' ' + (publicado ? '' : d.aluno + ' ainda não vê nada.')), guardadas.raiz))] };
  };
  /* automatic draft: private, checked by the teacher, never with points */
  const usa = a => { const r = retorno(a, d.texto); c.frases = uneFrases(c.frases, r.frases).map(f => ({ ...f, tipo: f.tipo === 'Correção' ? '' : f.tipo })); c.notas.conteudo ||= a.erfuellung || ''; c.notas.estrutura ||= a.aufbau || ''; c.notas.gramatica ||= a.sprache || ''; if (!c.geral) c.geral = a.tipp || ''; mexeu(); mostra(corrige({ ...d, automatico: null, usado: true }, c, publicado)); diz('Sugestões copiadas para a sua correção. Os pontos são seus.'); };
  const mostraAutomatico = () => {
    if (publicado || d.usado) return troca(automatico);
    if (d.automatico) {
      const r = retorno(d.automatico, d.texto); let leu = false;
      const b = botao('Usar e editar', () => { if (!leu) { diz('Marque primeiro que você conferiu.'); return; } usa(d.automatico); }, { 'aria-disabled': 'true' });
      return troca(automatico, aviso('ia', 'Isto é um rascunho automático', 'Pode ter erros. Só você vê. Nada vai para ' + d.aluno + ' sem a sua aprovação. Ele não dá pontos: os pontos são seus.'), folha(d.texto, r.frases), soltas(r), h('dl', { class: 've-dicas' }, [['Conteúdo', d.automatico.erfuellung], ['Estrutura', d.automatico.aufbau], ['Linguagem', d.automatico.sprache], ['Próximo passo', d.automatico.tipp]].filter(x => x[1]).map(([a, t]) => h('div', null, h('dt', null, a), h('dd', null, t)))),
        marca('Li e conferi cada ponto', false, on => { leu = on; if (on) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }), acoes(b, botao('Descartar o rascunho', async () => { if (await confirma({ titulo: 'Descartar o rascunho?', texto: 'Só as sugestões automáticas somem. Seus pontos e comentários ficam.', sim: 'Descartar', nao: 'Ficar com o rascunho' })) { d.usado = true; troca(automatico); } }, { texto: true })));
    }
    if (d.status !== 'enviada') return troca(automatico);
    troca(automatico, h('div', null, botao('Pedir rascunho automático', async () => {
      if (!d.ia_permitida) return troca(automatico, aviso('info', 'Ainda não dá para pedir', ['Precisa de três sins: da escola, seu e de ' + d.aluno + '.', 'Você corrige e publica tudo sem ele, do mesmo jeito.']), h('p', null, h('a', { href: '#/conta/privacidade' }, 'Ver a minha escolha')));
      await g.agora();
      const pedidoIA = novoId();
      troca(automatico, espera('O rascunho está sendo feito. Leva uns 15 segundos. Pode continuar corrigindo.'));
      try { await api('ai', { request_id: pedidoIA, operation: 'school_correction', delivery_id: d.id, max_tokens: 3000 }, 110000); const novo_ = await app('entrega', { id: d.id }); Object.assign(d, { automatico: novo_.automatico, status: novo_.status, versao: novo_.versao }); mostraAutomatico(); }
      catch (e) { troca(automatico, aviso('atencao', 'O rascunho automático está em pausa', e.codigo === 'daily_limit_reached' ? 'O limite de hoje acabou. Você pode corrigir normalmente.' : 'Você pode corrigir normalmente. Nada do que escreveu mudou.', { fala: true })); app('entrega', { id: d.id }).then(n => { d.status = n.status; d.versao = n.versao; }, () => {}); }
    }, { icone: 'ia' })));
  };
  return tela();
}

/* ---------- Classes ---------- */
rota('/turmas', async () => {
  const p = await app('painel');
  novidades(p.avisos);
  if (!p.turmas.length) return { titulo: 'Turmas', corpo: vazio('turma', 'Nenhuma turma ainda', 'Você cria a turma, passa o código e aceita quem pediu para entrar.', botao('Criar turma', '#/turma-nova', { cheio: true })) };
  if (p.turmas.length === 1) return turma(p, p.turmas[0].id);
  return { titulo: 'Turmas', corpo: texto(lista(p.turmas.map(t => cartao({ href: '#/turma/' + t.id, titulo: t.nome, etiqueta: t.pedidos ? etiqueta(plural(t.pedidos, 'pedido', 'pedidos') + ' para entrar', 'atencao', 'turma') : null, detalhe: [plural(t.alunos, 'aluno', 'alunos'), t.nivel && NIVEL[t.nivel], t.aberta ? 'aberta' : 'fechada para pedidos'].filter(Boolean).join(' · ') }))), acoes(botao('Criar turma', '#/turma-nova', { icone: 'mais' }))) };
});
async function turma(p, id) {
  const t = p.turmas.find(x => x.id === id);
  if (!t) throw new Falha(404, 'not_found');
  const at = p.atividades.filter(a => a.turma_id === id), [c, r] = await Promise.all([app('turma', { id }), app('analise', { turma: id })]), pedem = c.pedidos.length, lugar = h('div', { class: 've-pilha' });
  const alunos = l => troca(lugar, l.length ? tabela(['Nome', 'Entregas', 'Última'], l.slice(0, 8).map(a => [h('a', { href: '#/turma/' + id + '/aluno/' + a.id }, a.nome), String(a.entregas), a.entregas ? faz(a.ultima) : '—']), 'Alunos da ' + t.nome) : apoio('Ninguém entrou ainda.'), l.length > 8 ? apoio('Os outros ' + (l.length - 8) + ' estão em Alunos e código.') : null);
  alunos(c.alunos);
  return { titulo: t.nome, voltar: p.turmas.length > 1 ? '/turmas' : null, menu: '/turmas', corpo: colunas([apoio([plural(t.alunos, 'aluno', 'alunos'), t.nivel && NIVEL[t.nivel], t.aberta ? 'turma aberta' : 'fechada para pedidos'].filter(Boolean).join(' · ')),
    pedem ? pedidosDe(c, 3, async () => alunos((await app('turma', { id })).alunos)) : null,
    bloco('Atividades', at.length ? aosPoucos(at.map(a => () => atividadeDe({ ...a, turma: null })), 8) : apoio('Nenhuma atividade ainda.')), acoes(botao('Nova atividade', '#/atividade-nova?turma=' + id, { cheio: !pedem, icone: 'mais' })),
    bloco('Alunos', lugar), acoes(botao('Alunos e código', '#/turma/' + id + '/alunos'))], [
    r.total ? bloco('O que a turma mais erra', errosDe(r, 3)) : null, cartao({ href: '#/analise/' + id, titulo: 'Análise', detalhe: 'Entregas e erros mais comuns', i: 'analise' }), codigo(t), acoes(botao('Criar outra turma', '#/turma-nova', { texto: true }))]) };
}
const copia = async (t, oque) => { try { await navigator.clipboard.writeText(t); diz(oque + ' copiado'); } catch { diz('Não deu para copiar. Selecione o texto.'); } };
const codigo = t => bloco('Código da turma', h('p', { class: 've-codigo-turma' }, h('code', null, t.codigo)), apoio('Quem tem o código pode pedir. Só entra quem você aceitar.'), acoes(botao('Copiar o código', () => copia(t.codigo, 'Código'), { icone: 'copiar' })));
rota('/turma/:id', async ({ id }) => turma(await app('painel'), id));
rota('/turma-nova', () => { let nivel = 'A2'; const id = novoId(); return { titulo: 'Criar turma', voltar: '/turmas', menu: '/turmas', corpo: texto(formulario(async v => { const r = await app('turma-criar', { id, nome: v.nome, nivel }); mostra({ titulo: 'Turma criada', menu: '/turmas', corpo: texto(aviso('sucesso', 'A ' + v.nome.trim() + ' está pronta', 'Nenhum aluno ainda. Passe o código ou peça convites à administração.', { fala: true }), codigo({ codigo: r.codigo }), acoes(botao('Criar a primeira atividade', '#/atividade-nova?turma=' + id, { cheio: true }), botao('Ver a turma', '#/turma/' + id))) }); }, campo({ rotulo: 'Nome da turma', nome: 'nome', ajuda: 'Os alunos veem este nome. Exemplo: Turma Azul', required: true, maxlength: 80 }), escolha('Nível', 'nivel', [['A2', 'IVA 2 (A2)', 'Provas de nível A2'], ['B1', 'DSD I (B1)', 'Provas de nível B1'], ['C1', 'DSD II (B2/C1)', 'Provas de nível B2 e C1']], nivel, v => { nivel = v; }), acoes(botao('Criar turma', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', '#/turmas')))) }; });
// Who asks to come in, with answer and undo. The class page shows the first ones, the own page all of them.
function pedidosDe(t, ate, mudou) {
  const id = t.id, topo = h('div', { class: 've-pilha' }), corpo = h('div', { class: 've-pilha' });
  const responde = (p, aceitar) => async () => {
    if (!aceitar && !await confirma({ titulo: 'Recusar o pedido?', texto: p.nome + ' vê que o pedido não foi aceito, sem motivo. Pode pedir de novo com o código atual.', sim: 'Recusar', nao: 'Voltar aos pedidos' })) return;
    try { await app('responder', { turma: id, aluno: p.id, aceitar }); } catch (e) { troca(topo, aviso('erro', 'A resposta não foi guardada', p.nome + ' continua na lista. Nada mudou.', { fala: true })); return; }
    t.pedidos = t.pedidos.filter(x => x !== p);
    troca(topo, aviso(aceitar ? 'sucesso' : 'info', aceitar ? p.nome + ' entrou na ' + t.nome : 'Você recusou o pedido de ' + p.nome, aceitar ? 'Já vê as tarefas. Entrou a pessoa errada? Desfaça.' : 'Foi sem querer? Desfaça.', { fala: true }), acoes(botao('Desfazer', async () => { try { await app('desfazer', { turma: id, aluno: p.id, acao: aceitar ? 'aceitar' : 'recusar' }); t.pedidos.push(p); troca(topo); diz('Desfeito'); desenha(); mudou?.(); } catch { troca(topo, aviso('erro', 'Não dá mais para desfazer', 'Em Alunos e código você pode tirar alguém da turma.', { fala: true })); } }, { icone: 'desfazer' })));
    desenha(); mudou?.();
  };
  const desenha = () => troca(corpo, t.pedidos.length ? [ate ? h('h2', { class: 've-secao' }, plural(t.pedidos.length, 'pedido', 'pedidos') + ' para entrar') : paragrafo(t.nome + ' · ' + plural(t.pedidos.length, 'pedido', 'pedidos') + '. Aceite só quem você conhece. O código pode ter sido repassado.'), h('ul', { class: 've-lista' }, t.pedidos.slice(0, ate).map(p => h('li', { class: 've-cartao' }, h('b', null, p.nome), h('span', { class: 've-apoio' }, p.email + ' · ' + quando(p.em)), acoes(botao('Aceitar', responde(p, true), { cheio: true, 'aria-label': 'Aceitar ' + p.nome }), botao('Recusar', responde(p, false), { 'aria-label': 'Recusar ' + p.nome }))))), t.pedidos.length > ate ? acoes(botao('Ver todos os pedidos', '#/turma/' + id + '/pedidos')) : null] : ate ? null : vazio('turma', 'Nenhum pedido agora', 'Passe o código ' + t.codigo + ' para quem deve entrar.', botao('Alunos e código', '#/turma/' + id + '/alunos', { cheio: true })));
  desenha();
  return [topo, corpo];
}
rota('/turma/:id/pedidos', async ({ id }) => ({ titulo: 'Pedidos para entrar', voltar: '/turma/' + id, menu: '/turmas', corpo: texto(pedidosDe(await app('turma', { id }))) }));
rota('/turma/:id/alunos', async ({ id }) => {
  const t = await app('turma', { id });
  return { titulo: 'Alunos e código', voltar: '/turma/' + id, menu: '/turmas', corpo: colunas([bloco(t.nome + ' · ' + plural(t.alunos.length, 'aluno', 'alunos'), t.alunos.length ? aosPoucos(t.alunos.map(a => () => cartao({ href: '#/turma/' + id + '/aluno/' + a.id, titulo: a.nome, detalhe: a.entregas ? plural(a.entregas, 'entrega', 'entregas') + ' · última ' + faz(a.ultima) : 'Entrou ' + faz(a.desde) + ' · nenhuma entrega' })), 15) : apoio('Ninguém entrou ainda.'))], [codigo(t),
    acoes(botao('Trocar o código', async () => { if (!await confirma({ titulo: 'Trocar o código?', texto: t.codigo + ' para de funcionar na hora. Quem já está na turma continua. Quem já pediu continua na lista.', sim: 'Trocar o código', nao: 'Manter o código' })) return; const r = await app('turma-codigo', { id, acao: 'rotate' }); mostra({ titulo: 'Código novo', menu: '/turmas', corpo: texto(aviso('sucesso', 'O código novo é ' + r.codigo, t.codigo + ' parou de funcionar.', { fala: true }), codigo(r), acoes(botao('Alunos e código', '#/turma/' + id + '/alunos', { cheio: true }))) }); })),
    chave('Receber pedidos', 'Desligue quando a turma estiver completa', t.aberta, async on => { await app('turma-codigo', { id, acao: on ? 'open' : 'close' }); }), t.pedidos.length ? cartao({ href: '#/turma/' + id + '/pedidos', titulo: plural(t.pedidos.length, 'pedido', 'pedidos') + ' para entrar' }) : null]) };
});
rota('/turma/:id/aluno/:aluno', async ({ id, aluno }) => {
  const a = await app('aluno', { turma: id, aluno });
  return { titulo: a.nome, voltar: '/turma/' + id + '/alunos', menu: '/turmas', corpo: colunas([apoio(a.turma.nome + ' · desde ' + dia(a.desde) + ' · ' + plural(a.textos.length, 'entrega', 'entregas')), bloco('Textos', a.textos.length ? aosPoucos(a.textos.map(t => () => cartao({ href: '#/correcao/' + t.id, titulo: nome(t.titulo), detalhe: { corrigida_professora: 'Retorno publicado em ' + (t.corrigido_em ? dia(t.corrigido_em) : ''), recusada: 'Devolvido para mudar' }[t.status] || 'Esperando correção · entregue ' + quando(t.enviado_em) }))) : apoio('Nenhuma entrega ainda.'))], [
    bloco('Cuidar da conta', acoes(botao('Enviar link de nova senha', async () => { if (!await confirma({ titulo: 'Nova senha para ' + a.nome + '?', texto: 'Um link vai para o e-mail da conta, e a pessoa escolhe a senha. A senha de agora vale até lá.', sim: 'Enviar o link' })) return; try { await app('aluno-senha', { turma: id, aluno }); mostra({ titulo: 'Nova senha', menu: '/turmas', corpo: texto(aviso('sucesso', 'O link saiu', 'Vale 1 hora. O pedido fica no registro da escola.', { fala: true }), acoes(botao('Voltar', '#/turma/' + id + '/aluno/' + aluno, { cheio: true }))) }); } catch (e) { mostra({ titulo: 'Nova senha', menu: '/turmas', corpo: texto(aviso('erro', ...(e.codigo === 'too_many_attempts' ? ['Já saíram 3 links nesta hora', 'Espere, ou confira o spam com a pessoa.'] : explica(e)), { fala: true }), paragrafo('A administração da escola também pode criar um link.'), acoes(botao('Voltar', () => vai('/turma/' + id + '/aluno/' + aluno), { cheio: true }))) }); } }, { icone: 'chave' }),
      botao('Tirar da turma', async () => { if (!await confirma({ titulo: 'Tirar da turma?', texto: a.nome + ' não vê mais as tarefas. Os textos continuam com a pessoa. Para voltar, precisa pedir de novo e você aceitar.', sim: 'Tirar da turma', nao: 'Manter na turma', perigo: true })) return; await app('aluno-tirar', { turma: id, aluno }); mostra({ titulo: 'Alunos e código', menu: '/turmas', corpo: texto(aviso('sucesso', a.nome + ' saiu da ' + a.turma.nome, 'Os textos continuam com a pessoa. Foi sem querer? Desfaça agora.', { fala: true }), acoes(botao('Desfazer', async () => { await app('desfazer', { turma: id, aluno, acao: 'tirar' }); diz('Desfeito'); vai('/turma/' + id + '/aluno/' + aluno); }, { icone: 'desfazer' }), botao('Ver os alunos', '#/turma/' + id + '/alunos', { cheio: true }))) }); }, { icone: 'sair' })), apoio('Você não vê nem escolhe a senha.'))]) };
});

/* ---------- New activity: four steps in one page, nothing is lost between them ---------- */
const passo = (n, t) => h('p', { class: 've-passo' }, h('b', null, 'Passo ' + n + ' de 4'), h('span', null, t));
const prazoCampo = (v, ajuda) => campo({ rotulo: 'Entregar até', nome: 'prazo', tipo: 'datetime-local', valor: paraCampo(v), ajuda: ajuda || 'Dia, mês, ano e hora. Pode ficar sem prazo.' });
rota('/atividade-nova', async () => {
  const p = await app('painel'), q = new URLSearchParams(location.hash.split('?')[1] || '').get('turma'), guardada = local.ler('atividade-nova'), a = guardada || { id: novoId(), turma: q || (p.turmas.length === 1 ? p.turmas[0].id : null), titulo: '', enunciado: '', nivel: null, min_palavras: 40, prazo: null, aceita_atraso: true, prova_min: null, tempo_extra: true };
  if (q && q !== a.turma) { a.turma = q; a.nivel = null; }
  if (!p.turmas.some(t => t.id === a.turma)) a.turma = p.turmas.length === 1 ? p.turmas[0].id : null; // archived in the meantime, or an old link
  if (!p.turmas.length) { vai('/turma-nova'); return null; }
  const T = () => p.turmas.find(t => t.id === a.turma), guardaA = () => local.por('atividade-nova', a), base = { titulo: 'Nova atividade', voltar: '/turmas', menu: '/turmas' }, desiste = () => { local.tirar('atividade-nova'); vai('/turmas'); };
  const um = () => ({ ...base, corpo: texto(formulario(async () => { if (!a.turma) return diz('Escolha uma turma.'); guardaA(); mostra(dois()); }, passo(1, 'Para qual turma?'), escolha('Turma', 'turma', p.turmas.map(t => [t.id, t.nome, [t.alunos ? plural(t.alunos, 'aluno', 'alunos') : 'Nenhum aluno ainda', t.nivel && NIVEL[t.nivel]].filter(Boolean).join(' · ')]), a.turma, v => { a.turma = v; a.nivel = null; }), apoio('Quem entrar depois também vê a atividade.'), acoes(botao('Continuar', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', desiste)))) });
  const dois = () => { const meu = formulario(async v => { Object.assign(a, { titulo: v.titulo.trim(), enunciado: v.enunciado.trim(), prova_min: null }); guardaA(); mostra(tres()); }, titulo('Ou escreva o seu'), campo({ rotulo: 'Título', nome: 'titulo', valor: a.prova_min ? '' : a.titulo, ajuda: 'Os alunos veem na lista.', required: true, maxlength: 120 }), campo({ rotulo: 'Enunciado', nome: 'enunciado', de: true, linhas: 6, valor: a.prova_min ? '' : a.enunciado, ajuda: 'O que os alunos vão ler. Em alemão.', required: true, maxlength: 20000, spellcheck: 'false' }), acoes(botao('Continuar com o meu texto', null, { cheio: true, tipo: 'submit' }), botao('Voltar', () => mostra(um()))));
    return { ...base, corpo: texto(passo(2, 'Qual enunciado?'), cartao({ ao: () => mostra(acervo()), titulo: 'Buscar no acervo', detalhe: 'Enunciados prontos, por nível e tipo', i: 'busca' }), cartao({ ao: () => mostra(simulado()), titulo: 'Usar um simulado', detalhe: 'A turma faz a prova com relógio', i: 'prazo' }), meu) }; };
  const acervo = () => ({ ...base, titulo: 'Acervo', corpo: texto(caixaAcervo({ nivel: T()?.nivel || 'A2', linha: x => cartao({ ao: () => { Object.assign(a, { titulo: x.titulo, enunciado: x.texto, nivel: x.nivel, min_palavras: x.min, prova_min: null }); guardaA(); mostra(tres()); }, titulo: nome(x.titulo), detalhe: x.tipo + ' · mínimo ' + x.min + ' palavras' }), semNada: botao('Escrever o meu', () => mostra(dois())) }), acoes(botao('Voltar', () => mostra(dois())))) });
  const tres = () => { a.nivel ||= T()?.nivel || 'A2'; return { ...base, corpo: texto(formulario(async v => { const min = v.min === '' ? 0 : Number(v.min); if (!Number.isInteger(min) || min < 0 || min > 2000) return document.querySelector('[name=min]').closest('.ve-campo').erro('Use um número de 0 a 2000.'); const quandoP = v.prazo ? new Date(v.prazo).toISOString() : null; if (quandoP && quandoP < new Date().toISOString()) return document.querySelector('[name=prazo]').closest('.ve-campo').erro('Este prazo já passou.'); Object.assign(a, { min_palavras: min, prazo: quandoP }); guardaA(); mostra(quatro()); }, passo(3, 'Nível e prazo'), escolha('Nível', 'nivel', Object.entries(NIVEL).map(([k, t]) => [k, t, T()?.nivel === k ? 'O nível da ' + T().nome : null]), a.nivel, v => { a.nivel = v; }), prazoCampo(a.prazo), campo({ rotulo: 'Mínimo de palavras', nome: 'min', tipo: 'number', valor: a.min_palavras, ajuda: 'Os alunos veem este número ao escrever. 0 é sem mínimo.', inputmode: 'numeric', min: 0, max: 2000 }), chave('Aceitar depois do prazo', 'O texto chega marcado como atrasado', a.aceita_atraso, on => { a.aceita_atraso = on; }), acoes(botao('Conferir', null, { cheio: true, tipo: 'submit' }), botao('Voltar', () => mostra(dois()))))) }; };
  const simulado = () => { const op = PROVAS.filter(x => x.nivel === (T()?.nivel || 'A2')), todas = [...op, ...PROVAS.filter(x => !op.includes(x))]; let id = todas.find(x => x.texto === a.enunciado)?.id || todas[0].id; return { ...base, corpo: texto(formulario(async v => { const x = prova(id), quandoP = v.prazo ? new Date(v.prazo).toISOString() : null; if (quandoP && quandoP < new Date().toISOString()) return document.querySelector('[name=prazo]').closest('.ve-campo').erro('Este prazo já passou.'); Object.assign(a, { titulo: x.titulo, enunciado: x.texto, nivel: x.nivel, min_palavras: x.min, prova_min: x.minutos, prazo: quandoP }); guardaA(); mostra(quatro()); }, passo(3, 'Qual prova?'), escolha('Prova', 'prova', todas.map(x => [x.id, x.titulo, x.parte + ' · ' + x.minutos + ' minutos']), id, v => { id = v; }), prazoCampo(a.prazo), chave('Permitir tempo extra', 'O aluno escolhe antes de começar: 50% a mais', a.tempo_extra, on => { a.tempo_extra = on; }), acoes(botao('Conferir', null, { cheio: true, tipo: 'submit' }), botao('Voltar', () => mostra(dois()))))) }; };
  const quatro = () => { const falha = h('div'), t = T(); return { ...base, titulo: 'Conferir atividade', corpo: texto(passo(4, 'É isto que a turma vai ver'), etiqueta('Ainda não publicada', 'atencao', 'esconder'), h('h2', { class: 've-titulo' }, nome(a.titulo)), apoio([t.nome, plural(t.alunos, 'aluno', 'alunos'), NIVEL[a.nivel], a.prazo ? 'até ' + prazo(a.prazo, true) : 'sem prazo', a.prova_min ? a.prova_min + ' minutos' : a.min_palavras ? 'mínimo ' + a.min_palavras + ' palavras' : null].filter(Boolean).join(' · ')), papel(a.enunciado), a.prova_min ? aviso('info', 'Cada aluno começa quando quiser', 'O relógio só corre depois de Começar. Tempo extra: ' + (a.tempo_extra ? 'permitido' : 'não') + '. Não é resultado oficial.', { i: 'prazo' }) : aviso('info', 'A turma recebe uma notificação', 'Você pode mudar o prazo depois. O enunciado não muda depois da primeira entrega.'), falha,
    acoes(botao('Publicar para a turma', async () => { try { await app('atividade-criar', a); } catch (e) { troca(falha, aviso('erro', 'A atividade não foi publicada', e.codigo === 'deadline_past' ? 'O prazo já passou. Volte e escolha outro.' : 'A turma ainda não vê nada. O que você escreveu está guardado.', { fala: true })); return; } local.tirar('atividade-nova'); mostra({ titulo: 'Publicada', menu: '/turmas', corpo: texto(aviso('sucesso', 'A ' + t.nome + ' já pode ver', a.titulo + (a.prazo ? ', até ' + prazo(a.prazo) : ', sem prazo') + '.', { fala: true }), acoes(botao('Ver a turma', '#/turma/' + a.turma, { cheio: true }), botao('Criar outra', () => vai('/atividade-nova')))) }); }, { cheio: true }), botao('Voltar', () => mostra(a.prova_min ? simulado() : tres())), botao('Desistir', desiste, { texto: true }))) }; };
  return !a.turma ? um() : !guardada || !a.enunciado ? dois() : a.nivel ? quatro() : tres();
});
rota('/atividade/:id', async ({ id }) => {
  const k = await app('atividade', { id }), um = k.prova_min ? 'o simulado' : 'a atividade', cab = apoio([k.turma, feitas(k), k.corrigir ? k.corrigir + ' para corrigir' : null, k.prova_min ? k.prova_min + ' minutos' : null].filter(Boolean).join(' · ')), base = { titulo: k.prova_min ? 'Simulado' : 'Atividade', voltar: '/turma/' + k.turma_id, menu: '/turmas' };
  const volta = () => vai('/atividade/' + id);
  if (k.encerrada_em) return { ...base, corpo: texto(h('h2', { class: 've-titulo' }, nome(k.titulo)), cab, aviso('info', 'Encerrada ' + quando(k.encerrada_em), 'Os textos entregues continuam com você.' + (k.corrigir ? ' ' + k.corrigir + ' esperam correção.' : '')), acoes(botao('Abrir de novo', async () => { await app('atividade-encerrar', { id, encerrar: false }); volta(); }, { cheio: !k.corrigir }), k.corrigir ? botao('Corrigir', '#/correcoes', { cheio: true }) : null, botao('Voltar para a turma', '#/turma/' + k.turma_id))) };
  let atraso = !!k.aceita_atraso;
  const editar = () => mostra({ titulo: 'Editar o enunciado', voltar: '/turma/' + k.turma_id, menu: '/turmas', corpo: texto(aviso('info', 'Ninguém entregou ainda', 'Depois da primeira entrega, o enunciado não muda mais.'), formulario(async v => { try { await app('atividade-texto', { id, titulo: v.titulo, enunciado: v.enunciado }); } catch (e) { if (e.codigo !== 'has_deliveries') throw e; mostra({ ...base, corpo: texto(aviso('erro', 'Alguém acabou de entregar', 'O enunciado não muda mais.', { fala: true }), acoes(botao('Voltar', volta, { cheio: true }))) }); return; } diz('Enunciado guardado'); volta(); }, campo({ rotulo: 'Título', nome: 'titulo', valor: k.titulo, required: true, maxlength: 120 }), campo({ rotulo: 'Enunciado', nome: 'enunciado', de: true, linhas: 8, valor: k.enunciado, required: true, maxlength: 20000 }), acoes(botao('Guardar para a turma', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', volta)))) });
  return { ...base, corpo: [h('h2', { class: 've-titulo' }, nome(k.titulo)), cab, colunas([k.corrigir ? acoes(botao('Corrigir ' + (k.corrigir === 1 ? 'o que espera' : 'os ' + k.corrigir + ' que esperam'), '#/correcoes', { cheio: true })) : null, h('details', { class: 've-enunciado', open: !k.presa }, h('summary', null, 'Enunciado'), alemao(k.enunciado)), bloco('Quem ainda não entregou', k.faltam.length ? [paragrafo(plural(k.faltam.length, 'aluno', 'alunos') + ' de ' + k.alunos + '.'), aosPoucos(k.faltam.map(a => h('span', null, a.nome)), 6)] : paragrafo(k.alunos ? 'Todos entregaram.' : 'A turma ainda não tem alunos.'), apoio('Você não vê se alguém já começou: rascunho é só do aluno.'))], [
    bloco('Prazo', formulario(async v => { await app('atividade-prazo', { id, prazo: v.prazo ? new Date(v.prazo).toISOString() : null, aceita_atraso: atraso }); diz('Prazo guardado'); volta(); }, prazoCampo(k.prazo, 'A turma recebe um aviso se você mudar. Vazio é sem prazo.'), chave('Aceitar depois do prazo', 'O texto chega marcado como atrasado', atraso, on => { atraso = on; }), acoes(botao('Guardar o prazo', null, { cheio: !k.corrigir, tipo: 'submit' })))),
    bloco('Mais', acoes(k.presa ? null : botao('Editar o enunciado', editar, { icone: 'lapis' }), botao('Encerrar ' + um, async () => { if (await confirma({ titulo: 'Encerrar ' + um + '?', texto: 'Ninguém mais poderá entregar.' + (k.faltam.length ? ' ' + plural(k.faltam.length, 'aluno ainda não entregou', 'alunos ainda não entregaram') + '.' : '') + ' Os textos que já chegaram continuam na fila. Você pode abrir de novo.', sim: 'Encerrar', nao: 'Deixar aberta' })) { await app('atividade-encerrar', { id, encerrar: true }); volta(); } }, { icone: 'privado' }), k.presa ? null : botao('Apagar ' + um, async () => { if (await confirma({ titulo: 'Apagar ' + um + '?', texto: k.titulo + ' sai da ' + k.turma + '. Ninguém entregou ainda. Rascunhos que os alunos começaram continuam com eles.', sim: 'Apagar', nao: 'Ficar com ' + um, perigo: true })) { await app('atividade-apagar', { id }); diz('Apagado'); vai('/turma/' + k.turma_id); } }, { texto: true, icone: 'excluir' })))])] };
});

/* ---------- Analysis ---------- */
const errosDe = (r, ate) => [r.erros.length ? r.erros.slice(0, ate).map(([e, n]) => medida(e.length > 60 ? e.slice(0, 57) + '…' : e, 'em ' + n + ' de ' + plural(r.total, 'texto', 'textos'), n / r.total)) : apoio('Nenhum erro marcado nas frases.'), apoio('Conta só o que você marcou ao corrigir. Não compara alunos entre si.')];
const analise = async (id, atividade) => {
  const p = await app('painel');
  if (!p.turmas.length) return { titulo: 'Análise', corpo: vazio('analise', 'Ainda não há o que analisar', 'Os números aparecem depois da primeira correção publicada.', botao('Criar turma', '#/turma-nova', { cheio: true })) };
  const t = id || p.turmas[0].id, r = await app('analise', { turma: t, atividade }), x = atividade && r.atividades.find(a => a.id === atividade);
  const erros = r.total ? bloco(r.total === 1 ? 'Erros no texto corrigido' : 'Erros nos ' + r.total + ' textos corrigidos', errosDe(r)) : aviso('info', 'Ainda não há erros para mostrar', 'Os números aparecem depois da primeira correção publicada.');
  if (x) return { titulo: 'Análise', voltar: '/analise/' + t, menu: '/analise', corpo: texto(h('h2', { class: 've-titulo' }, nome(x.titulo)), apoio(r.turma.nome + (x.prazo ? ' · até ' + prazo(x.prazo, true) : '')), bloco('Entregas', medida('Entregues', x.entregues + ' de ' + r.turma.alunos, x.entregues / r.turma.alunos), medida('Corrigidos', x.corrigidos + ' de ' + x.entregues, x.corrigidos / x.entregues)), erros, bloco('Próximo passo', acoes(x.entregues > x.corrigidos ? botao('Corrigir os que esperam', '#/correcoes', { cheio: true }) : botao(r.total ? 'Criar atividade sobre isto' : 'Nova atividade', '#/atividade-nova?turma=' + t, { cheio: true }), botao('Ver a atividade', '#/atividade/' + x.id)))) };
  return { titulo: 'Análise', menu: '/analise', corpo: [p.turmas.length > 1 ? filtros('Turma', p.turmas.map(u => [u.id, u.nome]), t, v => vai('/analise/' + v)) : apoio(r.turma.nome), r.atividades.length ? colunas([bloco('Entregas', r.atividades.slice(0, 6).map(a => medida(nome(a.titulo), r.turma.alunos ? a.entregues + ' de ' + r.turma.alunos : 'sem alunos', a.entregues / r.turma.alunos))), erros], bloco('Por atividade', aosPoucos(r.atividades.map(a => () => cartao({ href: '#/analise/' + t + '/' + a.id, titulo: nome(a.titulo), detalhe: plural(a.corrigidos, 'corrigido', 'corrigidos') + (a.entregues > a.corrigidos ? ', ' + (a.entregues - a.corrigidos) + ' esperando' : '') })), 6))) : vazio('analise', 'Ainda não há o que analisar', 'Crie uma atividade para esta turma.', botao('Nova atividade', '#/atividade-nova?turma=' + t, { cheio: true }))] };
};
rota('/analise', () => analise());
rota('/analise/:id', ({ id }) => analise(id));
rota('/analise/:id/:atividade', ({ id, atividade }) => analise(id, atividade));
