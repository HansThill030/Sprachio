// node scripts/mail-templates.mjs <folder> ["Product name"]   Writes the Supabase templates, and samples of the Worker's mails, from src/mail.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { render } from '../src/mail.mjs';
const [dir, name] = process.argv.slice(2), URL_ = '{{ .ConfirmationURL }}';
const SUPABASE = { '01-confirmar-cadastro': ['confirm', URL_], '02-recuperar-senha': ['recover', URL_], '03-convite': ['invite', URL_], '04-trocar-email': ['newEmail', URL_], '05-codigo': ['code', '{{ .Token }}'], '06-senha-trocada': ['passwordChanged'], '07-email-trocado': ['emailChanged'], '08-autenticador': ['factor'] };
const WORKER = { '09-retorno-publicado': 'feedback', '10-pedido-aceito': 'accepted', '11-pedido-recusado': 'refused', '12-exclusao-pedida': 'erasureAsked', '13-conta-excluida': 'erased' };
mkdirSync(dir, { recursive: true });
for (const [file, [kind, value]] of [...Object.entries(SUPABASE), ...Object.entries(WORKER).map(([f, k]) => [f, [k, 'https://exemplo.test/']])]) {
  const m = render(kind, value, name); writeFileSync(`${dir}/${file}.html`, m.html); writeFileSync(`${dir}/${file}.txt`, m.text);
}
