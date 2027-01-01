// Practice alone: library, free writing, self check, paper sheets, mock exams, cards, progress. Works without any automatic correction.
import { h, eu, app, api, rota as rotaDe, vai, quando, dia, mes, plural, palavras, NIVEL, prazo, novoId, troca, local, saida, pergunta, CHEIO, Falha } from './nucleo.js';
import { icone, aviso, botao, acoes, bloco, cartao, colunas, etiqueta, vazio, paragrafo, apoio, nome, alemao, lista, marca, medida, folha, legenda, campo, formulario, diz, titulo, escolha, filtros, aosPoucos, confirma, espera } from './pecas.js';
import { mostra } from './main.js';
import { busca, editor, esquece, apaga, origem, sobra, confirmaRascunho } from './rascunho.js';
import { caixaEnunciado, chegou, fase, guardadas, parado, retorno, soltas, mandaEntrega } from './aluno.js';
import { ACERVO, PROVAS, enunciado, prova, lista as pontosDe, LIVRE } from './acervo.js';

// The teacher's pages borrow parts from here, but not the pages.
const rota = (molde, f) => rotaDe(molde, a => { if (eu.papel !== 'student') throw new Falha(403, 'denied'); return f(a); });

const escrever = c => '#/escrever/' + encodeURIComponent(c);
const texto = (...f) => h('div', { class: 've-texto ve-pilha' }, f);
const papel = t => alemao(t, { class: 've-leitura ve-papel' });
const NOTA = 'Isto é treino. Não é resultado oficial.';

/* ---------- Hub and library ---------- */
rota('/praticar', async () => {
  const p = await app('painel'), rasc = p.escritos.filter(r => /^(pratica|livre)/.test(r.chave) && r.palavras);
  return { titulo: 'Praticar', corpo: colunas([
    rasc.length ? bloco('Continuar', lista(rasc.slice(0, 3).map(r => cartao({ href: escrever(r.chave), etiqueta: etiqueta('Rascunho', '', 'lapis'), titulo: nome(r.titulo), detalhe: plural(r.palavras, 'palavra', 'palavras') + ' · guardado ' + quando(r.atualizado_em) })))) : null,
    bloco('Escolha o que fazer', lista([cartao({ href: '#/acervo', titulo: 'Escrita', detalhe: 'Escolha um enunciado do acervo e escreva. Sem prazo.', i: 'texto' }), cartao({ href: escrever('livre'), titulo: 'Escrita livre', detalhe: 'Escreva sobre o que quiser', i: 'lapis' }), cartao({ href: '#/simulados', titulo: 'Simulado', detalhe: 'Prova completa, com ou sem relógio', i: 'prazo' })]))], [
    bloco('Outros jeitos', lista([cartao({ href: '#/folha', titulo: 'Folha escrita à mão', detalhe: 'Tire uma foto do seu texto', i: 'camera' }), cartao({ href: '#/vocabulario', titulo: 'Vocabulário', detalhe: p.cartoes.total ? plural(p.cartoes.total, 'cartão', 'cartões') + (p.cartoes.hoje ? ', ' + p.cartoes.hoje + ' para hoje' : '') : 'Crie seu primeiro cartão', i: 'cartoes' })]))]) };
});
const nivelMeu = async () => { try { return sessionStorage.getItem('sprachio:nivel:' + eu.id) || (await app('conta')).nivel || (await app('conta')).turmas[0]?.nivel || 'A2'; } catch { return 'A2'; } };
// Shared with the teacher, who picks a prompt for a class.
export function caixaAcervo({ nivel, busca: b = '', feitos = {}, linha, semNada }) {
  const saidaLista = h('div', { class: 've-pilha' }), c = campo({ rotulo: 'Buscar no acervo', nome: 'q', tipo: 'search', valor: b, ajuda: 'Tema ou tipo de texto. Exemplo: Schule' });
  const limpa = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const desenha = () => {
    const q = limpa(c.entrada.value.trim()), l = ACERVO.filter(x => x.nivel === nivel && (!q || limpa([x.titulo, x.tipo, x.texto].join(' ')).includes(q)));
    troca(saidaLista, l.length ? [h('p', { class: 've-apoio', role: 'status' }, plural(l.length, 'enunciado', 'enunciados') + ' para ' + NIVEL[nivel]), lista(l.map(x => linha(x, feitos[x.id])))]
      : vazio('busca', 'Nada encontrado para “' + c.entrada.value.trim() + '” em ' + NIVEL[nivel], 'Tente outra palavra ou outro nível.', botao('Limpar a busca', () => { c.entrada.value = ''; desenha(); c.entrada.focus(); }, { cheio: true }), semNada));
  };
  c.entrada.addEventListener('input', desenha);
  desenha();
  return h('div', { class: 've-pilha' }, c, filtros('Nível', Object.entries(NIVEL), nivel, v => { nivel = v; try { sessionStorage.setItem('sprachio:nivel:' + eu.id, v); } catch { /* only for this page */ } desenha(); }), saidaLista);
}
rota('/acervo', async () => {
  const nivel = await nivelMeu(), feitos = {};
  try { for (const t of (await app('progresso')).textos) { const x = t.onde === 'pratica' && ACERVO.find(a => a.titulo === t.titulo); if (x) feitos[x.id] ||= t.em; } } catch (e) { if (!e.rede) throw e; }
  return { titulo: 'Acervo', voltar: '/praticar', corpo: texto(caixaAcervo({ nivel, feitos, linha: (x, em) => cartao({ href: '#/enunciado/' + x.id, etiqueta: em ? etiqueta('Já fiz em ' + dia(em), 'sucesso', 'certo') : etiqueta('Novo'), titulo: nome(x.titulo), detalhe: x.tipo + ' · mínimo ' + x.min + ' palavras' }) })) };
});
rota('/enunciado/:id', async ({ id }) => {
  const x = enunciado(id);
  if (!x) throw new Falha(404, 'not_found');
  const r = await busca('pratica:' + id).catch(e => { if (e.rede) return null; throw e; });
  return { titulo: 'Enunciado', voltar: '/acervo', menu: '/praticar', corpo: texto(h('h2', { class: 've-titulo' }, nome(x.titulo)), apoio([x.tipo, NIVEL[x.nivel], 'mínimo ' + x.min + ' palavras'].join(' · ')), papel(x.texto),
    bloco('Dicas antes de começar', h('ul', { class: 've-pontos' }, x.dicas.map(d => h('li', null, d)))), acoes(botao(r?.texto ? 'Continuar a escrever' : 'Começar a escrever', escrever('pratica:' + id), { cheio: true }), botao('Escolher outro', '#/acervo'))) };
});

