// UI/session coordination only. Server-side access remains enforced by Supabase/RLS.
const studentPaths = new Set(['/trainer-hub','/trainer','/aufgabe-turma','/minhas-turmas','/historico','/vokabeln','/freie-korrektur']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nextKey = 'sprachio:auth-intent';
const validRoles = new Set(['student','teacher','admin']);

export function safeReturnTo(raw) {
  if (typeof raw !== 'string' || raw.length > 500 || !raw.startsWith('/') || raw.startsWith('//') || /[\\\s%]/.test(raw)) return null;
  let url;
  try { url = new URL(raw, 'https://internal.invalid'); } catch { return null; }
  if (url.origin !== 'https://internal.invalid' || !studentPaths.has(url.pathname)) return null;
  // Only keep parameters the current trainer/assignment routes actually support.
  const entries = [...url.searchParams.entries()];
  if (url.pathname === '/aufgabe-turma' || (url.pathname === '/trainer' && entries.length)) {
    if (entries.length !== 1 || !['id','aufgabe_id'].includes(entries[0][0]) || !uuid.test(entries[0][1])) return null;
    if (url.pathname === '/aufgabe-turma' && entries[0][0] !== 'id') return null;
  } else if (entries.length) return null;
  if (url.hash && (url.pathname !== '/trainer' || !['#/config','#/aufgabe','#/schreiben','#/korrektur'].includes(url.hash))) return null;
  return url.pathname + url.search + url.hash;
}

export function loginUrl(loc = location) {
  const next = safeReturnTo(loc.pathname + loc.search + loc.hash);
  return '/login' + (next ? '?next=' + encodeURIComponent(next) : '');
}

export function rememberReturnTo(raw, storage = null, now = Date.now()) {
  const next = safeReturnTo(raw);
  try {
    if (next) (storage||window.sessionStorage).setItem(nextKey, JSON.stringify({next, savedAt:now}));
    else if (raw !== null && raw !== undefined) (storage||window.sessionStorage).removeItem(nextKey);
  } catch { /* explicit link fallback */ }
  return next;
}

export function readReturnTo(storage = null, now = Date.now()) {
  try {
    const item = JSON.parse((storage||window.sessionStorage).getItem(nextKey) || 'null');
    return item && Number.isFinite(item.savedAt) && now >= item.savedAt && now-item.savedAt <= 15*60000 ? safeReturnTo(item.next) : null;
  } catch { return null; }
}

export function clearReturnTo(storage = null) {
  try { (storage||window.sessionStorage).removeItem(nextKey); } catch { /* storage unavailable */ }
}

export function roleDestination(role, raw) {
  if (role === 'teacher' || role === 'admin') return '/email-verification';
  if (role === 'student') return safeReturnTo(raw) || '/trainer-hub';
  throw new Error('Perfil indisponível. Tente novamente.');
}

export async function readRole(client, session) {
  if (!session?.user?.id || !session.access_token) throw new Error('Sessão indisponível.');
  const {data:identity,error:identityError} = await client.auth.getUser(session.access_token);
  if (identityError || identity?.user?.id !== session.user.id) throw new Error('Não foi possível confirmar a sessão.');
  const {data:profile,error} = await client.from('perfis').select('role').eq('user_id',session.user.id).maybeSingle();
  if (error || !validRoles.has(profile?.role)) throw new Error('Não foi possível confirmar seu perfil. Tente novamente.');
  // Reject an account switch while the profile query was running.
  const {data:current,error:sessionError} = await client.auth.getSession();
  if (sessionError || current?.session?.user?.id !== session.user.id) throw new Error('Sessão alterada. Entre novamente.');
  return profile.role;
}

export async function getInitialSession(client) {
  const {data,error} = await client.auth.getSession();
  if (error) throw new Error('Não foi possível verificar a sessão. Tente novamente.');
  return data?.session || null;
}

// Observes token refresh without redirecting the same user. Never call async auth
// APIs from this SDK event callback. Invalidate once if the account changes.
export function watchSession(client, initial, onRefresh, onInvalidated) {
  let valid=true;
  const owner=initial?.user?.id;
  return client.auth.onAuthStateChange((event,next)=>{
    if (!valid) return;
    if (!owner || !next?.access_token || next.user?.id !== owner || event==='SIGNED_OUT') {
      valid=false;
      onInvalidated();
      return;
    }
    onRefresh(next);
  });
}

export function stopProtectedPage(message, destination) {
  // Stop module execution after a redirect; prevent unrelated requests with no session.
  if (destination) {
    document.body.hidden=true;
    location.replace(destination);
  } else {
    document.body.replaceChildren();
    const main=document.createElement('main');
    const p=document.createElement('p'); p.setAttribute('role','alert'); p.textContent=message;
    const retry=document.createElement('button');retry.type='button';retry.textContent='Tentar novamente';retry.onclick=()=>location.reload();
    main.append(p,retry);document.body.append(main);
  }
  throw new Error(message);
}
