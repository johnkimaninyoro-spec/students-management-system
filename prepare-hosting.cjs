const fs = require('node:fs');
const path = require('node:path');
const output = path.join(__dirname, '.hosting-public');
fs.mkdirSync(output, { recursive: true });
const files = ['index.html', 'finance-login.html', 'director-login.html', 'clinic-login.html', 'MCHSLogo.png', 'MCHS Logo.png'];
for (const file of files) fs.copyFileSync(path.join(__dirname, file), path.join(output, file));
