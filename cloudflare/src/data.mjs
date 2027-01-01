// Allowlisted table operations. The query syntax is the small PostgREST subset the pages already send:
// select, order, limit and eq./in.()/is.null filters. Anything not listed here is rejected.
import { fail, iso } from './auth.mjs';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEVELS = ['A2', 'B1', 'C1'];
const bad = () => fail(400, 'invalid_field');
const uuid = v => typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : bad();
const text = (max, min = 1) => v => typeof v === 'string' && v.trim().length >= min && v.length <= max ? v : bad();
const maybe = f => v => v === null || v === undefined ? null : f(v);
const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi ? v : bad();
const num = (lo, hi) => v => typeof v === 'number' && v >= lo && v <= hi ? v : bad();
const level = v => LEVELS.includes(v) ? v : bad();
const day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : bad();
const stamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? iso(Date.parse(v)) : bad();
const json = max => v => {
  const s = v && typeof v === 'object' ? JSON.stringify(v) : bad();
  return s.length <= max ? s : bad();
};

// ?1 is always the signed-in user.
const own = () => 't.user_id=?1';
const anyone = '?1 IS NOT NULL', nobody = '?1 IS NULL'; // every query binds ?1, so every scope must use it
const ownsClass = "EXISTS(SELECT 1 FROM turmas o WHERE o.id=t.turma_id AND o.professor_id=?1)";
const inClass = 'EXISTS(SELECT 1 FROM turma_membros m WHERE m.turma_id=t.turma_id AND m.user_id=?1)';
const personal = cols => ({ cols, read: own });

