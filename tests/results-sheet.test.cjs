const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('window.generateStudentResultsSheet = function');
const end = html.indexOf('window.printStudentProfile = function', start);
assert(start >= 0 && end > start);
let output = '', requestedYear;
const context = {
  currentUser: {role:'admin'}, CURRENT_YEAR: 2026, FEE_TERMS:['Term 1','Term 2','Term 3'],
  MaraCurriculum: require('../curriculum.js'),
  studentsCache:[{id:'s', firstName:'Jane', class:'Grade 7'}],
  gradesCache:[
    {studentId:'s', academicYear:2026, term:'Term 1', subject:'Mathematics', score:60},
    {studentId:'s', academicYear:2026, term:'Term 2', subject:'Mathematics', score:80},
    {studentId:'s', academicYear:2026, term:'Term 2', subject:'English', score:70}
  ],
  teachersCache:[], feeAccountsCache:[{studentId:'s'}], warningsCache:[], suspensionsCache:[], expulsionsCache:[], clinicCache:[],
  hasActualScores:g => typeof g.score === 'number', assessmentScore:g => g.score, getKenyanGrade:()=>null,
  buildFeeLedger:(_, year) => { requestedYear = year; return {entries:[
    {year,term:'Term 1',charged:17000,remaining:0}, {year,term:'Term 2',charged:15500,remaining:2500}
  ]}; },
  formatKES:n=>'Ksh '+n, formatFeeBalance:n=>'Ksh '+n,
  document:{getElementById:id=>({value:({resultsYear:'2026',resultsTerm:'Term 2',resultsPrincipalComment:'Good'})[id]})},
  window:{open:()=>({document:{write:s=>{output=s;},close(){}},focus(){},print(){}})},
  showToast:()=>{throw Error('Unexpected error');}, closeModal(){}, setTimeout(){}
};
vm.runInNewContext(html.slice(start,end), context);
context.window.generateStudentResultsSheet('s');
assert.equal(requestedYear, 2026);
assert.match(output, /School Fees · Term 2 · 2026/);
assert.match(output, /Charged: <b>Ksh 15500<\/b>/);
assert.match(output, /Covered: <b>Ksh 13000<\/b>/);
assert.match(output, /Performance Analytics/);
assert.match(output, /class="subject-bars"/);
assert.match(output, /class="term-chart"/);
assert.match(output, /<line x1="38"/);
assert.match(output, /<rect width="80"/);
assert.match(output, /Subject scores \(%\)/);
assert.match(output, /60\.0%/);
assert.match(output, /75\.0%/);
assert.match(output, /Highest:<\/b> Mathematics/);
console.log('Results sheet tests passed');
