// What the system does with data, in plain words. Not yet the legal text: the page says so.
import { h } from './nucleo.js';
import { aviso } from './pecas.js';
const parte = (t, ...p) => h('section', { class: 've-pilha' }, h('h2', { class: 've-secao' }, t), p.map(x => Array.isArray(x) ? h('ul', { class: 've-pontos' }, x.map(i => h('li', null, i))) : h('p', null, x)));
export const PENDENTE = ['Texto de exemplo', 'Ambiente de testes: use só dados fictícios. O texto final depende da revisão jurídica.'];
export const QUEM = 'A escola decide para que os dados servem. O site guarda e protege, a pedido dela. Nome, endereço e contato do responsável ainda entram na revisão jurídica.';
export const ONDE = 'O banco deste ambiente fica na América do Norte.';
export const texto = () => h('div', { class: 've-texto ve-pilha' },
  PENDENTE ? aviso('atencao', ...PENDENTE) : null,
  parte('Quem cuida dos seus dados', QUEM),
  parte('O que guardamos', ['Nome, e-mail, papel e a senha em forma cifrada, nunca a senha.', 'Se a pessoa tem 18 anos ou mais. Não pedimos a data de nascimento. Para menores: quem conferiu a autorização e quando.', 'Textos, rascunhos, retornos, cartões de vocabulário e as suas escolhas.', 'Turmas, entregas e avisos.', 'A hora da última entrada, e mudanças que a escola fez na sua conta.', 'Uso da correção automática: data, tipo e quantidade, sem o texto.']),
  parte('O que não guardamos', 'As fotos da folha não são guardadas no site. Não guardamos o endereço da internet nem o aparelho da sessão. Contra abuso, fica por pouco tempo um código feito do endereço e do e-mail, com a contagem de tentativas.'),
  parte('Quem vê', ['Você vê tudo o que é seu.', 'Seu professor vê as entregas da turma dele. Não vê rascunhos nem a sua prática.', 'A administração vê nome, e-mail, papel, turmas e pedidos. Não vê textos.']),
  parte('Correção automática', 'Começa desligada, em três partes separadas: prática, fotos e tarefas da escola. Se você ligar, o texto ou a foto vai ao Workers AI, da Cloudflare, com o modelo Gemma 4. Antes, tentamos tirar e-mails, links e telefones do texto; nomes podem passar. Fotos vão inteiras. A Cloudflare declara não guardar esse conteúdo nem treinar modelos com ele. A correção automática erra, e não é nota. Nas tarefas da escola, ela é só um rascunho para o professor.'),
  parte('Empresas envolvidas', ['Cloudflare: site, banco de dados, correção automática e a conferência contra robôs na entrada.', 'Resend, quando ligado: envia os e-mails. Recebe só o endereço e o aviso, nunca seu texto.'], ONDE),
  parte('Por quanto tempo', 'Os dados da conta ficam até a exclusão. Avisos somem depois de 120 dias. A versão de um texto que você não escolheu, entre dois aparelhos, 30 dias. Convites não aceitos, 30 dias depois de vencer. Uma cópia de segurança diária fica 30 dias; se for usada, contas excluídas são apagadas de novo.'),
  parte('O que você pode fazer', 'Baixar tudo, corrigir seu nome, pedir a exclusão e desligar a correção automática, em Conta.'),
  parte('Com quem falar', 'Primeiro com a escola. O contato de privacidade do site entra na revisão jurídica.'),
  parte('Neste aparelho', 'Um cookie mantém você conectado. O navegador guarda o tema e o que você está escrevendo; ao sair da conta, os rascunhos daqui são apagados.'));
