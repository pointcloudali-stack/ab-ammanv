/**
 * Application logic: state and auto-save, utilities, rendering, modals, charts and event handlers.
 */

// ============================================================
// STATE & AUTO-SAVE ENGINE
// ============================================================
let state = loadState();
let waMessage = loadWhatsAppMessage();
let sentLeadIds = loadSentLeadIds();
let currentMultiFilter = 'all';
let pendingConfirmAction = null;
let barChartInstance = null;
let doughnutChartInstance = null;
let autoSaveTimer = null;

function formatCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString('ar-JO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function triggerAutoSaveIndicator(showSavingState = true) {
    const timeStr = formatCurrentTime();
    const ind = document.getElementById('autosave-indicator');
    const dot = document.getElementById('autosave-dot');
    const txt = document.getElementById('autosave-text');
    const timeEl = document.getElementById('autosave-time');
    const mob = document.getElementById('autosave-indicator-mobile');

    try {
        localStorage.setItem(LAST_SAVED_KEY, timeStr);
    } catch (e) {}

    if (!ind || !txt) return;

    if (autoSaveTimer) clearTimeout(autoSaveTimer);

    if (showSavingState) {
        ind.className = 'hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold transition-all duration-300';
        dot.className = 'w-2 h-2 rounded-full bg-amber-500';
        txt.textContent = 'جاري الحفظ...';
        if (mob) mob.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>جاري الحفظ...</span>`;

        autoSaveTimer = setTimeout(() => {
            ind.className = 'hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold transition-all duration-300';
            dot.className = 'w-2 h-2 rounded-full bg-emerald-500 pulse-dot';
            txt.textContent = 'تم الحفظ تلقائياً ✓';
            if (timeEl) timeEl.textContent = timeStr;
            if (mob) mob.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>تم الحفظ ✓</span>`;

            setTimeout(() => {
                txt.textContent = '● محفوظ تلقائياً';
            }, 2200);
        }, 320);
    } else {
        const savedTime = (() => {
            try { return localStorage.getItem(LAST_SAVED_KEY) || ''; } catch (e) { return ''; }
        })();
        txt.textContent = '● محفوظ تلقائياً';
        if (timeEl) timeEl.textContent = savedTime ? `آخر حفظ ${savedTime}` : '';
    }
}

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.plots) && Array.isArray(parsed.leads)) {
                return parsed;
            }
        }
    } catch (e) {
        console.error('Failed to load state:', e);
    }
    return JSON.parse(JSON.stringify(INITIAL_DATA));
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        triggerAutoSaveIndicator(true);
    } catch (e) {
        console.error('Failed to save state:', e);
        showToast('تعذّر الحفظ: مساحة التخزين ممتلئة، قلّل عدد الصور أو حجمها');
    }
}

function loadWhatsAppMessage() {
    try {
        const saved = localStorage.getItem(WA_MSG_KEY);
        return saved !== null ? saved : DEFAULT_WA_MESSAGE;
    } catch (e) {
        return DEFAULT_WA_MESSAGE;
    }
}

function saveWhatsAppMessage() {
    const el = document.getElementById('wa-message-input');
    waMessage = el ? el.value : DEFAULT_WA_MESSAGE;
    try {
        localStorage.setItem(WA_MSG_KEY, waMessage);
        triggerAutoSaveIndicator(true);
    } catch (e) {
        console.error('Failed to save WA message:', e);
    }
    renderPlotsGrid();
    renderAllLeadsTable();
    renderMultiAreaView();
    if (!document.getElementById('bulk-wa-modal').classList.contains('hidden')) {
        renderBulkWhatsAppList();
    }
}

function resetWhatsAppMessage() {
    waMessage = DEFAULT_WA_MESSAGE;
    const el = document.getElementById('wa-message-input');
    if (el) el.value = DEFAULT_WA_MESSAGE;
    saveWhatsAppMessage();
    showToast('تمت استعادة نص الرسالة الافتراضي وحفظه تلقائياً');
}

function loadSentLeadIds() {
    try {
        const raw = localStorage.getItem(WA_SENT_KEY);
        if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) return new Set(arr);
        }
    } catch (e) {
        console.error('Failed to load sent IDs:', e);
    }
    return new Set();
}

