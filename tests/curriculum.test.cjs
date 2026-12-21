const assert = require('node:assert/strict');
const c = require('../curriculum.js');

assert.equal(c.curriculumForClass('Grade 9 East'), 'junior');
assert.equal(c.curriculumForClass('Grade 11 West'), 'senior');
assert.equal(c.curriculumForClass('Grade 12 East'), 'senior');
assert.equal(c.curriculumForClass('Form 4 East'), 'kcse');
assert.equal(c.curriculumForClass('Unknown'), 'unknown');
assert(c.subjectsForClass('Grade 7 East').includes('Integrated Science'));
assert(c.subjectsForClass('Grade 9 West').includes('Pre-Technical Studies'));
assert(c.subjectsForClass('Grade 10 East').includes('History and Citizenship'));
assert(c.subjectsForClass('Grade 11 East').includes('Essential Mathematics'));
assert(c.subjectsForClass('Grade 12 West').includes('Essential Mathematics'));
assert(c.subjectsForClass('Form 4 East').includes('History and Government'));
assert(c.subjectsForClass('Form 4 East').includes('Business Studies'));
assert(!c.subjectsForClass('Grade 7 East').includes('Physics'));
assert(!c.subjectsForClass('Form 4 East').includes('Pre-Technical Studies'));
assert.equal(c.assessmentPercent({test1:20,test2:25,test3:30,exam:60}),85);
assert.equal(c.assessmentPercent({test1:0,exam:0}),0);
assert.equal(c.assessmentPercent({test1:24}),80);
assert.equal(c.assessmentPercent({exam:35}),50);
assert.equal(c.assessmentPercent({test1:null,exam:''}),null);
assert.equal(c.assessmentPercent({test1:31,exam:-1}),null);
assert.deepEqual(c.missingSubjects(['Christian Religious Education','Creative Arts and Sports','Mathematics'],[
  {subject:'CRE',cbcLevel:'ME1'},{subject:'Creative Arts & Sports',test1:0}
]),['Mathematics']);
for (const [score,level] of [[0,'BE2'],[10,'BE2'],[11,'BE1'],[21,'AE2'],[31,'AE1'],[41,'ME2'],[58,'ME1'],[75,'EE2'],[90,'EE1'],[100,'EE1']]) {
  assert.equal(c.kjseaLevelForScore(score),level);
}
assert.equal(c.kjseaLevelForScore(null),null);
assert.equal(c.kjseaLevelForScore(101),null);
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
const classes = html.slice(html.indexOf('    const CLASSES = ['),html.indexOf('    const SUBJECTS ='));
assert(classes.includes("'Grade 12'"));
assert(!/\b(East|West)\b/.test(classes));
assert(!classes.includes('Form 3'));
assert.equal(c.canonicalClass('Grade 12 West'),'Grade 12');
assert.equal(c.canonicalClass('Form 4 East'),'Form 4');
assert.equal(c.canonicalClass('Form 3 East'),'Form 3 East');
assert.equal(c.canonicalClass('Unknown East'),'Unknown East');
assert.deepEqual(c.normalizeSchoolRecord({class:'Grade 7 East',studentClass:'Grade 7 West',classes:['Grade 7 East','Form 4 West']}),
  {class:'Grade 7',studentClass:'Grade 7',classes:['Grade 7','Form 4']});
const gradeStart = html.indexOf('    const KENYAN_GRADES = [');
const gradeEnd = html.indexOf('    const PREFECT_ROLES',gradeStart);
const gradeFnStart = html.indexOf('    function getKenyanGrade(');
const gradeFnEnd = html.indexOf('    function hasActualScores(',gradeFnStart);
const gradeContext = {};
vm.createContext(gradeContext);
vm.runInContext(html.slice(gradeStart,gradeEnd) + html.slice(gradeFnStart,gradeFnEnd),gradeContext);
for (const [score,grade] of [[0,'E'],[24,'E'],[25,'D-'],[30,'D'],[35,'D+'],[40,'C-'],[45,'C'],[55,'C+'],[60,'B-'],[65,'B'],[70,'B+'],[75,'A-'],[80,'A'],[100,'A']]) {
  assert.equal(gradeContext.getKenyanGrade(score).grade,grade);
}
assert.equal(gradeContext.getKenyanGrade(null),null);
assert.equal(gradeContext.getKenyanGrade(101),null);
console.log('Curriculum tests passed.');
