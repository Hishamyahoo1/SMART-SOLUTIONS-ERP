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

  function addDigits(value, amount) {
    const digits = String(value || '0').replace(/\D/g, '') || '0';
    let carry = amount;
    let result = '';
    for (let i = digits.length - 1; i >= 0; i -= 1) {
      const sum = +digits[i] + carry;
      result = String(sum % 10) + result;
      carry = Math.floor(sum / 10);
    }
    while (carry > 0) {
      result = String(carry % 10) + result;
      carry = Math.floor(carry / 10);
    }
    return result.replace(/^0+(?=\d)/, '');
  }

  function compareDigits(left, right) {
    const a = String(left).replace(/^0+(?=\d)/, '');
    const b = String(right).replace(/^0+(?=\d)/, '');
    return a.length === b.length ? (a < b ? -1 : a > b ? 1 : 0) : a.length < b.length ? -1 : 1;
  }

  function nextAccountCode(accounts, type, parentCode) {
    const list = Array.isArray(accounts) ? accounts : [];
    const exists = code => list.some(account => String(account.code) === String(code));
    if (parentCode != null && parentCode !== '') {
      const parent = String(parentCode);
      let max = 0;
      list.forEach(account => {
        if (String(account.parent) === parent) {
          const suffix = String(account.code).slice(parent.length);
          if (/^\d+$/.test(suffix) && compareDigits(suffix, max) > 0) max = suffix;
        }
      });
      let code;
      do {
        max = addDigits(max, 1);
        code = parent + max.padStart(4, '0');
      } while (exists(code));
      return code;
    }

    const prefix = ({ asset: 1, liab: 2, equity: 3, rev: 4, exp: 5 })[type] || 5;
    let max = String(prefix * 1000);
    list.filter(account => account.type === type && !account.parent && /^\d+$/.test(String(account.code)))
      .forEach(account => {
        if (compareDigits(account.code, max) > 0) max = String(account.code);
      });
    let code = addDigits(max, 10);
    while (exists(code)) {
      max = code;
      code = addDigits(max, 10);
    }
    return code;
  }

  function reassignAccountCodes(data, mapping) {
    const replace = (record, key) => {
      if (record[key] != null && Object.prototype.hasOwnProperty.call(mapping, String(record[key]))) {
        record[key] = mapping[String(record[key])];
      }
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

  function reassignAccountCode(data, oldCode, newCode) {
    const oldValue = String(oldCode);
    const newValue = String(newCode);
    if (oldValue !== newValue) reassignAccountCodes(data, { [oldValue]: newValue });
  }

  function reparentAccount(data, accountCode, newParentCode) {
    const accounts = data.coa || [];
    const account = accounts.find(item => String(item.code) === String(accountCode));
    const rootCode = account && String(account.code);
    const parent = newParentCode == null || newParentCode === ''
      ? null
      : accounts.find(item => String(item.code) === String(newParentCode));
    if (!account || account.sys || account.party || account.fund || account.whu) return null;
    if (newParentCode && (!parent || parent.party || parent.fund || parent.whu || parent.type !== account.type)) return null;
    if (parent && String(parent.code) === String(account.code)) return null;

    const descendants = new Set([String(account.code)]);
    let changed = true;
    while (changed) {
      changed = false;
      accounts.forEach(item => {
        if (item.parent != null && descendants.has(String(item.parent)) && !descendants.has(String(item.code))) {
          descendants.add(String(item.code));
          changed = true;
        }
      });
    }
    if (parent && descendants.has(String(parent.code))) return null;

    const subtree = accounts.filter(item => descendants.has(String(item.code)));
    const allocated = accounts.filter(item => !descendants.has(String(item.code)));
    const mapping = {};
    const pending = subtree.slice();
    while (pending.length) {
      const index = pending.findIndex(item =>
        String(item.code) === String(account.code) ||
        item.parent == null ||
        Object.prototype.hasOwnProperty.call(mapping, String(item.parent))
      );
      if (index < 0) return null;
      const [item] = pending.splice(index, 1);
      const nextParent = String(item.code) === String(account.code)
        ? (parent ? String(parent.code) : '')
        : mapping[String(item.parent)];
      const nextCode = nextAccountCode(allocated, item.type, nextParent);
      mapping[String(item.code)] = nextCode;
      allocated.push({ code: nextCode, type: item.type, parent: nextParent || undefined });
    }

    reassignAccountCodes(data, mapping);
    const moved = accounts.find(item => String(item.code) === mapping[rootCode]);
    if (parent) moved.parent = String(parent.code);
    else delete moved.parent;
    return mapping;
  }

  return {
    isBalancedJournal,
    invoiceTotals,
    applyStockMovement,
    nextAccountCode,
    reassignAccountCode,
    reparentAccount
  };
});