export const TABLES = {
  perfis: {
    cols: ['user_id', 'nome', 'role'],
    read: a => a.staff && a.aal === 2 ? '(t.user_id=?1 OR EXISTS(SELECT 1 FROM turma_membros m JOIN turmas o ON o.id=m.turma_id WHERE m.user_id=t.user_id AND o.professor_id=?1))' : 't.user_id=?1'
  },
  turmas: {
    mfa: true,
    cols: ['id', 'professor_id', 'nome', 'codigo', 'created_at', 'aberta'],
    read: a => a.role === 'admin' ? anyone : '(' + (a.staff ? 't.professor_id=?1 OR ' : '') + 'EXISTS(SELECT 1 FROM turma_membros m WHERE m.turma_id=t.id AND m.user_id=?1))',
    insert: {
      fields: { id: uuid, professor_id: uuid, nome: text(120), codigo: v => /^[A-Z0-9]{6}$/.test(v) ? v : bad() },
      stamps: ['created_at'],
      check: (a, r) => a.staff && r.professor_id === a.id,
      where: "NOT EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=?1 AND v.papel='teacher' AND v.ate IS NULL)" // this old way knows no institution
    }
  },
  turma_membros: {
    mfa: true,
    cols: ['turma_id', 'user_id', 'joined_at'],
    read: a => a.role === 'admin' ? anyone : a.staff ? '(t.user_id=?1 OR ' + ownsClass + ')' : 't.user_id=?1'
  },
  aufgabas_turma: {
    mfa: true,
    cols: ['id', 'turma_id', 'niveau', 'aufgabenstellung', 'created_at'],
    read: a => a.staff ? '(' + ownsClass + ' OR ' + inClass + ')' : inClass + ' AND (t.so_para IS NULL OR t.so_para=?1)',
    insert: {
      fields: { id: uuid, turma_id: uuid, niveau: level, aufgabenstellung: text(20000) },
      stamps: ['created_at'],
      check: a => a.staff,
      where: 'EXISTS(SELECT 1 FROM turmas o WHERE o.id=:turma_id AND o.professor_id=?1 AND o.arquivada_em IS NULL)'
    },
    // Deleting would cascade into student work, so only unanswered tasks can go.
    remove: a => a.staff ? ownsClass + ' AND NOT EXISTS(SELECT 1 FROM entregas_turma e WHERE e.tarefa_id=t.id)' : nobody
  },
  entregas_turma: {
    mfa: true,
    cols: ['id', 'tarefa_id', 'turma_id', 'aluno_id', 'aluno_email', 'texto', 'status', 'enviado_em', 'corrigido_em', 'feedback'],
    json: ['feedback'],
    read: a => a.staff ? '(t.aluno_id=?1 OR ' + ownsClass + ')' : 't.aluno_id=?1',
    insert: {
      fields: { tarefa_id: uuid, turma_id: uuid, aluno_id: uuid, aluno_email: maybe(text(254)), texto: text(20000), status: v => v === 'enviada' ? v : bad() },
      stamps: ['enviado_em'],
      check: (a, r) => a.role === 'student' && r.aluno_id === a.id && (r.aluno_email === null || r.aluno_email === a.email),
      where: "EXISTS(SELECT 1 FROM turma_membros m JOIN aufgabas_turma k ON k.turma_id=m.turma_id JOIN turmas o ON o.id=k.turma_id AND o.arquivada_em IS NULL WHERE m.user_id=?1 AND m.turma_id=:turma_id AND k.id=:tarefa_id AND k.so_para IS NULL AND k.encerrada_em IS NULL AND (k.prazo IS NULL OR k.aceita_atraso=1 OR k.prazo>strftime('%Y-%m-%dT%H:%M:%fZ','now')))"
    }
  },
  historico: {
    ...personal(['id', 'created_at', 'niveau', 'textsorte', 'schwierigkeit', 'thema', 'texto_aluno', 'nivel_atingido', 'status', 'erfuellung', 'aufbau', 'sprache', 'tipp', 'korrekturen', 'user_id', 'aufgabe_id']),
    insert: {
      fields: { user_id: uuid, niveau: level, textsorte: text(120), schwierigkeit: int(0, 8), thema: maybe(text(500, 0)), texto_aluno: maybe(text(20000, 0)), nivel_atingido: maybe(text(200, 0)), status: maybe(text(200, 0)), erfuellung: maybe(text(8000, 0)), aufbau: maybe(text(8000, 0)), sprache: maybe(text(8000, 0)), tipp: maybe(text(4000, 0)), korrekturen: maybe(text(40000, 0)) },
      stamps: ['created_at'],
      check: (a, r) => r.user_id === a.id,
      after: learningErrors
    }
  },
  erros_aprendizagem: { ...personal(['id', 'user_id', 'historico_id', 'entrega_id', 'niveau', 'categoria', 'subcategoria', 'original', 'correto', 'explicacao', 'resolvido', 'created_at']) },
  progresso_resumos: { ...personal(['user_id', 'nivel_atual', 'total_atividades', 'media_pontos', 'atividades_30d', 'atualizado_em']) },
  modellsaetze: { cols: ['id', 'niveau', 'textsorte', 'filename', 'texto', 'created_at'], read: () => anyone },
  rascunhos: {
    ...personal(['user_id', 'niveau', 'tipo_key', 'schwierigkeit', 'aufgaba_obj', 'texto', 'segundos_restantes', 'atualizado_em']),
    json: ['aufgaba_obj'],
    insert: {
      noId: true,
      upsert: 'user_id',
      fields: { user_id: uuid, niveau: level, tipo_key: text(60), schwierigkeit: maybe(int(0, 8)), aufgaba_obj: json(60000), texto: text(20000, 0), segundos_restantes: int(0, 36000), atualizado_em: stamp },
      stamps: [],
      check: (a, r) => r.user_id === a.id
    },
    remove: own
  },
  vocabulario: {
    ...personal(['id', 'user_id', 'wort', 'bedeutung', 'beispiel', 'niveau', 'intervalo_dias', 'fator_facilidade', 'proxima_revisao', 'criado_em']),
    insert: {
      many: 20,
      fields: { user_id: uuid, wort: text(200), bedeutung: text(1000), beispiel: maybe(text(1000, 0)), niveau: maybe(level), proxima_revisao: day },
      stamps: ['criado_em'],
      check: (a, r) => r.user_id === a.id
    },
    update: { intervalo_dias: int(1, 36500), fator_facilidade: num(1, 1000), proxima_revisao: day }
  }
};