/* ---------- Writing alone ---------- */
const tipoDe = chave => { const [tipo, id] = chave.split(':'); return tipo === 'pratica' ? enunciado(id) : tipo === 'livre' ? { livre: true, titulo: 'Texto livre', texto: '', min: 0, forma: '', tipo: 'Escrita livre' } : null; };
async function escreverPratica(chave) {
  const x = tipoDe(chave);
  if (!x) throw new Falha(404, 'not_found');
  const r = await busca(chave).catch(e => { if (e.rede) return null; throw e; }), ed = editor({ chave, titulo: x.titulo, texto: r?.texto || '', min: x.min, outra: r?.outra });
  return { titulo: x.livre ? 'Escrever livre' : 'Escrever', voltar: x.livre ? '/praticar' : '/enunciado/' + x.id, semMenu: true, corpo: h('div', { class: x.livre ? 've-texto ve-pilha' : 've-escrever' }, x.livre ? null : h('div', { class: 've-pilha' }, h('h2', { class: 've-secao ve-nome-tarefa' }, nome(x.titulo)), caixaEnunciado(x.texto)),
    h('div', { class: 've-pilha' }, ed.raiz, acoes(botao('Terminar e conferir', () => { if (ed.escolhaPendente()) return; if (!ed.palavras()) { diz('Escreva o texto primeiro.'); return ed.entrada.focus(); } ed.agora(); vai('/conferir/' + encodeURIComponent(chave)); }, { cheio: true }), x.livre ? null : botao('Usar foto da folha', '#/folha/' + encodeURIComponent(chave), { icone: 'camera', texto: true }), botao('Sair e guardar', async () => { await ed.agora(); vai('/praticar'); }, { texto: true })), ed.guardadas)) };
}
const abreEditor = chave => chave.startsWith('prova') ? fazProva(chave) : escreverPratica(chave);
export { abreEditor as escrever };

rota('/conferir/:chave', async ({ chave }) => {
  const x = tipoDe(chave), r = await busca(chave);
  if (!x || !r?.texto?.trim()) { vai('/praticar'); return null; }
  if (r.outra) { vai('/escrever/' + encodeURIComponent(chave)); return null; } // two versions: choose first
  const pontos = x.livre ? LIVRE : pontosDe(x.forma), feitos = pontos.map(() => false), id = novoId();
  const autoavaliacao = () => ({ itens: pontos.map(p => p[0]), feitos });
  const guarda = botao(x.livre ? 'Guardar em Progresso' : 'Ver o que revisar', async () => {
    const n = palavras(r.texto);
    await guardaPratica({ id, chave, nivel: x.nivel || await nivelMeu(), tipo: x.texto || 'Texto livre', titulo: x.titulo, texto: r.texto, min_palavras: x.min, autoavaliacao: autoavaliacao() });
    esquece(chave, r.texto);
    mostra(resultado({ id, x, chave, texto: r.texto, n, pontos, feitos }));
  }, { cheio: true });
  return { titulo: 'Autoavaliação', voltar: '/escrever/' + encodeURIComponent(chave), menu: '/praticar', corpo: colunas([paragrafo('Releia o texto e marque o que você fez. Só você vê.'), bloco('Seu texto', papel(r.texto))], [bloco('Conferir', pontos.map((p, i) => marca(p[0], false, on => { feitos[i] = on; }))), acoes(guarda, botao('Voltar ao texto', escrever(chave)))]) };
});
async function guardaPratica(dados) {
  await confirmaRascunho(dados.chave);
  if ((await app('pratica-guardar', dados))?.id !== dados.id) throw new Falha(502, 'draft_unconfirmed');
}
const volta = (chave, x, t) => botao('Melhorar o texto', async () => {
  try {
    if (!await busca(chave)) await app('escrito-guardar', { chave, titulo: x.titulo, dados: {}, texto: t, ...origem(chave, null) });
  } catch (e) { if (e.codigo !== 'conflict') throw e; }
  vai('/escrever/' + encodeURIComponent(chave));
}, { cheio: true });
function resultado({ id, x, chave, texto: t, n, pontos, feitos }) {
  if (x.livre) return { titulo: 'Guardado', menu: '/praticar', corpo: texto(aviso('sucesso', 'Seu texto está em Progresso', plural(n, 'palavra', 'palavras') + '. Só você vê.', { fala: true }), ajudaIA(x, t), acoes(botao('Escrever outro', escrever('livre'), { cheio: true }), botao('Voltar para Praticar', '#/praticar'))) };
  const dicas = [n < x.min && ['Faltam ' + (x.min - n) + ' palavras', 'Você escreveu ' + n + '. O mínimo é ' + x.min + '.'], ...pontos.filter((_, i) => !feitos[i]).map(p => [p[0], 'Você não marcou este ponto. ' + p[1]])].filter(Boolean);
  return { titulo: 'O que revisar', menu: '/praticar', corpo: texto(aviso('sucesso', 'Texto guardado em Progresso', 'Você marcou ' + feitos.filter(Boolean).length + ' de ' + pontos.length + ' pontos.', { fala: true }),
    bloco('Para melhorar', dicas.length ? h('dl', { class: 've-dicas' }, dicas.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))) : paragrafo('Você marcou tudo. Releia amanhã, com a cabeça fresca: sempre aparece algo.')), ajudaIA(x, t), acoes(volta(chave, x, t), botao('Escolher outro enunciado', '#/acervo'), botao('Ver em Progresso', '#/texto/' + id, { texto: true }))) };
}

