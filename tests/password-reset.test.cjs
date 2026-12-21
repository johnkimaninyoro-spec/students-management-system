const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start = html.indexOf('window.showUserPasswordReset = function');
const end = html.indexOf('function renderRegistrations()', start);
assert(start >= 0 && end > start);
(async () => {
  let sent = [], logs = [], opened = 0, closed = 0;
  const button = {};
  const context = {window:{}, currentUser:{role:'director'}, usersCache:[{id:'u',email:'teacher@school.com'}],
    auth:{currentUser:{uid:'admin'}}, staffEscape:String, showToast(){},
    openModal(){opened++;}, closeModal(){closed++;}, document:{getElementById:()=>button},
    sendPasswordResetEmail:async (_,email)=>sent.push(email), addAuditLog:async (...args)=>logs.push(args)};
  vm.runInNewContext(html.slice(start,end),context);
  context.window.showUserPasswordReset('u');
  assert.equal(opened,0);
  context.currentUser.role = 'admin';
  context.window.showUserPasswordReset('u');
  assert.equal(opened,1);
  await button.onclick();
  assert.deepEqual(sent,['teacher@school.com']);
  assert.equal(logs.length,1);
  assert.equal(closed,1);
  console.log('Password reset tests passed');
})().catch(error => { console.error(error); process.exitCode=1; });
