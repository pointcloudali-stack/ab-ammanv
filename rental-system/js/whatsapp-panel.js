/**
 * Rental system WhatsApp: editable reminder template, per-record WhatsApp links, and the "send to all" list.
 * Placeholders in the template: {company} {project} {plot} {amount} {dueDate}
 */

const WA_TEMPLATE_KEY = 'av_rental_wa_template';
const WA_SENT_KEY = 'av_rental_wa_sent';
const DEFAULT_WA_TEMPLATE =
    'السلام عليكم {company}،\n' +
    'نذكّركم بموعد استحقاق دفعة الإيجار للقطعة {plot} ({project}) بقيمة {amount} بتاريخ {dueDate}.\n' +
    'نرجو التكرّم بالتسديد، وشكراً لتعاونكم.\n' +
    'رؤية عمّان للاستثمار والتطوير — AMMANVISION.JO';

let waTemplate = loadWaTemplate();
const waSentIds = loadWaSentIds();

function loadWaTemplate() {
    try {
        const saved = localStorage.getItem(WA_TEMPLATE_KEY);
        return saved !== null ? saved : DEFAULT_WA_TEMPLATE;
    } catch (e) { return DEFAULT_WA_TEMPLATE; }
}

function loadWaSentIds() {
    try { return new Set(JSON.parse(localStorage.getItem(WA_SENT_KEY) || '[]')); } catch (e) { return new Set(); }
}

function saveWaSentIds() {
    try { localStorage.setItem(WA_SENT_KEY, JSON.stringify([...waSentIds])); } catch (e) { /* ignore */ }
}

// ---------- Message building ----------
function buildRentalWhatsAppMessage(r) {
    const values = {
        company: r.company || '',
        project: r.project || '',
        plot: r.plot || '',
        amount: formatCurrency(r.amount),
        dueDate: r.dueDate || ''
    };
    return waTemplate.replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match));
}

function buildRentalWhatsAppUrl(r) {
    return buildWhatsAppLink(r.contact, buildRentalWhatsAppMessage(r));
}

function hasWhatsAppNumber(r) {
    return !!(r.contact && normalizePhoneForWhatsApp(r.contact));
}

// ---------- Template editor ----------
function initWaTemplateInput() {
    const el = document.getElementById('wa-template-input');
    if (el) el.value = waTemplate;
}

function saveWaTemplate() {
    waTemplate = document.getElementById('wa-template-input').value;
    try { localStorage.setItem(WA_TEMPLATE_KEY, waTemplate); } catch (e) { console.error('Failed to save WA template:', e); }
    refreshAllViews();
    if (!document.getElementById('bulk-wa-modal').classList.contains('hidden')) renderBulkWhatsAppList();
}

function resetWaTemplate() {
    document.getElementById('wa-template-input').value = DEFAULT_WA_TEMPLATE;
    saveWaTemplate();
    showToast('تمت استعادة نص الرسالة الافتراضي', 'success');
}

function copyWaTemplate() {
    navigator.clipboard.writeText(waTemplate || '')
        .then(() => showToast('تم نسخ نص رسالة الواتساب', 'success'))
        .catch(() => showToast('تعذّر النسخ، انسخ النص يدوياً', 'error'));
}

// ---------- "Send to all" list ----------
function openBulkWhatsAppModal() {
    renderBulkWhatsAppList();
    const modal = document.getElementById('bulk-wa-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeBulkWhatsAppModal() {
    const modal = document.getElementById('bulk-wa-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function markWaSent(id) {
    waSentIds.add(id);
    saveWaSentIds();
    setTimeout(renderBulkWhatsAppList, 50);
}

function resetWaSent() {
    waSentIds.clear();
    saveWaSentIds();
    renderBulkWhatsAppList();
}

function renderBulkWhatsAppList() {
    const filter = document.getElementById('bulk-wa-filter').value;
    const rows = getYearFilteredRecords()
        .filter(r => r.status !== 'Paid' && hasWhatsAppNumber(r))
        .map(r => ({ ...r, remDays: getRemainingDays(r.dueDate) }))
        .filter(r => filter === 'overdue' ? r.remDays < 0
            : filter === 'urgent' ? r.remDays >= 0 && r.remDays <= 7
            : filter === 'month' ? r.remDays >= 0 && r.remDays <= 30
            : true)
        .sort((a, b) => a.remDays - b.remDays);

    const sent = rows.filter(r => waSentIds.has(r.id)).length;
    const pct = rows.length ? Math.round((sent / rows.length) * 100) : 0;
    document.getElementById('bulk-wa-progress-text').textContent = `${sent} / ${rows.length} (${pct}%)`;
    document.getElementById('bulk-wa-progress-bar').style.width = `${pct}%`;

    const list = document.getElementById('bulk-wa-list');
    if (!rows.length) {
        list.innerHTML = '<div class="py-10 text-center text-slate-400 text-sm">لا توجد دفعات بأرقام هواتف ضمن هذا الفلتر</div>';
        return;
    }
    list.innerHTML = rows.map(r => {
        const isSent = waSentIds.has(r.id);
        const info = getPaymentBadgeInfo(r);
        return `
        <div class="flex items-center justify-between gap-3 p-3 rounded-xl border transition ${isSent ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white border-slate-200 hover:bg-slate-50'}">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-slate-900 text-sm truncate">${escapeHtml(r.company)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${info.badgeClass}">${info.label}</span>
            </div>
            <div class="text-xs text-slate-500 mt-0.5">قطعة ${escapeHtml(r.plot)} — ${escapeHtml(r.project)} — ${formatCurrency(r.amount)} — <span dir="ltr">${escapeHtml(r.dueDate)}</span></div>
          </div>
          <a href="${buildRentalWhatsAppUrl(r)}" target="_blank" rel="noopener" onclick="markWaSent(${r.id})"
             class="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white transition ${isSent ? 'bg-emerald-500' : 'bg-emerald-600 hover:bg-emerald-700'}">
            ${isSent ? '✓ تم الإرسال' : '💬 إرسال واتساب'}
          </a>
        </div>`;
    }).join('');
}

initWaTemplateInput();