/* ---------- Optional automatic help: only after permission, never a mark ---------- */
export function leSugestao(bruto, t) {
  const s = String(bruto), a = s.indexOf('{'), b = s.lastIndexOf('}');
  const j = JSON.parse(s.slice(a, b + 1)), ok = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 1500) : '';
  const f = { erfuellung: ok(j.erfuellung), aufbau: ok(j.aufbau), sprache: ok(j.sprache), tipp: ok(j.tipp), korrekturen: (Array.isArray(j.korrekturen) ? j.korrekturen : []).slice(0, 6).filter(k => ok(k?.original) && ok(k?.korrektur) && k.original !== k.korrektur).map(k => ({ original: ok(k.original), korrektur: ok(k.korrektur), erklaerung: ok(k.erklaerung) })) };
  if (!f.erfuellung && !f.sprache && !f.korrekturen.length) throw new Error('incomplete');
  return { ...retorno(f, t), f };
}
function ajudaIA(x, t) {
  const caixa = h('section', { class: 've-pilha' });
  app('conta').then(c => {
    if (!c.ia.pratica) return troca(caixa, aviso('info', 'A correção automática está desligada', ['Você pode ligar em Conta. O resto funciona igual.']), h('p', null, h('a', { href: '#/conta/privacidade' }, 'Ver a escolha')));
    const pede = botao('Pedir sugestões automáticas', async () => {
      troca(caixa, espera('Lendo seu texto… pode levar até 40 segundos.'));
      let r;
      try { const d = await api('practice', { nivel: x.nivel, enunciado: x.texto, texto: t }, 110000); r = leSugestao(d.text ?? d.content?.[0]?.text ?? '', t); }
      catch (e) { const limite = e.codigo === 'daily_limit_reached'; troca(caixa, aviso('atencao', limite ? 'As sugestões de hoje acabaram' : 'As sugestões não vieram', limite ? 'Amanhã tem mais. Seu texto está guardado.' : 'Seu texto está guardado. Tente de novo daqui a pouco.', { fala: true }), limite ? null : pede); return; }
      const papelada = h('div'), fica = new Set([...r.frases, ...r.soltas]);
      const chaveCores = legenda(), extras = h('div', { class: 've-pilha' }), desenha = () => { const f = r.frases.filter(x => fica.has(x)); troca(papelada, folha(t, f)); chaveCores.hidden = !f.length; troca(extras, soltas({ soltas: r.soltas.filter(x => fica.has(x)) })); };
      const errada = h('details', { class: 've-enunciado' }, h('summary', null, 'Uma sugestão está errada'), h('div', { class: 've-pilha' }, apoio('Desmarque e ela sai da folha. Seu texto não muda.'), [...r.frases, ...r.soltas].map(f => marca([h('span', { lang: 'de' }, f.trecho), ' → ', h('span', { lang: 'de' }, f.melhor)], true, on => { fica[on ? 'add' : 'delete'](f); desenha(); }))));
      desenha();
      troca(caixa, aviso('ia', 'Sugestões automáticas', 'Podem ter erros. Não é nota. Na dúvida, pergunte ao seu professor.', { fala: true }), r.frases.length ? [chaveCores, papelada] : null, extras, fica.size ? errada : null,
        h('dl', { class: 've-dicas' }, [['Conteúdo', r.f.erfuellung], ['Estrutura', r.f.aufbau], ['Linguagem', r.f.sprache], ['Próximo passo', r.f.tipp]].filter(p => p[1]).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
        h('p', null, h('a', { href: '#/conta/privacidade' }, 'Mudar a correção automática')));
    }, { icone: 'ia' });
    troca(caixa, titulo('Quer mais ajuda?'), apoio('Um serviço externo lê seu texto e sugere melhorias. Você decide o que usar.'), acoes(pede));
  }).catch(() => {});
  return caixa;
}

/* ---------- Paper sheet: the photos stay in the memory of this page ---------- */
const fotos = [];
let paraFoto = null;
const semFotos = () => { for (const f of fotos.splice(0)) URL.revokeObjectURL(f.url); paraFoto = null; };
saida.conta.push(semFotos);
const reduz = arquivo => new Promise((ok, nao) => {
  const url = URL.createObjectURL(arquivo), i = new Image();
  i.onload = () => { const k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? ok({ url: URL.createObjectURL(b), blob: b }) : nao(new Error('photo')), 'image/jpeg', 0.85); };
  i.onerror = () => { URL.revokeObjectURL(url); nao(new Error('photo')); };
  i.src = url;
});
const paginas = (mexe, redesenha) => h('ul', { class: 've-fotos' }, fotos.map((f, i) => h('li', null, h('button', { type: 'button', class: 've-foto', 'aria-label': 'Ver a página ' + (i + 1) + ' grande', onclick: () => grande(i) }, h('img', { src: f.url, alt: 'Página ' + (i + 1) + ' da folha' })), h('span', null, 'Página ' + (i + 1)), mexe ? h('button', { type: 'button', class: 've-so-icone', 'aria-label': 'Tirar a página ' + (i + 1), onclick: () => { URL.revokeObjectURL(fotos[i].url); fotos.splice(i, 1); redesenha(); } }, icone('excluir')) : null)));
function grande(i) { const d = h('dialog', { class: 've-pergunta ve-grande', 'aria-label': 'Página ' + (i + 1) }, h('div', { class: 've-rola', tabindex: '0' }, h('img', { src: fotos[i].url, alt: 'Página ' + (i + 1) + ' da folha' })), acoes(h('button', { class: 've-botao cheio', type: 'button', onclick: () => d.close() }, 'Fechar'))); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); }
const folhaDe = chave => async () => {
  if (paraFoto !== chave) { semFotos(); paraFoto = chave; }
  const turma = chave.startsWith('tarefa'), x = tipoDe(chave), caixa = h('div', { class: 've-pilha' }), c = turma ? null : await app('conta').catch(() => null);
  const pega = (rotulo, i, camera) => { const id = 'foto-' + i; return h('span', { class: 've-pega' }, h('input', { type: 'file', id, accept: 'image/*', capture: camera ? 'environment' : undefined, multiple: !camera, class: 've-oculto', async onchange(e) { const l = [...e.target.files]; e.target.value = ''; for (const a of l) { if (fotos.length >= 8) { diz('São até 8 páginas.'); break; } try { const f = await reduz(a); if (paraFoto !== chave) return URL.revokeObjectURL(f.url); fotos.push(f); } catch { diz('Não deu para abrir esta foto. Tente outra.'); } } desenha(); } }), h('label', { for: id, class: 've-botao' }, icone(i), rotulo)); };
  const desenha = () => troca(caixa, turma ? null : cartao({ href: '#/folha-troca', etiqueta: etiqueta('Sua folha responde a'), titulo: nome(x.titulo), detalhe: 'Toque para trocar o enunciado' }),
    paragrafo('Segure o celular reto sobre a folha, com luz. Até 8 páginas.'), fotos.length ? paginas(true, desenha) : null, h('div', { class: 've-acoes' }, pega(fotos.length ? 'Tirar outra foto' : 'Tirar foto', 'camera', true), pega('Escolher do aparelho', 'imagem', false)),
    fotos.length ? acoes(botao('Digitar olhando a folha', '#/digitar/' + encodeURIComponent(chave), { cheio: true }), turma ? null : botao('Ler com o programa', c?.ia.fotos ? '#/lendo/' + encodeURIComponent(chave) : '#/permitir-leitura/' + encodeURIComponent(chave), { icone: 'ia' })) : acoes(botao('Digitar sem foto', escrever(chave), { texto: true })),
    apoio('Para digitar, as fotos ficam só neste aparelho e somem ao fechar a página.' + (turma ? ' Em tarefa da turma, só dá para digitar.' : c?.ia.fotos ? '' : ' A leitura automática está desligada.')));
  desenha();
  return { titulo: turma ? 'Folha da tarefa' : 'Folha escrita à mão', voltar: turma ? '/escrever/' + encodeURIComponent(chave) : '/praticar', menu: turma ? '/atividades' : '/praticar', corpo: texto(turma ? aviso('info', 'O texto que você já digitou continua aqui', 'Use a foto para passar a folha a limpo.') : null, caixa) };
};
rota('/folha', () => folhaDe(paraFoto && !paraFoto.startsWith('tarefa') ? paraFoto : 'livre')());
rota('/folha/:chave', ({ chave }) => folhaDe(chave)());
rota('/folha-troca', async () => ({ titulo: 'Trocar o enunciado', voltar: '/folha', menu: '/praticar', corpo: texto(apoio('Suas fotos continuam guardadas.'), cartao({ ao: () => { paraFoto = 'livre'; vai('/folha'); }, titulo: 'Sem enunciado', detalhe: 'A folha é um texto livre' }), caixaAcervo({ nivel: await nivelMeu(), linha: x => cartao({ ao: () => { paraFoto = 'pratica:' + x.id; vai('/folha'); }, titulo: nome(x.titulo), detalhe: x.tipo + ' · mínimo ' + x.min + ' palavras' }) })) }));
rota('/digitar/:chave', async ({ chave }) => {
  if (!fotos.length) { vai('/folha/' + encodeURIComponent(chave)); return null; }
  const turma = chave.startsWith('tarefa'), t = turma ? await app('tarefa', { id: chave.split(':')[1] }) : null, x = turma ? { titulo: t.titulo, min: t.min_palavras || 0 } : tipoDe(chave), r = await busca(chave).catch(e => { if (e.rede) return null; throw e; }), ed = editor({ chave, titulo: x.titulo, texto: r?.texto ?? t?.texto ?? '', min: x.min, outra: r?.outra });
  const segue = turma ? '/entregar/' + t.id : '/conferir/' + encodeURIComponent(chave);
  return { titulo: 'Digitar a folha', voltar: '/folha/' + encodeURIComponent(chave), semMenu: true, corpo: h('div', { class: 've-escrever' }, h('div', { class: 've-pilha' }, titulo('Sua folha'), apoio('Toque na página para ver grande.'), paginas()), h('div', { class: 've-pilha' }, ed.raiz, acoes(botao(turma ? 'Conferir e entregar' : 'Terminar e conferir', () => { if (ed.escolhaPendente()) return; if (!ed.palavras()) { diz('Escreva o texto primeiro.'); return ed.entrada.focus(); } ed.agora(); vai(segue); }, { cheio: true })), ed.guardadas)) };
});
rota('/permitir-leitura/:chave', ({ chave }) => ({ titulo: 'Leitura automática', voltar: '/folha', menu: '/praticar', corpo: texto(aviso('ia', 'As fotos saem do site', 'Um serviço externo recebe as fotos e devolve o texto. Cubra seu nome e outros dados pessoais antes.', { i: 'info' }), paragrafo('Aqui você permite só a leitura de fotos. A correção automática é outra escolha. Você desliga quando quiser, em Conta.'),
  acoes(botao('Prefiro digitar', '#/digitar/' + encodeURIComponent(chave), { cheio: true }), botao('Permitir e ler', async () => { const { ia } = await app('conta'); await app('ia-guardar', { ...ia, fotos: true }); vai('/lendo/' + encodeURIComponent(chave)); }))) }));
