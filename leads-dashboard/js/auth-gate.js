/**
 * Leads dashboard: which actions need the shared login, and the login / logout button in the header.
 */

guardWithLogin(['openLeadModal', 'openPlotModal', 'openConfirmModal', 'saveLeadForm', 'savePlotForm', 'executeConfirmAction']);

const AUTH_BTN_BASE = 'inline-flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold border transition cursor-pointer ';
const AUTH_BTN_ON = 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100';
const AUTH_BTN_OFF = 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100';

function updateAuthButton() {
    const btn = document.getElementById('auth-btn');
    if (!btn) return;
    const loggedIn = isLoggedIn();
    btn.className = AUTH_BTN_BASE + (loggedIn ? AUTH_BTN_ON : AUTH_BTN_OFF);
    document.getElementById('auth-btn-icon').textContent = loggedIn ? '🔓' : '🔒';
    document.getElementById('auth-btn-text').textContent = loggedIn ? 'تسجيل الخروج' : 'تسجيل الدخول';
}

function handleAuthButtonClick() {
    if (isLoggedIn()) logout();
    else requireLogin(() => {});
}

onAuthChange(updateAuthButton);
updateAuthButton();
