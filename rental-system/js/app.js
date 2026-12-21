/**
 * Application logic: state, calculations, rendering, filters, Excel import/export and event handlers.
 */

const MONTHS_AR = [
  'يناير (1)', 'فبراير (2)', 'مارس (3)', 'أبريل (4)',
  'مايو (5)', 'يونيو (6)', 'يوليو (7)', 'أغسطس (8)',
  'سبتمبر (9)', 'أكتوبر (10)', 'نوفمبر (11)', 'ديسمبر (12)'
];
const MONTHS_EN = [
  'January', 'February', 'March', 'April',
  'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'
];

// 2. APPLICATION STATE (In-Memory + Cloud Firestore Sync)
let currentLang = 'ar';
let records = JSON.parse(JSON.stringify(INITIAL_RECORDS));
let sentAlertsLog = {};
let currentTab = 'overview';
let tableQuickFilter = 'ALL';
let pendingImportedRows = [];
let barChartInstance = null;
let doughnutChartInstance = null;

// 3. DATE & UTILITY HELPERS
function getTodayLocalISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getReferenceDate() {
  const el = document.getElementById('ref-date-input');
  const val = el && el.value ? el.value : getTodayLocalISO();
  const parts = val.split('-').map(Number);
  if (parts.length === 3 && !isNaN(parts[0])) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseISODate(dateStr) {
  if (!dateStr) return null;
  const clean = String(dateStr).trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function getRemainingDays(dueDateStr) {
  const due = parseISODate(dueDateStr);
  if (!due) return 999;
  const ref = getReferenceDate();
  const diffMs = due.getTime() - ref.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function getPaymentBadgeInfo(rec) {
  if (rec.status === 'Paid') {
    return {
      code: 'PAID',
      label: currentLang === 'ar' ? 'مدفوع (Paid)' : 'Paid',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      rowClass: 'bg-emerald-50/20'
    };
  }
  const days = getRemainingDays(rec.dueDate);
  if (days < 0) {
    return {
      code: 'OVERDUE',
      label: currentLang === 'ar' ? `متأخرة (${Math.abs(days)} يوم)` : `Overdue (${Math.abs(days)}d)`,
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
      rowClass: 'bg-rose-50/50'
    };
  }
  if (days <= 7) {
    return {
      code: 'URGENT',
      label: currentLang === 'ar' ? `عاجل (${days} أيام)` : `Urgent (${days}d)`,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      rowClass: 'bg-amber-50/40'
    };
  }
  if (days <= 30) {
    return {
      code: 'WARNING',
      label: currentLang === 'ar' ? `قريبة (${days} يوم)` : `Upcoming (${days}d)`,
      badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-300',
      rowClass: 'bg-yellow-50/30'
    };
  }
  return {
    code: 'NORMAL',
    label: currentLang === 'ar' ? 'طبيعي (قيد الانتظار)' : 'Normal (Pending)',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    rowClass: ''
  };
}

function formatCurrency(num) {
  const val = Number(num) || 0;
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' JOD';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  const bg = type === 'success' ? 'bg-emerald-700' : type === 'error' ? 'bg-rose-700' : 'bg-[#4B3F72]';
  el.className = `${bg} text-white px-4 py-3 rounded-xl shadow-lg text-xs font-bold transition-all duration-300`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// 4. CLOUD SYNC BRIDGE (Connected to Firebase Module below when available)
window.cloudBridge = {
  saveRecord: async () => {},
  deleteRecord: async () => {},
  saveAllRecords: async () => {},
  saveSettings: async () => {}
};

function setCloudBadge(state) {
  const dot = document.getElementById('cloud-sync-dot');
  const txt = document.getElementById('cloud-sync-text');
  const pill = document.getElementById('cloud-sync-pill');
  if (!dot || !txt || !pill) return;

  if (state === 'saving') {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping';
    txt.textContent = currentLang === 'ar' ? 'جاري الحفظ...' : 'Saving...';
  } else if (state === 'connected') {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500';
    txt.textContent = currentLang === 'ar' ? 'متصل بالسحابة' : 'Cloud Synced';
    pill.className = 'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition';
  } else {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-sky-500';
    txt.textContent = currentLang === 'ar' ? 'جاهز (جلسة نشطة)' : 'Active Session';
    pill.className = 'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 transition';
  }
}

function openCloudConfigModal() {
  document.getElementById('cloud-modal').classList.remove('hidden');
}

// 5. ACCESS (shared login with the leads dashboard: see ../shared/auth.js)
const requireAdminAuth = requireLogin;
guardWithLogin(['saveRecordForm', 'savePhoneModal', 'confirmDeleteRecord']);

function updateAuthButton() {
  const btn = document.getElementById('auth-btn');
  if (!btn) return;
  const loggedIn = isLoggedIn();
  const ar = currentLang === 'ar';
  btn.className = 'flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition shadow-sm ' + (loggedIn
    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
    : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100');
  document.getElementById('auth-btn-icon').textContent = loggedIn ? '🔓' : '🔒';
  document.getElementById('auth-btn-text').textContent = loggedIn
    ? (ar ? 'تسجيل الخروج' : 'Log out')
    : (ar ? 'تسجيل الدخول (مقفل)' : 'Log in (Locked)');
}

function handleAuthButtonClick() {
  if (isLoggedIn()) logout();
  else requireLogin(() => {});
}

onAuthChange(updateAuthButton);

// 6. TAB SWITCHING & REFERENCE DATE
function switchTab(tabName) {
  currentTab = tabName;
  ['overview', 'monthly', 'table', 'upcoming', 'import'].forEach(t => {
    const view = document.getElementById(`view-${t}`);
    const btn = document.getElementById(`tab-${t}`);
    if (view) view.classList.toggle('hidden', t !== tabName);
    if (btn) {
      btn.className = t === tabName
        ? 'nav-tab px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition bg-[#4B3F72] text-white shadow-sm'
        : 'nav-tab px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition text-slate-600 hover:bg-purple-100/60';
    }
  });
  refreshAllViews();
}

function applyRefDatePreset(val) {
  if (!val) return;
  const input = document.getElementById('ref-date-input');
  input.value = val === 'TODAY' ? getTodayLocalISO() : val;
  refreshAllViews();
}

function toggleLanguage() {
  currentLang = currentLang === 'ar' ? 'en' : 'ar';
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = currentLang;
  document.getElementById('btn-lang').textContent = currentLang === 'ar' ? 'English' : 'العربية';
  updateAuthButton();
  refreshAllViews();
}

// 7. FILTERED RECORDS BY SELECTED YEAR
function getYearFilteredRecords() {
  const yearFilter = document.getElementById('overview-year-filter')?.value || '2027';
  if (yearFilter === 'ALL') return records;
  return records.filter(r => {
    const d = parseISODate(r.dueDate);
    if (!d) return true;
    // Include late Dec 2026 rows that belong to the 2027 schedule or match year
    if (yearFilter === '2027' && r.dueDate === '2026-12-31') return true;
    return String(d.getFullYear()) === yearFilter;
  });
}

function populateYearFilterOptions() {
  const sel = document.getElementById('overview-year-filter');
  if (!sel) return;
  const currentVal = sel.value || '2027';
  const years = new Set(['2027']);
  records.forEach(r => {
    const d = parseISODate(r.dueDate);
    if (d && d.getFullYear() >= 2027) years.add(String(d.getFullYear()));
  });
  sel.innerHTML = Array.from(years).sort().map(y => `<option value="${y}">${y}</option>`).join('') +
    `<option value="ALL">${currentLang === 'ar' ? 'جميع السنوات (الكل)' : 'All Years'}</option>`;
  sel.value = Array.from(sel.options).some(o => o.value === currentVal) ? currentVal : '2027';
}

// 8. RENDER OVERVIEW & CHARTS
function renderOverview() {
  const list = getYearFilteredRecords();
  let totalAmt = 0, paidAmt = 0, paidCnt = 0, unpaidAmt = 0, unpaidCnt = 0, upcomingAmt = 0, upcomingCnt = 0;
  const projects = new Set();
  const companies = new Set();
  const plots = new Set();

  list.forEach(r => {
    const amt = Number(r.amount) || 0;
    totalAmt += amt;
    if (r.project) projects.add(r.project.trim());
    if (r.company) companies.add(r.company.trim());
    if (r.plot && r.plot !== '-') plots.add(r.plot.trim());

    if (r.status === 'Paid') {
      paidAmt += amt;
      paidCnt++;
    } else {
      unpaidAmt += amt;
      unpaidCnt++;
      const days = getRemainingDays(r.dueDate);
      if (days <= 30) {
        upcomingAmt += amt;
        upcomingCnt++;
      }
    }
  });

  document.getElementById('kpi-total-amount').textContent = formatCurrency(totalAmt);
  document.getElementById('kpi-total-count').textContent = `${list.length} دفعة إيجار مسجلة`;
  document.getElementById('kpi-collected-amount').textContent = formatCurrency(paidAmt);
  document.getElementById('kpi-collected-count').textContent = `${paidCnt} دفعات محصلة`;
  document.getElementById('kpi-pending-amount').textContent = formatCurrency(unpaidAmt);
  document.getElementById('kpi-pending-count').textContent = `${unpaidCnt} دفعات معلقة`;
  document.getElementById('kpi-upcoming-amount').textContent = formatCurrency(upcomingAmt);
  document.getElementById('kpi-upcoming-count').textContent = `${upcomingCnt} دفعات تتطلب المتابعة`;
  document.getElementById('badge-upcoming-count').textContent = upcomingCnt;

  document.getElementById('kpi-projects-count').textContent = projects.size;
  document.getElementById('kpi-companies-count').textContent = companies.size;
  document.getElementById('kpi-plots-count').textContent = plots.size;

  const pct = totalAmt > 0 ? Math.round((paidAmt / totalAmt) * 100) : 0;
  document.getElementById('kpi-collection-bar').style.width = `${pct}%`;
  document.getElementById('kpi-collection-pct').textContent = `نسبة التحصيل: ${pct}%`;

  // Monthly Aggregation (1..12)
  const monthStats = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    count: 0,
    total: 0,
    paid: 0,
    unpaid: 0
  }));

  list.forEach(r => {
    const d = parseISODate(r.dueDate);
    if (!d) return;
    const mIdx = d.getMonth();
    const amt = Number(r.amount) || 0;
    monthStats[mIdx].count++;
    monthStats[mIdx].total += amt;
    if (r.status === 'Paid') monthStats[mIdx].paid += amt;
    else monthStats[mIdx].unpaid += amt;
  });

  // Render Annual Summary Table
  const tbody = document.getElementById('annual-summary-tbody');
  if (tbody) {
    tbody.innerHTML = monthStats.map(st => `
      <tr class="hover:bg-purple-50/40 transition">
        <td class="py-2.5 px-4 font-bold text-slate-800">${MONTHS_AR[st.month - 1]}</td>
        <td class="py-2.5 px-4 font-semibold text-slate-600">${st.count}</td>
        <td class="py-2.5 px-4 font-extrabold text-[#4B3F72]" dir="ltr">${formatCurrency(st.total)}</td>
        <td class="py-2.5 px-4 font-bold text-emerald-700" dir="ltr">${formatCurrency(st.paid)}</td>
        <td class="py-2.5 px-4 font-bold text-[#8B1E4F]" dir="ltr">${formatCurrency(st.unpaid)}</td>
        <td class="py-2.5 px-4">
          <button onclick="openMonthInAnalysis(${st.month})" class="text-xs font-bold text-[#0B4F6C] hover:underline">عرض التفاصيل ←</button>
        </td>
      </tr>
    `).join('');
  }

  renderCharts(list, monthStats);
}

function openMonthInAnalysis(m) {
  const sel = document.getElementById('monthly-select');
  if (sel) sel.value = String(m);
  switchTab('monthly');
}

function renderCharts(list, monthStats) {
  if (typeof Chart === 'undefined') return;

  const labels = currentLang === 'ar' ? MONTHS_AR : MONTHS_EN;
  const paidSeries = monthStats.map(s => s.paid);
  const unpaidSeries = monthStats.map(s => s.unpaid);

  const barCtx = document.getElementById('monthlyBarChart');
  if (barCtx) {
    if (barChartInstance) barChartInstance.destroy();
    barChartInstance = new Chart(barCtx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'المحصّل (JOD)',
            data: paidSeries,
            backgroundColor: '#0B4F6C',
            borderRadius: 6
          },
          {
            label: 'المتبقي (JOD)',
            data: unpaidSeries,
            backgroundColor: '#8B1E4F',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true }
        },
        plugins: {
          legend: { position: 'top' }
        }
      }
    });
  }

  // Top 6 Companies Doughnut
  const compMap = {};
  list.forEach(r => {
    const name = r.company || 'أخرى';
    compMap[name] = (compMap[name] || 0) + (Number(r.amount) || 0);
  });
  const top6 = Object.entries(compMap).sort((a, b) => b[1] - a[1]).slice(0, 6);

  const dCtx = document.getElementById('topCompaniesChart');
  if (dCtx) {
    if (doughnutChartInstance) doughnutChartInstance.destroy();
    doughnutChartInstance = new Chart(dCtx, {
      type: 'doughnut',
      data: {
        labels: top6.map(x => x[0].slice(0, 24)),
        datasets: [{
          data: top6.map(x => x[1]),
          backgroundColor: ['#0B4F6C', '#4B3F72', '#8B1E4F', '#2E8B57', '#D97706', '#6366F1'],
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
        }
      }
    });
  }
}

