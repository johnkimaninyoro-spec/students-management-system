// The parent view uses the same fee allocation rules as the staff dashboard.
export function parentFeeSummary(account, payments, year, term = 'all') {
  const FEE_TERMS = ['Term 1', 'Term 2', 'Term 3'];
  const feePaymentsCache = payments;
  const feeViewYear = () => year;
    function feeIsExempt(account, year) {
      return (Array.isArray(account?.feeExemptionPeriods) ? account.feeExemptionPeriods : [])
        .some(p => year >= Number(p.from) && (!p.through || year <= Number(p.through)));
    }

    function feeBaseYear(account) {
      const stored = Number(account?.feeBaseYear);
      if (stored >= 2000 && stored <= 2100) return stored;
      const created = account?.createdAt?.toDate ? account.createdAt.toDate() : null;
      return created ? created.getFullYear() : new Date().getFullYear();
    }

    function feeChargeForYear(account, year, term) {
      if (feeIsExempt(account, year)) return 0;
      const base = feeBaseYear(account);
      const charges = year === base ? (account?.feesByTerm || {}) : (account?.feesByYear?.[year] || {});
      return Number(charges[term]) || 0;
    }
    function feeReceiptYear(payment, account) {
      return Number(payment?.feeYear) || feeBaseYear(account);
    }

    function buildFeeLedger(account, throughYear = feeViewYear(), preview = null) {
      const base = feeBaseYear(account);
      const entries = [];
      const receipts = [];
      (Array.isArray(account?.payments) ? account.payments : []).forEach((p, i) => {
        receipts.push({ ...p, allocationId: 'legacy-' + i });
      });
      feePaymentsCache.filter(p => p.studentId === (account?.studentId || account?.id) && p.status !== 'rejected')
        .forEach(p => receipts.push({ ...p, allocationId: p.id }));
      if (preview) receipts.push({ ...preview, allocationId: 'preview', isPreview: true });
      const validYear = y => Number.isInteger(y) && y >= base && y <= 2100;
      const period = p => {
        const year = feeReceiptYear(p, account);
        const term = FEE_TERMS.includes(p.term) ? p.term : 'unassigned';
        return { year: validYear(year) ? year : base, term };
      };
      const index = term => term === 'unassigned' ? -1 : FEE_TERMS.indexOf(term);
      const ordered = receipts.filter(p => Number(p.amount) > 0).sort((a,b) => {
        const x = period(a), y = period(b);
        return x.year - y.year || index(x.term) - index(y.term) ||
          Number(!!a.isPreview) - Number(!!b.isPreview) ||
          String(a.date || '').localeCompare(String(b.date || '')) ||
          String(a.allocationId).localeCompare(String(b.allocationId));
      });
      const lastYear = Math.min(2100, Math.max(base, throughYear,
        ...Object.keys(account?.feesByYear || {}).map(Number).filter(validYear),
        ...ordered.map(p => period(p).year)));
      const allocations = new Map();
      const credits = [];
      const snapshots = new Map();
      const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
      function apply(receipt, entry, amount) {
        entry.remaining = round(entry.remaining - amount);
        const list = allocations.get(receipt.allocationId) || [];
        list.push({ year: entry.year, term: entry.term, amount });
        allocations.set(receipt.allocationId, list);
      }
      function addCharge(year, term, charge) {
        const entry = { year, term, charged: Math.max(0, charge), remaining: Math.max(0, charge) };
        entries.push(entry);
        for (const credit of credits) {
          if (entry.remaining <= 0) break;
          const amount = Math.min(entry.remaining, credit.amount);
          if (amount > 0) { apply(credit.receipt, entry, amount); credit.amount = round(credit.amount - amount); }
        }
      }
      function receive(receipt) {
        let amount = round(Number(receipt.amount));
        const receiptYear = period(receipt).year;
        for (const entry of entries) {
          if (amount <= 0) break;
          // Unpaid charges stay in their academic year. Only unused credit rolls forward.
          if (entry.year !== receiptYear) continue;
          const applied = Math.min(amount, entry.remaining);
          if (applied > 0) { apply(receipt, entry, applied); amount = round(amount - applied); }
        }
        if (amount > 0) credits.push({ receipt, amount });
      }
      function process(year, term, charge) {
        addCharge(year, term, charge);
        ordered.filter(p => { const t = period(p); return t.year === year && t.term === term; }).forEach(receive);
        snapshots.set(year + ':' + term, round(credits.reduce((sum, c) => sum + c.amount, 0)));
      }
      for (let year = base; year <= lastYear; year++) {
        const unassigned = year === base && !feeIsExempt(account, year) ? (account?.feesByTerm ? Number(account.unassignedFeesCharged) || 0 : Number(account?.feesCharged) || 0) : 0;
        process(year, 'unassigned', unassigned);
        FEE_TERMS.forEach(term => process(year, term, feeChargeForYear(account, year, term)));
      }
      return { entries, allocations, snapshots };
    }
    function feeTermTotals(account, term, year = feeViewYear()) {
      const ledger = buildFeeLedger(account, year);
      const earlier = entry => entry.year === year &&
        (entry.term === 'unassigned' || (term !== 'all' && FEE_TERMS.indexOf(entry.term) < FEE_TERMS.indexOf(term)));
      const selected = entry => entry.year === year && (term === 'all' ? true : entry.term === term);
      if (term === 'unassigned') {
        const entry = ledger.entries.find(e => e.year === year && e.term === term);
        const charged = entry?.charged || 0;
        const balance = entry?.remaining || 0;
        return { charged, paid: charged - balance, balance, openingBalance: 0 };
      }
      const openingBalance = ledger.entries.filter(e => earlier(e) && !(term === 'all' && e.year === year))
        .reduce((sum,e) => sum + e.remaining, 0);
      const current = ledger.entries.filter(selected);
      const currentCharge = current.reduce((sum,e) => sum + e.charged, 0);
      const applied = current.reduce((sum,e) => sum + e.charged - e.remaining, 0);
      const credit = ledger.snapshots.get(year + ':' + (term === 'all' ? 'Term 3' : term)) || 0;
      const charged = currentCharge + openingBalance;
      const paid = applied + credit;
      return { charged, paid, balance: charged - paid, openingBalance, currentCharge, currentPaid: applied };
    }

  return feeTermTotals(account, term, year);
}
