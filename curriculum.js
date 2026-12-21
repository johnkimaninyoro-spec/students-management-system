/* Curriculum choices based on the KICD designs and KNEC KCSE regulations.
   Options are available choices, not a requirement that every learner takes them. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MaraCurriculum = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const juniorCore = ['English','Kiswahili','Mathematics','Integrated Science','Social Studies','Agriculture','Pre-Technical Studies','Creative Arts and Sports'];
  const juniorOptions = ['Christian Religious Education','Islamic Religious Education','Hindu Religious Education','Kenyan Sign Language','Arabic','French','German','Indigenous Language','Mandarin'];
  const seniorCore = ['English','Kiswahili','Core Mathematics','Essential Mathematics','Community Service Learning'];
  const seniorOptions = ['Agriculture','Home Science','Computer Studies','ICT','Fine Arts','Music and Dance','Physical Education','Sports and Recreation','Theatre and Film','Arabic','French','German','Mandarin Chinese','Business Studies','Geography','History and Citizenship','Fasihi ya Kiswahili','Indigenous Languages','Literature in English','Biology','Chemistry','General Science','Physics','Christian Religious Education','Hindu Religious Education','Islamic Religious Education','Aviation','Building Construction','Electricity','Marine and Fisheries Technology','Media Technology','Metalwork','Power Mechanics','Woodwork'];
  const kcse = ['English','Kiswahili','Mathematics','Mathematics Alternative A','Mathematics Alternative B','Biology','Physics','Chemistry','Biology for the Blind','General Science','History and Government','Geography','Christian Religious Education','Islamic Religious Education','Hindu Religious Education','Home Science','Art and Design','Agriculture','Woodwork','Metalwork','Building Construction','Power Mechanics','Electricity','Drawing and Design','Aviation Technology','Computer Studies','French','German','Arabic','Kenyan Sign Language','Music','Business Studies'];
  const legacy = ['Mathematics','English','Kiswahili','Biology','Chemistry','Physics','KSL','Creative Arts & Sports','Core Maths','Science','Social Studies','CRE','Agriculture','Business Studies','Computer Studies','History','Geography','Literature','Home Science','Art & Craft','CSL','PRT/Coding'];
  const aliases = {
    'ksl':'Kenyan Sign Language','kenya sign language':'Kenyan Sign Language',
    'creative arts & sports':'Creative Arts and Sports','cre':'Christian Religious Education',
    'ire':'Islamic Religious Education','hre':'Hindu Religious Education',
    'core maths':'Core Mathematics','csl':'Community Service Learning'
  };
  function canonicalSubject(value) {
    const clean = String(value || '').trim().replace(/\s+/g,' ');
    return (aliases[clean.toLowerCase()] || clean).toLowerCase();
  }
  function curriculumForClass(name) {
    const c = String(name || '').trim();
    if (/^Grade\s*(7|8|9)\b/i.test(c)) return 'junior';
    if (/^Grade\s*(10|11|12)\b/i.test(c)) return 'senior';
    if (/^Form\s*[1-4]\b/i.test(c)) return 'kcse';
    return 'unknown';
  }
  function canonicalClass(value) {
    const name = String(value || '').trim();
    const grade = name.match(/^Grade\s*(7|8|9|10|11|12)(?:\s+(?:East|West))?$/i);
    if (grade) return 'Grade ' + grade[1];
    if (/^Form\s*4(?:\s+(?:East|West))?$/i.test(name)) return 'Form 4';
    return name;
  }
  function normalizeSchoolRecord(record) {
    const result = {...record};
    for (const field of ['class','studentClass']) {
      if (typeof result[field] === 'string') result[field] = canonicalClass(result[field]);
    }
    if (Array.isArray(result.classes)) result.classes = result.classes.map(canonicalClass);
    else if (typeof result.classes === 'string') result.classes = result.classes.split(',').map(canonicalClass).join(', ');
    return result;
  }
  function subjectsForClass(name) {
    const type = curriculumForClass(name);
    if (type === 'junior') return [...juniorCore,...juniorOptions];
    if (type === 'senior') return [...seniorCore,...seniorOptions];
    if (type === 'kcse') return [...kcse];
    return [...new Set([...juniorCore,...juniorOptions,...seniorCore,...seniorOptions,...kcse,...legacy])];
  }
  function assessmentPercent(record) {
    const tests = [];
    let exam = null;
    for (const [field,max] of [['test1',30],['test2',30],['test3',30],['exam',70]]) {
      const raw = record?.[field];
      if (raw === null || raw === undefined || String(raw).trim() === '') continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > max) continue;
      if (field === 'exam') exam = value;
      else tests.push(value);
    }
    const earned = (tests.length ? tests.reduce((a,b) => a+b,0) / tests.length : 0) + (exam ?? 0);
    const possible = (tests.length ? 30 : 0) + (exam !== null ? 70 : 0);
    return possible ? earned * 100 / possible : null;
  }
  function missingSubjects(expected, records) {
    const recorded = new Set(records.filter(r => assessmentPercent(r) !== null || r.cbcLevel).map(r => canonicalSubject(r.subject)));
    return expected.filter(subject => !recorded.has(canonicalSubject(subject)));
  }
  function kjseaLevelForScore(score) {
    if (score === null || score === undefined || String(score).trim() === '' || !Number.isFinite(Number(score)) || score < 0 || score > 100) return null;
    const n = Math.round(Number(score));
    return [[90,'EE1'],[75,'EE2'],[58,'ME1'],[41,'ME2'],[31,'AE1'],[21,'AE2'],[11,'BE1'],[0,'BE2']]
      .find(([minimum]) => n >= minimum)[1];
  }
  return {curriculumForClass, canonicalClass, normalizeSchoolRecord, subjectsForClass, canonicalSubject, assessmentPercent, missingSubjects, kjseaLevelForScore,
    juniorCore:[...juniorCore], seniorCore:[...seniorCore]};
});