// 9. RENDER MONTHLY ANALYSIS
function initMonthDropdowns() {
  const mSel = document.getElementById('monthly-select');
  const tSel = document.getElementById('table-month-filter');
  if (mSel && mSel.options.length === 0) {
    mSel.innerHTML = MONTHS_AR.map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
  }
  if (tSel && tSel.options.length <= 1) {
    tSel.innerHTML = `<option value="ALL">جميع الأشهر (يناير – ديسمبر)</option>` +
      MONTHS_AR.map((name, i) => `<option value="${i + 1}">${name}</option>`).join('');
  }
}

function renderMonthlyView() {
  initMonthDropdowns();
  const selectedMonth = Number(document.getElementById('monthly-select')?.value || 1);
  const sortBy = document.getElementById('monthly-sort')?.value || 'dueDate';
  const baseList = getYearFilteredRecords();

  let filtered = baseList.filter(r => {
    const d = parseISODate(r.dueDate);
    return d && (d.getMonth() + 1) === selectedMonth;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'amount') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
    if (sortBy === 'company') return (a.company || '').localeCompare(b.company || '', 'ar');
    if (sortBy === 'project') return (a.project || '').localeCompare(b.project || '', 'ar');
    if (sortBy === 'plot') return (a.plot || '').localeCompare(b.plot || '', 'ar');
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });

  let mTotal = 0, mPaid = 0, mUnpaid = 0;
  filtered.forEach(r => {
    const amt = Number(r.amount) || 0;
    mTotal += amt;
    if (r.status === 'Paid') mPaid += amt;
    else mUnpaid += amt;
  });

  document.getElementById('monthly-total-kpi').textContent = formatCurrency(mTotal);
  document.getElementById('monthly-paid-kpi').textContent = formatCurrency(mPaid);
  document.getElementById('monthly-unpaid-kpi').textContent = formatCurrency(mUnpaid);
  document.getElementById('monthly-table-heading').textContent = `دفعات شهر ${MONTHS_AR[selectedMonth - 1]} (${filtered.length} دفعة)`;

  const tbody = document.getElementById('monthly-tbody');
  if (!tbody) return;
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-8 text-center text-slate-400 font-bold">لا توجد دفعات مستحقة في هذا الشهر</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const info = getPaymentBadgeInfo(r);
    const days = getRemainingDays(r.dueDate);
    return `
      <tr class="${info.rowClass} hover:bg-purple-50/40 transition">
        <td class="py-3 px-3 font-bold text-slate-800">${escapeHtml(r.company)}</td>
        <td class="py-3 px-3 text-slate-700">${escapeHtml(r.project)}</td>
        <td class="py-3 px-3 font-semibold text-slate-600">${escapeHtml(r.plot)}</td>
        <td class="py-3 px-3">${renderPhoneCell(r)}</td>
        <td class="py-3 px-3 font-bold text-slate-700" dir="ltr">${escapeHtml(r.dueDate)}</td>
        <td class="py-3 px-3 font-extrabold ${days < 0 && r.status !== 'Paid' ? 'text-rose-700' : 'text-slate-700'}">${r.status === 'Paid' ? '—' : days + ' يوم'}</td>
        <td class="py-3 px-3 font-extrabold text-[#4B3F72]" dir="ltr">${formatCurrency(r.amount)}</td>
        <td class="py-3 px-3">
          <button onclick="toggleRecordPaidStatus(${r.id})" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${info.badgeClass} hover:opacity-80 transition">
            ${info.label}
          </button>
        </td>
        <td class="py-3 px-3">
          <button onclick="openEditRecordModal(${r.id})" class="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-100 text-[#4B3F72] hover:bg-purple-200 transition">✏️ تعديل</button>
        </td>
      </tr>
    `;
  }).join('');
}

