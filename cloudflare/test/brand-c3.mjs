import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { render, MAILS, deliver } from '../src/mail.mjs';
import { LOGO_CID, LOGO_PNG } from '../src/logo-email.mjs';
import { buildSite } from '../build.mjs';
const fs = await buildSite(p => readFile(p));
for (const part of ['logo-claro.svg','logo-escuro.svg','favicon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png']) assert(fs.files.has('assets/'+part),part);
const manifest = JSON.parse(new TextDecoder().decode(fs.files.get('manifest.json')));
for(const icon of manifest.icons) assert(fs.files.has(icon.src.slice(1)),icon.src);
assert.notEqual(manifest.icons[1].src,manifest.icons[2].src);
const sw = new TextDecoder().decode(fs.files.get('service-worker.js'));
for(const logo of ['logo-claro.svg','logo-escuro.svg','favicon.svg']) assert(sw.includes('/assets/'+logo));
assert(!sw.includes('__VERSION__'));
const png=Buffer.from(LOGO_PNG,'base64');
assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
const value='https://example.test/convite#token=EXEMPLO&safe=1';
let tests=0;
for(const kind of Object.keys(MAILS)){
 const v=kind==='code'?'123456':value;
 const plain=render(kind,v);
 const inline=render(kind,v,'Sprachio',true);
 assert.equal(plain.subject,inline.subject);
 assert.equal(plain.text,inline.text);
 assert(plain.html.includes('Sprachio'));
 assert(!plain.html.includes('cid:'));
 assert(inline.html.includes('src="cid:'+LOGO_CID+'"'));
 assert(!/<img[^>]+src="https?:/i.test(inline.html));
 assert(inline.html.includes('#125A47'));
 // Outlook with the Word engine: colour and room of the button come from the cell, not from the link.
 if(MAILS[kind][2])assert(/<td class="mail-cta" bgcolor="#125A47" style="[^"]*mso-padding-alt:14px 22px"><a /.test(inline.html),kind);
 if(MAILS[kind][2]){assert(inline.html.includes('&amp;safe=1'));assert(inline.text.includes(value));}
 if(kind==='code')assert(inline.html.includes('123456'));
 tests++;
}
const mockDB={prepare:()=>({bind:()=>({first:async()=>({sent:1})})})};
let body, generic;
const success=await deliver({db:mockDB,env:{MAIL_FROM:'sender@example.test',RESEND_API_KEY:'fake-test-key',RESEND_FETCH:async(url,options)=>{body=JSON.parse(options.body);return {ok:true};}}},'test@example.test','invite',value);
assert(success);assert.equal(body.attachments[0].content_id,LOGO_CID);assert.equal(body.attachments[0].content,LOGO_PNG);
const other=await deliver({db:mockDB,env:{MAIL_FROM:'sender@example.test',EMAIL:{send:async(data)=>{generic=data;}}}},'test@example.test','invite',value);
assert(other);assert(!generic.html.includes('cid:'));assert(!generic.attachments);
console.log(`${tests} models, both modes; mocked Resend + generic provider; assets, manifest and SW verified; ${fs.files.size + 1} output files.`);