function saveSentLeadIds() {
    try {
        localStorage.setItem(WA_SENT_KEY, JSON.stringify([...sentLeadIds]));
        triggerAutoSaveIndicator(true);
    } catch (e) {
        console.error('Failed to save sent IDs:', e);
    }
}

// ============================================================
// UTILITIES
// ============================================================
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildWhatsAppUrl(phone) {
    return buildWhatsAppLink(phone, waMessage);
}

function copyText(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand('copy');
        showToast(successMsg);
    } catch (e) {
        console.error('Copy failed:', e);
    }
    document.body.removeChild(ta);
}

function copyWhatsAppMessage() {
    copyText(waMessage || '', 'تم نسخ نص رسالة الواتساب بنجاح');
}

function copyAllPhones() {
    const bulkModal = document.getElementById('bulk-wa-modal');
    const isBulkOpen = bulkModal && !bulkModal.classList.contains('hidden');
    const filterVal = isBulkOpen ? document.getElementById('bulk-wa-filter').value : 'all';

    const phones = state.leads
        .filter(l => {
            if (!l.phone || !l.phone.trim()) return false;
            if (filterVal === 'multi') return l.plotId === 'multi';
            if (filterVal !== 'all') return l.plotId === filterVal;
            return true;
        })
        .map(l => normalizePhoneForWhatsApp(l.phone))
        .filter(Boolean);

    const uniquePhones = [...new Set(phones)];
    if (uniquePhones.length === 0) {
        showToast('لا توجد أرقام هواتف لنسخها');
        return;
    }
    copyText(uniquePhones.join(', '), `تم نسخ ${uniquePhones.length} رقم هاتف (بصيغة 962...)`);
}

let toastTimer = null;
function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toast-text').textContent = msg;
    toast.classList.remove('hidden');
    toast.classList.add('flex');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
        toast.classList.remove('flex');
    }, 2800);
}

// ============================================================
// RENDERING
// ============================================================
function renderAll() {
    updateKPIs();
    populateDropdowns();
    renderCharts();
    renderPlotsGrid();
    renderAllLeadsTable();
    renderMultiAreaView();
    lucide.createIcons();
}

function updateKPIs() {
    const totalLeads = state.leads.length;
    const totalPlots = state.plots.length;
    const multiLeads = state.leads.filter(l => l.plotId === 'multi').length;
    const plotLeads = totalLeads - multiLeads;

    const plotPct = totalLeads ? Math.round((plotLeads / totalLeads) * 100) : 0;
    const multiPct = totalLeads ? Math.round((multiLeads / totalLeads) * 100) : 0;

    document.getElementById('kpi-total-leads').textContent = totalLeads;
    document.getElementById('kpi-total-plots').textContent = totalPlots;
    document.getElementById('kpi-plot-leads').textContent = plotLeads;
    document.getElementById('kpi-plot-pct').textContent = `${plotPct}%`;
    document.getElementById('kpi-multi-leads').textContent = multiLeads;
    document.getElementById('kpi-multi-pct').textContent = `${multiPct}%`;

    document.getElementById('badge-plots-count').textContent = totalPlots;
    document.getElementById('badge-all-count').textContent = totalLeads;
    document.getElementById('badge-multi-count').textContent = multiLeads;
}

function populateDropdowns() {
    const plotOptions = state.plots
        .map(p => `<option value="${escapeHtml(p.id)}">قطعة ${escapeHtml(p.plotNumber)} — ${escapeHtml(p.area)}</option>`)
        .join('');

    const filterOpt = document.getElementById('filter-plots-optgroup');
    if (filterOpt) filterOpt.innerHTML = plotOptions;

    const bulkOpt = document.getElementById('bulk-wa-plots-optgroup');
    if (bulkOpt) bulkOpt.innerHTML = plotOptions;

    const leadPlotSelect = document.getElementById('lead-plot');
    if (leadPlotSelect) {
        leadPlotSelect.innerHTML = plotOptions + `<option value="multi">مناطق متعددة (عام)</option>`;
    }
}