// The hub recommends exercises from erros_aprendizagem; derive those rows from the saved corrections.
function learningErrors(db, row, actor) {
  let list;
  try { list = JSON.parse(row.korrekturen || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  return list.slice(0, 12).filter(k => k && s(k.original, 1) && s(k.erklaerung, 1)).map(k =>
    db.prepare('INSERT INTO erros_aprendizagem(id,user_id,historico_id,niveau,categoria,original,correto,explicacao,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)')
      .bind(crypto.randomUUID(), actor.id, row.id, row.niveau, s(k.erklaerung, 80), s(k.original, 1000), s(k.korrektur, 1000), s(k.erklaerung, 1000), row.created_at));
}

const EMBED = 'turma_id,turmas(id,nome)';

function filters(table, params, args) {
  const out = [];
  for (const [col, raw] of params) {
    if (['select', 'order', 'limit'].includes(col)) continue;
    if (!table.cols.includes(col) || (table.json || []).includes(col)) fail(400, 'invalid_filter');
    if (raw === 'is.null') out.push('t.' + col + ' IS NULL');
    else if (raw.startsWith('eq.')) { args.push(raw.slice(3)); out.push('t.' + col + '=?' + args.length); }
    else if (raw.startsWith('in.(') && raw.endsWith(')')) {
      const values = raw.slice(4, -1).split(',').map(v => v.replace(/^"|"$/g, '')).filter(Boolean);
      if (values.length > 200) fail(400, 'invalid_filter');
      args.push(JSON.stringify(values));
      out.push('t.' + col + ' IN (SELECT value FROM json_each(?' + args.length + '))');
    } else fail(400, 'invalid_filter');
  }
  return out;
}
function columns(table, raw) {
  const cols = !raw || raw === '*' ? table.cols : raw.split(',');
  if (!cols.every(c => table.cols.includes(c))) fail(400, 'invalid_select');
  return cols;
}
function present(table, row) {
  for (const c of table.json || []) if (typeof row[c] === 'string') row[c] = JSON.parse(row[c]);
  if ('aberta' in row) row.aberta = !!row.aberta;
  if ('resolvido' in row) row.resolvido = !!row.resolvido;
  return row;
}
// One account must not use up the day's database writes for everybody. Weights follow the rows each write touches.
const DAILY_WRITES = 1500;
export async function spend(db, user, cost) {
  const row = await db.prepare('INSERT INTO uso_diario(user_id,dia,contador) VALUES(?1,?2,?3) ON CONFLICT(user_id,dia) DO UPDATE SET contador=contador+excluded.contador WHERE contador+excluded.contador<=?4 RETURNING contador').bind(user, iso().slice(0, 10), cost, DAILY_WRITES).first();
  if (!row) fail(429, 'daily_limit_reached');
}
const wantsRows = request => /return=representation/.test(request.headers.get('prefer') || '');

export async function dataRoute(c, name, actor, body) {
  const table = Object.hasOwn(TABLES, name) ? TABLES[name] : fail(404, 'not_found');
  if (table.mfa && actor.staff && actor.aal < 2) fail(403, 'mfa_required');
  const params = c.url.searchParams, method = c.request.method;

  if (method === 'GET') {
    const args = [actor.id], where = [table.read(actor), ...filters(table, params, args)];
    if (name === 'turma_membros' && params.get('select') === EMBED) {
      const { results } = await c.db.prepare('SELECT t.turma_id,x.id,x.nome FROM turma_membros t JOIN turmas x ON x.id=t.turma_id WHERE ' + where.join(' AND ') + ' LIMIT 500').bind(...args).all();
      return results.map(r => ({ turma_id: r.turma_id, turmas: { id: r.id, nome: r.nome } }));
    }
    const cols = columns(table, params.get('select'));
    let sql = 'SELECT ' + cols.map(x => 't.' + x).join(',') + ' FROM ' + name + ' t WHERE ' + where.join(' AND ');
    if (params.has('order')) {
      const [col, dir, extra] = params.get('order').split('.');
      if (!table.cols.includes(col) || !['asc', 'desc'].includes(dir) || extra) fail(400, 'invalid_order');
      sql += ' ORDER BY t.' + col + ' ' + dir;
    }
    const max = params.has('limit') ? Number(params.get('limit')) : 1000;
    if (!Number.isInteger(max) || max < 1) fail(400, 'invalid_limit');
    const { results } = await c.db.prepare(sql + ' LIMIT ' + Math.min(max, 1000)).bind(...args).all();
    if (name === 'turmas' && !actor.staff) for (const r of results) if ('codigo' in r) r.codigo = null; // the teacher hands out the code
    return results.map(r => present(table, r));
  }
  await spend(c.db, actor.id, name === 'historico' ? 20 : Array.isArray(body) ? body.length : 1);

  if (method === 'POST' && table.insert) {
    const spec = table.insert, many = Array.isArray(body);
    const input = many ? body : [body];
    if (!input.length || input.length > (spec.many || 1)) fail(400, 'invalid_body');
    const statements = [], ids = [];
    for (const item of input) {
      if (!item || typeof item !== 'object' || Object.keys(item).some(k => !Object.hasOwn(spec.fields, k))) fail(400, 'invalid_field');
      const row = {};
      for (const [k, check] of Object.entries(spec.fields)) row[k] = check(item[k]);
      if (!spec.noId && !row.id) row.id = crypto.randomUUID();
      for (const k of spec.stamps) row[k] = iso();
      if (!spec.check(actor, row)) fail(403, 'denied');
      const keys = Object.keys(row), args = [actor.id, ...keys.map(k => row[k])];
      const where = (spec.where || '1').replace(/:(\w+)/g, (_, k) => '?' + (keys.indexOf(k) + 2));
      let sql = 'INSERT INTO ' + name + '(' + keys.join(',') + ') SELECT ' + keys.map((_, i) => '?' + (i + 2)).join(',') + ' WHERE ?1 IS NOT NULL AND ' + where;
      if (spec.upsert) sql += ' ON CONFLICT(' + spec.upsert + ') DO UPDATE SET ' + keys.filter(k => k !== spec.upsert).map(k => k + '=excluded.' + k).join(',');
      statements.push(c.db.prepare(sql).bind(...args));
      if (row.id) ids.push(row.id);
      if (spec.after) statements.push(...spec.after(c.db, row, actor));
    }
    let done;
    try { done = await c.db.batch(statements); }
    catch (e) { if (/UNIQUE|constraint/i.test(String(e))) fail(409, 'conflict'); throw e; }
    if (done[0].meta.changes < 1) fail(403, 'denied');
    c.status = 201;
    if (!wantsRows(c.request) || !ids.length) return null;
    const { results } = await c.db.prepare('SELECT ' + table.cols.join(',') + ' FROM ' + name + ' WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)).all();
    return results.map(r => present(table, r));
  }

  if (method === 'PATCH' && table.update) {
    const args = [actor.id], where = [table.read(actor), ...filters(table, params, args)];
    if (!params.has('id')) fail(400, 'invalid_filter');
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) fail(400, 'invalid_body');
    const set = Object.entries(body).map(([k, v]) => {
      if (!Object.hasOwn(table.update, k)) fail(400, 'invalid_field');
      args.push(table.update[k](v));
      return k + '=?' + args.length;
    });
    const { results } = await c.db.prepare('UPDATE ' + name + ' AS t SET ' + set.join(',') + ' WHERE ' + where.join(' AND ') + ' RETURNING ' + table.cols.join(',')).bind(...args).all();
    return results.map(r => present(table, r));
  }

  if (method === 'DELETE' && table.remove) {
    const args = [actor.id], extra = filters(table, params, args);
    if (!extra.length) fail(400, 'invalid_filter');
    const r = await c.db.prepare('DELETE FROM ' + name + ' AS t WHERE ' + [table.remove(actor), ...extra].join(' AND ')).bind(...args).run();
    if (name === 'aufgabas_turma' && r.meta.changes < 1) fail(409, 'not_deleted');
    c.status = 204;
    return null;
  }
  return fail(405, 'method_not_allowed');
}
