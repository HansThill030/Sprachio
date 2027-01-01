// What the screens ask for: POST /api/v1/app/<name>. Every query names the person or the owner of the class.
import { fail, iso } from './auth.mjs';
import { UUID, spend } from './data.mjs';
import * as school from './school.mjs';
import { deliver, mailer, sendMail } from './mail.mjs';
import { putToken } from './auth.mjs';

const bad = () => fail(400, 'invalid_field');
const uuid = v => typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : bad();
const text = (v, max, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max ? v : bad();
const level = v => ['A2', 'B1', 'C1'].includes(v) ? v : bad();
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : bad();
const bool = v => typeof v === 'boolean' ? v : bad();
const when = v => v === null || v === undefined || v === '' ? null : typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? iso(Date.parse(v)) : bad();
const json = (v, max) => { const s = v && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : bad(); return s.length <= max ? s : bad(); };
const words = t => (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
const today = () => iso().slice(0, 10);

const q = (c, sql, ...args) => c.db.prepare(sql).bind(...args);
const rows = async (c, sql, ...args) => (await q(c, sql, ...args).all()).results;
const TITLE = "coalesce(k.titulo,CASE WHEN k.prova_min IS NULL THEN 'Tarefa' ELSE 'Simulado' END)";
const audit = (c, actor, action, target, metadata) => q(c, 'INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1', crypto.randomUUID(), actor, action, target, JSON.stringify(metadata), iso());
// Only when the statement before it wrote something.
const tell = (c, user, tipo, titulo, texto, rota) => q(c, 'INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE changes()=1', crypto.randomUUID(), user, tipo, titulo, texto, rota, iso());
const RANDOM_ID = "lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))";
const tellClass = (c, turma, tipo, titulo, texto, rota) => q(c, `INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) SELECT ${RANDOM_ID},user_id,?2,?3,?4,?5,?6 FROM turma_membros WHERE turma_id=?1 AND changes()=1`, turma, tipo, titulo, texto, rota, iso());

/* ---------- Texts that were not chosen ---------- */
const VERSION_DAYS = 30, VERSION_KEEP = 20, VERSION_ALL = 200; // for one text; for one person
const versionKey = v => typeof v === 'string' && /^(tarefa|pratica|prova|livre|correcao)(:[\w-]{1,60})?$/.test(v) ? v : bad();
const device = v => v === undefined ? null : typeof v === 'string' && /^[\w-]{8,64}$/.test(v) ? v : bad();
const since = v => v == null ? null : text(v, 40);
const hasRevision = v => v !== undefined && !!uuid(v);
// What a device that has seen it writes over, unless the new text only goes on from it. Runs in the same batch, before the write.
const keepOther = (c, a, chave, table, now, mim, base, where, novo) => q(c, `INSERT INTO versoes(user_id,id,chave,texto,em) SELECT ?1,?2,?3,x.${table.texto},?4 FROM ${table.nome} x WHERE ${where} AND trim(x.${table.texto})<>'' AND substr(?6,1,length(x.${table.texto}))<>x.${table.texto} AND (?7 IS NULL OR x.atualizado_em IS ?8 AND coalesce(${table.de},?7)<>?7) AND NOT EXISTS(SELECT 1 FROM versoes v WHERE v.user_id=?1 AND v.chave=?3 AND v.texto=x.${table.texto})`, a.id, crypto.randomUUID(), chave, now, chave.replace('correcao:', ''), novo, mim, base);
// Only after a version was added: the oldest ones give way.
const trimVersions = (c, a, chave) => q(c, 'DELETE FROM versoes WHERE changes()>0 AND user_id=?1 AND (chave=?2 AND id NOT IN(SELECT id FROM versoes WHERE user_id=?1 AND chave=?2 ORDER BY em DESC LIMIT ?3) OR id NOT IN(SELECT id FROM versoes WHERE user_id=?1 ORDER BY em DESC LIMIT ?4))', a.id, chave, VERSION_KEEP, VERSION_ALL);
const keepVersion = (c, a, id, chave, texto) => c.db.batch([
  q(c, 'INSERT INTO versoes(user_id,id,chave,texto,em) SELECT ?1,?2,?3,?4,?5 WHERE NOT EXISTS(SELECT 1 FROM versoes WHERE user_id=?1 AND chave=?3 AND texto=?4) ON CONFLICT DO NOTHING', a.id, id, chave, texto, iso()),
  trimVersions(c, a, chave)
]);
const DRAFT = { nome: 'escritos', texto: 'texto', de: "json_extract(x.dados,'$.de')" }, REMARKS = { nome: 'correcoes', texto: 'rascunho', de: 'x.aparelho' };

// Remarks quote the pupil: who no longer teaches the class no longer reads the versions either.
export const READABLE = "(chave NOT LIKE 'correcao%' OR EXISTS(SELECT 1 FROM entregas_turma e JOIN turmas t ON t.id=e.turma_id WHERE e.id=substr(versoes.chave,10) AND t.professor_id=?1))";

/* ---------- Everybody ---------- */
const all = {
  async versoes(c, a, b) {
    return rows(c, 'SELECT id,texto,em FROM versoes WHERE user_id=?1 AND chave=?2 AND em>?3 AND ' + READABLE + ' ORDER BY em DESC LIMIT ?4', a.id, versionKey(b.chave), iso(Date.now() - VERSION_DAYS * 864e5), VERSION_KEEP);
  },
  async 'versao-guardar'(c, a, b) {
    const chave = versionKey(b.chave);
    if (chave.startsWith('correcao') && !(a.staff && await work(c, a, chave.slice(9)))) fail(404, 'not_found'); // remarks: only the teacher of that class
    await keepVersion(c, a, uuid(b.id), chave, text(b.texto, 100000));
    return { ok: true };
  },
  async avisos(c, a) {
    return rows(c, 'SELECT id,tipo,titulo,texto,rota,criado_em,visto_em FROM avisos WHERE user_id=?1 ORDER BY criado_em DESC LIMIT 60', a.id);
  },
  // `ate`: the newest one on the page. What came in since then was not seen.
  async 'avisos-vistos'(c, a, b) {
    const [, left] = await c.db.batch([
      q(c, 'UPDATE avisos SET visto_em=?2 WHERE user_id=?1 AND visto_em IS NULL AND (?3 IS NULL OR criado_em<=?3)', a.id, iso(), since(b.ate)),
      q(c, 'SELECT count(*) n FROM avisos WHERE user_id=?1 AND visto_em IS NULL', a.id)
    ]);
    return { ok: true, novos: left.results[0].n };
  },
  async conta(c, a) {
    const [me, prefs, asked, sessions, factor, classes, waiting] = (await c.db.batch([
      q(c, 'SELECT u.name nome,u.email,p.role papel,p.nivel,(SELECT 1 FROM account WHERE userId=u.id AND providerId=\'credential\' AND password IS NOT NULL) senha FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1', a.id),
      q(c, 'SELECT practice_enabled pratica,photos_enabled fotos,school_enabled escola FROM privacy_preferences WHERE user_id=?1 AND policy_version=?2', a.id, school.POLICY),
      q(c, "SELECT created_at FROM privacy_requests WHERE user_id=?1 AND kind='delete' AND state='pending'", a.id),
      q(c, 'SELECT id,updatedAt FROM session WHERE userId=?1 AND expiresAt>?2 ORDER BY updatedAt DESC', a.id, iso()),
      q(c, 'SELECT confirmado_em FROM auth_totp WHERE userId=?1 AND confirmed=1', a.id),
      q(c, 'SELECT t.id,t.nome,t.nivel,u.name professor FROM turma_membros m JOIN turmas t ON t.id=m.turma_id JOIN "user" u ON u.id=t.professor_id WHERE m.user_id=?1 AND t.arquivada_em IS NULL ORDER BY t.nome', a.id),
      q(c, 'SELECT t.id,t.nome,r.created_at FROM turma_pedidos r JOIN turmas t ON t.id=r.turma_id WHERE r.user_id=?1', a.id)
    ])).map(r => r.results);
    const p = prefs[0] || {};
    return { ...me[0], senha: !!me[0].senha, ia: { pratica: !!p.pratica, fotos: !!p.fotos, escola: !!p.escola }, exclusao: asked[0]?.created_at || null,
      aberta: sessions.map(s => ({ aqui: s.id === a.sessionId, em: s.updatedAt })), autenticador: factor.length ? { desde: factor[0].confirmado_em } : null, turmas: classes, pedidos: waiting, email_ligado: !!mailer(c.env) };
  },
  async 'perfil-guardar'(c, a, b) {
    const nome = text(b.nome, 80).trim(), nivel = b.nivel ? level(b.nivel) : null;
    await c.db.batch([
      q(c, 'UPDATE "user" SET name=?2,updatedAt=?3 WHERE id=?1', a.id, nome, iso()),
      q(c, 'UPDATE perfis SET nome=?2,nivel=coalesce(?3,nivel),updated_at=?4 WHERE user_id=?1', a.id, nome, nivel, iso())
    ]);
    return { ok: true };
  },
  async 'ia-guardar'(c, a, b) {
    const out = await school.privacyPreferences(c.db, a.id, crypto.randomUUID(), 'set', school.POLICY, bool(b.pratica), bool(b.escola), bool(b.fotos));
    return out.state === 'ready' ? { pratica: out.practice_enabled, fotos: out.photos_enabled, escola: out.school_enabled } : fail(503, 'service_unavailable');
  },
  async 'exclusao-pedir'(c, a, b) {
    if (b.confirmar !== 'EXCLUIR') bad();
    if (a.staff) fail(403, 'denied'); // staff accounts carry classes; an administrator closes them
    const before = await q(c, "SELECT 1 x FROM privacy_requests WHERE user_id=?1 AND kind='delete' AND state='pending'", a.id).first();
    const out = await school.privacyPreferences(c.db, a.id, crypto.randomUUID(), 'delete');
    if (!before && out.state === 'requested') sendMail(c, a.email, 'erasureAsked', c.url.origin + '/');
    return { estado: out.state };
  },
  async 'exclusao-cancelar'(c, a) {
    const r = await q(c, "DELETE FROM privacy_requests WHERE user_id=?1 AND kind='delete' AND state='pending'", a.id).run();
    return { estado: r.meta.changes ? 'cancelado' : 'nada' };
  }
};

/* ---------- Pupils ---------- */
const SEES = 'EXISTS(SELECT 1 FROM turma_membros m WHERE m.turma_id=k.turma_id AND m.user_id=?1) AND (k.so_para IS NULL OR k.so_para=?1)';
const TASK = `k.id,k.turma_id,${TITLE} titulo,k.niveau nivel,k.aufgabenstellung enunciado,k.prazo,k.min_palavras,k.aceita_atraso,k.encerrada_em,k.prova_min,k.tempo_extra,k.so_para IS NOT NULL proprio,k.created_at,t.nome turma,t.arquivada_em,u.name professor`;
const DONE = "e.id entrega,e.status,e.enviado_em,e.corrigido_em,e.recado,e.devolvida_em,e.atrasada,e.lido_em,(SELECT count(*) FROM ai_school_review_versions v WHERE v.delivery_id=e.id AND v.state='published') versoes";
const task = (c, a, id, more = '') => q(c, `SELECT ${TASK},${DONE}${more} FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id JOIN "user" u ON u.id=t.professor_id LEFT JOIN entregas_turma e ON e.tarefa_id=k.id AND e.aluno_id=?1 WHERE k.id=?2 AND (e.id IS NOT NULL OR ${SEES})`, a.id, uuid(id)).first();
const parse = r => r && typeof r.feedback === 'string' ? { ...r, feedback: JSON.parse(r.feedback) } : r;
// Removes a draft, unless another device has written a version this page has not seen.
const key = v => typeof v === 'string' && /^(tarefa|pratica|prova|livre)(:[\w-]{1,60})?$/.test(v) ? v : bad();

// Already handed in. If it was another text, from another device, this one is kept and the page says so.
async function handed(c, a, t, texto) {
  const outra = t.texto !== texto;
  if (outra) await keepVersion(c, a, crypto.randomUUID(), 'tarefa:' + t.id, texto);
  return { estado: 'entregue', id: t.entrega, em: t.enviado_em, repetida: true, mesmo_texto: !outra, ...(outra ? { outra } : {}) };
}
const pupil = {
  async painel(c, a) {
    const [tarefas, turmas, pedidos, escritos, cards, avisos, recusas] = (await c.db.batch([
      q(c, `SELECT ${TASK},${DONE} FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id JOIN "user" u ON u.id=t.professor_id LEFT JOIN entregas_turma e ON e.tarefa_id=k.id AND e.aluno_id=?1 WHERE k.turma_id IN(SELECT turma_id FROM turma_membros WHERE user_id=?1) AND (k.so_para IS NULL OR k.so_para=?1) AND t.arquivada_em IS NULL ORDER BY k.created_at DESC LIMIT 200`, a.id),
      q(c, 'SELECT t.id,t.nome,t.nivel,u.name professor FROM turma_membros m JOIN turmas t ON t.id=m.turma_id JOIN "user" u ON u.id=t.professor_id WHERE m.user_id=?1 AND t.arquivada_em IS NULL', a.id),
      q(c, 'SELECT t.id,t.nome,u.name professor,r.created_at FROM turma_pedidos r JOIN turmas t ON t.id=r.turma_id JOIN "user" u ON u.id=t.professor_id WHERE r.user_id=?1', a.id),
      q(c, 'SELECT chave,titulo,dados,texto,atualizado_em FROM escritos WHERE user_id=?1 ORDER BY atualizado_em DESC LIMIT 30', a.id),
      q(c, 'SELECT count(*) total,coalesce(sum(proxima_revisao<=?2),0) hoje FROM vocabulario WHERE user_id=?1', a.id, today()),
      q(c, 'SELECT count(*) n FROM avisos WHERE user_id=?1 AND visto_em IS NULL', a.id),
      q(c, "SELECT id,titulo,texto FROM avisos WHERE user_id=?1 AND tipo='recusa' AND visto_em IS NULL", a.id)
    ])).map(r => r.results);
    return { tarefas, turmas, pedidos, escritos: escritos.map(({ texto, dados, ...e }) => ({ ...e, dados: JSON.parse(dados), palavras: words(texto) })), cartoes: cards[0], avisos: avisos[0].n, recusas };
  },
  async tarefa(c, a, b) {
    const t = parse(await task(c, a, b.id, ',e.texto,e.feedback'));
    if (!t) fail(404, 'not_found');
    if (t.corrigido_em && t.status === 'corrigida_professora' && b.lido) await q(c, 'UPDATE entregas_turma SET lido_em=?3 WHERE id=?1 AND aluno_id=?2', t.entrega, a.id, iso()).run();
    return t;
  },
  // Safe to send twice: the second one finds the first and says so.
  async entregar(c, a, b) {
    const texto = text(b.texto, 20000), t = await task(c, a, b.tarefa, ',e.texto'), now = iso();
    if (!t) fail(404, 'not_found');
    const again = t.status === 'recusada';
    if (t.entrega && !again) return handed(c, a, t, texto);
    if (t.encerrada_em || t.arquivada_em) fail(409, 'task_closed'); // the deadline is asked where the text is written
    const draftKey = (t.prova_min ? 'prova:' : 'tarefa:') + t.id, mim = device(b.aparelho), base = since(b.base), strict = hasRevision(b.revisao);
    const readDraft = () => q(c, "SELECT texto,atualizado_em,json_extract(dados,'$.de') de FROM escritos WHERE user_id=?1 AND chave=?2", a.id, draftKey).first();
    const draft = await readDraft(), seen = draft?.atualizado_em ?? null;
    if (mim && draft && draft.atualizado_em !== base && draft.texto !== texto && (strict || draft.de && draft.de !== mim)) fail(409, 'draft_conflict');
    const rota = '#/tarefa/' + t.id;
    const open = (at, k, v, txt) => `EXISTS(SELECT 1 FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id
      WHERE k.id=?1 AND k.encerrada_em IS NULL AND t.arquivada_em IS NULL AND ${SEES.replaceAll('?1', '?2')}
      ${at ? `AND (k.prazo IS NULL OR k.prazo>=${at} OR k.aceita_atraso=1)` : ''})
      AND NOT EXISTS(SELECT 1 FROM escritos WHERE user_id=?2 AND chave=${k} AND atualizado_em IS NOT ${v} AND texto<>${txt})`;
    const id = t.entrega || crypto.randomUUID(), owner = await q(c, 'SELECT professor_id FROM turmas WHERE id=?1', t.turma_id).first();
    const [done] = await c.db.batch([
      again ? q(c, "UPDATE entregas_turma SET texto=?3,status='enviada',enviado_em=?4,recado=NULL,devolvida_em=NULL WHERE tarefa_id=?1 AND aluno_id=?2 AND status='recusada' AND " + open(null, '?5', '?6', '?3'), t.id, a.id, texto, now, draftKey, seen)
        : q(c, `INSERT INTO entregas_turma(id,tarefa_id,turma_id,aluno_id,aluno_email,texto,status,enviado_em,atrasada)
          SELECT ?3,k.id,k.turma_id,?2,?4,?5,'enviada',?6,CASE WHEN k.prazo<?6 THEN 1 ELSE 0 END FROM aufgabas_turma k
          WHERE k.id=?1 AND ${open('?6', '?7', '?8', '?5')} ON CONFLICT DO NOTHING`, t.id, a.id, id, a.email, texto, now, draftKey, seen),
      tell(c, a.id, 'entregue', 'Seu texto chegou', t.titulo, rota),
      tell(c, owner.professor_id, 'entrega', a.name + (t.prova_min ? ' entregou um simulado' : ' entregou um texto'), t.titulo + ' · ' + t.turma, '#/correcao/' + id),
      q(c, 'DELETE FROM escritos WHERE changes()=1 AND user_id=?1 AND chave=?2 AND (atualizado_em IS ?3 OR texto=?4)', a.id, draftKey, seen, texto)
    ]);
    if (done.meta.changes !== 1) {
      const current = await task(c, a, t.id, ',e.texto');
      if (current?.entrega && current.status !== 'recusada') return handed(c, a, current, texto);
      const newer = await readDraft();
      if (newer && newer.atualizado_em !== seen && newer.texto !== texto) fail(409, 'draft_conflict');
      fail(409, 'task_closed');
    }
    return { estado: 'entregue', id, em: now, mesmo_texto: true };
  },
  // A mock exam done alone, sent to one's own teacher.
  async 'pedir-retorno'(c, a, b) {
    const h = await q(c, 'SELECT id,niveau,thema,texto_aluno,prova_min,min_palavras,textsorte FROM historico WHERE id=?1 AND user_id=?2', uuid(b.texto), a.id).first();
    const t = await q(c, 'SELECT t.id,t.nome,t.professor_id FROM turmas t JOIN turma_membros m ON m.turma_id=t.id AND m.user_id=?1 WHERE t.id=?2 AND t.arquivada_em IS NULL', a.id, uuid(b.turma)).first();
    if (!h?.texto_aluno?.trim() || !t) fail(404, 'not_found');
    const titulo = h.thema || h.textsorte, now = iso(), id = crypto.randomUUID(); // the task keeps the id of the text, so asking twice makes one
    const [made] = await c.db.batch([
      q(c, 'INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,created_at,titulo,min_palavras,prova_min,so_para) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9 ON CONFLICT DO NOTHING', h.id, t.id, h.niveau, h.textsorte, now, titulo.slice(0, 120), h.min_palavras, h.prova_min, a.id),
      q(c, "INSERT INTO entregas_turma(id,tarefa_id,turma_id,aluno_id,aluno_email,texto,status,enviado_em) SELECT ?1,?2,?3,?4,?5,?6,'enviada',?7 WHERE changes()=1", id, h.id, t.id, a.id, a.email, h.texto_aluno, now),
      tell(c, t.professor_id, 'entrega', a.name + ' pediu um retorno', titulo + ' · ' + t.nome, '#/correcao/' + id)
    ]);
    return { estado: made.meta.changes ? 'pedido' : 'ja_pedido' };
  },
  async escrito(c, a, b) {
    const r = await q(c, 'SELECT chave,titulo,dados,texto,atualizado_em FROM escritos WHERE user_id=?1 AND chave=?2', a.id, key(b.chave)).first();
    return r ? { ...r, dados: JSON.parse(r.dados) } : null;
  },
  // `base` is the version the page started from. A newer one from another device is not written over: the page asks the person.
  async 'escrito-guardar'(c, a, b) {
    const chave = key(b.chave), mim = device(b.aparelho), base = since(b.base), texto = text(b.texto, 20000, 0), em = iso();
    const revisao = b.revisao === undefined ? undefined : uuid(b.revisao), anterior = b.anterior === undefined ? null : uuid(b.anterior);
    const dados = JSON.stringify({ ...JSON.parse(json(b.dados || {}, 8000)), de: mim ?? undefined, revisao });
    const [, , r] = await c.db.batch([keepOther(c, a, chave, DRAFT, em, mim, base, 'x.user_id=?1 AND x.chave=?3', texto), trimVersions(c, a, chave), q(c, `INSERT INTO escritos(user_id,chave,titulo,dados,texto,atualizado_em)
      SELECT ?1,?2,?3,?4,?5,?6 WHERE (SELECT count(*) FROM escritos WHERE user_id=?1 AND chave<>?2)<100
      ON CONFLICT(user_id,chave) DO UPDATE SET titulo=excluded.titulo,dados=excluded.dados,texto=excluded.texto,
        atualizado_em=CASE WHEN excluded.atualizado_em>escritos.atualizado_em THEN excluded.atualizado_em
          ELSE strftime('%Y-%m-%dT%H:%M:%fZ',escritos.atualizado_em,'+0.001 seconds') END
      WHERE escritos.atualizado_em IS ?8 OR (escritos.texto=excluded.texto AND json_remove(escritos.dados,'$.revisao')=json_remove(excluded.dados,'$.revisao') AND escritos.titulo=excluded.titulo)
        OR (?10 IS NOT NULL AND json_extract(escritos.dados,'$.revisao')=?10 AND json_extract(escritos.dados,'$.de')=?7)
        OR (?9=0 AND (?7 IS NULL OR coalesce(json_extract(escritos.dados,'$.de'),?7)=?7 OR escritos.texto=excluded.texto))
      RETURNING atualizado_em em`, a.id, chave, text(b.titulo, 200), dados, texto, em, mim, base, Number(!!revisao), anterior)]);
    if (r.results[0]) return r.results[0];
    return fail(409, await q(c, 'SELECT 1 x FROM escritos WHERE user_id=?1 AND chave=?2', a.id, b.chave).first() ? 'conflict' : 'too_many_drafts');
  },
  async 'escrito-apagar'(c, a, b) {
    const chave = key(b.chave), mim = device(b.aparelho);
    const out = await q(c, "DELETE FROM escritos WHERE user_id=?1 AND chave=?2 AND (atualizado_em IS ?4 OR (?5=0 AND (?3 IS NULL OR coalesce(json_extract(dados,'$.de'),?3)=?3)))", a.id, chave, mim, since(b.base), Number(hasRevision(b.revisao))).run();
    if (!out.meta.changes && await q(c, 'SELECT 1 x FROM escritos WHERE user_id=?1 AND chave=?2', a.id, chave).first()) fail(409, 'conflict');
    return { ok: true };
  },
  async 'pratica-guardar'(c, a, b) {
    const id = uuid(b.id), texto = text(b.texto, 20000), n = (v, hi) => v == null ? null : int(v, 0, hi);
    const [saved] = await c.db.batch([
      q(c, "INSERT INTO historico(id,created_at,user_id,niveau,textsorte,schwierigkeit,thema,texto_aluno,status,autoavaliacao,min_palavras,prova_min) VALUES(?1,?2,?3,?4,?5,0,?6,?7,?8,?9,?10,?11) ON CONFLICT DO NOTHING",
        id, iso(), a.id, level(b.nivel), text(b.tipo, 2000), text(b.titulo, 200), texto, b.prova_min ? 'simulado' : 'pratica', b.autoavaliacao ? json(b.autoavaliacao, 4000) : null, n(b.min_palavras, 2000), n(b.prova_min, 600)),
      ...(b.chave ? [q(c, 'DELETE FROM escritos WHERE changes()=1 AND user_id=?1 AND chave=?2 AND texto=?3', a.id, key(b.chave), texto)] : [])
    ]);
    if (!saved.meta.changes && !await q(c, "SELECT 1 ok FROM historico WHERE id=?1 AND user_id=?2 AND texto_aluno=?3 AND status IN ('pratica','simulado')", id, a.id, texto).first()) fail(409, 'conflict');
    return { id };
  },
  async 'pratica-avaliar'(c, a, b) {
    await q(c, 'UPDATE historico SET autoavaliacao=?3 WHERE id=?1 AND user_id=?2', uuid(b.id), a.id, json(b.autoavaliacao, 4000)).run();
    return { ok: true };
  },
  async progresso(c, a) {
    const [own, given, cards] = (await c.db.batch([
      q(c, 'SELECT id,created_at em,niveau nivel,thema titulo,textsorte tipo,status,texto_aluno texto,autoavaliacao,korrekturen,prova_min FROM historico WHERE user_id=?1 ORDER BY created_at DESC LIMIT 300', a.id),
      q(c, `SELECT k.id,e.enviado_em em,k.niveau nivel,${TITLE} titulo,e.status,e.texto,e.feedback,k.prova_min FROM entregas_turma e JOIN aufgabas_turma k ON k.id=e.tarefa_id WHERE e.aluno_id=?1 AND k.so_para IS NULL ORDER BY e.enviado_em DESC LIMIT 300`, a.id),
      q(c, 'SELECT count(*) total,coalesce(sum(proxima_revisao<=?2),0) hoje,coalesce(sum(intervalo_dias>=7),0) firmes FROM vocabulario WHERE user_id=?1', a.id, today())
    ])).map(r => r.results);
    const read = s => { try { return JSON.parse(s); } catch { return null; } };
    const list = [
      ...own.map(({ texto, autoavaliacao, korrekturen, ...h }) => ({ ...h, onde: 'pratica', palavras: words(texto || ''), autoavaliacao: read(autoavaliacao), erros: (read(korrekturen) || []).map?.(k => k?.erklaerung).filter(Boolean) || [] })),
      ...given.map(({ texto, feedback, status, ...e }) => ({ ...e, onde: 'turma', palavras: words(texto), retorno: status === 'corrigida_professora', erros: status === 'corrigida_professora' ? errors(read(feedback)) : [] }))
    ].sort((x, y) => x.em < y.em ? 1 : -1);
    return { textos: list, cartoes: cards[0] };
  },
  async texto(c, a, b) {
    const h = await q(c, 'SELECT id,created_at em,niveau nivel,thema titulo,textsorte tipo,texto_aluno texto,autoavaliacao,min_palavras,prova_min,status,erfuellung,aufbau,sprache,tipp,korrekturen,nivel_atingido FROM historico WHERE id=?1 AND user_id=?2', uuid(b.id), a.id).first();
    if (!h) fail(404, 'not_found');
    return { ...h, autoavaliacao: h.autoavaliacao ? JSON.parse(h.autoavaliacao) : null, pedido: !!await q(c, 'SELECT 1 x FROM aufgabas_turma WHERE id=?1 AND so_para=?2', h.id, a.id).first() };
  },
  /* cards */
  cartoes: (c, a) => rows(c, 'SELECT id,wort,bedeutung,beispiel,intervalo_dias,proxima_revisao,criado_em FROM vocabulario WHERE user_id=?1 ORDER BY criado_em DESC,rowid DESC LIMIT 1000', a.id),
  async 'cartao-guardar'(c, a, b) {
    const id = uuid(b.id), f = [text(b.wort, 200).trim(), text(b.bedeutung, 1000).trim(), b.beispiel ? text(b.beispiel, 1000).trim() : null], first = iso(Date.now() + 86400000).slice(0, 10);
    const r = await q(c, 'INSERT INTO vocabulario(id,user_id,wort,bedeutung,beispiel,proxima_revisao,criado_em) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE (SELECT count(*) FROM vocabulario WHERE user_id=?2)<1000 OR EXISTS(SELECT 1 FROM vocabulario WHERE id=?1 AND user_id=?2) ON CONFLICT(id) DO UPDATE SET wort=excluded.wort,bedeutung=excluded.bedeutung,beispiel=excluded.beispiel WHERE user_id=excluded.user_id', id, a.id, ...f, first, iso()).run();
    return r.meta.changes ? { id } : fail(409, 'not_saved');
  },
  async 'cartao-excluir'(c, a, b) {
    const r = await q(c, 'DELETE FROM vocabulario WHERE id=?1 AND user_id=?2', uuid(b.id), a.id).run();
    return { estado: r.meta.changes ? 'excluido' : 'nada' };
  },
  // Remembered: the pause grows. Hard: it stays about the same. Forgotten: tomorrow again.
  async 'cartao-rever'(c, a, b) {
    if (!['lembrei', 'dificil', 'esqueci'].includes(b.como)) bad();
    const card = await q(c, 'SELECT intervalo_dias d,fator_facilidade f,proxima_revisao p FROM vocabulario WHERE id=?1 AND user_id=?2', uuid(b.id), a.id).first();
    if (!card) fail(404, 'not_found');
    if (card.p > today()) return { dias: card.d }; // already done today; a retry changes nothing
    const factor = Math.min(3, Math.max(1.3, card.f + { lembrei: 0.1, dificil: -0.15, esqueci: -0.3 }[b.como]));
    const days = b.como === 'esqueci' ? 1 : b.como === 'dificil' ? Math.max(1, Math.round(card.d * 1.2)) : Math.min(365, Math.max(card.d + 1, Math.round(card.d * factor)));
    await q(c, 'UPDATE vocabulario SET intervalo_dias=?3,fator_facilidade=?4,proxima_revisao=?5 WHERE id=?1 AND user_id=?2 AND proxima_revisao<=?6', b.id, a.id, days, factor, iso(Date.now() + days * 86400000).slice(0, 10), today()).run();
    return { dias: days };
  },
  /* classes */
  async 'turma-pedir'(c, a, b) {
    const estado = await school.joinClass(c.db, a, typeof b.codigo === 'string' ? b.codigo.trim().toUpperCase() : '');
    const used = await q(c, 'SELECT attempts FROM access_join_attempts WHERE user_id=?1 AND day=?2', a.id, today()).first();
    if (estado === 'requested') {
      await q(c, "UPDATE avisos SET visto_em=?2 WHERE user_id=?1 AND tipo='recusa' AND visto_em IS NULL", a.id, iso()).run();
      const t = await q(c, 'SELECT id,professor_id,nome FROM turmas WHERE codigo=?1', b.codigo.trim().toUpperCase()).first();
      // one notice per class while the teacher has not looked
      if (t) await q(c, "INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) SELECT ?1,?2,'pedido','Pedido para entrar',?3,?4,?5 WHERE NOT EXISTS(SELECT 1 FROM avisos WHERE user_id=?2 AND rota=?4 AND visto_em IS NULL)", crypto.randomUUID(), t.professor_id, t.nome, '#/turma/' + t.id + '/pedidos', iso()).run();
    }
    return { estado, restam: Math.max(0, 20 - (used?.attempts || 0)) };
  },
  async 'turma-cancelar'(c, a, b) {
    const r = await q(c, 'DELETE FROM turma_pedidos WHERE turma_id=?1 AND user_id=?2', uuid(b.turma), a.id).run();
    return { estado: r.meta.changes ? 'cancelado' : 'nada' };
  },
  async 'turma-sair'(c, a, b) { return { estado: await school.removeMember(c.db, a, uuid(b.turma), a.id) }; }
};

/* ---------- Feedback ---------- */
export const CRITERIA = ['conteudo', 'estrutura', 'vocabulario', 'gramatica'];
const errors = f => !f ? [] : f.v === 2 ? f.frases.map(x => x.tipo || { conteudo: 'Conteúdo', estrutura: 'Estrutura', vocabulario: 'Vocabulário', gramatica: 'Gramática' }[x.categoria]) : (f.korrekturen || []).map(k => k?.erklaerung).filter(Boolean);
// Rebuilds the object field by field, so nothing unexpected is stored. `ready` also asks for the four points.
function feedback(f, original, ready) {
  if (!f || typeof f !== 'object') bad();
  const pontos = {}, notas = {};
  for (const k of CRITERIA) {
    const p = f.pontos?.[k];
    pontos[k] = p === null || p === undefined ? ready ? fail(400, 'points_missing') : null : int(p, 0, 4);
    notas[k] = text(f.notas?.[k] ?? '', 1000, 0).trim();
  }
  if (!Array.isArray(f.frases) || f.frases.length > 40) bad();
  const frases = f.frases.map(x => {
    const trecho = text(x?.trecho, 1000), inicio = int(x.inicio, 0, 20000);
    if (original.slice(inicio, inicio + trecho.length) !== trecho || !CRITERIA.includes(x.categoria)) bad();
    return { inicio, trecho, melhor: text(x.melhor ?? '', 1000, 0).trim(), comentario: text(x.comentario ?? '', 1000, 0).trim(), categoria: x.categoria, tipo: text(x.tipo ?? '', 60, 0).trim() };
  }).sort((x, y) => x.inicio - y.inicio);
  if (frases.some((x, i) => i && x.inicio < frases[i - 1].inicio + frases[i - 1].trecho.length)) bad(); // no overlaps
  return { v: 2, geral: text(f.geral ?? '', 4000, 0).trim(), pontos, notas, frases };
}
// The delivery, only for the teacher of the class.
const work = (c, a, id) => q(c, `SELECT e.id,e.status,e.texto,e.feedback,e.enviado_em,e.corrigido_em,e.atrasada,e.recado,e.aluno_id,s.name aluno,s.email aluno_email,k.id tarefa,${TITLE} titulo,k.niveau nivel,k.aufgabenstellung enunciado,k.min_palavras,k.prova_min,k.so_para IS NOT NULL proprio,t.id turma_id,t.nome turma,(SELECT max(version) FROM ai_school_review_versions v WHERE v.delivery_id=e.id) versao,(SELECT count(*) FROM ai_school_review_versions v WHERE v.delivery_id=e.id AND v.state='published') publicadas FROM entregas_turma e JOIN aufgabas_turma k ON k.id=e.tarefa_id JOIN turmas t ON t.id=e.turma_id JOIN "user" s ON s.id=e.aluno_id WHERE e.id=?1 AND t.professor_id=?2`, uuid(id), a.id).first();
const mine = (c, a, id) => q(c, 'SELECT * FROM turmas WHERE id=?1 AND professor_id=?2', uuid(id), a.id).first().then(t => t || fail(404, 'not_found'));
// Of the people who are in the class now: who left must not make "3 of 2 handed in".
const INSIDE = 'EXISTS(SELECT 1 FROM turma_membros x WHERE x.turma_id=e.turma_id AND x.user_id=e.aluno_id)';
const activity = (c, a, id) => q(c, `SELECT k.id,k.turma_id,${TITLE} titulo,k.niveau nivel,k.aufgabenstellung enunciado,k.prazo,k.min_palavras,k.aceita_atraso,k.encerrada_em,k.prova_min,k.tempo_extra,k.created_at,t.nome turma,(SELECT count(*) FROM turma_membros m WHERE m.turma_id=t.id) alunos,(SELECT count(*) FROM entregas_turma e WHERE e.tarefa_id=k.id AND e.status<>'recusada' AND ${INSIDE}) entregues,EXISTS(SELECT 1 FROM entregas_turma e WHERE e.tarefa_id=k.id) presa FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id WHERE k.id=?1 AND t.professor_id=?2 AND k.so_para IS NULL`, uuid(id), a.id).first().then(t => t || fail(404, 'not_found'));
const CODE = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');

/* ---------- Teachers ---------- */
const teacher = {
  async painel(c, a) {
    const [turmas, atividades, fila, avisos] = (await c.db.batch([
      q(c, 'SELECT t.id,t.nome,t.nivel,t.codigo,t.aberta,t.created_at,(SELECT count(*) FROM turma_membros m WHERE m.turma_id=t.id) alunos,(SELECT count(*) FROM turma_pedidos r WHERE r.turma_id=t.id) pedidos FROM turmas t WHERE t.professor_id=?1 AND t.arquivada_em IS NULL ORDER BY t.nome LIMIT 200', a.id),
      q(c, `SELECT k.id,k.turma_id,${TITLE} titulo,k.niveau nivel,k.prazo,k.encerrada_em,k.prova_min,k.created_at,t.nome turma,(SELECT count(*) FROM turma_membros m WHERE m.turma_id=t.id) alunos,(SELECT count(*) FROM entregas_turma e WHERE e.tarefa_id=k.id AND e.status<>'recusada' AND ${INSIDE}) entregues,(SELECT count(*) FROM entregas_turma e WHERE e.tarefa_id=k.id AND e.status IN('enviada','em_correcao_ia','corrigida_ia')) corrigir FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id WHERE t.professor_id=?1 AND t.arquivada_em IS NULL AND k.so_para IS NULL ORDER BY k.created_at DESC LIMIT 300`, a.id),
      q(c, `SELECT e.id,s.name aluno,${TITLE} titulo,t.id turma_id,t.nome turma,e.enviado_em,e.atrasada,k.prova_min,k.id tarefa,EXISTS(SELECT 1 FROM correcoes r WHERE r.entrega_id=e.id) comecada FROM entregas_turma e JOIN aufgabas_turma k ON k.id=e.tarefa_id JOIN turmas t ON t.id=e.turma_id JOIN "user" s ON s.id=e.aluno_id WHERE t.professor_id=?1 AND e.status IN('enviada','em_correcao_ia','corrigida_ia') ORDER BY e.enviado_em LIMIT 500`, a.id),
      q(c, 'SELECT count(*) n FROM avisos WHERE user_id=?1 AND visto_em IS NULL', a.id)
    ])).map(r => r.results);
    return { turmas: turmas.map(t => ({ ...t, aberta: !!t.aberta })), atividades, fila, avisos: avisos[0].n };
  },
  async entrega(c, a, b) {
    let d = await work(c, a, b.id);
    if (!d) fail(404, 'not_found');
    if (d.status === 'em_correcao_ia') { // an automatic draft that was cut off must not hold the text forever
      const stuck = await q(c, "SELECT request_id FROM ai_school_attempts WHERE delivery_id=?1 AND state='active' AND lease_until<=?2", d.id, iso()).first();
      if (stuck && (await school.schoolAttempt(c.db, a, d.id, stuck.request_id, 'recover')).state === 'recovered') d = await work(c, a, b.id);
    }
    const [draft, ai, gate] = await Promise.all([
      q(c, 'SELECT rascunho,atualizado_em,aparelho FROM correcoes WHERE entrega_id=?1', d.id).first(),
      d.status === 'corrigida_ia' ? q(c, "SELECT feedback FROM ai_school_review_versions WHERE delivery_id=?1 AND origin='ai' ORDER BY version DESC LIMIT 1", d.id).first() : null,
      school.privacyGate(c.db, a, 'school_correction', d.id)
    ]);
    return { ...parse(d), rascunho: draft ? JSON.parse(draft.rascunho) : null, guardado_em: draft?.atualizado_em || null, guardado_de: draft?.aparelho || null, automatico: ai ? JSON.parse(ai.feedback) : null, ia_permitida: gate === 'allowed' };
  },
  async 'correcao-guardar'(c, a, b) {
    const d = await work(c, a, b.id);
    if (!d || d.status === 'recusada') fail(404, 'not_found');
    const em = iso(), mim = device(b.aparelho), base = since(b.base), strict = Number(hasRevision(b.revisao));
    const novo = JSON.stringify(feedback(b.correcao, d.texto, false));
    const owns = (id, owner) => `EXISTS(SELECT 1 FROM entregas_turma e JOIN turmas t ON t.id=e.turma_id
      WHERE e.id=${id} AND t.professor_id=${owner} AND e.status<>'recusada')`;
    const [, , r] = await c.db.batch([
      keepOther(c, a, 'correcao:' + d.id, REMARKS, em, mim, base, 'x.entrega_id=?5 AND ' + owns('x.entrega_id', '?1'), novo), trimVersions(c, a, 'correcao:' + d.id),
      q(c, `INSERT INTO correcoes(entrega_id,autor_id,rascunho,atualizado_em,aparelho) SELECT ?1,?2,?3,?4,?5 WHERE ${owns('?1', '?2')}
        ON CONFLICT(entrega_id) DO UPDATE SET autor_id=excluded.autor_id,rascunho=excluded.rascunho,aparelho=excluded.aparelho,
          atualizado_em=CASE WHEN excluded.atualizado_em>correcoes.atualizado_em THEN excluded.atualizado_em
            ELSE strftime('%Y-%m-%dT%H:%M:%fZ',correcoes.atualizado_em,'+0.001 seconds') END
        WHERE correcoes.atualizado_em IS ?6 OR correcoes.rascunho=excluded.rascunho
          OR (?7=0 AND (?5 IS NULL OR coalesce(correcoes.aparelho,?5)=?5)) RETURNING atualizado_em em`, d.id, a.id, novo, em, mim, base, strict)
    ]);
    return r.results[0] || fail(409, 'conflict');
  },
  // `pedido` makes a retry harmless, `versao` stops one tab from publishing over another.
  async publicar(c, a, b) {
    const d = await work(c, a, b.id), pedido = uuid(b.pedido);
    if (!d) fail(404, 'not_found');
    const done = await q(c, 'SELECT created_at FROM ai_school_review_versions WHERE request_id=?1 AND delivery_id=?2 AND actor_id=?3', pedido, d.id, a.id).first();
    if (done) return { estado: 'publicado', em: done.created_at };
    if (!['enviada', 'corrigida_ia', 'corrigida_professora'].includes(d.status)) fail(409, 'not_open');
    const had = d.versao ?? -1, now = iso(), f = JSON.stringify(feedback(b.correcao, d.texto, true)), rota = '#/retorno/' + d.tarefa;
    if (b.versao !== had) fail(409, 'conflict');
    // Remarks this page has not seen, from another device or tab, are not published over.
    const base = since(b.base), unseen = 'EXISTS(SELECT 1 FROM correcoes r WHERE r.entrega_id=?1 AND r.atualizado_em IS NOT ?9 AND r.rascunho<>?5)', strict = Number(b.base !== undefined);
    const [made] = await c.db.batch([
      q(c, "INSERT INTO ai_school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback,created_at) SELECT ?1,?2,?3,?4,'published','manual',?5,?6 WHERE (SELECT coalesce(max(version),-1) FROM ai_school_review_versions WHERE delivery_id=?1)=?7 AND EXISTS(SELECT 1 FROM entregas_turma e JOIN turmas t ON t.id=e.turma_id WHERE e.id=?1 AND e.status=?8 AND t.professor_id=?4) AND (?10=0 OR NOT " + unseen + ") ON CONFLICT DO NOTHING", d.id, had + 1, pedido, a.id, f, now, had, d.status, base, strict),
      q(c, "UPDATE entregas_turma SET feedback=?2,status='corrigida_professora',corrigido_em=?3,lido_em=NULL WHERE id=?1 AND changes()=1", d.id, f, now),
      tell(c, d.aluno_id, d.publicadas ? 'versao' : 'retorno', d.publicadas ? 'Seu retorno foi corrigido' : d.prova_min ? 'Seu simulado tem um retorno' : 'Você tem um retorno novo', d.titulo, rota),
      q(c, 'DELETE FROM correcoes WHERE entrega_id=?1 AND changes()=1', d.id)
    ]);
    if (made.meta.changes !== 1) fail(409, strict && (await work(c, a, b.id))?.versao === d.versao ? 'draft_conflict' : 'conflict');
    sendMail(c, d.aluno_email, 'feedback', c.url.origin + '/' + rota);
    return { estado: 'publicado', em: now };
  },
  async devolver(c, a, b) {
    const d = await work(c, a, b.id), recado = text(b.recado, 1000).trim();
    if (!d) fail(404, 'not_found');
    if (!['enviada', 'corrigida_ia'].includes(d.status) || d.publicadas || d.proprio) fail(409, 'not_open');
    const gone = "EXISTS(SELECT 1 FROM entregas_turma WHERE id=?1 AND status='recusada')";
    const [r] = await c.db.batch([
      q(c, "UPDATE entregas_turma SET status='recusada',recado=?2,devolvida_em=?3 WHERE id=?1 AND status=?4", d.id, recado, iso(), d.status),
      tell(c, d.aluno_id, 'devolvido', 'Seu texto voltou para você', d.titulo, '#/tarefa/' + d.tarefa),
      q(c, 'DELETE FROM correcoes WHERE entrega_id=?1 AND ' + gone, d.id), // the text will change, so remarks on it no longer fit
      q(c, 'DELETE FROM ai_school_review_versions WHERE delivery_id=?1 AND ' + gone, d.id),
      q(c, 'DELETE FROM ai_school_attempts WHERE delivery_id=?1 AND ' + gone, d.id)
    ]);
    return r.meta.changes === 1 ? { estado: 'devolvido' } : fail(409, 'conflict');
  },
  /* classes */
  async 'turma-criar'(c, a, b) {
    const nome = text(b.nome, 80).trim(), nivel = level(b.nivel), id = uuid(b.id), onde = await school.home(c.db, a, 'teacher', b.instituicao);
    for (let i = 0; i < 5; i++) {
      const codigo = CODE();
      const r = await q(c, 'INSERT INTO turmas(id,professor_id,nome,nivel,codigo,created_at,instituicao_id) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE NOT EXISTS(SELECT 1 FROM turmas WHERE codigo=?5) ON CONFLICT DO NOTHING', id, a.id, nome, nivel, codigo, iso(), onde).run();
      if (r.meta.changes) return { id, codigo };
      const had = await q(c, 'SELECT codigo FROM turmas WHERE id=?1 AND professor_id=?2', id, a.id).first();
      if (had) return { id, codigo: had.codigo };
    }
    return fail(503, 'service_unavailable');
  },
  async turma(c, a, b) {
    const t = await mine(c, a, b.id);
    const [alunos, pedidos] = (await c.db.batch([
      q(c, "SELECT u.id,u.name nome,m.joined_at desde,(SELECT count(*) FROM entregas_turma e WHERE e.turma_id=m.turma_id AND e.aluno_id=u.id) entregas,(SELECT max(enviado_em) FROM entregas_turma e WHERE e.turma_id=m.turma_id AND e.aluno_id=u.id) ultima FROM turma_membros m JOIN \"user\" u ON u.id=m.user_id WHERE m.turma_id=?1 ORDER BY u.name LIMIT 500", t.id),
      q(c, 'SELECT u.id,u.name nome,u.email,r.created_at em FROM turma_pedidos r JOIN "user" u ON u.id=r.user_id WHERE r.turma_id=?1 ORDER BY r.created_at LIMIT 200', t.id)
    ])).map(r => r.results);
    return { id: t.id, nome: t.nome, nivel: t.nivel, codigo: t.codigo, aberta: !!t.aberta, alunos, pedidos };
  },
  async 'turma-codigo'(c, a, b) { const r = await school.classAccess(c.db, a, uuid(b.id), b.acao); return r === 'denied' ? fail(404, 'not_found') : r; },
  async responder(c, a, b) {
    const t = await mine(c, a, b.turma), aluno = uuid(b.aluno), sim = bool(b.aceitar);
    if (!await school.answerRequest(c.db, a, t.id, aluno, sim)) fail(409, 'not_open');
    await q(c, 'INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) VALUES(?1,?2,?3,?4,?5,?6,?7)', crypto.randomUUID(), aluno, sim ? 'aceito' : 'recusa', sim ? 'Você entrou na ' + t.nome : 'A ' + t.nome + ' não aceitou seu pedido', sim ? 'As tarefas já aparecem para você.' : 'Confira o código com a escola. Você pode pedir de novo.', '#/', iso()).run();
    c.waitUntil((async () => {
      const u = await q(c, 'SELECT email FROM "user" WHERE id=?1', aluno).first();
      if (u) await deliver(c, u.email, sim ? 'accepted' : 'refused', c.url.origin + '/');
    })());
    return { ok: true };
  },
  // Takes back one's own last answer or removal, for ten minutes. The record of it is the proof that it was one's own.
  async desfazer(c, a, b) {
    const t = await mine(c, a, b.turma), aluno = uuid(b.aluno), action = { aceitar: 'CLASS_ACCEPT', recusar: 'CLASS_REFUSE', tirar: 'CLASS_REMOVE_MEMBER' }[b.acao] || bad();
    const last = await q(c, "SELECT action,created_at FROM audit_logs WHERE actor_id=?1 AND target_user_id=?2 AND json_extract(metadata,'$.turma_id')=?3 ORDER BY created_at DESC,rowid DESC LIMIT 1", a.id, aluno, t.id).first();
    if (last?.action !== action || last.created_at < iso(Date.now() - 600000)) fail(409, 'too_late');
    const member = 'EXISTS(SELECT 1 FROM turma_membros WHERE turma_id=?1 AND user_id=?2)', now = iso(), seat = await q(c, 'SELECT joined_at FROM turma_membros WHERE turma_id=?1 AND user_id=?2', t.id, aluno).first();
    const [r] = await c.db.batch([
      b.acao === 'tirar' ? q(c, "INSERT INTO turma_membros(turma_id,user_id,joined_at) SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM perfis WHERE user_id=?2 AND role='student') ON CONFLICT DO NOTHING", t.id, aluno, now)
        : q(c, 'INSERT INTO turma_pedidos(turma_id,user_id,created_at) SELECT ?1,?2,?3 WHERE ' + (b.acao === 'aceitar' ? member : 'NOT ' + member) + ' ON CONFLICT DO NOTHING', t.id, aluno, now),
      audit(c, a.id, 'CLASS_UNDO', aluno, { turma_id: t.id, acao: b.acao }),
      b.acao === 'tirar' ? q(c, 'DELETE FROM turma_bloqueios WHERE turma_id=?1 AND user_id=?2 AND changes()=1', t.id, aluno)
        : q(c, 'DELETE FROM turma_membros WHERE turma_id=?1 AND user_id=?2 AND changes()=1', t.id, aluno),
      // The tie to the institution that began with this seat goes with it, unless another class of it holds on.
      ...(b.acao === 'aceitar' ? [q(c, "DELETE FROM vinculos WHERE changes()=1 AND user_id=?1 AND instituicao_id=?2 AND papel='student' AND ate IS NULL AND desde=?3 AND NOT EXISTS(SELECT 1 FROM turma_membros m JOIN turmas x ON x.id=m.turma_id WHERE m.user_id=?1 AND x.instituicao_id=?2)", aluno, t.instituicao_id, seat?.joined_at ?? null)] : []),
      // Only the notice of the answer taken back, and only if this undo is the one that put the request back.
      q(c, 'DELETE FROM avisos WHERE user_id=?1 AND tipo=?2 AND criado_em>?3 AND titulo=?4 AND EXISTS(SELECT 1 FROM turma_pedidos WHERE turma_id=?5 AND user_id=?1 AND created_at=?6)', aluno, b.acao === 'aceitar' ? 'aceito' : 'recusa', iso(Date.now() - 600000), b.acao === 'aceitar' ? 'Você entrou na ' + t.nome : 'A ' + t.nome + ' não aceitou seu pedido', t.id, now)
    ]);
    return r.meta.changes ? { ok: true } : fail(409, 'too_late');
  },
  async aluno(c, a, b) {
    const t = await mine(c, a, b.turma), u = await q(c, 'SELECT u.id,u.name nome,m.joined_at desde FROM turma_membros m JOIN "user" u ON u.id=m.user_id WHERE m.turma_id=?1 AND m.user_id=?2', t.id, uuid(b.aluno)).first();
    if (!u) fail(404, 'not_found');
    return { ...u, turma: { id: t.id, nome: t.nome }, textos: await rows(c, `SELECT e.id,${TITLE} titulo,e.status,e.enviado_em,e.corrigido_em,k.prova_min FROM entregas_turma e JOIN aufgabas_turma k ON k.id=e.tarefa_id WHERE e.turma_id=?1 AND e.aluno_id=?2 ORDER BY e.enviado_em DESC LIMIT 200`, t.id, u.id) };
  },
  async 'aluno-tirar'(c, a, b) { return await school.removeMember(c.db, a, uuid(b.turma), uuid(b.aluno)) === 'removed' ? { ok: true } : fail(409, 'not_open'); },
  // Goes to the pupil's own mailbox. The teacher never sees the link.
  async 'aluno-senha'(c, a, b) {
    const t = await mine(c, a, b.turma), u = await q(c, "SELECT u.id,u.email FROM turma_membros m JOIN \"user\" u ON u.id=m.user_id JOIN perfis p ON p.user_id=u.id WHERE m.turma_id=?1 AND m.user_id=?2 AND p.role='student' AND p.suspended_at IS NULL", t.id, uuid(b.aluno)).first();
    if (!u) fail(404, 'not_found');
    if (!mailer(c.env)) fail(503, 'email_unavailable');
    const many = await q(c, "SELECT count(*) n FROM audit_logs WHERE action='PASSWORD_LINK' AND target_user_id=?1 AND created_at>?2", u.id, iso(Date.now() - 3600000)).first();
    if (many.n >= 3) fail(429, 'too_many_attempts');
    await q(c, "INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) VALUES(?1,?2,'PASSWORD_LINK',?3,?4,?5)", crypto.randomUUID(), a.id, u.id, JSON.stringify({ turma_id: t.id, pela_turma: true }), iso()).run();
    return await deliver(c, u.email, 'recover', c.url.origin + '/reset-password#token=' + await putToken(c.db, 'reset:' + u.id, '', 3600000)) ? { ok: true } : fail(503, 'email_unavailable');
  },
  /* activities */
  async 'atividade-criar'(c, a, b) {
    const t = await mine(c, a, b.turma), id = uuid(b.id), titulo = text(b.titulo, 120).trim(), prazo = when(b.prazo), prova = b.prova_min ? int(b.prova_min, 1, 600) : null;
    if (t.arquivada_em || prazo && prazo < iso()) fail(400, 'deadline_past');
    const [r] = await c.db.batch([
      q(c, 'INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,created_at,titulo,prazo,min_palavras,aceita_atraso,prova_min,tempo_extra) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11) ON CONFLICT DO NOTHING', id, t.id, level(b.nivel), text(b.enunciado, 20000).trim(), iso(), titulo, prazo, int(b.min_palavras ?? 0, 0, 2000), bool(b.aceita_atraso ?? true) ? 1 : 0, prova, prova && b.tempo_extra ? 1 : 0),
      tellClass(c, t.id, 'tarefa', (prova ? 'Simulado novo na ' : 'Nova tarefa na ') + t.nome, titulo, '#/tarefa/' + id)
    ]);
    return { id, nova: r.meta.changes === 1 };
  },
  async atividade(c, a, b) {
    const k = await activity(c, a, b.id);
    const [faltam, corrigir] = (await c.db.batch([
      q(c, "SELECT u.id,u.name nome FROM turma_membros m JOIN \"user\" u ON u.id=m.user_id WHERE m.turma_id=?1 AND NOT EXISTS(SELECT 1 FROM entregas_turma e WHERE e.tarefa_id=?2 AND e.aluno_id=u.id AND e.status<>'recusada') ORDER BY u.name LIMIT 500", k.turma_id, k.id),
      q(c, "SELECT count(*) n FROM entregas_turma WHERE tarefa_id=?1 AND status IN('enviada','em_correcao_ia','corrigida_ia')", k.id)
    ])).map(r => r.results);
    return { ...k, faltam, corrigir: corrigir[0].n };
  },
  async 'atividade-prazo'(c, a, b) {
    const k = await activity(c, a, b.id), prazo = when(b.prazo);
    await c.db.batch([
      q(c, 'UPDATE aufgabas_turma SET prazo=?2,aceita_atraso=?3 WHERE id=?1 AND (prazo IS NOT ?2 OR aceita_atraso<>?3)', k.id, prazo, bool(b.aceita_atraso) ? 1 : 0),
      ...(prazo === k.prazo ? [] : [tellClass(c, k.turma_id, 'prazo', 'O prazo mudou', k.titulo + (prazo ? '' : ' · agora sem prazo'), '#/tarefa/' + k.id)])
    ]);
    return { ok: true };
  },
  async 'atividade-texto'(c, a, b) {
    const k = await activity(c, a, b.id);
    const r = await q(c, 'UPDATE aufgabas_turma SET titulo=?2,aufgabenstellung=?3 WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM entregas_turma WHERE tarefa_id=?1)', k.id, text(b.titulo, 120).trim(), text(b.enunciado, 20000).trim()).run();
    return r.meta.changes ? { ok: true } : fail(409, 'has_deliveries');
  },
  async 'atividade-encerrar'(c, a, b) {
    const k = await activity(c, a, b.id);
    await q(c, 'UPDATE aufgabas_turma SET encerrada_em=?2 WHERE id=?1', k.id, bool(b.encerrar) ? k.encerrada_em || iso() : null).run();
    return { ok: true };
  },
  // Drafts the pupils began stay theirs.
  async 'atividade-apagar'(c, a, b) {
    const k = await activity(c, a, b.id);
    const [r] = await c.db.batch([
      q(c, 'DELETE FROM aufgabas_turma WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM entregas_turma WHERE tarefa_id=?1)', k.id),
      q(c, 'DELETE FROM avisos WHERE rota=?1 AND changes()=1', '#/tarefa/' + k.id)
    ]);
    return r.meta.changes ? { ok: true } : fail(409, 'has_deliveries');
  },
  // Counts what was marked in published feedback. No pupil is named or compared.
  async analise(c, a, b) {
    const t = await mine(c, a, b.turma);
    const list = await rows(c, `SELECT k.id,${TITLE} titulo,k.prazo,k.encerrada_em,(SELECT count(*) FROM entregas_turma e WHERE e.tarefa_id=k.id AND e.status<>'recusada' AND ${INSIDE}) entregues,(SELECT count(*) FROM entregas_turma e WHERE e.tarefa_id=k.id AND e.status='corrigida_professora' AND ${INSIDE}) corrigidos FROM aufgabas_turma k WHERE k.turma_id=?1 AND k.so_para IS NULL ORDER BY k.created_at DESC LIMIT 50`, t.id);
    const texts = await rows(c, "SELECT tarefa_id,feedback FROM entregas_turma e WHERE turma_id=?1 AND status='corrigida_professora' AND feedback IS NOT NULL ORDER BY corrigido_em DESC LIMIT 500", t.id);
    const count = only => { const n = {}; let total = 0; for (const x of texts) if (!only || x.tarefa_id === only) { total++; for (const e of new Set(errors(JSON.parse(x.feedback)))) n[e] = (n[e] || 0) + 1; } return { total, erros: Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 8) }; };
    return { turma: { id: t.id, nome: t.nome, alunos: (await q(c, 'SELECT count(*) n FROM turma_membros WHERE turma_id=?1', t.id).first()).n }, atividades: list, ...count(b.atividade ? uuid(b.atividade) : null) };
  }
};

export const APP = { all: Object.keys(all), pupil: Object.keys(pupil), teacher: Object.keys(teacher) };
const READS = new Set(['avisos', 'conta', 'painel', 'tarefa', 'escrito', 'progresso', 'texto', 'cartoes', 'entrega', 'turma', 'aluno', 'atividade', 'analise', 'versoes']);
export async function appRoute(c, actor, name, body) {
  if (c.request.method !== 'POST') fail(405, 'method_not_allowed');
  if (actor.staff && actor.aal < 2) fail(403, 'mfa_required');
  const own = actor.staff ? teacher : pupil, op = Object.hasOwn(all, name) ? all[name] : Object.hasOwn(own, name) ? own[name] : null;
  if (!op) fail(Object.hasOwn(actor.staff ? pupil : teacher, name) ? 403 : 404, Object.hasOwn(actor.staff ? pupil : teacher, name) ? 'denied' : 'not_found');
  if (!READS.has(name)) await spend(c.db, actor.id, 1);
  return op(c, actor, body && typeof body === 'object' && !Array.isArray(body) ? body : {});
}
