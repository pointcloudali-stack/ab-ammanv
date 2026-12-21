/**
 * Shared login for BOTH apps (leads dashboard + rental system).
 * One username/password unlocks every add / edit / delete action in both. Logging in or out in one app
 * applies to the other (same browser tab session). Viewing never needs a login.
 * Credentials are stored only as a hash. To change them see README.md.
 * Note: this is a client-side lock (keeps casual users out); it is not server-side security.
 */

const AUTH_CONFIG = { username: 'admin', hash: 'st6r51ms32' };
const AUTH_SESSION_KEY = 'av_shared_auth';
const authListeners = [];
let pendingAuthAction = null;

// Small deterministic string hash (cyrb53) so no plain-text password is kept in the code.
function hashCredentials(username, password) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (const ch of `av|${username}|${password}|2026`) {
        const c = ch.charCodeAt(0);
        h1 = Math.imul(h1 ^ c, 2654435761);
        h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// ---------- Session state ----------
function isLoggedIn() {
    try { return sessionStorage.getItem(AUTH_SESSION_KEY) === '1'; } catch (e) { return false; }
}

function onAuthChange(listener) { authListeners.push(listener); }
function notifyAuthChange() { authListeners.forEach(fn => fn(isLoggedIn())); }

function logout() {
    try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch (e) { /* ignore */ }
    notifyAuthChange();
    if (typeof showToast === 'function') showToast('تم تسجيل الخروج', 'success');
}

// The other app (other iframe) changed the session, or the launcher asks for a refresh.
window.addEventListener('storage', e => { if (e.key === AUTH_SESSION_KEY || e.key === null) notifyAuthChange(); });
window.addEventListener('message', e => { if (e.data === 'av-auth-refresh') notifyAuthChange(); });

// ---------- Login modal ----------
function injectLoginModal() {
    if (document.getElementById('login-modal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
  <div id="login-modal" class="fixed inset-0 z-[70] hidden items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" dir="rtl">
    <div class="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
      <div class="h-1 w-full" style="background: linear-gradient(135deg, #0b5b6e 0%, #3f5a9f 40%, #6b458c 70%, #7d2250 100%)"></div>
      <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <h3 class="text-lg font-extrabold text-slate-900">🔐 تسجيل الدخول للتعديل</h3>
        <button type="button" onclick="closeLoginModal()" class="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer text-lg leading-none">✕</button>
      </div>
      <form onsubmit="submitLogin(event)" class="p-6 space-y-4">
        <p class="text-xs text-slate-500">لإضافة أو تعديل أو حذف أي بيانات (لوحة المهتمين ونظام الإيجارات)، أدخل اسم المستخدم وكلمة المرور.</p>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5">اسم المستخدم</label>
          <input type="text" id="login-username" required autocomplete="username" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0b5b6e]">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5">كلمة المرور</label>
          <input type="password" id="login-password" required autocomplete="current-password" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0b5b6e]">
        </div>
        <p id="login-error" class="hidden text-xs font-bold text-[#7d2250] text-center">اسم المستخدم أو كلمة المرور غير صحيحة</p>
        <button type="submit" class="w-full px-5 py-2.5 rounded-xl text-white text-sm font-bold shadow-sm cursor-pointer hover:opacity-95" style="background: linear-gradient(135deg, #0b5b6e 0%, #3f5a9f 40%, #6b458c 70%, #7d2250 100%)">دخول</button>
      </form>
    </div>
  </div>`;
    document.body.appendChild(wrap.firstElementChild);
}

function requireLogin(action) {
    if (isLoggedIn()) return action();
    pendingAuthAction = action;
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('login-password').value = '';
    const modal = document.getElementById('login-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    setTimeout(() => document.getElementById('login-username').focus(), 50);
}

function closeLoginModal() {
    pendingAuthAction = null;
    const modal = document.getElementById('login-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function submitLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (username !== AUTH_CONFIG.username || hashCredentials(username, password) !== AUTH_CONFIG.hash) {
        document.getElementById('login-error').classList.remove('hidden');
        return;
    }
    try { sessionStorage.setItem(AUTH_SESSION_KEY, '1'); } catch (err) { /* private mode: login lasts for this action only */ }
    const action = pendingAuthAction;
    closeLoginModal();
    notifyAuthChange();
    if (action) action();
}

// Wraps existing global functions so they ask for the login first (the form event is cancelled up front).
function guardWithLogin(names) {
    names.forEach(name => {
        const original = window[name];
        if (typeof original !== 'function') return;
        window[name] = (...args) => {
            if (args[0] && typeof args[0].preventDefault === 'function') args[0].preventDefault();
            return requireLogin(() => original(...args));
        };
    });
}

document.addEventListener('keydown', e => {
    const modal = document.getElementById('login-modal');
    if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeLoginModal();
});

if (document.body) injectLoginModal(); else document.addEventListener('DOMContentLoaded', injectLoginModal);
