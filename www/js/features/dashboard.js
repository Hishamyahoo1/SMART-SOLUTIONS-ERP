(function (root, factory) {
  const dashboard = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = dashboard;
  } else {
    root.SmartSolutionsDashboard = dashboard;
  }
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  function getMetrics(input) {
    const month = String(input.today || '').slice(0, 7);
    const items = input.items || [];
    const sales = input.sales || [];
    const returns = input.returns || [];
    const partyBalances = input.partyBalances || [];
    let netSales = 0;
    let costOfGoods = 0;
    let monthlyInvoiceCount = 0;

    function addDocuments(documents, sign) {
      documents.filter(doc => String(doc.date || '').slice(0, 7) === month).forEach(doc => {
        monthlyInvoiceCount += sign > 0 ? 1 : 0;
        const discountFactor = doc.sub ? (doc.sub - (doc.ds || 0)) / doc.sub : 1;
        (doc.lines || []).forEach(line => {
          netSales += sign * (+line.total || 0) * discountFactor;
          costOfGoods += sign * (+line.cost || 0);
        });
      });
    }

    addDocuments(sales, 1);
    addDocuments(returns, -1);

    const goods = items.filter(item => item.ty !== 's');
    let lowStockCount = 0;
    let expiredCount = 0;
    let nearExpiryCount = 0;
    const todayDate = new Date(month ? `${input.today}T00:00:00Z` : 'invalid');
    goods.forEach(item => {
      if (+item.qty <= 0 || (+item.reorderLevel > 0 && +item.qty <= +item.reorderLevel)) {
        lowStockCount++;
      }
      if (!item.expiryDate) return;
      const expiry = new Date(`${item.expiryDate}T00:00:00Z`);
      if (Number.isNaN(expiry.getTime()) || Number.isNaN(todayDate.getTime())) return;
      const days = Math.floor((expiry.getTime() - todayDate.getTime()) / 86400000);
      if (days < 0) expiredCount++;
      else if (days <= 30) nearExpiryCount++;
    });

    return {
      netSales,
      costOfGoods,
      grossProfit: netSales - costOfGoods,
      monthlyInvoiceCount,
      itemCount: goods.length,
      stockValue: goods.reduce((sum, item) => sum + (+item.qty || 0) * (+item.cost || 0), 0),
      lowStockCount,
      expiredCount,
      nearExpiryCount,
      receivables: partyBalances.filter(party => party.kind === 'c' && +party.balance > 0)
        .reduce((sum, party) => sum + +party.balance, 0),
      payables: partyBalances.filter(party => party.kind === 's' && +party.balance > 0)
        .reduce((sum, party) => sum + +party.balance, 0),
      cashBalance: input.cashBalance
    };
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  function render(input) {
    const stats = input.stats;
    const permissions = input.permissions || {};
    const format = input.format || (value => (+value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }));
    const metric = (label, value, hint) =>
      `<article class="dash-metric"><span>${label}</span><strong>${escapeHtml(format(value))}</strong><small>${escapeHtml(input.currency || '')} · ${hint}</small></article>`;
    const cards = [];

    if (permissions.sales) {
      cards.push(metric('صافي المبيعات هذا الشهر', stats.netSales, `بعد المردودات · ${stats.monthlyInvoiceCount} فاتورة بيع`));
      cards.push(metric('مجمل الربح هذا الشهر', stats.grossProfit, 'المبيعات الصافية ناقص تكلفة البضاعة'));
    }
    if (permissions.stock) {
      cards.push(metric('قيمة المخزون', stats.stockValue, `${stats.itemCount} صنف مخزني`));
    }
    if (permissions.accounts && stats.cashBalance != null) {
      cards.push(metric('أرصدة الصناديق والبنوك', stats.cashBalance, 'إجمالي الحسابات المالية'));
    }
    if (permissions.parties) {
      cards.push(metric('ذمم العملاء', stats.receivables, 'أرصدة العملاء المدينة'));
      cards.push(metric('ذمم الموردين', stats.payables, 'أرصدة الموردين الدائنة'));
    }

    const actions = [
      ['sales', 'sell', '＋ فاتورة بيع'],
      ['purchases', 'buy', '＋ فاتورة شراء'],
      ['stock', 'items', '＋ صنف جديد'],
      ['parties', 'parties', 'العملاء والموردون'],
      ['reports', 'rep', 'تقرير الأرباح'],
      ['accounts', 'fin', 'القوائم المالية']
    ].filter(([permission]) => permissions[permission])
      .map(([, tab, label]) => `<button class="btn s" onclick="navTo('${tab}')">${label}</button>`)
      .join('');

    const recentSales = permissions.sales && (input.recentSales || []).length
      ? `<div class="dash-table-wrap"><table class="dash-table"><thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th></th></tr></thead><tbody>${input.recentSales.map(sale =>
        `<tr><td>${escapeHtml(sale.number)}</td><td>${escapeHtml(sale.date)}</td><td>${escapeHtml(sale.customer)}</td><td>${escapeHtml(format(sale.total))}</td><td><button class="btn s" onclick="printInv('sell',${Number(sale.id) || 0})">استعراض</button></td></tr>`
      ).join('')}</tbody></table></div>`
      : '<div class="dash-empty">لا توجد فواتير بيع لعرضها بعد.</div>';

    const alerts = permissions.stock
      ? `<section class="dash-panel"><div class="dash-panel-heading"><div><h2>حالة المخزون</h2><p>مؤشرات تحتاج إلى متابعة</p></div><button class="btn s" onclick="navTo('stock')">فتح المخزون</button></div><div class="dash-alerts"><div><span class="dash-alert-icon">!</span><b>${stats.lowStockCount}</b><span>أصناف منخفضة أو نافدة</span></div><div><span class="dash-alert-icon">◷</span><b>${stats.expiredCount}</b><span>أصناف منتهية الصلاحية</span></div><div><span class="dash-alert-icon">◷</span><b>${stats.nearExpiryCount}</b><span>تنتهي خلال 30 يومًا</span></div></div></section>`
      : '';

    return `<div class="dashboard">
      <section class="dash-welcome"><div><span class="dash-eyebrow">SMART SOLUTIONS ERP</span><h1>مرحبًا${input.userName ? `، ${escapeHtml(input.userName)}` : ''}</h1><p>نظرة عامة على أداء المنشأة</p></div><time>${escapeHtml(input.dateLabel || '')}</time></section>
      ${actions ? `<section class="dash-actions" aria-label="اختصارات">${actions}</section>` : ''}
      ${cards.length ? `<section class="dash-metrics">${cards.join('')}</section>` : '<div class="dash-empty">لا توجد مؤشرات متاحة حسب صلاحيات المستخدم الحالية.</div>'}
      ${alerts}
      ${permissions.sales ? `<section class="dash-panel"><div class="dash-panel-heading"><div><h2>أحدث فواتير البيع</h2><p>آخر الفواتير المسجلة</p></div><button class="btn s" onclick="navTo('sell')">كل المبيعات</button></div>${recentSales}</section>` : ''}
    </div>`;
  }

  return { getMetrics, render };
});
