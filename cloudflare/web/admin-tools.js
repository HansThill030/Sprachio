// Admin operations of the Cloudflare build. The server checks role and second factor on every call.
const call = async (name, body = {}) => {
  const res = await fetch('/api/v1/admin/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error === 'conflict' ? 'Já existe uma conta com este e-mail.' : data.error === 'invalid_field' ? 'Confira os campos.' : 'Operação não confirmada. Atualize e confira antes de repetir.');
  return data;
};
const el = (tag, props = {}, ...children) => { const x = Object.assign(document.createElement(tag), props); x.append(...children); return x; };
const root = document.getElementById('adminTools');
const button = (text, run) => { const b = el('button', { type: 'button', className: 'ghost', textContent: text }); b.addEventListener('click', run); return b; };

function panel(title, help) {
  const status = el('p');
  status.setAttribute('role', 'status');
  const body = el('div'), box = el('section', { className: 'access-panel' }, el('h2', { textContent: title }), el('p', { textContent: help }), body, status);
  root.append(box);
  let busy = false;
  const act = async run => {
    if (busy) return;
    busy = true;
    status.textContent = 'Aguarde…';
    try { status.textContent = await run() || ''; } catch (e) { status.textContent = e.message; } finally { busy = false; }
  };
  return { body, act };
}
const field = (id, label, type = 'text') => [el('label', { htmlFor: id, textContent: label }), el('input', { id, type, autocomplete: 'off' })];

function accounts() {
  const { body, act } = panel('Contas', 'Encontre uma conta por nome ou e-mail.');
  const [label, input] = field('findUser', 'Nome ou e-mail'), list = el('div');
  const search = () => act(async () => {
    const rows = await call('users', { query: input.value });
    const newLink = u => act(async () => {
      if (!confirm('Criar um link de senha para ' + u.email + '? A senha atual continua valendo até o link ser usado.')) return '';
      const r = await call('link', { id: u.id });
      if (r.state === 'unavailable') return 'Não é possível para esta conta.';
      if (r.state === 'mailed') return 'Link enviado por e-mail.';
      const p = el('p', { textContent: r.link });
      p.style.wordBreak = 'break-all';
      list.prepend(p);
      return 'Entregue este link só à pessoa. Vale 72 horas e não será mostrado de novo.';
    });
    const suspend = u => act(async () => {
      if (!u.suspended && !confirm('Suspender ' + u.name + '? A pessoa sai na hora e não entra mais. Nada é apagado.')) return '';
      await call('suspend', { id: u.id, on: !u.suspended });
      setTimeout(search);
      return 'Salvo.';
    });
    list.replaceChildren(...rows.map(u => el('p', {}, u.name + ' · ' + u.email + ' · ' + ({ student: 'aluno', teacher: 'professor', admin: 'administrador' })[u.role] + (u.suspended ? ' · suspensa ' : ' '), ...(u.role === 'admin' ? [] : [button('Mudar papel', () => {
      document.getElementById('target').value = u.id;
      document.getElementById('expected').value = u.role;
      document.getElementById('next').value = u.role === 'student' ? 'teacher' : 'student';
      document.getElementById('submitRole').focus();
    }), button('Link de senha', () => newLink(u)), button(u.suspended ? 'Reativar' : 'Suspender', () => suspend(u))]))));
    return rows.length ? rows.length + ' conta(s)' : 'Nenhuma conta encontrada.';
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  body.append(label, input, button('Buscar', search), list);
}
function invites() {
  const { body, act } = panel('Convidar', 'A pessoa recebe um link de uso único, válido por 72 horas, para criar a senha.');
  const name = field('inviteName', 'Nome'), email = field('inviteEmail', 'E-mail', 'email');
  const role = el('select', { id: 'inviteRole' }, el('option', { value: 'student', textContent: 'Aluno' }), el('option', { value: 'teacher', textContent: 'Professor' })), link = el('p');
  body.append(...name, ...email, el('label', { htmlFor: 'inviteRole', textContent: 'Papel' }), role, button('Criar convite', () => act(async () => {
    link.textContent = '';
    const r = await call('invite', { name: name[1].value, email: email[1].value, role: role.value });
    name[1].value = email[1].value = '';
    if (r.state === 'mailed') return 'Convite enviado por e-mail.';
    link.textContent = r.link;
    return 'Conta criada. Não há serviço de e-mail: entregue este link só à pessoa. Ele não será mostrado de novo.';
  })), link);
  link.style.wordBreak = 'break-all';
}
function requests() {
  const { body, act } = panel('Pedidos de exclusão e de dados', 'Excluir apaga a conta do aluno e tudo o que ele produziu, inclusive entregas. Não pode ser desfeito.');
  const list = el('div');
  const load = () => act(async () => {
    const rows = await call('requests');
    const close = (r, action) => () => {
      const erase = r.kind === 'delete' && action === 'complete';
      if (!confirm(erase ? 'Apagar definitivamente a conta de ' + r.name + ' (' + r.email + ') e todos os seus dados?' : 'Encerrar o pedido de ' + r.name + '?')) return;
      act(async () => {
        const { state } = await call('close-request', { id: r.request_id, action });
        if (state === 'erased' || state === 'closed') { row.get(r.request_id).remove(); return state === 'erased' ? 'Conta apagada.' : 'Pedido encerrado.'; }
        return state === 'blocked' ? 'Conta de professor ou administrador: encerre as turmas e mude o papel antes.' : 'Pedido já encerrado. Atualize a lista.';
      });
    };
    const row = new Map(rows.map(r => [r.request_id, el('p', {}, (r.kind === 'delete' ? 'Exclusão' : 'Cópia dos dados') + ' · ' + r.name + ' · ' + r.email + ' · ' + new Date(r.created_at).toLocaleDateString('pt-BR') + ' ', button(r.kind === 'delete' ? 'Apagar conta' : 'Marcar como atendido', close(r, 'complete')), button('Recusar', close(r, 'deny')))]));
    list.replaceChildren(...row.values());
    return rows.length ? '' : 'Nenhum pedido pendente.';
  });
  body.append(button('Atualizar lista', load), list);
}
function classes() {
  const { body, act } = panel('Turmas', 'Libere a correção por IA por 180 dias (aluno e professor também precisam permitir) ou passe a turma para outro professor.');
  const list = el('div');
  const load = () => act(async () => {
    const rows = await call('classes');
    list.replaceChildren(...rows.map(t => el('p', {}, t.nome + ' · ' + t.professor + ' · ' + (t.active ? 'liberada ' : 'bloqueada '), button(t.active ? 'Bloquear' : 'Liberar', () => act(async () => { await call('class-ai', { id: t.id, enabled: !t.active }); setTimeout(load); return 'Salvo.'; })), button('Transferir', () => act(async () => {
      const email = prompt('E-mail do professor que vai receber "' + t.nome + '". Ele verá todas as entregas da turma:');
      if (!email) return '';
      if ((await call('class-transfer', { id: t.id, email })).state !== 'saved') return 'Não há professor com este e-mail, ou a turma já é dele.';
      setTimeout(load);
      return 'Turma transferida.';
    })))));
    return rows.length ? '' : 'Nenhuma turma.';
  });
  body.append(button('Atualizar lista', load), list);
}
function report() {
  const { body, act } = panel('Uso de IA e dados antigos', 'Últimos 30 dias. Só contagens, sem textos nem nomes. Nada é apagado aqui.');
  const list = el('div'), names = { practice: 'prática', assignment_generation: 'criação de atividade', school_correction: 'correção escolar' };
  body.append(button('Ver relatório', () => act(async () => {
    const { usage, retention: r } = await call('report');
    list.replaceChildren(...usage.map(u => el('p', {}, u.day.split('-').reverse().join('/') + ' · ' + names[u.operation] + ' · ' + u.calls + ' pedido(s), ' + u.ok + ' com resposta, ' + (u.failed + u.unknown) + ' sem resposta · ' + (u.neurons || 0) + ' neurônios')),
      el('p', {}, 'Dados antigos: ' + r.usage_90_days + ' registros de uso e ' + r.attempts_90_days + ' tentativas com mais de 90 dias; ' + r.reviews_365_days + ' revisões com mais de 1 ano. Pedidos pendentes: ' + r.pending_requests + '.'));
    return usage.length ? '' : 'Nenhum uso de IA no período.';
  })), list);
}
// The role form appears only after the page has confirmed an admin session with a second factor.
const form = document.getElementById('roleForm');
new MutationObserver(() => {
  if (form.hidden) root.replaceChildren();
  else if (!root.childElementCount) { accounts(); invites(); requests(); classes(); report(); }
}).observe(form, { attributes: true, attributeFilter: ['hidden'] });
