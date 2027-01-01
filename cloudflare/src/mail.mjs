// Every e-mail of the product, for the Worker and for the Supabase dashboard (scripts/mail-templates.mjs).
// One layout, optional embedded brand image, no tracking, no pupil name or text: the mail only says that something is waiting.
import { iso } from './day.mjs';
import { LOGO_CID, LOGO_PNG } from './logo-email.mjs';

const NOBODY = 'Não foi você? Pode apagar este e-mail. Nada muda.', SCHOOL = 'Não foi você? Fale com a sua escola agora.';
// subject, text, button, more, footer
export const MAILS = {
  confirm: ['Confirme seu e-mail', 'Falta um passo para a sua conta funcionar.', 'Confirmar meu e-mail', 'O link serve uma vez e vence logo.', NOBODY],
  exists: ['Você já tem uma conta', 'Alguém tentou criar uma conta com este e-mail. Se foi você, é só entrar ou trocar a senha.', 'Entrar', '', NOBODY],
  recover: ['Escolha uma senha nova', 'Alguém pediu para trocar a senha desta conta. Se foi você, continue.', 'Escolher a senha', 'O link serve uma vez e vence logo. A senha de agora vale até você trocar.', NOBODY],
  invite: ['Sua escola convidou você', 'A escola criou um convite para este e-mail. Você escolhe a senha.', 'Aceitar o convite', 'O link vale 3 dias. Se tem menos de 18 anos, a escola precisa da autorização do responsável antes.', 'Não esperava? Fale com a escola.'],
  newEmail: ['Confirme seu e-mail novo', 'Você pediu para usar este e-mail na sua conta.', 'Confirmar o e-mail novo', 'Até confirmar, vale o e-mail antigo.', NOBODY],
  code: ['Seu código', 'Digite este código na página que está aberta.', '', 'O código vence logo. Ninguém da escola pede este código por mensagem.', SCHOOL],
  passwordChanged: ['Sua senha mudou', 'A senha da sua conta foi trocada e a conta saiu dos outros aparelhos.', '', 'Foi você? Não precisa fazer nada.', SCHOOL],
  emailChanged: ['O e-mail da sua conta mudou', 'Sua conta usa outro e-mail agora.', '', 'Foi você? Não precisa fazer nada.', SCHOOL],
  factor: ['O segundo passo da sua conta mudou', 'O aplicativo autenticador da sua conta foi ligado ou desligado.', '', 'Foi você? Não precisa fazer nada.', SCHOOL],
  feedback: ['Você tem um retorno novo', 'Seu professor ou sua professora publicou um retorno. Entre para ler.', 'Abrir', 'O texto e o retorno não vão por e-mail.', 'Aviso da sua turma.'],
  accepted: ['Você entrou na turma', 'Seu pedido foi aceito. As tarefas já aparecem para você.', 'Ver as tarefas', '', 'Aviso da sua turma.'],
  refused: ['Seu pedido não foi aceito', 'Confira o código com a escola. Você pode pedir de novo.', 'Digitar outro código', '', 'Aviso da sua turma.'],
  erasureAsked: ['Recebemos seu pedido de exclusão', 'A escola confere quem pediu e depois apaga a conta. Até lá, tudo funciona.', 'Ver a minha conta', 'Quer guardar seus textos? Baixe antes.', SCHOOL],
  erased: ['Sua conta foi excluída', 'Sua conta e seus textos foram apagados.', '', 'Fica só o registro de que o pedido foi atendido, sem o conteúdo. As cópias de segurança vencem sozinhas em 30 dias.', 'Este é o último e-mail desta conta.']
};
const P = 'margin:0 0 16px;font-size:16px;line-height:24px;color:#172420', SMALL = 'font-size:14px;line-height:20px;color:#4a4d4b';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// value is a link, or the code for `code`.
export function render(kind, value = '', name = 'Sprachio', inlineLogo = false) {
  const [subject, first, button, more, footer] = MAILS[kind], safe = esc(value);
  const middle = kind === 'code' ? `<p style="margin:0 0 16px;font-size:32px;line-height:40px;font-weight:700;letter-spacing:4px;color:#172420">${safe}</p>`
    : button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="mail-cta" bgcolor="#125A47" style="background:#125A47;border-radius:8px;mso-padding-alt:14px 22px"><a href="${safe}" style="display:inline-block;padding:14px 22px;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${button}</a></td></tr></table><p style="margin:16px 0;${SMALL}">O botão não abre? Copie o endereço:<br><span style="word-break:break-all">${safe}</span></p>` : '';
  const mark = inlineLogo ? `<img src="cid:${LOGO_CID}" alt="${esc(name)}" width="220" height="67" style="display:block;width:220px;max-width:100%;height:auto;border-radius:6px;color:#083C31;font-size:26px;font-family:Georgia,serif;font-weight:700">` : `<span style="font:700 26px/34px Georgia,serif;color:#083C31">${esc(name)}</span>`;
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>@media(prefers-color-scheme:dark){.mail-bg{background:#151817!important}.mail-card{background:#252927!important;border-color:#484f4d!important}.mail-card p,.mail-card h1,.mail-card span{color:#f6f7f7!important}.mail-cta{background:#125A47!important}.mail-cta a{color:#fff!important}}</style><title>${subject}</title></head>
<body class="mail-bg" style="margin:0;padding:0;background:#F4F6F2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mail-card" style="max-width:560px;background:#ffffff;border:1px solid #cfd2d0;border-top:4px solid #125A47;border-radius:10px"><tr><td style="padding:28px 24px">
<p style="margin:0 0 20px">${mark}</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:32px;color:#172420">${subject}</h1>
<p style="${P}">${first}</p>
${middle}${more ? `<p style="${P}">${more}</p>` : ''}<p style="margin:0;padding-top:16px;border-top:1px solid #cfd2d0;${SMALL}">${footer}</p>
</td></tr></table></td></tr></table></body></html>
`;
  return { subject, html, text: [name, subject, first, kind === 'code' ? value : button && `${button}:\n${value}`, more, footer].filter(Boolean).join('\n\n') + '\n' };
}

// Resend over HTTPS, or a send_email binding / test double named EMAIL. Neither: sign-up and reset stay closed.
export function mailer(env) {
  if (!env.MAIL_FROM) return null;
  if (env.EMAIL) return env.EMAIL;
  if (!env.RESEND_API_KEY) return null;
  return {
    async send({ id, from, to, subject, html, text }) {
      const res = await (env.RESEND_FETCH || fetch)('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': id },
        body: JSON.stringify({ from: 'Sprachio <' + from + '>', to: [to], subject, html, text, ...(html?.includes('src="cid:' + LOGO_CID + '"') ? { attachments: [{ filename: 'sprachio-logo.png', content: LOGO_PNG, content_id: LOGO_CID }] } : {}) })
      });
      if (!res.ok) throw new Error('mail ' + res.status);
    }
  };
}
// The free plan sends 100 a day. Class notices stop at 60 and sign-ups at 70, so invented addresses cannot use up
// what people with an account need: new password, invitation, warnings.
export const MAIL_DAY = 100, NOTICE_DAY = 60, SIGNUP_DAY = 70;
const LIMIT = { feedback: NOTICE_DAY, accepted: NOTICE_DAY, refused: NOTICE_DAY, confirm: SIGNUP_DAY, exists: SIGNUP_DAY };
// true only when the mail service took it.
export async function deliver(c, to, kind, value) {
  const service = mailer(c.env);
  if (!service) return false;
  try {
    const slot = await c.db.prepare('INSERT INTO mail_day(day,sent) VALUES(?1,1) ON CONFLICT(day) DO UPDATE SET sent=sent+1 WHERE sent<?2 RETURNING sent').bind(iso().slice(0, 10), LIMIT[kind] || MAIL_DAY).first();
    if (!slot) throw new Error('daily limit');
    const mail = { id: crypto.randomUUID(), from: c.env.MAIL_FROM, to, ...render(kind, value, 'Sprachio', !!c.env.RESEND_API_KEY && !c.env.EMAIL) }; // the id keeps a retry from arriving twice
    for (let left = 2; ; left--) try { await service.send(mail); return true; } catch (e) {
      if (!left || /^mail 4(?!29)/.test(e?.message)) throw e;
      await new Promise(r => setTimeout(r, (3 - left) * 700 + Math.random() * 500));
    }
  } catch (e) { console.log(JSON.stringify({ event: 'mail_failed', id: c.id, kind, reason: String(e?.message).slice(0, 60) })); return false; }
}
export const sendMail = (c, ...mail) => c.waitUntil(deliver(c, ...mail));
