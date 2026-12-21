const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start = html.indexOf('    const FEE_TERMS =');
const end = html.indexOf('    function isFinanceExcludedClass(',start);
assert(start >= 0 && end > start);
const context = {};
vm.createContext(context);
vm.runInContext(html.slice(start,end),context);
for (const status of ['Day Scholar','Boarder']) {
  for (const term of ['Term 1','Term 2','Term 3']) {
    const senior = context.feeScheduleFor({class:'Grade 10 East',status},term);
    for (const cls of ['Grade 12 East','Grade 12 West']) {
      assert.equal(JSON.stringify(context.feeScheduleFor({class:cls,status},term)),JSON.stringify(senior));
    }
  }
}
assert.equal(context.feeScheduleFor({class:'Grade 12 East',status:'Boarder'},'Term 1').full,32000);
assert.equal(context.feeScheduleFor({class:'Grade 12 East',status:'Day Scholar'},'Term 2').opening,13500);
assert.equal(context.feeScheduleFor({class:'Form 3 East'},'Term 1'),null);
console.log('Senior fee schedule tests passed.');
