// Class access controls under the join code. Called by the teacher page of the Cloudflare build.
window.classTools = (klass, request) => {
  const root = document.getElementById('classAccess'), status = document.createElement('p');
  status.setAttribute('role', 'status');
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
};
