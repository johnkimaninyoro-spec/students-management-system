const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('window.showUserPasswordReset = function');
const end = html.indexOf('function renderRegistrations()', start);
assert(start >= 0 && end > start);
let opened = [], closed = 0;
const button = {};
const context = {window:{}, currentUser:{role:'director'}, usersCache:[{id:'u',email:'teacher@school.com'}],
  staffEscape:String, showToast(){}, openModal(...args){opened.push(args);}, closeModal(){closed++;},
  document:{getElementById:()=>button}};
vm.runInNewContext(html.slice(start,end), context);
context.window.showUserPasswordReset('u');
assert.equal(opened.length,0);
context.currentUser.role = 'admin';
context.window.showUserPasswordReset('u');
assert.equal(opened.length,1);
assert.match(opened[0][1], /teacher@school.com/);
assert.doesNotMatch(opened[0][1], /Send reset link/);
button.onclick();
assert.equal(closed,1);
assert.doesNotMatch(html, /sendPasswordResetEmail/);
console.log('Password reset guidance tests passed');