const base64 = b => new Promise((ok, nao) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = nao; r.readAsDataURL(b); });
rota('/lendo/:chave', async ({ chave }) => {
  if (!fotos.length) { vai('/folha'); return null; }
  const caixa = h('div', { class: 've-pilha' }), x = tipoDe(chave), n = fotos.length;
  let vivo = true;
  const corta = new AbortController();
  saida.limpar.push(() => { vivo = false; corta.abort(); });
  const le = async () => {
    for (let i = 0; i < n; i++) {
      if (!vivo) return; // cancelled: the pages left are not sent
      if (fotos[i].texto) continue;
      troca(caixa, espera('Lendo a página ' + (i + 1) + ' de ' + n + '. Leva até 40 segundos.'), acoes(botao('Cancelar', '#/folha')));
      try { const d = await api('practice', { images: [{ mimeType: 'image/jpeg', data: await base64(fotos[i].blob) }] }, 110000, corta.signal); fotos[i].texto = String(d.text ?? d.content?.[0]?.text ?? '').trim(); if (!fotos[i].texto) throw new Error('empty'); }
      catch (e) { if (vivo) troca(caixa, aviso('erro', e.codigo === 'daily_limit_reached' ? 'As leituras de hoje acabaram' : 'Não deu para ler a página ' + (i + 1), i ? 'As páginas antes dela foram lidas e estão guardadas aqui.' : 'Ela pode estar escura ou tremida, ou o serviço não respondeu.', { fala: true }), paginas(), acoes(botao('Digitar olhando a folha', '#/digitar/' + encodeURIComponent(chave), { cheio: true }), botao('Tirar a página de novo', '#/folha'), e.codigo === 'daily_limit_reached' ? null : botao('Tentar de novo', le))); return; }
    }
    if (!vivo) return;
    const ed = editor({ chave, titulo: x.titulo, texto: fotos.map(f => f.texto).join('\n\n'), min: x.min, rotulo: 'Texto lido' });
    ed.entrada.dispatchEvent(new Event('input'));
    mostra({ titulo: 'Conferir o texto lido', voltar: '/folha', semMenu: true, corpo: [aviso('ia', 'Leia com atenção', 'O programa erra letras e às vezes corrige sem avisar. O texto tem de ser o seu.', { fala: true }), h('div', { class: 've-escrever' }, h('div', { class: 've-pilha' }, titulo('Sua folha'), paginas()), h('div', { class: 've-pilha' }, ed.raiz, acoes(botao('O texto está igual', () => { ed.agora(); vai('/conferir/' + encodeURIComponent(chave)); }, { cheio: true }), botao('Tirar outra foto', '#/folha')), ed.guardadas))] });
  };
  return { titulo: 'Lendo', voltar: '/folha', menu: '/praticar', corpo: texto(caixa), depois: le };
});