// 10. RENDER DETAILED TABLE
function setTableQuickFilter(code) {
  tableQuickFilter = code;
  document.querySelectorAll('.qfilter-btn').forEach(btn => {
    btn.classList.remove('ring-2', 'ring-offset-1', 'ring-[#4B3F72]');
  });
  const activeBtn = document.getElementById(`qfilter-${code}`);
  if (activeBtn) activeBtn.classList.add('ring-2', 'ring-offset-1', 'ring-[#4B3F72]');
  renderDetailedTable();
}

function renderPhoneCell(r) {
  if (r.contact && r.contact.trim()) {
    return `
      <div class="flex items-center gap-1.5">
        <a href="tel:${escapeHtml(r.contact)}" class="text-xs font-bold text-[#0B4F6C] hover:underline" dir="ltr">${escapeHtml(r.contact)}</a>
        ${hasWhatsAppNumber(r) ? `<a href="${buildRentalWhatsAppUrl(r)}" target="_blank" rel="noopener" title="إرسال واتساب" class="px-1.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition">💬</a>` : ''}
        <button onclick="openPhoneModal(${r.id})" title="تعديل الرقم" class="text-[11px] text-slate-400 hover:text-[#4B3F72]">✏️</button>
      </div>
    `;
  }
  return `
    <button onclick="openPhoneModal(${r.id})" class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-purple-100 hover:text-[#4B3F72] transition">
      + إضافة رقم
    </button>
  `;
}

