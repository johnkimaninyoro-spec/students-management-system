const fs = require('node:fs');
const path = require('node:path');
const output = path.join(__dirname, '.hosting-public');
fs.mkdirSync(output, { recursive: true });
const files = ['index.html', 'curriculum.js', 'staff-attendance.js', 'finance-login.html', 'director-login.html', 'clinic-login.html', 'parent-portal.html', 'parent-portal.js', 'parent-fees.js', 'MCHSLogo.png', 'MCHS Logo.png'];
for (const file of files) fs.copyFileSync(path.join(__dirname, file), path.join(output, file));

const downloads = path.join(output, 'downloads');
fs.mkdirSync(downloads, { recursive: true });
fs.copyFileSync(path.join(__dirname, 'windows-sms-companion', 'Mara-SMS-Companion-Windows.zip'), path.join(downloads, 'Mara-SMS-Companion-Windows.zip'));
fs.copyFileSync(path.join(__dirname, 'tools', 'Mara-Password-Admin-Windows.zip'), path.join(downloads, 'Mara-Password-Admin-Windows.zip'));
