const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start = html.indexOf('    function analyticsLatest(');
const end = html.indexOf('    window.renderAnalytics = renderAnalytics;',start);
assert(start >= 0 && end > start);
class Select {
  constructor() { this.options=[]; this._value=''; }
  replaceChildren(option) { this.options=[option]; this._value=option.value; }
  add(option) { this.options.push(option); if(this.options.length===1) this._value=option.value; }
  get value() { return this._value; }
  set value(v) { this._value=this.options.some(o=>o.value===v) ? v : ''; }
}
class Option { constructor(text,value) { this.textContent=text; this.value=value; } }
const elements={};
for(const id of ['analyticsYear','analyticsTerm','analyticsClassSelect','analyticsStudentSelect']) elements[id]=new Select();
elements.analyticsTerm.add(new Option('All terms',''));
for(const term of ['Term 1','Term 2','Term 3']) elements.analyticsTerm.add(new Option(term,term));
for(const id of ['analyticsSummary','analyticsBreakdown','analyticsSubjectEmpty','analyticsTrendEmpty','analyticsClassEmpty']) elements[id]={};
for(const id of ['analyticsStudentChart','analyticsTrendChart','analyticsClassChart']) elements[id]={parentElement:{style:{}}};
const context={
  MaraCurriculum:require('../curriculum.js'),
  assessmentScore:require('../curriculum.js').assessmentPercent,
  activeTab:'analytics', CURRENT_YEAR:'2026', ACADEMIC_YEARS:['2025','2026'], CLASSES:['Grade 7 East','Form 4'],
  studentsCache:[{id:'a',firstName:'A',class:'Grade 7 East'},{id:'b',firstName:'B',class:'Form 4'},{id:'c',active:false,class:'Form 4'}],
  gradesCache:[
    {id:'1',studentId:'a',subject:'Math',term:'Term 1',academicYear:'2026',examType:'Opener',test1:15,cbcLevel:'ME1'},
    {id:'2',studentId:'a',subject:'Math',term:'Term 1',academicYear:'2026',examType:'End Term',test1:24,cbcLevel:'EE1'},
    {id:'3',studentId:'b',subject:'Math',term:'Term 2',academicYear:'2026',examType:'End Term',exam:35},
    {id:'4',studentId:'b',subject:'Math',term:'Term 1',academicYear:'2025',exam:70}
  ],
  attendanceCache:[{studentId:'a',date:'2026-02-01',status:'Present'},{studentId:'b',date:'2026-02-01',status:'Absent'}],
  chartInstances:{}, Option, window:{}, document:{getElementById:id=>elements[id]},
  destroyChart(id) { delete context.chartInstances[id]; },
  Chart:class { constructor(canvas,config) { this.config=config; } }
};
vm.createContext(context);
vm.runInContext(html.slice(start,end),context);
assert.equal(context.analyticsScore({test1:0}),0);
assert.equal(context.analyticsScore({test1:null,exam:null}),null);
assert.equal(context.analyticsScore({test1:24}),80);
assert.equal(context.analyticsMean([null,0,100]),50);
assert.equal(context.analyticsLatest(context.gradesCache.slice(0,2))[0].id,'2');
context.renderAnalytics();
assert.match(elements.analyticsSummary.innerHTML,/65.0%/);
assert.match(elements.analyticsSummary.innerHTML,/50.0%/);
assert.match(elements.analyticsBreakdown.innerHTML,/EE1/);
elements.analyticsClassSelect.value='Grade 7 East';
context.renderAnalytics();
assert.match(elements.analyticsSummary.innerHTML,/80.0%/);
elements.analyticsStudentSelect.value='a';
elements.analyticsTerm.value='Term 3';
context.renderAnalytics();
assert.match(elements.analyticsSummary.innerHTML,/N\/A/);
assert.match(elements.analyticsBreakdown.innerHTML,/No assessments/);
assert.equal(context.chartInstances.analyticsStudentChart,undefined);
console.log('Advanced analytics tests passed.');