/* ---------- Mock exams ---------- */
const min = s => Math.max(0, Math.ceil(s / 60));
const chaveProva = id => 'prova:' + id;
rota('/simulados', async () => {
  const p = await app('painel'), aberta = p.escritos.find(r => r.chave.startsWith('prova:') && prova(r.chave.slice(6)));
  return { titulo: 'Simulados', voltar: '/praticar', menu: '/praticar', corpo: texto(
    aberta ? [aviso('info', 'Você tem uma prova começada', prova(aberta.chave.slice(6)).titulo + '. ' + (aberta.dados.resta == null ? 'Sem relógio.' : 'Faltavam ' + plural(min(aberta.dados.resta), 'minuto', 'minutos') + ' quando você saiu.'), { i: 'prazo' }), acoes(botao('Continuar a prova', escrever(aberta.chave), { cheio: true }), botao('Descartar esta prova', async () => { if (await confirma({ titulo: 'Descartar a prova?', texto: 'O texto desta prova some. Não dá para desfazer.', sim: 'Descartar', nao: 'Ficar com a prova', perigo: true })) { await apaga(aberta.chave, aberta.atualizado_em); vai('/simulados'); } }, { texto: true, icone: 'excluir' }))] : null,
    bloco(aberta ? 'Ou comece outra prova' : 'Escolha a prova', lista(PROVAS.map(x => cartao({ href: '#/simulado/' + x.id, titulo: x.titulo, detalhe: x.parte + ' · ' + x.minutos + ' minutos' })))), apoio('Isto é treino. O resultado não é oficial e não vale como certificado.')) };
});
const MODOS = m => [['relogio', 'Com relógio', m + ' minutos, como na prova'], ['extra', 'Com tempo extra', Math.ceil(m * 1.5) + ' minutos, 50% a mais'], ['sem', 'Sem relógio', 'Treino no seu ritmo']];
rota('/simulado/:id', async ({ id }) => {
  const x = prova(id);
  if (!x) throw new Falha(404, 'not_found');
  if (await busca(chaveProva(id)).catch(e => { if (e.rede) return null; throw e; })) { vai('/simulados'); return null; } // starting again would lose the text
  return preparo({ chave: chaveProva(id), titulo: x.titulo, minutos: x.minutos, modos: MODOS(x.minutos), voltar: '/simulados', menu: '/praticar', detalhe: x.parte });
});
export async function tarefaProva(t) {
  const base = { titulo: t.titulo, voltar: '/atividades', menu: '/atividades' }, chave = chaveProva(t.id), linha = apoio(t.turma + ' · ' + (t.prazo ? 'fazer até ' + prazo(t.prazo, true) : 'sem prazo'));
  const voltou = t.status === 'recusada', recado = voltou ? aviso('atencao', t.professor + ' devolveu seu texto', '“' + t.recado + '”', { i: 'devolver' }) : null;
  if (t.entrega && !voltou) await sobra(chave, t.texto, 'tarefa:' + t.id);
  if (t.entrega && !voltou) return { ...base, titulo: 'Simulado entregue', corpo: texto(aviso('sucesso', 'Entregue ' + quando(t.enviado_em), plural(palavras(t.texto), 'palavra', 'palavras') + '. Você recebe um aviso quando ' + t.professor + ' responder.'), bloco('Seu texto', papel(t.texto)), guardadas(t, 'tarefa:' + t.id), apoio(NOTA), acoes(botao('Ver atividades', '#/atividades', { cheio: true }))) };
  if (fase(t) === 'fechada') return { ...base, corpo: texto(linha, recado, aviso('atencao', 'Este simulado não aceita mais textos', 'O prazo passou, ou seu professor encerrou. Fale com ele.', { fala: true }), await parado(chave), acoes(botao('Fazer um simulado por conta própria', '#/simulados', { cheio: true }))) };
  const r = await busca(chave).catch(e => { if (e.rede) return null; throw e; });
  if (r) return { ...base, corpo: texto(linha, recado, aviso('info', 'Você tem uma prova começada', 'Faltavam ' + plural(min(r.dados.resta), 'minuto', 'minutos') + ' quando você saiu. O relógio está parado.', { i: 'prazo' }), acoes(botao('Continuar a prova', escrever(chave), { cheio: true }), botao('Voltar para Atividades', '#/atividades'))) };
  return { ...base, corpo: texto(linha, recado, aviso('info', t.prova_min + ' minutos, quando você quiser', 'O relógio só começa quando você tocar em Começar. Depois de entregar, seu professor corrige. Não é resultado oficial.', { i: 'prazo' }), acoes(botao('Preparar', () => mostra(preparo({ chave, titulo: t.titulo, antes: voltou ? t.texto : '', minutos: t.prova_min, modos: t.tempo_extra ? [['relogio', 'Tempo da prova', t.prova_min + ' minutos'], ['extra', 'Com tempo extra', Math.ceil(t.prova_min * 1.5) + ' minutos, 50% a mais. Seu professor permitiu.']] : [['relogio', 'Tempo da prova', t.prova_min + ' minutos']], voltar: '/atividades', menu: '/atividades', detalhe: t.turma + ' · com relógio' })), { cheio: true }), botao('Voltar para Atividades', '#/atividades'))) };
}
function preparo({ chave, titulo: nomeP, antes = '', minutos, modos, voltar, menu, detalhe }) {
  let modo = modos[0][0];
  const instrucoes = () => ({ titulo: 'Instruções', voltar, menu, corpo: texto(bloco('Durante a prova', h('ol', { class: 've-passos' }, ['O relógio começa quando você tocar em Começar.', 'O texto é guardado sozinho.', 'Você recebe um aviso aos 10 e aos 5 minutos.', 'Se o tempo acabar, o texto fica como está.', 'Se a internet cair, continue. Nada se perde.'].slice(modo === 'sem' ? 1 : 0).filter((_, i) => modo !== 'sem' || i === 0 || i === 3).map(t => h('li', null, t)))), aviso('info', 'Sem ajuda durante a prova', 'Vocabulário, correção e dicas ficam fechados até você entregar.', { i: 'privado' }),
    acoes(botao('Começar a prova', async () => { const dados = { modo, resta: modo === 'sem' ? null : Math.round(minutos * 60 * (modo === 'extra' ? 1.5 : 1)) }; if (!await busca(chave).catch(e => { if (e.rede) return null; throw e; })) local.por('texto:' + chave, { titulo: nomeP, dados, texto: antes, em: new Date().toISOString(), falta: true }); vai('/escrever/' + encodeURIComponent(chave)); }, { cheio: true }), botao('Voltar', () => mostra(preparo({ chave, titulo: nomeP, antes, minutos, modos, voltar, menu, detalhe }))))) });
  return { titulo: 'Preparação', voltar, menu, corpo: texto(h('h2', { class: 've-titulo' }, nomeP), apoio(detalhe), escolha(modos.length > 1 ? 'Como você quer fazer?' : 'Seu tempo', 'modo', modos, modo, v => { modo = v; }), bloco('Antes de começar', ['Tenho um lugar tranquilo', 'Tenho água e papel para rascunho', 'Vou fazer sem dicionário'].map(t => marca(t)), apoio('A lista é só um lembrete. Nada impede você de começar.')), acoes(botao('Ler as instruções', () => mostra(instrucoes()), { cheio: true }), botao('Fazer depois', '#' + voltar))) };
}
// The clock runs only while the page is open: leaving stops it, as the instructions say.
async function fazProva(chave) {
  const id = chave.slice(6), propria = prova(id), t = propria ? null : await app('tarefa', { id }).then(x => { local.por('tarefa:' + id, x); return x; }, e => { if (e.rede && local.ler('tarefa:' + id)) return local.ler('tarefa:' + id); throw e; });
  const x = propria || { titulo: t.titulo, texto: t.enunciado, min: t.min_palavras || 0, minutos: t.prova_min }, onde = t ? '/tarefa/' + id : '/simulados', r = await busca(chave);
  if (!r || t?.entrega && t.status !== 'recusada' || t && fase(t) === 'fechada') { vai(onde === '/simulados' && !r ? '/simulado/' + id : onde); return null; }
  let resta = r.dados.resta, ultimo = Date.now(), escondido = false, acabou = false, livre = false;
  const ed = editor({ chave, titulo: x.titulo, dados: r.dados, texto: r.texto, min: x.min, altura: 14, outra: r.outra, trava: resta != null }), relogio = h('span', { class: 've-relogio' }), alerta = h('div'), corpo = h('div', { class: 've-pilha' });
  const conta = () => { const agora = Date.now(); if (resta != null && !ed.emDisputa()) resta -= (agora - ultimo) / 1000; ultimo = agora; }; // choosing between two versions is not exam time
  const mostraRelogio = () => { if (resta == null) return troca(relogio, icone('prazo'), 'Sem relógio'); relogio.classList.toggle('pouco', resta <= 300); troca(relogio, icone(escondido ? 'esconder' : 'prazo'), ed.emDisputa() ? 'Relógio parado' : escondido && resta > 300 ? 'Relógio escondido' : 'Faltam ' + min(resta) + ' min'); };
  const avisados = new Set([10, 5].filter(m => resta != null && resta <= m * 60));
  let tique, guardaTempo, anda = false;
  const bate = () => {
    conta(); mostraRelogio();
    if (resta == null) return;
    if (ed.emDisputa() && !ed.raiz.isConnected) escreve(); // the choice came up while the text was being read through
    for (const m of [10, 5]) if (resta <= m * 60 && resta > 0 && !avisados.has(m)) { avisados.add(m); troca(alerta, aviso('atencao', 'Faltam ' + m + ' minutos', 'Termine a frase e releia. O texto está guardado.', { fala: true, i: 'prazo' })); }
    if (resta <= 0 && !acabou) { acabou = true; livre = true; ed.entrada.readOnly = true; esgotou(); }
  }, paraRelogio = () => { anda = false; clearInterval(tique); clearInterval(guardaTempo); };
  const andaRelogio = () => { paraRelogio(); anda = true; tique = setInterval(bate, 1000); guardaTempo = setInterval(() => { if (resta != null) ed.dados({ resta: Math.max(0, Math.round(resta)) }); }, 30000); };
  andaRelogio();
  saida.limpar.push(paraRelogio);
  const paraTempo = () => { conta(); ed.dados({ resta: resta == null ? null : Math.max(0, Math.round(resta)) }); };
  saida.limpar.unshift(() => { if (!acabou && !livre) paraTempo(); });
  // Closing or reloading the page must not give back the seconds since the last save.
  const some = () => { if (anda && !acabou && !livre && document.visibilityState === 'hidden') paraTempo(); };
  document.addEventListener('visibilitychange', some); saida.limpar.push(() => document.removeEventListener('visibilitychange', some));
  const sair = async onde_ => { if (await confirma({ titulo: 'Sair da prova?', texto: resta == null ? 'A prova fica guardada. Você continua depois.' : 'O relógio para e a prova fica guardada. Você continua depois, com o tempo que sobrou.', sim: 'Sair e guardar', nao: 'Continuar a prova' })) { paraTempo(); paraRelogio(); livre = true; await ed.agora(); if (onde_) vai(onde_); return true; } return false; };
  saida.antes = async () => livre || await sair();
  const entrega = async () => {
    const txt = ed.texto();
    conta();
    if (!txt.trim()) { diz('Não há texto para entregar.'); return; }
    paraRelogio(); // nothing ticks or saves while the text is on its way; a refusal starts it again
    const segue = () => { if (!acabou && !livre) andaRelogio(); };
    if (t) {
      let r_;
      try { r_ = await mandaEntrega(id, chave, txt); } catch (e) { if (e.codigo === 'draft_conflict') { escreve(); await ed.disputa(); segue(); ed.escolhaPendente(); return; } if (['task_closed', 'not_found'].includes(e.codigo)) { paraTempo(); livre = true; vai(onde); return; } if (!e.rede) { segue(); throw e; } livre = true; ed.dados({ resta: Math.max(0, Math.round(resta ?? 0)), terminada: true }); return mostra({ titulo: 'Envio', prova: true, corpo: texto(aviso('atencao', 'Sem internet para entregar', 'A prova terminou. ' + (local.cheio() ? CHEIO : 'Ela está guardada neste aparelho.') + ' Entregue quando a internet voltar: não vai duas vezes.', { fala: true, i: 'offline' }), acoes(botao('Entregar', entrega, { cheio: true }))) }); }
      livre = true; ed.para(); await sobra(chave, txt, 'tarefa:' + id);
      return mostra({ ...chegou(t, r_.outra), titulo: 'Simulado entregue' });
    }
    try { await guardaResultado(txt); } catch (e) { segue(); throw e; }
    livre = true; ed.para(); esquece(chave, txt);
    vai('/simulado-feito/' + hid);
  };
  const hid = novoId(), guardaResultado = txt => guardaPratica({ id: hid, chave, nivel: x.nivel, tipo: x.texto, titulo: x.titulo, texto: txt, min_palavras: x.min, prova_min: x.minutos });
  // The timed text stays as it was, in Progress. The same page goes on without a clock.
  const semRelogio = async () => {
    const txt = ed.texto();
    await guardaResultado(txt);
    const outro = await busca(chave);
    if (!outro) await app('escrito-guardar', { chave, titulo: x.titulo, dados: { resta: null }, texto: txt, ...origem(chave, null) });
    ed.para();
    saida.antes = null; for (const f of saida.limpar.splice(0)) f();
    mostra(await fazProva(chave));
  };
  const conferir = () => {
    if (ed.escolhaPendente()) return;
    const n = ed.palavras(), falta = x.min - n;
    if (!n) { diz('Escreva o texto primeiro.'); return ed.entrada.focus(); }
    troca(corpo, relogio, falta > 0 ? aviso('atencao', plural(falta, 'palavra falta', 'palavras faltam') + ' para o mínimo', 'Você pode voltar ao texto ou entregar assim.' + (resta == null ? '' : ' O relógio continua correndo.'), { fala: true }) : aviso('info', 'Releia antes de entregar', resta == null ? '' : 'O relógio continua correndo.', { fala: true }), bloco('Seu texto', papel(ed.texto())), acoes(botao(t ? 'Entregar ao professor' : 'Entregar a prova', entrega, { cheio: true }), botao('Voltar ao texto', () => { escreve(); ed.entrada.focus(); })));
    document.getElementById('titulo').textContent = 'Conferir e entregar';
  };
  const esgotou = async () => {
    paraRelogio();
    await ed.agora();
    troca(corpo, aviso('atencao', 'O tempo acabou. Seu texto está guardado.', 'Nada foi apagado.', { fala: true, i: 'prazo' }), bloco('Seu texto', papel(ed.texto() || '—')), acoes(ed.texto().trim() ? botao(t ? 'Entregar ao professor' : 'Ver o resultado', entrega, { cheio: true }) : botao('Sair', async () => { livre = true; ed.para(); await apaga(chave); vai(onde); }, { cheio: true }), !t && ed.texto().trim() ? botao('Terminar como prática, sem relógio', semRelogio) : null));
    document.getElementById('titulo').textContent = 'O tempo acabou';
  };
  const escreve = () => { troca(corpo, h('div', { class: 've-prova' }, relogio, resta == null ? null : botao(escondido ? 'Mostrar o relógio' : 'Esconder o relógio', b => { escondido = !escondido; b.textContent = escondido ? 'Mostrar o relógio' : 'Esconder o relógio'; mostraRelogio(); }, { texto: true })), alerta, h('div', { class: 've-escrever' }, caixaEnunciado(x.texto), h('div', { class: 've-pilha' }, ed.raiz, acoes(botao('Conferir e entregar', conferir, { cheio: true }), botao('Sair da prova', () => sair(onde))), ed.guardadas))); const tt = document.getElementById('titulo'); if (tt) tt.textContent = x.titulo; };
  mostraRelogio(); escreve();
  return { titulo: x.titulo, prova: true, corpo, depois: () => { if (resta != null && resta <= 0) { acabou = true; livre = true; esgotou(); } else ed.entrada.focus(); } };
}
rota('/simulado-feito/:id', async ({ id }) => {
  const [x, p] = await Promise.all([app('texto', { id }), app('painel')]), n = palavras(x.texto), feitos = x.autoavaliacao?.feitos || [false, false, false], itens = ['Respondi a tudo que o enunciado pede', 'Cumprimentei e me despedi, ou fechei o texto', 'Entendi o que faltou'];
  const pede = p.turmas.map(t => cartao({ titulo: 'Pedir retorno a ' + t.professor, detalhe: t.nome + '. O texto entra na fila de correções.', ao: async () => { await app('pedir-retorno', { texto: id, turma: t.id }); mostra({ titulo: 'Pedido enviado', menu: '/praticar', corpo: texto(aviso('sucesso', t.professor + ' recebeu seu texto', x.titulo + '. Você recebe um aviso quando o retorno sair.', { fala: true }), acoes(botao('Voltar para Praticar', '#/praticar', { cheio: true }), botao('Fazer outro simulado', '#/simulados'))) }); } }));
  return { titulo: 'Resultado', voltar: '/praticar', menu: '/praticar', corpo: texto(h('h2', { class: 've-titulo' }, x.titulo), aviso('info', 'Isto não é resultado oficial', 'Serve para você ver o que treinar.'), bloco('Como foi', paragrafo('Tamanho: ' + plural(n, 'palavra', 'palavras') + '. ' + (n >= x.min_palavras ? 'O mínimo de ' + x.min_palavras + ' foi alcançado.' : 'O mínimo é ' + x.min_palavras + '. Faltaram ' + (x.min_palavras - n) + '.')), h('details', { class: 've-enunciado' }, h('summary', null, 'Seu texto'), alemao(x.texto))),
    bloco('Sua avaliação', itens.map((t, i) => marca(t, feitos[i], on => { feitos[i] = on; app('pratica-avaliar', { id, autoavaliacao: { itens, feitos } }).catch(() => diz('A marca não foi guardada.')); }))), x.pedido ? aviso('sucesso', 'Retorno pedido', 'Aparece em Atividades quando sair.') : pede.length ? bloco('Quer outra opinião?', lista(pede)) : null, acoes(botao('Terminar', '#/praticar', { cheio: true }), botao('Fazer outro simulado', '#/simulados'))) };
});

