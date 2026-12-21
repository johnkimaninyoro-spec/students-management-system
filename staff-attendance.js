(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MaraStaffAttendance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  const statuses = ['Present','Late','Absent','Leave'];
  const leaders = ['admin','director','principal','deputy principal','deputy_principal','deputy-principal'];
  const editors = ['admin','principal','deputy principal','deputy_principal','deputy-principal'];
  const canView = role => leaders.includes(role);
  const canEdit = role => editors.includes(role);
  const isTeacher = t => t.status === 'Active' && (!t.type || t.type === 'teaching');
  function summarize(teachers, records, start, end) {
    const result = teachers.filter(isTeacher).map(t => {
      const days = new Map();
      records.filter(r => r.teacherId === t.id && r.date >= start && r.date <= end && statuses.includes(r.status))
        .forEach(r => days.set(r.date, r));
      const counts = {Present:0,Late:0,Absent:0,Leave:0};
      for (const r of days.values()) counts[r.status]++;
      const attended = counts.Present + counts.Late;
      const eligible = attended + counts.Absent;
      const timedOnTime = [...days.values()].filter(r => r.status === 'Present' && /^\d{2}:\d{2}$/.test(r.arrival || '')).length;
      const timed = timedOnTime + counts.Late;
      return {teacher:t, counts, recorded:days.size, rate:eligible ? attended / eligible * 100 : null,
        punctuality:timed ? timedOnTime / timed * 100 : null};
    }).sort((a,b) => (b.rate ?? -1) - (a.rate ?? -1) || String(a.teacher.name).localeCompare(String(b.teacher.name)));
    let previous = null, rank = 0;
    result.forEach((r,i) => {
      if (r.rate === null) { r.rank = null; return; }
      if (previous === null || r.rate !== previous) rank = i + 1;
      r.rank = rank; previous = r.rate;
    });
    return result;
  }
  return {statuses, canView, canEdit, isTeacher, summarize};
});
