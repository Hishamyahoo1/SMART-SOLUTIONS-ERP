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

  return { isBalancedJournal, invoiceTotals, applyStockMovement };
});