/* ---------- Cards ---------- */
const hoje = () => new Date().toISOString().slice(0, 10);
const cartaoV = c => cartao({ href: '#/cartao/' + c.id, titulo: nome(c.wort), detalhe: c.bedeutung });
rota('/vocabulario', async () => {
  const l = await app('cartoes'), h_ = l.filter(c => c.proxima_revisao <= hoje()), feito = pergunta('feito');
  if (!l.length) return { titulo: 'Vocabulário', voltar: '/praticar', corpo: vazio('cartoes', 'Você ainda não tem cartões', 'Crie o primeiro com uma palavra que você errou ou achou bonita.', botao('Criar um cartão', '#/cartao/novo', { cheio: true })) };
  return { titulo: 'Vocabulário', voltar: '/praticar', corpo: texto(feito === 'guardado' ? aviso('sucesso', 'Cartão guardado', 'Cartão novo aparece na revisão de amanhã.', { fala: true }) : feito === 'excluido' ? aviso('sucesso', 'Cartão excluído', '', { fala: true }) : null,
    bloco('Para hoje', h_.length ? h('div', { class: 've-cartao destaque' }, h('b', null, plural(h_.length, 'cartão', 'cartões') + ' para rever'), h('span', { class: 've-apoio' }, 'Leva uns ' + Math.max(1, Math.ceil(h_.length * 0.6)) + ' minutos'), botao('Rever agora', '#/revisao', { cheio: true })) : aviso('sucesso', 'Nada para rever hoje', 'Você está em dia.')),
    bloco(l.length === 1 ? 'Seu cartão' : 'Todos os ' + l.length + ' cartões', aosPoucos(l.map(c => () => cartaoV(c)))), acoes(botao('Criar um cartão', '#/cartao/novo', { cheio: !h_.length, icone: 'mais' }))) };
});
rota('/revisao', async () => {
  const l = (await app('cartoes')).filter(c => c.proxima_revisao <= hoje());
  if (!l.length) { vai('/vocabulario'); return null; }
  let i = 0, bem = 0;
  const frente = () => { const c = l[i]; mostra({ titulo: 'Cartão ' + (i + 1) + ' de ' + l.length, voltar: '/vocabulario', menu: '/praticar', corpo: texto(h('div', { class: 've-estudo' }, h('p', { lang: 'de', class: 've-titulo ve-nome' }, c.wort), apoio('Lembra o que é? Pense antes de virar.')), acoes(botao('Virar o cartão', verso, { cheio: true }), botao('Parar por hoje', '#/vocabulario'))) }); };
  const responde = async como => { await app('cartao-rever', { id: l[i].id, como }); if (como === 'lembrei') bem++; i++; if (i < l.length) return frente(); mostra({ titulo: 'Pronto por hoje', menu: '/praticar', corpo: texto(aviso('sucesso', 'Você reviu ' + plural(l.length, 'cartão', 'cartões'), bem === l.length ? 'Todos lembrados.' : plural(bem, 'lembrado', 'lembrados') + '. ' + plural(l.length - bem, 'volta', 'voltam') + ' logo.', { fala: true }), acoes(botao('Voltar ao vocabulário', '#/vocabulario', { cheio: true }), botao('Ver meu progresso', '#/progresso'))) }); };
  const verso = () => { const c = l[i]; mostra({ titulo: 'Cartão ' + (i + 1) + ' de ' + l.length, voltar: '/vocabulario', menu: '/praticar', corpo: texto(h('div', { class: 've-estudo', role: 'status' }, h('p', { lang: 'de', class: 've-secao ve-nome' }, c.wort), h('p', { class: 've-titulo' }, c.bedeutung), c.beispiel ? alemao(c.beispiel) : null), bloco('Como foi?', acoes(botao('Lembrei', () => responde('lembrei'), { cheio: true }), botao('Foi difícil', () => responde('dificil')), botao('Não lembrei', () => responde('esqueci'))))) }); };
  frente();
  return null;
});
rota('/cartao/:id', async ({ id }) => {
  const novo = id === 'novo', c = novo ? { id: novoId(), wort: '', bedeutung: '', beispiel: '' } : (await app('cartoes')).find(x => x.id === id);
  if (!c) throw new Falha(404, 'not_found');
  return { titulo: novo ? 'Novo cartão' : 'Um cartão', voltar: '/vocabulario', menu: '/praticar', corpo: texto(formulario(async d => { await app('cartao-guardar', { id: c.id, wort: d.wort, bedeutung: d.bedeutung, beispiel: d.beispiel }); vai('/vocabulario?feito=guardado'); },
    campo({ rotulo: 'Palavra em alemão', nome: 'wort', de: true, valor: c.wort, ajuda: 'Substantivo: escreva com o artigo.', required: true, maxlength: 200, autocapitalize: 'none', spellcheck: 'false' }), campo({ rotulo: 'O que quer dizer', nome: 'bedeutung', valor: c.bedeutung, ajuda: 'Do jeito que você entende.', required: true, maxlength: 1000 }), campo({ rotulo: 'Uma frase sua (opcional)', nome: 'beispiel', de: true, valor: c.beispiel || '', ajuda: 'Ajuda a lembrar.', maxlength: 1000, spellcheck: 'false' }),
    acoes(botao(novo ? 'Guardar cartão' : 'Guardar', null, { cheio: true, tipo: 'submit' }), botao('Cancelar', '#/vocabulario'), novo ? null : botao('Excluir o cartão', async () => { if (await confirma({ titulo: 'Excluir o cartão?', texto: c.wort + ' sai do seu vocabulário. As revisões dele também somem. Não dá para desfazer.', sim: 'Excluir', nao: 'Manter o cartão', perigo: true, i: 'excluir' })) { await app('cartao-excluir', { id }); vai('/vocabulario?feito=excluido'); } }, { texto: true, icone: 'excluir' })))) };
});

