const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('// Select learners by ID');
const end = html.indexOf('// 4. Save grade with search validation', start);
assert(start >= 0 && end > start);
assert.match(html, /id="g_class"[^>]*readonly/);
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    value: '', textContent: '', style: {}, children: [], events: {},
    replaceChildren() { this.children = []; this.textContent = ''; },
    append(child) { this.children.push(child); },
    addEventListener(name, callback) { this.events[name] = callback; }
  });
  return elements.get(id);
}
const refreshed = [];
const context = {
  window: {},
  document: {getElementById: element, createElement: () => element(Symbol())},
  studentsCache: [
    {id:'one', firstName:'Jane', middleName:'A', lastName:'Kimani', class:'Grade 7 East', admNo:'101'},
    {id:'two', fullName:'Alex Njoroge', class:'Grade 12', admNo:'102'},
    {id:'inactive', fullName:'Hidden Student', class:'Form 4', active:false}
  ],
  MaraCurriculum: require('../curriculum.js'),
  refreshCurriculumGradeForm: value => refreshed.push(value),
  showToast() {}
};
vm.runInNewContext(html.slice(start, end), context);
context.window.filterStudentList('Jane Kimani');
assert.equal(element('g_studentSuggestions').children.length, 1);
element('g_studentSuggestions').children[0].events.click();
assert.equal(element('g_studentId').value, 'one');
assert.equal(element('g_class').value, 'Grade 7');
assert.equal(refreshed.at(-1), 'Grade 7');
context.window.filterStudentList('Alex');
assert.equal(element('g_studentId').value, '');
assert.equal(element('g_class').value, '');
element('g_studentSuggestions').children[0].events.click();
assert.equal(element('g_class').value, 'Grade 12');
context.window.filterStudentList('Hidden');
assert.equal(element('g_studentSuggestions').children.length, 0);
console.log('Grade student selection tests passed');