function renderDetailedTable() {
  initMonthDropdowns();
  const query = (document.getElementById('table-search')?.value || '').trim().toLowerCase();
  const monthFilter = document.getElementById('table-month-filter')?.value || 'ALL';
  const sortBy = document.getElementById('table-sort-by')?.value || 'dueDateAsc';

  let list = getYearFilteredRecords().filter(r => {
    const info = getPaymentBadgeInfo(r);
    if (tableQuickFilter !== 'ALL' && info.code !== tableQuickFilter) return false;
    if (monthFilter !== 'ALL') {
      const d = parseISODate(r.dueDate);
      if (!d || String(d.getMonth() + 1) !== monthFilter) return false;
    }
    if (query) {
      const hay = `${r.company} ${r.project} ${r.plot} ${r.contact}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (sortBy === 'dueDateDesc') return (b.dueDate || '').localeCompare(a.dueDate || '');
    if (sortBy === 'amountDesc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
    if (sortBy === 'companyAsc') return (a.company || '').localeCompare(b.company || '', 'ar');
    if (sortBy === 'projectAsc') return (a.project || '').localeCompare(b.project || '', 'ar');
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });

  const sumFiltered = list.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  const sumEl = document.getElementById('table-filtered-summary');
  if (sumEl) sumEl.textContent = `النتائج: ${list.length} عقد | الإجمالي: ${formatCurrency(sumFiltered)}`;

  const tbody = document.getElementById('detailed-tbody');
  if (!tbody) return;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="py-10 text-center text-slate-400 font-bold">لا توجد نتائج مطابقة لخيارات البحث الحالية</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map((r, idx) => {
    const info = getPaymentBadgeInfo(r);
    const days = getRemainingDays(r.dueDate);
    const d = parseISODate(r.dueDate);
    const monthLabel = d ? MONTHS_AR[d.getMonth()] : '—';
    return `
      <tr class="${info.rowClass} hover:bg-purple-50/40 transition">
        <td class="py-3 px-3 text-xs font-bold text-slate-400">${idx + 1}</td>
        <td class="py-3 px-3 font-bold text-slate-800">${escapeHtml(r.company)}</td>
        <td class="py-3 px-3 text-slate-700">${escapeHtml(r.project)}</td>
        <td class="py-3 px-3 font-semibold text-slate-600">${escapeHtml(r.plot)}</td>
        <td class="py-3 px-3">${renderPhoneCell(r)}</td>
        <td class="py-3 px-3 font-extrabold text-[#4B3F72]" dir="ltr">${formatCurrency(r.amount)}</td>
        <td class="py-3 px-3 font-bold text-slate-700" dir="ltr">${escapeHtml(r.dueDate)}</td>
        <td class="py-3 px-3 text-xs font-bold text-slate-600">${monthLabel}</td>
        <td class="py-3 px-3 font-extrabold ${days < 0 && r.status !== 'Paid' ? 'text-rose-700' : 'text-slate-700'}">
          ${r.status === 'Paid' ? 'تم التحصيل' : days + ' يوم'}
        </td>
        <td class="py-3 px-3">
          <button onclick="toggleRecordPaidStatus(${r.id})" title="اضغط لتغيير حالة الدفع" class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${info.badgeClass} hover:opacity-80 transition">
            ${info.label}
          </button>
        </td>
        <td class="py-3 px-3 text-center">
          <button onclick="openEditRecordModal(${r.id})" class="px-3 py-1 rounded-lg text-xs font-bold bg-purple-100 text-[#4B3F72] hover:bg-purple-200 transition">
            ✏️ تعديل
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// 11. RENDER UPCOMING & OVERDUE PRIORITY CARDS
function renderUpcomingView() {
  const grid = document.getElementById('upcoming-cards-grid');
  if (!grid) return;

  const unpaid = getYearFilteredRecords()
    .filter(r => r.status !== 'Paid')
    .map(r => ({ ...r, remDays: getRemainingDays(r.dueDate) }))
    .sort((a, b) => a.remDays - b.remDays);

  grid.innerHTML = unpaid.map(r => {
    const info = getPaymentBadgeInfo(r);
    const borderClass = r.remDays < 0
      ? 'border-rose-300 bg-rose-50/40'
      : r.remDays <= 7
        ? 'border-amber-300 bg-amber-50/40'
        : r.remDays <= 30
          ? 'border-yellow-300 bg-yellow-50/30'
          : 'border-slate-200 bg-white';

    return `
      <div class="rounded-2xl p-5 border ${borderClass} card-shadow flex flex-col justify-between space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${info.badgeClass} mb-1.5">
              ${info.label}
            </span>
            <h4 class="text-sm font-extrabold text-slate-900">${escapeHtml(r.company)}</h4>
            <p class="text-xs text-slate-600 mt-0.5">${escapeHtml(r.project)}</p>
          </div>
          <button onclick="openEditRecordModal(${r.id})" class="p-1.5 rounded-lg bg-white border border-slate-200 text-xs hover:bg-purple-50">✏️</button>
        </div>

        <div class="grid grid-cols-2 gap-2 text-xs bg-white/80 p-3 rounded-xl border border-slate-100">
          <div>
            <span class="text-slate-400 block">بدل الإيجار</span>
            <span class="font-extrabold text-[#4B3F72]" dir="ltr">${formatCurrency(r.amount)}</span>
          </div>
          <div>
            <span class="text-slate-400 block">تاريخ الاستحقاق</span>
            <span class="font-bold text-slate-800" dir="ltr">${escapeHtml(r.dueDate)}</span>
          </div>
          <div>
            <span class="text-slate-400 block">رقم القطعة</span>
            <span class="font-semibold text-slate-700">${escapeHtml(r.plot)}</span>
          </div>
          <div>
            <span class="text-slate-400 block">رقم التواصل</span>
            ${renderPhoneCell(r)}
          </div>
        </div>

        <div class="flex items-center gap-2 pt-1">
          <button onclick="toggleRecordPaidStatus(${r.id})" class="flex-1 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition">
            ✅ تسجيل كمدفوع
          </button>
          ${hasWhatsAppNumber(r) ? `<a href="${buildRentalWhatsAppUrl(r)}" target="_blank" rel="noopener" class="px-3 py-2 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:bg-[#1da851] transition">💬 واتساب</a>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

// 12. ADD / EDIT / DELETE / PHONE / STATUS MUTATIONS (PROTECTED BY ADMIN PASSWORD)
function toggleRecordPaidStatus(id) {
  requireAdminAuth(async () => {
    const rec = records.find(r => Number(r.id) === Number(id));
    if (!rec) return;
    rec.status = rec.status === 'Paid' ? 'Pending' : 'Paid';
    refreshAllViews();
    await window.cloudBridge.saveRecord(rec);
    showToast(rec.status === 'Paid' ? 'تم تسجيل الدفعة كمدفوعة ✅' : 'تمت إعادة الدفعة إلى قيد الانتظار', 'success');
  });
}

function openPhoneModal(id) {
  requireAdminAuth(() => {
    const rec = records.find(r => Number(r.id) === Number(id));
    if (!rec) return;
    document.getElementById('phone-modal-record-id').value = rec.id;
    document.getElementById('phone-modal-company').textContent = `${rec.company} — ${rec.project}`;
    document.getElementById('phone-modal-input').value = rec.contact || '';
    document.getElementById('phone-modal').classList.remove('hidden');
  });
}

async function savePhoneModal() {
  const id = Number(document.getElementById('phone-modal-record-id').value);
  const phone = document.getElementById('phone-modal-input').value.trim();
  const applyAll = document.getElementById('phone-apply-all-company').checked;
  const target = records.find(r => Number(r.id) === id);
  if (!target) return;

  const updatedList = [];
  records.forEach(r => {
    if (Number(r.id) === id || (applyAll && r.company === target.company)) {
      r.contact = phone;
      updatedList.push(r);
    }
  });

  document.getElementById('phone-modal').classList.add('hidden');
  refreshAllViews();
  for (const item of updatedList) {
    await window.cloudBridge.saveRecord(item);
  }
  showToast('تم حفظ رقم التواصل بنجاح', 'success');
}

function openAddRecordModal() {
  requireAdminAuth(() => {
    document.getElementById('edit-record-id').value = '';
    document.getElementById('modal-record-title').textContent = 'إضافة عقد إيجار جديد';
    document.getElementById('modal-record-subtitle').textContent = 'أدخل بيانات العقد الجديد ليتم إضافته وحفظه تلقائياً';
    document.getElementById('inp-company').value = '';
    document.getElementById('inp-project').value = '';
    document.getElementById('inp-plot').value = '';
    document.getElementById('inp-contact').value = '';
    document.getElementById('inp-amount').value = '';
    document.getElementById('inp-due-date').value = '2027-01-01';
    document.getElementById('inp-eff-date').value = getTodayLocalISO();
    document.getElementById('inp-area').value = '';
    document.getElementById('inp-status').value = 'Pending';
    document.getElementById('inp-installments').value = '1';
    document.getElementById('new-contract-installments-box').classList.remove('hidden');
    document.getElementById('btn-modal-delete').classList.add('hidden');
    document.getElementById('record-modal').classList.remove('hidden');
  });
}

function openEditRecordModal(id) {
  requireAdminAuth(() => {
    const rec = records.find(r => Number(r.id) === Number(id));
    if (!rec) return;
    document.getElementById('edit-record-id').value = rec.id;
    document.getElementById('modal-record-title').textContent = 'تعديل بيانات العقد والدفعة';
    document.getElementById('modal-record-subtitle').textContent = `تعديل سجل #${rec.id} — ${rec.company}`;
    document.getElementById('inp-company').value = rec.company || '';
    document.getElementById('inp-project').value = rec.project || '';
    document.getElementById('inp-plot').value = rec.plot || '';
    document.getElementById('inp-contact').value = rec.contact || '';
    document.getElementById('inp-amount').value = rec.amount || 0;
    document.getElementById('inp-due-date').value = rec.dueDate || '2027-01-01';
    document.getElementById('inp-eff-date').value = rec.effDate || '';
    document.getElementById('inp-area').value = rec.area || '';
    document.getElementById('inp-status').value = rec.status || 'Pending';
    document.getElementById('new-contract-installments-box').classList.add('hidden');
    document.getElementById('btn-modal-delete').classList.remove('hidden');
    document.getElementById('record-modal').classList.remove('hidden');
  });
}

function closeRecordModal() {
  document.getElementById('record-modal').classList.add('hidden');
}

async function saveRecordForm(e) {
  e.preventDefault();
  const editId = document.getElementById('edit-record-id').value;
  const company = document.getElementById('inp-company').value.trim();
  const project = document.getElementById('inp-project').value.trim();
  const plot = document.getElementById('inp-plot').value.trim() || '-';
  const contact = document.getElementById('inp-contact').value.trim();
  const amount = parseFloat(document.getElementById('inp-amount').value) || 0;
  const dueDate = document.getElementById('inp-due-date').value;
  const effDate = document.getElementById('inp-eff-date').value.trim();
  const area = document.getElementById('inp-area').value.trim() || '-';
  const status = document.getElementById('inp-status').value;

  if (editId) {
    const rec = records.find(r => Number(r.id) === Number(editId));
    if (rec) {
      Object.assign(rec, { company, project, plot, contact, amount, dueDate, effDate, area, status });
      closeRecordModal();
      populateYearFilterOptions();
      refreshAllViews();
      await window.cloudBridge.saveRecord(rec);
      showToast('تم حفظ تعديلات العقد بنجاح', 'success');
    }
  } else {
    const installments = Number(document.getElementById('inp-installments').value) || 1;
    const stepMonths = installments === 2 ? 6 : installments === 4 ? 3 : installments === 12 ? 1 : 0;
    let maxId = records.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
    const baseDate = parseISODate(dueDate) || new Date(2027, 0, 1);
    const created = [];

    for (let i = 0; i < installments; i++) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + (i * stepMonths), baseDate.getDate());
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      maxId++;
      const newRec = {
        id: maxId,
        project,
        plot,
        area,
        effDate,
        company,
        dueDate: iso,
        amount,
        contact,
        status
      };
      records.push(newRec);
      created.push(newRec);
    }

    closeRecordModal();
    populateYearFilterOptions();
    refreshAllViews();
    for (const item of created) {
      await window.cloudBridge.saveRecord(item);
    }
    showToast(`تمت إضافة ${created.length} دفعة/عقد جديد بنجاح`, 'success');
  }
}

async function confirmDeleteRecord() {
  const editId = Number(document.getElementById('edit-record-id').value);
  if (!editId) return;
  records = records.filter(r => Number(r.id) !== editId);
  closeRecordModal();
  populateYearFilterOptions();
  refreshAllViews();
  await window.cloudBridge.deleteRecord(editId);
  showToast('تم حذف العقد من السجل', 'info');
}

// 13. EXCEL IMPORT & EXPORT (SHEETJS)
function handleExcelFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (typeof XLSX === 'undefined') {
    showToast('مكتبة Excel قيد التحميل، حاول بعد لحظة', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const sheetName = workbook.SheetNames.includes('SUM') ? 'SUM' : workbook.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });

      const targetMonthVal = document.getElementById('import-target-month').value;
      pendingImportedRows = [];
      let duplicatesCount = 0;

      rows.forEach(row => {
        const project = String(row['أٍسم المشروع'] || row['اسم المشروع'] || row['Project'] || '').trim();
        const company = String(row['إسم الشركة '] || row['إسم الشركة'] || row['اسم الشركة'] || row['Company'] || '').trim();
        const plot = String(row['رقم القطعة '] || row['رقم القطعة'] || row['Plot'] || '-').trim();
        const area = String(row['المساحة '] || row['المساحة'] || row['Area'] || '-').trim();
        const contact = String(row['رقم التواصل'] || row['Phone'] || '').trim();
        const amount = parseFloat(row['بدل الايجار '] || row['بدل الايجار'] || row['Amount'] || 0) || 0;
        let rawDue = row['تاريخ الاستحقاق'] || row['Due Date'] || '';

        if (!project && !company && !amount) return;

        let dueISO = '2027-01-01';
        if (rawDue instanceof Date && !isNaN(rawDue.getTime())) {
          dueISO = `${rawDue.getFullYear()}-${String(rawDue.getMonth() + 1).padStart(2, '0')}-${String(rawDue.getDate()).padStart(2, '0')}`;
        } else if (rawDue) {
          const parsed = parseISODate(String(rawDue));
          if (parsed) {
            dueISO = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
          }
        }

        if (targetMonthVal !== 'AUTO') {
          const mPad = String(targetMonthVal).padStart(2, '0');
          dueISO = `2027-${mPad}-${dueISO.slice(8, 10) || '01'}`;
        }

        const isDup = records.some(ex =>
          ex.company === company &&
          ex.project === project &&
          ex.dueDate === dueISO &&
          Math.abs((Number(ex.amount) || 0) - amount) < 0.01
        );

        if (isDup) {
          duplicatesCount++;
        } else {
          pendingImportedRows.push({
            project,
            plot,
            area,
            effDate: String(row['تاريخ النفاذ '] || row['تاريخ النفاذ'] || '').slice(0, 10),
            company,
            dueDate: dueISO,
            amount,
            contact,
            status: String(row['حالة الدفع'] || '').toLowerCase() === 'paid' ? 'Paid' : 'Pending'
          });
        }
      });

      const box = document.getElementById('import-preview-box');
      box.classList.remove('hidden');
      document.getElementById('import-preview-summary').textContent =
        `سجلات جديدة صالحة للإضافة: ${pendingImportedRows.length} | تم استبعاد ${duplicatesCount} سجل مكرر`;
      document.getElementById('import-preview-list').innerHTML = pendingImportedRows.slice(0, 15).map(r =>
        `<div class="bg-white p-2 rounded-lg border border-purple-100 flex justify-between">
          <span>${escapeHtml(r.company)} — ${escapeHtml(r.project)}</span>
          <span class="font-bold text-[#4B3F72]" dir="ltr">${formatCurrency(r.amount)} (${r.dueDate})</span>
        </div>`
      ).join('');
    } catch (err) {
      console.error(err);
      showToast('تعذر قراءة ملف الإكسل، تأكد من صيغة الملف', 'error');
    }
  };
  reader.readAsArrayBuffer(file);
}

function commitImportedRecords() {
  if (pendingImportedRows.length === 0) {
    showToast('لا توجد سجلات جديدة غير مكررة للإضافة', 'info');
    return;
  }
  requireAdminAuth(async () => {
    let maxId = records.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
    const added = [];
    pendingImportedRows.forEach(item => {
      maxId++;
      const rec = { id: maxId, ...item };
      records.push(rec);
      added.push(rec);
    });
    pendingImportedRows = [];
    document.getElementById('import-preview-box').classList.add('hidden');
    document.getElementById('excel-file-input').value = '';
    populateYearFilterOptions();
    refreshAllViews();
    for (const r of added) {
      await window.cloudBridge.saveRecord(r);
    }
    showToast(`تم استيراد وإضافة ${added.length} سجل بنجاح`, 'success');
  });
}

function confirmResetOriginalData() {
  requireAdminAuth(async () => {
    records = JSON.parse(JSON.stringify(INITIAL_RECORDS));
    populateYearFilterOptions();
    refreshAllViews();
    await window.cloudBridge.saveAllRecords(records);
    showToast('تمت استعادة البيانات الأصلية (71 سجل)', 'success');
  });
}

function exportCurrentExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('مكتبة التصدير قيد التحميل...', 'error');
    return;
  }
  const rows = records.map(r => ({
    'أٍسم المشروع': r.project,
    'رقم القطعة': r.plot,
    'المساحة': r.area,
    'تاريخ النفاذ': r.effDate,
    'إسم الشركة': r.company,
    'تاريخ الاستحقاق': r.dueDate,
    'الأيام المتبقية': getRemainingDays(r.dueDate),
    'بدل الايجار': Number(r.amount) || 0,
    'رقم التواصل': r.contact || '',
    'حالة الدفع': r.status || 'Pending'
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'SUM');
  XLSX.writeFile(wb, `Amman_Vision_Rentals_2027_${getTodayLocalISO()}.xlsx`);
  showToast('تم تصدير ملف Excel بنجاح', 'success');
}

// 15. MASTER REFRESH
function refreshAllViews() {
  renderOverview();
  if (currentTab === 'monthly') renderMonthlyView();
  if (currentTab === 'table') renderDetailedTable();
  if (currentTab === 'upcoming') renderUpcomingView();
}

// 16. IMMEDIATE BOOTSTRAP ON LOAD
function startDashboardNow() {
  const refInput = document.getElementById('ref-date-input');
  if (refInput && !refInput.value) {
    refInput.value = getTodayLocalISO();
  }
  if (refInput && !refInput.dataset.bound) {
    refInput.dataset.bound = 'true';
    refInput.addEventListener('change', () => {
      const preset = document.getElementById('ref-date-preset');
      if (preset && refInput.value !== getTodayLocalISO()) preset.value = '';
      refreshAllViews();
    });
  }

  initMonthDropdowns();
  populateYearFilterOptions();
  updateAuthButton();
  setCloudBadge('active');
  refreshAllViews();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startDashboardNow);
} else {
  startDashboardNow();
}
