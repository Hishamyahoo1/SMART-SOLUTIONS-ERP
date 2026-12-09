const test = require('node:test');
const assert = require('node:assert/strict');
const dashboard = require('../../www/js/features/dashboard.js');

test('summarizes current-month sales, returns, gross profit, stock, and balances', () => {
  const metrics = dashboard.getMetrics({
    today: '2026-12-05',
    sales: [
      {
        date: '2026-12-02',
        sub: 100,
        ds: 10,
        lines: [{ total: 100, cost: 50 }]
      },
      {
        date: '2026-11-30',
        sub: 60,
        ds: 0,
        lines: [{ total: 60, cost: 30 }]
      }
    ],
    returns: [{
      date: '2026-12-03',
      sub: 20,
      ds: 0,
      lines: [{ total: 20, cost: 10 }]
    }],
    items: [
      { qty: 3, cost: 5, reorderLevel: 4, expiryDate: '2026-12-20' },
      { qty: 0, cost: 8, reorderLevel: 2, expiryDate: '2026-12-01' },
      { qty: 7, cost: 2, reorderLevel: 3, expiryDate: '2027-02-01' },
      { ty: 's', qty: 0, cost: 0, reorderLevel: 0 }
    ],
    partyBalances: [
      { kind: 'c', balance: 60 },
      { kind: 'c', balance: -10 },
      { kind: 's', balance: 40 }
    ],
    cashBalance: 25
  });

  assert.equal(metrics.netSales, 70);
  assert.equal(metrics.costOfGoods, 40);
  assert.equal(metrics.grossProfit, 30);
  assert.equal(metrics.monthlyInvoiceCount, 1);
  assert.equal(metrics.itemCount, 3);
  assert.equal(metrics.stockValue, 29);
  assert.equal(metrics.lowStockCount, 2);
  assert.equal(metrics.expiredCount, 1);
  assert.equal(metrics.nearExpiryCount, 1);
  assert.equal(metrics.receivables, 60);
  assert.equal(metrics.payables, 40);
  assert.equal(metrics.cashBalance, 25);
});

test('renders only permitted dashboard data and escapes external text', () => {
  const html = dashboard.render({
    userName: '<script>alert(1)</script>',
    stats: { netSales: 100, grossProfit: 40 },
    permissions: { sales: true },
    recentSales: [{
      id: 8,
      number: '<img src=x>',
      date: '2026-12-01',
      customer: 'عميل <واحد>',
      total: 100
    }]
  });

  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /navTo\('sell'\)/);
  assert.doesNotMatch(html, /قيمة المخزون/);
  assert.doesNotMatch(html, /ذمم العملاء/);
});

test('shows only quick actions granted by the corresponding module permission', () => {
  const html = dashboard.render({
    stats: {},
    permissions: { purchases: true },
    recentSales: [{ id: 2, number: 'م-2', customer: 'عميل', date: '2026-12-01', total: 10 }]
  });

  assert.match(html, /navTo\('buy'\)/);
  assert.doesNotMatch(html, /navTo\('sell'\)/);
  assert.doesNotMatch(html, /أحدث فواتير البيع/);
});
