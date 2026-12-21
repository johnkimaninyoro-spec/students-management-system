const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function rankingSubjectScores(');
const end = html.indexOf('function renderClassPerformance()', start);
assert(start >= 0 && end > start);
const curriculum = require('../curriculum.js');
const context = {MaraCurriculum:curriculum, hasActualScores:r=>typeof r.score === 'number', assessmentScore:r=>r.score};
vm.runInNewContext(html.slice(start,end),context);
const scores = context.rankingSubjectScores([
  {subject:'English',academicYear:2026,term:'Term 1',examType:'Opener',score:50},
  {subject:'English',academicYear:2026,term:'Term 1',examType:'End Term',score:80},
  {subject:'English',academicYear:2026,term:'Term 2',examType:'End Term',score:90},
  {subject:'Kiswahili',academicYear:2026,term:'Term 1',examType:'End Term',score:97},
  {subject:'Missing',score:null}
]);
assert.equal(JSON.stringify(scores), JSON.stringify([85,97]));
assert.match(html, /<th>Overall Status<\/th><th>Subjects Graded<\/th>/);
assert.doesNotMatch(html, /<th>Passed<\/th><th>Failed<\/th>/);
console.log('Ranking tests passed');