/* ---------- Progress ---------- */
const onde = t => t.onde === 'turma' ? (t.prova_min ? 'Simulado da turma' : 'Tarefa da turma') + (t.retorno ? ' · com retorno' : ' · esperando correção') : (t.prova_min ? 'Simulado' : 'Prática') + (t.autoavaliacao ? ' · autoavaliação ' + t.autoavaliacao.feitos.filter(Boolean).length + ' de ' + t.autoavaliacao.itens.length : '');
const linhaTexto = t => cartao({ href: t.onde === 'turma' ? '#/' + (t.retorno ? 'retorno' : 'tarefa') + '/' + t.id : '#/texto/' + t.id, titulo: nome(t.titulo || t.tipo?.slice(0, 80) || 'Texto'), detalhe: dia(t.em) + ' · ' + onde(t) });
rota('/progresso', async () => {
  const { textos: l, cartoes: c } = await app('progresso');
  if (!l.length) return { titulo: 'Progresso', corpo: vazio('analise', 'Seu progresso começa no primeiro texto', 'Escreva uma vez e volte aqui.', botao('Escolher um enunciado', '#/acervo', { cheio: true })) };
  const meses = [2, 1, 0].map(n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return [mes(d), l.filter(t => { const x = new Date(t.em); return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); }).length]; }), maior = Math.max(1, ...meses.map(m => m[1]));
  const vistos = l.filter(t => t.erros.length || t.retorno).slice(0, 5), conta = {};
  for (const t of vistos) for (const e of new Set(t.erros)) conta[e] = (conta[e] || 0) + 1;
  const erros = Object.entries(conta).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { titulo: 'Progresso', corpo: [colunas([bloco('O que você escreveu', meses.map(([m, n]) => medida(m[0].toUpperCase() + m.slice(1), plural(n, 'texto', 'textos'), n / maior))), bloco('Textos guardados', lista(l.slice(0, 4).map(linhaTexto)), l.length > 4 ? acoes(botao('Ver todos os ' + l.length + ' textos', '#/textos')) : null)], [
    erros.length ? bloco(vistos.length === 1 ? 'Para treinar, do último texto corrigido' : 'Para treinar, dos ' + vistos.length + ' últimos textos corrigidos', erros.map(([e, n]) => medida(e.length > 60 ? e.slice(0, 57) + '…' : e, 'em ' + n + ' de ' + vistos.length, n / vistos.length)), acoes(botao('Praticar mais', '#/acervo', { cheio: true }))) : null,
    bloco('Vocabulário', cartao({ href: '#/vocabulario', titulo: c.total ? plural(c.total, 'cartão', 'cartões') + ', ' + c.firmes + ' já firmes' : 'Nenhum cartão ainda', detalhe: c.hoje ? c.hoje + ' para rever hoje' : 'Nada para hoje', i: 'cartoes' }))]), apoio('Isto mostra seu treino. Não é nota.')] };
});
rota('/textos', async () => { const l = (await app('progresso')).textos; return { titulo: 'Todos os textos', voltar: '/progresso', menu: '/progresso', corpo: texto(apoio(plural(l.length, 'texto', 'textos')), aosPoucos(l.map(t => () => linhaTexto(t)), 15)) }; });
rota('/texto/:id', async ({ id }) => {
  const x = await app('texto', { id }), a = x.autoavaliacao, n = palavras(x.texto || ''), antigo = x.erfuellung || x.korrekturen;
  let r = null;
  if (antigo) { let k = []; try { k = JSON.parse(x.korrekturen || '[]'); } catch { /* old rows may hold plain text */ } r = retorno({ erfuellung: x.erfuellung, aufbau: x.aufbau, sprache: x.sprache, tipp: x.tipp, korrekturen: Array.isArray(k) ? k : [] }, x.texto || ''); }
  return { titulo: 'Texto guardado', voltar: '/progresso', menu: '/progresso', corpo: texto(h('h2', { class: 've-titulo' }, nome(x.titulo || 'Texto')), apoio([x.prova_min ? 'Simulado' : 'Prática', dia(x.em), plural(n, 'palavra', 'palavras') + (x.min_palavras ? ', mínimo ' + x.min_palavras : ''), 'só você vê'].join(' · ')), r ? [aviso('ia', 'Correção automática', 'Pode ter erros. Não é nota.'), folha(x.texto || '', r.frases), soltas(r)] : bloco('Seu texto', papel(x.texto || '')),
    a ? bloco('Sua autoavaliação', paragrafo('Você marcou ' + a.feitos.filter(Boolean).length + ' de ' + a.itens.length + ' pontos.'), h('ul', { class: 've-pontos' }, a.itens.map((t, i) => h('li', null, (a.feitos[i] ? '✓ ' : 'Faltou: ') + t)))) : null, acoes(botao('Escolher um enunciado', '#/acervo', { cheio: true }), botao('Voltar ao progresso', '#/progresso'))) };
});
