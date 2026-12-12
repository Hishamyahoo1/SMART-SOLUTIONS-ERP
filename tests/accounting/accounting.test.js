const test = require('node:test');
const assert = require('node:assert/strict');
const accounting = require('../../www/js/core/accounting.js');

test('accepts balanced journal entries and rejects invalid or unbalanced entries', () => {
  assert.equal(accounting.isBalancedJournal([
    { dr: 125, cr: 0 },
    { dr: 0, cr: 125 }
  ]), true);
  assert.equal(accounting.isBalancedJournal([
    { dr: 125, cr: 0 },
    { dr: 0, cr: 124 }
  ]), false);
  assert.equal(accounting.isBalancedJournal([{ dr: 10, cr: 10 }]), false);
  assert.equal(accounting.isBalancedJournal([
    { dr: 0, cr: 10 },
    { dr: 0, cr: 0 }
  ]), false);
});

test('applies the existing journal balance tolerance', () => {
  assert.equal(accounting.isBalancedJournal([
    { dr: 100, cr: 0 },
    { dr: 0, cr: 100.004 }
  ]), true);
  assert.equal(accounting.isBalancedJournal([
    { dr: 100, cr: 0 },
    { dr: 0, cr: 100.006 }
  ]), false);
});

test('calculates invoice subtotal, discount, tax, and total', () => {
  assert.deepEqual(accounting.invoiceTotals([100, 50], 10, 15), {
    subtotal: 150,
    discount: 10,
    taxable: 140,
    tax: 21,
    total: 161
  });
});

test('caps a discount at the subtotal for invoices and returns', () => {
  const invoice = accounting.invoiceTotals([80, 20], 150, 15);
  const returnDocument = accounting.invoiceTotals([80, 20], 150, 15);
  assert.deepEqual(invoice, {
    subtotal: 100,
    discount: 100,
    taxable: 0,
    tax: 0,
    total: 0
  });
  assert.deepEqual(returnDocument, invoice);
});

test('applies stock additions and issues without mutating source records', () => {
  const movements = [12, -5, 3];
  const endingQuantity = movements.reduce(
    (quantity, delta) => accounting.applyStockMovement(quantity, delta),
    20
  );
  assert.equal(endingQuantity, 30);
  assert.deepEqual(movements, [12, -5, 3]);
  assert.equal(accounting.applyStockMovement(0, -2), -2);
});

test('generates the next account number in the selected parent or main-account sequence', () => {
  const accounts = [
    { code: '4010', type: 'rev' },
    { code: '40100001', type: 'rev', parent: '4010' },
    { code: '40100002', type: 'rev', parent: '4010' },
    { code: '4020', type: 'rev' },
    { code: '5020', type: 'exp' }
  ];
  assert.equal(accounting.nextAccountCode(accounts, 'rev', '4010'), '40100003');
  assert.equal(accounting.nextAccountCode(accounts, 'rev'), '4030');
  assert.equal(accounting.nextAccountCode(accounts, 'exp'), '5030');
});

test('reassigns account references when an account number changes', () => {
  const data = {
    coa: [{ code: '6010' }, { code: '60100001', parent: '6010' }],
    parties: [{ acc: '60100001' }],
    cash: [{ acc: '60100001', fd: '6010' }],
    buy: [{ fd: '6010', exps: [{ acc: '60100001', fd: '6010' }] }],
    jv: [{ lines: [{ acc: '60100001' }, { acc: '1010' }] }],
    trash: [{ k: 'sell', rec: { fd: '6010', exps: [{ acc: '60100001' }] } }]
  };
  accounting.reassignAccountCode(data, '6010', '7010');
  accounting.reassignAccountCode(data, '60100001', '70100001');
  assert.deepEqual(data, {
    coa: [{ code: '7010' }, { code: '70100001', parent: '7010' }],
    parties: [{ acc: '70100001' }],
    cash: [{ acc: '70100001', fd: '7010' }],
    buy: [{ fd: '7010', exps: [{ acc: '70100001', fd: '7010' }] }],
    jv: [{ lines: [{ acc: '70100001' }, { acc: '1010' }] }],
    trash: [{ k: 'sell', rec: { fd: '7010', exps: [{ acc: '70100001' }] } }]
  });
});