function renderCharts() {
    const labels = state.plots.map(p => `قطعة ${p.plotNumber} (${p.area.split(' ')[0]})`);
    const counts = state.plots.map(p => state.leads.filter(l => l.plotId === p.id).length);

    const multiCount = state.leads.filter(l => l.plotId === 'multi').length;
    labels.push('مناطق متعددة');
    counts.push(multiCount);

    // Bar Chart
    const barCtx = document.getElementById('barChart').getContext('2d');
    if (barChartInstance) barChartInstance.destroy();
    barChartInstance = new Chart(barCtx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'عدد المهتمين',
                data: counts,
                backgroundColor: labels.map((_, i) => BRAND_COLORS[i % BRAND_COLORS.length]),
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    rtl: true,
                    textDirection: 'rtl',
                    titleFont: { family: 'Cairo' },
                    bodyFont: { family: 'Cairo' }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1, font: { family: 'Cairo' } },
                    grid: { color: '#f1f5f9' }
                },
                x: {
                    ticks: { font: { family: 'Cairo', size: 11 } },
                    grid: { display: false }
                }
            }
        }
    });

    // Doughnut Chart
    const doughnutCtx = document.getElementById('doughnutChart').getContext('2d');
    if (doughnutChartInstance) doughnutChartInstance.destroy();
    doughnutChartInstance = new Chart(doughnutCtx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: counts,
                backgroundColor: labels.map((_, i) => BRAND_COLORS[i % BRAND_COLORS.length]),
                borderWidth: 2,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
                legend: {
                    position: 'bottom',
                    rtl: true,
                    labels: {
                        font: { family: 'Cairo', size: 11 },
                        boxWidth: 10,
                        padding: 10
                    }
                },
                tooltip: {
                    rtl: true,
                    textDirection: 'rtl',
                    callbacks: {
                        label: function(ctx) {
                            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                            const val = ctx.raw || 0;
                            const pct = total ? Math.round((val / total) * 100) : 0;
                            return ` ${ctx.label}: ${val} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

function renderPlotsGrid() {
    const container = document.getElementById('plots-grid');
    const totalLeads = state.leads.length;

    if (state.plots.length === 0) {
        container.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-400">لا توجد قطع مضافة حالياً. اضغط على "إضافة قطعة" للبدء.</div>`;
        return;
    }

    container.innerHTML = state.plots.map((plot, pIdx) => {
        const plotLeads = state.leads.filter(l => l.plotId === plot.id);
        const pct = totalLeads ? Math.round((plotLeads.length / totalLeads) * 100) : 0;
        const accent = BRAND_COLORS[pIdx % BRAND_COLORS.length];

        const leadsHtml = plotLeads.length > 0
            ? plotLeads.map(lead => {
                const hasPhone = lead.phone && lead.phone.trim();
                const telDigits = normalizePhoneForWhatsApp(lead.phone);
                const isSent = sentLeadIds.has(lead.id);
                return `
                    <div class="flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100/90 transition group">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                                <p class="text-sm font-bold text-slate-800 truncate">${escapeHtml(lead.name)}</p>
                                ${isSent ? `<span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="تم إرسال رسالة الواتساب"></span>` : ''}
                            </div>
                            <p class="text-xs text-slate-500 font-mono" dir="ltr">${hasPhone ? escapeHtml(lead.phone) : 'غير متوفر'}</p>
                            ${lead.notes ? `<p class="text-[11px] text-[#6b458c] mt-0.5 truncate" title="${escapeHtml(lead.notes)}">📝 ${escapeHtml(lead.notes)}</p>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${hasPhone ? `
                                <a href="tel:+${telDigits}" class="w-7 h-7 rounded-lg bg-[#3f5a9f]/10 text-[#3f5a9f] hover:bg-[#3f5a9f] hover:text-white flex items-center justify-center transition" title="اتصال">
                                    <i data-lucide="phone" class="w-3.5 h-3.5"></i>
                                </a>
                                <a href="${buildWhatsAppUrl(lead.phone)}" target="_blank" rel="noopener noreferrer" onclick="markLeadAsSent('${lead.id}')" class="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center transition" title="إرسال رسالة واتساب جاهزة">
                                    <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                                </a>
                            ` : ''}
                            <button onclick="openLeadModal('${lead.id}')" class="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#0b5b6e] flex items-center justify-center transition cursor-pointer" title="تعديل">
                                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                            </button>
                            <button onclick="openConfirmModal('deleteLead', '${lead.id}')" class="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-[#7d2250] hover:border-[#7d2250]/30 flex items-center justify-center transition cursor-pointer" title="حذف">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('')
            : `<p class="text-xs text-slate-400 text-center py-4">لا يوجد مهتمون بهذه القطعة حالياً</p>`;

        return `
            <article class="bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden hover:shadow-md transition" style="border-top: 3px solid ${accent}">
                ${plotCoverHtml(plot, accent)}
                <div class="p-5 border-b border-slate-100 bg-slate-50/50 space-y-3">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <div class="flex items-center gap-2">
                                <span class="px-2.5 py-0.5 rounded-lg text-white text-xs font-extrabold" style="background-color: ${accent}">قطعة ${escapeHtml(plot.plotNumber)}</span>
                                <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">${plotLeads.length} مهتم (${pct}%)</span>
                            </div>
                            <h3 class="text-lg font-extrabold text-slate-900 mt-1.5">${escapeHtml(plot.area)}</h3>
                        </div>
                        <div class="flex items-center gap-1">
                            <button onclick="openPlotModal('${plot.id}')" class="p-1.5 rounded-lg text-slate-400 hover:text-[#0b5b6e] hover:bg-slate-200/60 transition cursor-pointer" title="تعديل بيانات القطعة">
                                <i data-lucide="settings-2" class="w-4 h-4"></i>
                            </button>
                            <button onclick="openConfirmModal('deletePlot', '${plot.id}')" class="p-1.5 rounded-lg text-slate-400 hover:text-[#7d2250] hover:bg-[#7d2250]/10 transition cursor-pointer" title="حذف القطعة">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                    <!-- Progress bar -->
                    <div class="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                        <div class="h-1.5 rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${accent}"></div>
                    </div>
                    <!-- Google Maps Link -->
                    <div class="flex items-center gap-2 pt-1">
                        ${plot.mapUrl ? `
                            <a href="${escapeHtml(plot.mapUrl)}" target="_blank" rel="noopener noreferrer" class="flex-1 inline-flex items-center justify-center gap-2 bg-white hover:bg-[#0b5b6e]/5 text-[#0b5b6e] border border-[#0b5b6e]/25 px-3 py-2 rounded-xl text-xs font-bold transition">
                                <i data-lucide="map-pin" class="w-3.5 h-3.5"></i>
                                <span>فتح الموقع على جوجل مابس</span>
                                <i data-lucide="external-link" class="w-3 h-3"></i>
                            </a>
                        ` : `
                            <span class="flex-1 text-center text-xs text-slate-400 py-2 bg-slate-100 rounded-xl">لا يوجد رابط خريطة</span>
                        `}
                        <button onclick="openLeadModal(null, '${plot.id}')" class="shrink-0 inline-flex items-center justify-center gap-1 text-white px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer hover:opacity-90" style="background-color: ${accent}" title="إضافة مهتم لهذه القطعة">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                            <span>مهتم</span>
                        </button>
                    </div>
                </div>
                <div class="p-4 space-y-2 flex-1">
                    ${leadsHtml}
                </div>
            </article>
        `;
    }).join('');
    lucide.createIcons();
}

function renderAllLeadsTable() {
    const tbody = document.getElementById('all-leads-tbody');
    const query = (document.getElementById('search-all').value || '').trim().toLowerCase();
    const filterVal = document.getElementById('filter-all-plot').value;

    const filtered = state.leads.filter(l => {
        if (filterVal === 'multi' && l.plotId !== 'multi') return false;
        if (filterVal !== 'all' && filterVal !== 'multi' && l.plotId !== filterVal) return false;
        if (!query) return true;
        const plot = state.plots.find(p => p.id === l.plotId);
        const haystack = `${l.name} ${l.phone} ${l.area} ${l.notes || ''} ${plot ? plot.plotNumber + ' ' + plot.area : 'مناطق متعددة'}`.toLowerCase();
        return haystack.includes(query);
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-slate-400 text-sm">لا توجد نتائج مطابقة للبحث</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((lead, idx) => {
        const plot = state.plots.find(p => p.id === lead.plotId);
        const hasPhone = lead.phone && lead.phone.trim();
        const telDigits = normalizePhoneForWhatsApp(lead.phone);
        const isSent = sentLeadIds.has(lead.id);
        return `
            <tr class="hover:bg-slate-50/80 transition">
                <td class="px-4 py-3 text-slate-400 font-semibold">${idx + 1}</td>
                <td class="px-4 py-3">
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-slate-900">${escapeHtml(lead.name)}</span>
                        ${isSent ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">✓ مُرسل</span>` : ''}
                    </div>
                </td>
                <td class="px-4 py-3">
                    ${hasPhone ? `
                        <div class="flex items-center gap-2">
                            <span class="font-mono text-xs text-slate-700" dir="ltr">${escapeHtml(lead.phone)}</span>
                            <a href="tel:+${telDigits}" class="text-[#3f5a9f] hover:bg-[#3f5a9f]/10 p-1 rounded-md transition" title="اتصال"><i data-lucide="phone" class="w-3.5 h-3.5"></i></a>
                            <a href="${buildWhatsAppUrl(lead.phone)}" target="_blank" rel="noopener noreferrer" onclick="markLeadAsSent('${lead.id}')" class="text-emerald-600 hover:bg-emerald-50 p-1 rounded-md transition" title="إرسال رسالة واتساب جاهزة"><i data-lucide="message-circle" class="w-3.5 h-3.5"></i></a>
                        </div>
                    ` : `<span class="text-xs text-slate-400">غير متوفر</span>`}
                </td>
                <td class="px-4 py-3">
                    ${plot
                        ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b5b6e]/10 text-[#0b5b6e] text-xs font-bold">قطعة ${escapeHtml(plot.plotNumber)} — ${escapeHtml(plot.area)}</span>`
                        : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#7d2250]/10 text-[#7d2250] text-xs font-bold">مناطق متعددة: ${escapeHtml(lead.area)}</span>`
                    }
                </td>
                <td class="px-4 py-3 text-xs text-slate-600 max-w-[180px] truncate" title="${escapeHtml(lead.notes || '')}">
                    ${lead.notes ? escapeHtml(lead.notes) : '<span class="text-slate-300">—</span>'}
                </td>
                <td class="px-4 py-3">
                    ${plot && plot.mapUrl
                        ? `<a href="${escapeHtml(plot.mapUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[#3f5a9f] hover:underline text-xs font-bold"><i data-lucide="map-pin" class="w-3.5 h-3.5"></i> فتح الخريطة</a>`
                        : `<span class="text-xs text-slate-400">—</span>`
                    }
                </td>
                <td class="px-4 py-3">
                    <div class="flex items-center justify-center gap-1.5">
                        <button onclick="openLeadModal('${lead.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-[#3f5a9f]/10 text-slate-700 hover:text-[#3f5a9f] transition cursor-pointer" title="تعديل"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                        <button onclick="openConfirmModal('deleteLead', '${lead.id}')" class="p-1.5 rounded-lg bg-[#7d2250]/5 hover:bg-[#7d2250]/15 text-[#7d2250] transition cursor-pointer" title="حذف"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
    lucide.createIcons();
}

function renderMultiAreaView() {
    const multiLeads = state.leads.filter(l => l.plotId === 'multi');
    const areas = [...new Set(multiLeads.map(l => l.area).filter(Boolean))];

    const filtersEl = document.getElementById('multi-area-filters');
    filtersEl.innerHTML =
        `<button onclick="setMultiFilter('all')" class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${currentMultiFilter === 'all' ? 'av-gradient text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">الكل (${multiLeads.length})</button>` +
        areas.map(area => {
            const count = multiLeads.filter(l => l.area === area).length;
            const active = currentMultiFilter === area;
            return `<button onclick="setMultiFilter('${escapeHtml(area)}')" class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${active ? 'bg-[#7d2250] text-white' : 'bg-[#7d2250]/10 text-[#7d2250] hover:bg-[#7d2250]/20'}">${escapeHtml(area)} (${count})</button>`;
        }).join('');

    const filtered = currentMultiFilter === 'all' ? multiLeads : multiLeads.filter(l => l.area === currentMultiFilter);
    const grid = document.getElementById('multi-leads-grid');

    if (filtered.length === 0) {
        grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-slate-400 border border-slate-200">لا يوجد مهتمون ضمن هذه المنطقة</div>`;
        return;
    }

    grid.innerHTML = filtered.map(lead => {
        const hasPhone = lead.phone && lead.phone.trim();
        const telDigits = normalizePhoneForWhatsApp(lead.phone);
        return `
            <div class="bg-white rounded-2xl p-4 border border-slate-200/80 border-r-4 border-r-[#7d2250] shadow-xs flex flex-col justify-between gap-3 hover:shadow-md transition">
                <div class="flex items-start justify-between gap-2">
                    <div>
                        <h4 class="font-extrabold text-slate-900 text-base">${escapeHtml(lead.name)}</h4>
                        <span class="inline-block mt-1 px-2.5 py-0.5 rounded-lg bg-[#7d2250]/10 text-[#7d2250] text-xs font-bold">${escapeHtml(lead.area)}</span>
                        ${lead.notes ? `<p class="text-xs text-[#6b458c] mt-1.5">📝 ${escapeHtml(lead.notes)}</p>` : ''}
                    </div>
                    <div class="flex items-center gap-1">
                        <button onclick="openLeadModal('${lead.id}')" class="p-1.5 rounded-lg text-slate-400 hover:text-[#3f5a9f] hover:bg-slate-100 transition cursor-pointer"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                        <button onclick="openConfirmModal('deleteLead', '${lead.id}')" class="p-1.5 rounded-lg text-slate-400 hover:text-[#7d2250] hover:bg-[#7d2250]/10 transition cursor-pointer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                    </div>
                </div>
                <div class="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span class="font-mono text-xs text-slate-600" dir="ltr">${hasPhone ? escapeHtml(lead.phone) : 'غير متوفر'}</span>
                    ${hasPhone ? `
                        <div class="flex items-center gap-1.5">
                            <a href="tel:+${telDigits}" class="px-2.5 py-1 rounded-lg bg-[#3f5a9f]/10 text-[#3f5a9f] hover:bg-[#3f5a9f] hover:text-white text-xs font-bold flex items-center gap-1 transition"><i data-lucide="phone" class="w-3 h-3"></i> اتصال</a>
                            <a href="${buildWhatsAppUrl(lead.phone)}" target="_blank" rel="noopener noreferrer" onclick="markLeadAsSent('${lead.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold flex items-center gap-1 transition"><i data-lucide="message-circle" class="w-3 h-3"></i> واتساب</a>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
    lucide.createIcons();
}

function setMultiFilter(area) {
    currentMultiFilter = area;
    renderMultiAreaView();
}

function switchTab(tab) {
    ['plots', 'all', 'multi'].forEach(t => {
        document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab);
        const btn = document.getElementById(`tab-btn-${t}`);
        if (t === tab) {
            btn.classList.add('tab-active');
            btn.classList.remove('text-slate-600', 'hover:bg-slate-100');
        } else {
            btn.classList.remove('tab-active');
            btn.classList.add('text-slate-600', 'hover:bg-slate-100');
        }
    });
    lucide.createIcons();
}

// ============================================================
// CRUD MODALS
// ============================================================
function openLeadModal(leadId = null, defaultPlotId = null) {
    populateDropdowns();
    const formTitle = document.getElementById('lead-modal-title');
    if (leadId) {
        const lead = state.leads.find(l => l.id === leadId);
        if (!lead) return;
        formTitle.textContent = 'تعديل بيانات المهتم';
        document.getElementById('lead-id').value = lead.id;
        document.getElementById('lead-name').value = lead.name;
        document.getElementById('lead-phone').value = lead.phone || '';
        document.getElementById('lead-plot').value = lead.plotId;
        document.getElementById('lead-area').value = lead.area || '';
        document.getElementById('lead-notes').value = lead.notes || '';
    } else {
        formTitle.textContent = 'إضافة مهتم جديد';
        document.getElementById('lead-id').value = '';
        document.getElementById('lead-name').value = '';
        document.getElementById('lead-phone').value = '';
        document.getElementById('lead-plot').value = defaultPlotId || (state.plots[0] ? state.plots[0].id : 'multi');
        document.getElementById('lead-area').value = '';
        document.getElementById('lead-notes').value = '';
    }
    toggleLeadAreaField();
    const modal = document.getElementById('lead-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeLeadModal() {
    const modal = document.getElementById('lead-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function toggleLeadAreaField() {
    const isMulti = document.getElementById('lead-plot').value === 'multi';
    document.getElementById('lead-area-container').classList.toggle('hidden', !isMulti);
    document.getElementById('lead-area').required = isMulti;
}

function saveLeadForm(e) {
    e.preventDefault();
    const id = document.getElementById('lead-id').value;
    const name = document.getElementById('lead-name').value.trim();
    const phone = document.getElementById('lead-phone').value.trim();
    const plotId = document.getElementById('lead-plot').value;
    const notes = document.getElementById('lead-notes').value.trim();
    const plot = state.plots.find(p => p.id === plotId);
    const area = plotId === 'multi' ? document.getElementById('lead-area').value.trim() : (plot ? plot.area : '');

    if (!name) return;

    if (id) {
        const idx = state.leads.findIndex(l => l.id === id);
        if (idx !== -1) state.leads[idx] = { id, name, phone, plotId, area, notes };
        showToast('تم تحديث بيانات المهتم وحفظها تلقائياً ✓');
    } else {
        state.leads.unshift({ id: 'l-' + Date.now(), name, phone, plotId, area, notes });
        showToast('تمت إضافة المهتم وحفظه تلقائياً ✓');
    }

    saveState();
    closeLeadModal();
    renderAll();
}

function openPlotModal(plotId = null) {
    const title = document.getElementById('plot-modal-title');
    if (plotId) {
        const plot = state.plots.find(p => p.id === plotId);
        if (!plot) return;
        title.textContent = 'تعديل بيانات القطعة';
        document.getElementById('plot-id').value = plot.id;
        document.getElementById('plot-number').value = plot.plotNumber;
        document.getElementById('plot-area').value = plot.area;
        document.getElementById('plot-map').value = plot.mapUrl || '';
    } else {
        title.textContent = 'إضافة قطعة / موقع جديد';
        document.getElementById('plot-id').value = '';
        document.getElementById('plot-number').value = '';
        document.getElementById('plot-area').value = '';
        document.getElementById('plot-map').value = '';
    }
    setPlotImages(plotId ? state.plots.find(p => p.id === plotId).images || [] : []);
    const modal = document.getElementById('plot-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closePlotModal() {
    const modal = document.getElementById('plot-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function savePlotForm(e) {
    e.preventDefault();
    const id = document.getElementById('plot-id').value;
    const plotNumber = document.getElementById('plot-number').value.trim();
    const area = document.getElementById('plot-area').value.trim();
    const mapUrl = document.getElementById('plot-map').value.trim();

    if (!plotNumber || !area) return;

    if (id) {
        const idx = state.plots.findIndex(p => p.id === id);
        if (idx !== -1) state.plots[idx] = { id, plotNumber, area, mapUrl, images: [...plotImages] };
        state.leads.forEach(l => { if (l.plotId === id) l.area = area; });
        showToast('تم تحديث بيانات القطعة وحفظها تلقائياً ✓');
    } else {
        state.plots.push({ id: 'p-' + Date.now(), plotNumber, area, mapUrl, images: [...plotImages] });
        showToast('تمت إضافة القطعة الجديدة وحفظها تلقائياً ✓');
    }

    saveState();
    closePlotModal();
    renderAll();
}

// ============================================================
// BULK WHATSAPP MODAL
// ============================================================
function openBulkWhatsAppModal() {
    populateDropdowns();
    renderBulkWhatsAppList();
    const modal = document.getElementById('bulk-wa-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    lucide.createIcons();
}

function closeBulkWhatsAppModal() {
    const modal = document.getElementById('bulk-wa-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function markLeadAsSent(leadId) {
    sentLeadIds.add(leadId);
    saveSentLeadIds();
    renderPlotsGrid();
    renderAllLeadsTable();
    if (!document.getElementById('bulk-wa-modal').classList.contains('hidden')) {
        renderBulkWhatsAppList();
    }
}

function resetSentStatus() {
    sentLeadIds.clear();
    saveSentLeadIds();
    renderBulkWhatsAppList();
    renderPlotsGrid();
    renderAllLeadsTable();
    showToast('تمت إعادة تعيين حالة الإرسال وحفظها تلقائياً');
}

function renderBulkWhatsAppList() {
    const listEl = document.getElementById('bulk-wa-list');
    const filterVal = document.getElementById('bulk-wa-filter').value;

    const eligible = state.leads.filter(l => {
        if (!l.phone || !l.phone.trim()) return false;
        if (filterVal === 'multi') return l.plotId === 'multi';
        if (filterVal !== 'all') return l.plotId === filterVal;
        return true;
    });

    const sentCount = eligible.filter(l => sentLeadIds.has(l.id)).length;
    const totalCount = eligible.length;
    const pct = totalCount ? Math.round((sentCount / totalCount) * 100) : 0;

    document.getElementById('bulk-wa-progress-text').textContent = `${sentCount} / ${totalCount} (${pct}%)`;
    document.getElementById('bulk-wa-progress-bar').style.width = `${pct}%`;

    if (eligible.length === 0) {
        listEl.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">لا يوجد مهتمون بأرقام هواتف ضمن هذا الفلتر</div>`;
        return;
    }

    listEl.innerHTML = eligible.map(lead => {
        const isSent = sentLeadIds.has(lead.id);
        const plot = state.plots.find(p => p.id === lead.plotId);
        const label = plot ? `قطعة ${plot.plotNumber} - ${plot.area}` : `مناطق متعددة - ${lead.area}`;
        return `
            <div class="flex items-center justify-between gap-3 p-3 rounded-xl border transition ${isSent ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white border-slate-200 hover:bg-slate-50'}">
                <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-bold text-slate-900 text-sm truncate">${escapeHtml(lead.name)}</span>
                        ${isSent ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">✓ تم الإرسال</span>` : ''}
                    </div>
                    <div class="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span class="font-mono" dir="ltr">${escapeHtml(lead.phone)}</span>
                        <span>•</span>
                        <span class="truncate">${escapeHtml(label)}</span>
                    </div>
                </div>
                <a href="${buildWhatsAppUrl(lead.phone)}" target="_blank" rel="noopener noreferrer" onclick="markLeadAsSent('${lead.id}')" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-xs ${isSent ? 'bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}">
                    <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                    <span>${isSent ? 'إعادة الإرسال' : 'إرسال واتساب'}</span>
                </a>
            </div>
        `;
    }).join('');
    lucide.createIcons();
}

// ============================================================
// CONFIRM MODAL & CSV EXPORT
// ============================================================
function openConfirmModal(type, id = null) {
    pendingConfirmAction = { type, id };
    const title = document.getElementById('confirm-title');
    const msg = document.getElementById('confirm-message');
    if (type === 'reset') {
        title.textContent = 'استعادة البيانات الأصلية';
        msg.textContent = 'سيتم حذف أي تعديلات محلية والعودة إلى بيانات ملف الإكسل FINAL.xlsx الأصلية.';
    } else if (type === 'deleteLead') {
        title.textContent = 'حذف المهتم';
        msg.textContent = 'هل أنت متأكد من حذف هذا المهتم من القائمة؟';
    } else if (type === 'deletePlot') {
        title.textContent = 'حذف القطعة';
        msg.textContent = 'سيتم حذف القطعة ونقل المهتمين المرتبطين بها إلى قائمة مناطق متعددة.';
    }
    const modal = document.getElementById('confirm-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    pendingConfirmAction = null;
}

function executeConfirmAction() {
    if (!pendingConfirmAction) return;
    const { type, id } = pendingConfirmAction;
    if (type === 'reset') {
        state = JSON.parse(JSON.stringify(INITIAL_DATA));
        saveState();
        showToast('تمت استعادة البيانات الأصلية وحفظها تلقائياً ✓');
    } else if (type === 'deleteLead') {
        state.leads = state.leads.filter(l => l.id !== id);
        saveState();
        showToast('تم حذف المهتم وحفظ التغييرات تلقائياً ✓');
    } else if (type === 'deletePlot') {
        state.plots = state.plots.filter(p => p.id !== id);
        state.leads.forEach(l => {
            if (l.plotId === id) l.plotId = 'multi';
        });
        saveState();
        showToast('تم حذف القطعة وحفظ التغييرات تلقائياً ✓');
    }
    closeConfirmModal();
    renderAll();
}

function exportToCSV() {
    const headers = ['الاسم', 'رقم الهاتف', 'الفئة', 'رقم القطعة', 'المنطقة', 'الملاحظات', 'رابط جوجل مابس'];
    const rows = state.leads.map(l => {
        const plot = state.plots.find(p => p.id === l.plotId);
        return [
            l.name,
            l.phone ? normalizePhoneForWhatsApp(l.phone) : '',
            plot ? 'قطعة محددة' : 'مناطق متعددة',
            plot ? plot.plotNumber : '',
            l.area,
            l.notes || '',
            plot ? plot.mapUrl : ''
        ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amman_vision_real_estate_leads.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تصدير ملف CSV بنجاح');
}

// ============================================================
// INIT
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
    const waInput = document.getElementById('wa-message-input');
    if (waInput) waInput.value = waMessage;
    triggerAutoSaveIndicator(false);
    renderAll();
});
