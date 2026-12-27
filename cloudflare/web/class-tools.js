// Class access controls under the join code. Called by the teacher page of the Cloudflare build.
// Below them, who asked to join.
window.classTools = (klass, request, reopen) => {
  const root = document.getElementById('classAccess'), status = document.createElement('p');
  status.setAttribute('role', 'status');
  const box = document.createElement('div'); box.id = 'classRequests'; root.after(box);
  const run = async action => {
    status.textContent = 'Aguarde…';
    const res = await request('rpc/sprach_class_access', { method: 'POST', body: JSON.stringify({ p_class: klass.id, p_action: action }) }).catch(() => null);
    const data = res?.ok ? await res.json() : null;
    if (!data?.codigo) { status.textContent = 'Não foi possível salvar. Tente de novo.'; return; }
    Object.assign(klass, data);
    document.getElementById('codigoBox').firstChild.data = klass.codigo;
    draw({ open: 'Turma aberta para novos alunos.', close: 'Turma fechada. Ninguém novo entra, quem já está continua.', rotate: 'Código novo criado. O antigo não funciona mais.' }[action]);
  };
  const button = (text, action, question) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost'; b.textContent = text;
    b.addEventListener('click', () => { if (!question || confirm(question)) run(action); });
    return b;
  };
  const draw = message => {
    root.replaceChildren(
      klass.aberta === false ? button('Abrir para novos alunos', 'open') : button('Fechar para novos alunos', 'close'), ' ',
      button('Criar código novo', 'rotate', 'O código atual deixa de funcionar. Alunos que você removeu poderão entrar de novo se receberem o código novo. Continuar?'), status);
    status.textContent = message || (klass.aberta === false ? 'Turma fechada para novos alunos.' : '');
  };
  draw();

  const ask = (name, body) => request('rpc/' + name, { method: 'POST', body: JSON.stringify({ p_turma: klass.id, ...body }) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const make = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, className: className || '' });
  const answer = async (list, accept) => {
    for (const b of box.querySelectorAll('button')) b.disabled = true;
    let failed = 0;
    for (const p of list) if (!await ask('sprach_answer_request', { p_user: p.user_id, p_accept: accept })) failed++;
    if (failed) alert('Não foi possível responder a ' + failed + ' pedido(s). Eles continuam na lista.');
    if (accept && failed < list.length) return reopen(klass.id); // the list of students changed
    requests();
  };
  const requests = async () => {
    const list = await ask('sprach_class_requests') || [];
    if (!list.length) return box.replaceChildren();
    box.replaceChildren(make('div', 'Pedidos para entrar (' + list.length + ')', 'section-label'), ...list.map((p, i) => {
      const row = make('div', ''), who = make('div', ''), name = make('strong', p.nome || 'Sem nome');
      row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 0;border-bottom:1px solid var(--line)';
      who.style.cssText = 'flex:1 1 200px;min-width:0;overflow-wrap:anywhere';
      name.id = 'pedido' + i; who.append(name, document.createElement('br'), p.email);
      row.append(who, ...[['Aceitar', true, 'primary'], ['Recusar', false, 'ghost']].map(([text, accept, look]) => {
        const b = make('button', text, look);
        b.type = 'button'; b.setAttribute('aria-describedby', name.id); b.addEventListener('click', () => answer([p], accept));
        return b;
      }));
      return row;
    }));
    if (list.length > 1) {
      const all = make('button', 'Aceitar todos', 'ghost');
      all.type = 'button'; all.addEventListener('click', () => { if (confirm('Aceitar os ' + list.length + ' pedidos? Confira se conhece todos os nomes.')) answer(list, true); });
      box.append(all);
    }
  };
  requests();
};
