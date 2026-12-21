const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const a = require('../staff-attendance.js');
const teachers = [
  {id:'a',name:'A',type:'teaching',status:'Active'},
  {id:'b',name:'B',type:'teaching',status:'Active'},
  {id:'c',name:'C',type:'teaching',status:'Active'},
  {id:'d',name:'D',type:'maintenance',status:'Active'}
];
const records = [
  {teacherId:'a',date:'2026-12-01',status:'Present',arrival:'07:15'},
  {teacherId:'a',date:'2026-12-02',status:'Late',arrival:'08:00'},
  {teacherId:'a',date:'2026-12-03',status:'Leave'},
  {teacherId:'b',date:'2026-12-01',status:'Present'},
  {teacherId:'b',date:'2026-12-02',status:'Absent'},
  {teacherId:'b',date:'2026-11-01',status:'Present'}
];
const rows = a.summarize(teachers,records,'2026-12-01','2026-12-31');
assert.equal(rows.length,3);
assert.equal(rows[0].teacher.id,'a');
assert.equal(rows[0].rate,100);
assert.equal(rows[0].punctuality,50);
assert.equal(rows[1].rate,50);
assert.equal(rows[1].punctuality,null);
assert.equal(rows[2].rank,null);
assert(a.canView('director') && !a.canEdit('director'));
assert(a.canEdit('deputy principal') && !a.canView('teacher'));
const rules = fs.readFileSync(path.join(__dirname,'..','firestore.rules'),'utf8');
assert.match(rules,/match \/teacherAttendance\//);
assert.match(rules,/role\(\) != 'teacher' && role\(\) != 'director'/);
console.log('Staff attendance tests passed');
