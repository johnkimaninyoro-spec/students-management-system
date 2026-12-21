import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getFirestore, doc, collection, query, where, getDoc, getDocs, writeBatch, serverTimestamp, orderBy } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { parentFeeSummary } from './parent-fees.js';
import './curriculum.js?v=single-class-1';

const app = initializeApp({
  apiKey: 'AIzaSyDH5MhXMp5WCXLdBtsNaVz1bPs13DrOkFw',
  authDomain: 'mara-christian-school.firebaseapp.com',
  projectId: 'mara-christian-school',
  messagingSenderId: '348620195835',
  appId: '1:348620195835:web:dba83222f99204cd62ed5e'
}, 'parent-portal');
const auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
let registering = false, requestMode = false, childIds = [], panel = 'results', generation = 0;
const money = n => 'KES ' + new Intl.NumberFormat('en-KE', { maximumFractionDigits: 2 }).format(Number(n) || 0);
const nameOf = s => s.fullName || [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ') || s.admNo || 'Student';
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}
function message(text, error = false) {
  $('authMessage').textContent = text;
  $('authMessage').className = error ? 'error' : 'success';
}
function setMode(value) {
  requestMode = value;
  $('nameGroup').hidden = !value;
  $('name').required = value;
  $('password').autocomplete = value ? 'new-password' : 'current-password';
  $('authTitle').textContent = value ? 'Request parent access' : 'Parent sign in';
  $('authIntro').textContent = value ? 'An administrator will verify your identity and link your children before access is granted.' : "View your linked children's school information.";
  $('submitAuth').textContent = value ? 'Submit request' : 'Sign in';
  $('switchAuth').textContent = value ? 'Back to sign in' : 'Request parent access';
  $('resetPassword').hidden = value;
  message('');
}
$('switchAuth').onclick = () => setMode(!requestMode);
$('resetPassword').onclick = async () => {
  const email = $('email').value.trim();
  if (!email || !$('email').reportValidity()) { message('Enter your email address first.', true); return; }
  try { await sendPasswordResetEmail(auth, email); message('If the account exists, a password reset email will be sent.'); }
  catch (_) { message('Could not request a reset. Please try again.', true); }
};
$('authForm').onsubmit = async event => {
  event.preventDefault();
  $('submitAuth').disabled = true; message('');
  const email = $('email').value.trim(), password = $('password').value;
  try {
    if (requestMode) {
      registering = true;
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const uid = credential.user.uid, fullName = $('name').value.trim();
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), { email, fullName, role: 'parent', approvalStatus: 'pending', linkedStudentIds: [], createdAt: serverTimestamp(), loginCount: 0 });
      batch.set(doc(db, 'pendingRegistrations', uid), { uid, email, fullName, requestedRole: 'parent', status: 'pending', createdAt: serverTimestamp() });
      await batch.commit();
      await signOut(auth);
      setMode(false);
      message('Request submitted. An administrator must approve and link your children.');
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    if (registering && auth.currentUser) await signOut(auth).catch(() => {});
    const friendly = { 'auth/invalid-credential': 'Email or password is incorrect.', 'auth/email-already-in-use': 'This email already has an account. Try signing in.', 'auth/weak-password': 'Use a password with at least six characters.' };
    message(friendly[error.code] || error.message || 'Sign in failed.', true);
  } finally { registering = false; $('submitAuth').disabled = false; }
};
function showAuth() {
  generation++;
  childIds = []; $('child').replaceChildren(); $('panel').replaceChildren();
  $('portal').hidden = true; $('authCard').hidden = false; $('password').value = '';
}
onAuthStateChanged(auth, async user => {
  if (registering) return;
  if (!user) { showAuth(); return; }
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    const profile = snap.exists() ? snap.data() : null;
    if (!profile || profile.role !== 'parent' || profile.approvalStatus !== 'approved') {
      await signOut(auth);
      message(profile?.role === 'parent' && profile.approvalStatus === 'pending' ? 'Your request is awaiting administrator approval.' : 'This account does not have approved parent access.', true);
      return;
    }
    childIds = Array.isArray(profile.linkedStudentIds) ? [...new Set(profile.linkedStudentIds.filter(id => typeof id === 'string' && id && !id.includes('/')))] : [];
    $('welcome').textContent = 'Welcome, ' + (profile.fullName || user.email);
    $('authCard').hidden = true; $('portal').hidden = false;
    $('child').replaceChildren();
    const children = await Promise.all(childIds.map(async id => {
      const student = await getDoc(doc(db, 'students', id));
      return student.exists() ? { id, ...student.data() } : null;
    }));
    children.filter(Boolean).forEach(student => $('child').add(new Option(nameOf(student) + (student.class ? ' · ' + globalThis.MaraCurriculum.canonicalClass(student.class) : ''), student.id)));
    const now = new Date().getFullYear();
    $('year').replaceChildren();
    for (let y = now; y >= now - 5; y--) $('year').add(new Option(String(y), String(y)));
    await render();
  } catch (error) {
    await signOut(auth).catch(() => {});
    message('Could not open the parent portal: ' + error.message, true);
  }
});
$('logout').onclick = () => signOut(auth);
$('refresh').onclick = async () => {
  // Reload the approved links as well as the selected records.
  if (auth.currentUser) {
    try {
      const profile = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const data = profile.data();
      if (!data || data.role !== 'parent' || data.approvalStatus !== 'approved' ||
          JSON.stringify(data.linkedStudentIds || []) !== JSON.stringify(childIds)) {
        location.reload(); return;
      }
      await render();
    } catch (error) { $('portalMessage').textContent = error.message; }
  }
};
['child','year','term'].forEach(id => $(id).onchange = () => render());
document.querySelectorAll('[data-panel]').forEach(button => button.onclick = () => {
  panel = button.dataset.panel;
  document.querySelectorAll('[data-panel]').forEach(b => {
    b.setAttribute('aria-selected', String(b === button));
    b.classList.toggle('secondary', b !== button);
  });
  render();
});
async function records(name, id) {
  const snapshot = await getDocs(query(collection(db, name), where('studentId', '==', id)));
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
}
function table(headers, rows) {
  const wrap = element('div', undefined, 'table'), t = element('table'), head = element('thead'), hr = element('tr'), body = element('tbody');
  headers.forEach(h => hr.append(element('th', h))); head.append(hr);
  rows.forEach(values => { const tr = element('tr'); values.forEach(v => tr.append(element('td', v ?? '—'))); body.append(tr); });
  t.append(head, body); wrap.append(t); return wrap;
}
async function render() {
  const current = ++generation, target = $('panel'), id = $('child').value, year = Number($('year').value), term = $('term').value;
  $('portalMessage').textContent = '';
  target.replaceChildren(element('p', 'Loading…', 'muted'));
  if (panel !== 'announcements' && !id) {
    target.replaceChildren(element('p', 'No children are linked yet. Contact the school administrator.', 'muted')); return;
  }
  try {
    let content;
    if (panel === 'announcements') {
      const snap = await getDocs(query(collection(db, 'parentAnnouncements'), orderBy('publishedAt', 'desc')));
      content = element('div'); content.append(element('h2', 'School announcements'));
      if (snap.empty) content.append(element('p', 'No announcements yet.', 'muted'));
      snap.forEach(d => {
        const a = d.data(), notice = element('article', undefined, 'notice');
        notice.append(element('strong', a.title), element('p', a.message));
        if (a.publishedAt?.toDate) notice.append(element('small', a.publishedAt.toDate().toLocaleDateString('en-GB'), 'muted'));
        content.append(notice);
      });
    } else if (panel === 'results') {
      const grades = (await records('grades', id)).filter(g => String(g.academicYear) === String(year) && (term === 'all' || g.term === term));
      grades.sort((a,b) => String(a.subject).localeCompare(String(b.subject)) || String(a.term).localeCompare(String(b.term)));
      content = element('div'); content.append(element('h2', 'Academic results'));
      if (!grades.length) content.append(element('p', 'No results recorded for this period.', 'muted'));
      else content.append(table(['Subject','Term / assessment','Scores','CBC level','Teacher comment'], grades.map(g => [
        g.subject, [g.term,g.examType].filter(Boolean).join(' · '),
        [['Test 1',g.test1],['Test 2',g.test2],['Test 3',g.test3],['Exam',g.exam]].filter(([,v]) => v !== null && v !== undefined && v !== '').map(([k,v]) => k + ': ' + v).join(' · ') || '—',
        g.cbcLevel || '—', g.teacherComment || '—'
      ])));
    } else if (panel === 'attendance') {
      const attendance = (await records('attendance', id)).filter(a => String(a.date || '').startsWith(String(year)));
      attendance.sort((a,b) => String(b.date).localeCompare(String(a.date)));
      content = element('div'); content.append(element('h2', 'Attendance · ' + year));
      content.append(element('p', 'Attendance is shown for the academic year.', 'muted'));
      const metrics = element('div', undefined, 'metrics');
      [['Present',attendance.filter(a => a.status === 'Present').length],['Absent',attendance.filter(a => a.status === 'Absent').length]].forEach(([label,count]) => {
        const box = element('div', label); box.append(element('strong', count)); metrics.append(box);
      });
      content.append(metrics);
      if (attendance.length) content.append(table(['Date','Status'], attendance.map(a => [a.date,a.status])));
      else content.append(element('p', 'No attendance records for this year.', 'muted'));
    } else {
      const [accountSnap, payments] = await Promise.all([getDoc(doc(db, 'feeAccounts', id)), records('feePayments', id)]);
      content = element('div'); content.append(element('h2', 'School fees'));
      if (!accountSnap.exists()) content.append(element('p', 'No fee account has been created yet.', 'muted'));
      else {
        const account = { id, ...accountSnap.data() };
        const summary = parentFeeSummary(account, payments, year, term);
        const metrics = element('div', undefined, 'metrics');
        [['Fees charged',summary.charged,''],['Paid / allocated',summary.paid,'credit'],[summary.balance < 0 ? 'Credit' : 'Balance',Math.abs(summary.balance),summary.balance < 0 ? 'credit' : summary.balance > 0 ? 'arrears' : '']].forEach(([label,amount,style]) => {
          const box = element('div', label); box.append(element('strong', (style === 'credit' && label === 'Credit' ? '+' : '') + money(amount), style)); metrics.append(box);
        });
        content.append(metrics, element('p', 'Payments awaiting approval are included until rejected.', 'muted'));
        content.append(table(['Term','Charged','Paid / allocated','Balance'], ['Term 1','Term 2','Term 3'].map(t => {
          const v = parentFeeSummary(account, payments, year, t);
          return [t,money(v.charged),money(v.paid),v.balance < 0 ? '+' + money(-v.balance) + ' credit' : money(v.balance)];
        })));
      }
    }
    if (current === generation) target.replaceChildren(content);
  } catch (error) {
    if (current === generation) target.replaceChildren(element('p', 'Could not load this information. Please refresh or contact the school. ' + error.message, 'error'));
  }
}
