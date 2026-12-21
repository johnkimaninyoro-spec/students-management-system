const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('    function feeBaseYear(');
const end = html.indexOf('    function feeTermTotals(', start);
assert(start >= 0 && end > start);
const context = {
  FEE_TERMS:['Term 1','Term 2','Term 3'], feePaymentsCache:[],
  feeIsExempt:(a,y)=>(a.feeExemptionPeriods || []).some(p=>y >= p.from && (!p.through || y <= p.through))
};
vm.runInNewContext(html.slice(start,end),context);
const account = {
  id:'s', feeBaseYear:2026, feesByTerm:{'Term 1':17000,'Term 2':15500,'Term 3':14500},
  feesByYear:{2028:{'Term 2':16000},2029:{'Term 3':0}},
  payments:[{feeYear:2026,term:'Term 1',amount:10000}]
};
assert.equal(context.feeChargeForYear(account,2027,'Term 1'),17000);
assert.equal(context.feeChargeForYear(account,2027,'Term 2'),15500);
assert.equal(context.feeChargeForYear(account,2028,'Term 2'),16000);
assert.equal(context.feeChargeForYear(account,2029,'Term 2'),16000);
assert.equal(context.feeChargeForYear(account,2029,'Term 3'),0);
assert.equal(context.feeChargeForYear(account,2025,'Term 1'),0);
const ledger = context.buildFeeLedger(account,2027);
const next = ledger.entries.find(e=>e.year === 2027 && e.term === 'Term 1');
assert.equal(next.remaining,17000);
assert.equal(ledger.entries.find(e=>e.year === 2026 && e.term === 'Term 1').remaining,7000);
assert.equal(context.feeChargeForYear({...account,feeExemptionPeriods:[{from:2027,through:2027}]},2027,'Term 1'),0);
console.log('Fee year inheritance tests passed');
