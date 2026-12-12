(function (root, factory) {
  const accounting = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = accounting;
  } else {
    root.SmartSolutionsAccounting = accounting;
  }
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  function isBalancedJournal(lines, tolerance) {
    const limit = tolerance === undefined ? 0.005 : tolerance;
    if (!Array.isArray(lines) || lines.length < 2) return false;
    const debit = lines.reduce((sum, line) => sum + (+line.dr || 0), 0);
    const credit = lines.reduce((sum, line) => sum + (+line.cr || 0), 0);
    return debit > 0 && Math.abs(debit - credit) <= limit;
  }

  function invoiceTotals(lineTotals, discount, taxPercent) {
    const subtotal = lineTotals.reduce((sum, amount) => sum + (+amount || 0), 0);
    const appliedDiscount = Math.min(+discount || 0, subtotal);
    const taxable = subtotal - appliedDiscount;
    const tax = taxable * (+taxPercent || 0) / 100;
    return {
      subtotal,
      discount: appliedDiscount,
      taxable,
      tax,
      total: taxable + tax
    };
  }

  function applyStockMovement(quantity, delta) {
    return +quantity + +delta;
  }

  function nextAccountCode(accounts, type, parentCode) {
    const list = Array.isArray(accounts) ? accounts : [];
    const exists = code => list.some(account => String(account.code) === String(code));
    if (parentCode != null && parentCode !== '') {
      const parent = String(parentCode);
      const width = Math.min(4, 8 - parent.length);
      if (width < 1) return null;
      let max = 0;
      list.forEach(account => {
        if (String(account.parent) === parent) {
          max = Math.max(max, +String(account.code).slice(parent.length) || 0);
        }
      });
      let code;
      do {
        max += 1;
        code = parent + String(max).padStart(width, '0');
      } while (exists(code));
      return code;
    }

    const prefix = ({ asset: 1, liab: 2, equity: 3, rev: 4, exp: 5 })[type] || 5;
    let max = Math.max(prefix * 1000, ...list
      .filter(account => account.type === type && !account.parent)
      .map(account => +account.code || 0));
    let code = String(max + 10);
    while (exists(code)) {
      max += 10;
      code = String(max + 10);
    }
    return code;
  }

  function reassignAccountCode(data, oldCode, newCode) {
    const oldValue = String(oldCode);
    const newValue = String(newCode);
    if (oldValue === newValue) return;
    const replace = (record, key) => {
      if (record[key] != null && String(record[key]) === oldValue) record[key] = newValue;
    };
    (data.coa || []).forEach(account => {
      replace(account, 'code');
      replace(account, 'parent');
    });
    (data.parties || []).forEach(party => replace(party, 'acc'));
    (data.cash || []).forEach(record => {
      replace(record, 'acc');
      replace(record, 'fd');
    });
    ['buy', 'sell', 'ret', 'pret'].forEach(key => (data[key] || []).forEach(record => {
      replace(record, 'fd');
      (record.exps || []).forEach(expense => {
        replace(expense, 'acc');
        replace(expense, 'fd');
      });
    }));
    (data.jv || []).forEach(entry => (entry.lines || []).forEach(line => replace(line, 'acc')));
    (data.trash || []).forEach(entry => {
      const record = entry && entry.rec;
      if (!record) return;
      replace(record, 'acc');
      replace(record, 'fd');
      (record.exps || []).forEach(expense => {
        replace(expense, 'acc');
        replace(expense, 'fd');
      });
    });
  }

  return {
    isBalancedJournal,
    invoiceTotals,
    applyStockMovement,
    nextAccountCode,
    reassignAccountCode
  };
});
