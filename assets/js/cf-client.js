// Browser client for the Cloudflare build: the few auth methods the pages call, backed by an HttpOnly cookie.
// The build script swaps the CDN client import for this file; no token is ever visible to page code.
const api = async (name, body) => {
  const res = await fetch('/api/v1/auth/' + name, body === undefined ? { cache: 'no-store', signal: AbortSignal.timeout(10000) } : { // a stalled connection must end in a message, not in silence
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(MESSAGES[data.error] || 'Serviço indisponível. Tente novamente.');
  return data;
};
const MESSAGES = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  invalid_email: 'E-mail inválido.',
  invalid_password: 'A senha deve ter entre 8 e 128 caracteres.',
  invalid_name: 'Digite um nome de até 80 caracteres.',
  signup_password_mismatch: 'Esta não é a senha usada no cadastro deste link. Se você se cadastrou mais de uma vez, abra o e-mail mais recente ou crie a conta de novo.',
  account_suspended: 'Esta conta está suspensa. Fale com sua escola.',
  invalid_token: 'Link inválido ou expirado. Solicite um novo.',
  too_many_attempts: 'Muitas tentativas. Aguarde 15 minutos.',
  human_check_failed: 'Confirme que você não é um robô e tente de novo.',
  human_check_unavailable: 'A verificação de segurança está fora do ar. Tente em alguns minutos.',
  google_unavailable: 'O login com Google não está disponível neste ambiente.',
  email_unavailable: 'Cadastro e recuperação de senha ainda não estão disponíveis neste ambiente de testes.'
};
const wrap = async run => { try { return { data: await run(), error: null }; } catch (error) { return { data: {}, error }; } };
const asSession = s => s.user ? { access_token: 'cookie', user: s.user, aal: s.aal } : null;

// Turnstile, only on the login page and only when the server has it configured.
let human = async () => undefined;
if (location.pathname === '/login') {
  const ready = api('config').then(config => {
    if (config.google) document.documentElement.classList.add('has-google');
    if (!config.turnstile) return null;
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = () => resolve(config.turnstile);
      script.onerror = () => reject(new Error(MESSAGES.human_check_unavailable));
      document.head.append(script);
    });
  });
  ready.catch(() => {});
  let box;
  human = async () => {
    const sitekey = await ready;
    if (!sitekey) return undefined;
    if (box) box.remove(); // tokens are single use, so every attempt gets a new widget
    box = document.createElement('div');
    document.getElementById('authMsg').after(box);
    return new Promise((resolve, reject) => window.turnstile.render(box, {
      sitekey, appearance: 'interaction-only', callback: resolve,
      'error-callback': () => { reject(new Error(MESSAGES.human_check_failed)); return true; }
    }));
  };
}

// Links carry their token in the fragment, which browsers never send to the server.
const fragment = new URLSearchParams(location.hash.slice(1));
const resetToken = location.pathname === '/reset-password' ? fragment.get('token') : null;
let verifyToken = location.pathname === '/login' ? fragment.get('verify') : null;
window.addEventListener('hashchange', () => { if (/[#&](verify|token)=/.test(location.hash)) location.reload(); }); // link opened in a tab that is already here
if (resetToken || verifyToken) history.replaceState(null, '', location.pathname);
let recovery = null;
if (verifyToken) (function open() { // the page enables its buttons once they work
  const button = document.getElementById('btnChooseLogin');
  if (!button.disabled) button.click();
  if (document.getElementById('authForm').style.display !== 'block') return setTimeout(open, 50);
  document.getElementById('authSub').textContent = 'Falta um passo: entre com o e-mail e a senha que você escolheu no cadastro.';
})();

// Shared school computers: no text stays behind. The writing page handles its own open text first.
const forget = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('sprachio_draft') || k === 'sprachio_classroom_assignment') localStorage.removeItem(k); } catch { /* storage blocked */ } };

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('sprach-auth') : null;
const listeners = new Set();
let known;
function announce(session) {
  known = session ? session.user.id : null;
  for (const f of listeners) f(session ? 'SIGNED_IN' : 'SIGNED_OUT', session);
}
async function current() {
  if (recovery) return recovery;
  return asSession(await api('session'));
}
// Another tab, or an expired cookie, may have changed the account since this page loaded.
async function recheck() {
  if (!listeners.size || recovery || document.visibilityState !== 'visible') return;
  let session;
  try { session = asSession(await api('session')); } catch { return; }
  if (known !== undefined && (session ? session.user.id : null) !== known) announce(session);
}
document.addEventListener('visibilitychange', recheck);
if (channel) channel.onmessage = recheck;
const changed = () => { if (channel) channel.postMessage('changed'); };

// Two server answers need the person, whichever page made the call.
const nativeFetch = window.fetch.bind(window);
let noticed = false;
window.fetch = async (input, init) => {
  const res = await nativeFetch(input, init);
  const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
  if (res.status === 403 && url.origin === location.origin && url.pathname.startsWith('/api/v1/')) {
    const code = (await res.clone().json().catch(() => ({}))).error;
    if (code === 'mfa_required') location.replace('/email-verification');
    if (code === 'privacy_permission_required' && url.pathname === '/api/v1/practice' && !noticed) {
      noticed = true;
      alert('Para usar a IA, ative "Permitir IA na prática individual" em Início, seção Privacidade e IA.');
    }
  }
  return res;
};

export function createClient() {
  const auth = {
    getSession: () => wrap(async () => {
      const session = await current();
      if (known === undefined) known = session ? session.user.id : null;
      return { session };
    }),
    getUser: () => wrap(async () => ({ user: (await current())?.user || null })),
    onAuthStateChange(callback) {
      listeners.add(callback);
      if (resetToken) api('reset-check', { token: resetToken }).then(r => {
        recovery = { access_token: 'recovery', user: r.user };
        callback('PASSWORD_RECOVERY', recovery);
      }).catch(() => {});
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
    },
    signUp: ({ email, password, options }) => wrap(async () => { await api('signup', { email, password, name: options?.data?.name, human: await human() }); return { session: null }; }),
    signInWithPassword: ({ email, password }) => wrap(async () => {
      const session = asSession(verifyToken ? await api('verify-email', { token: verifyToken, password }) : await api('login', { email, password, human: await human() }));
      verifyToken = null;
      known = session.user.id;
      changed();
      return { session, user: session.user };
    }),
    signInWithOAuth: () => wrap(async () => { location.assign((await api('google', {})).url); return {}; }),
    resetPasswordForEmail: email => wrap(async () => api('forgot', { email, human: await human() })),
    updateUser: ({ password }) => wrap(() => api('reset', { token: resetToken, password })),
    signOut: () => wrap(async () => { recovery = null; await api('logout', {}); if (location.pathname !== '/trainer') forget(); changed(); announce(null); return {}; }),
    mfa: { getAuthenticatorAssuranceLevel: () => wrap(async () => ({ currentLevel: 'aal' + (await api('session')).aal })) }
  };
  // auth-flow.js reads only the caller's own role: from('perfis').select('role').eq('user_id', id).maybeSingle()
  const from = () => ({ select: () => ({ eq: (_, id) => ({ maybeSingle: () => wrap(async () => (await api('session')).user) .then(r => ({ data: r.data?.id === id ? { role: r.data.role } : null, error: r.error })) }) }) });
  return { auth, from };
}
