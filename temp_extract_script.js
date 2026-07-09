const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
let m;
const scripts = [];
while ((m = scriptRegex.exec(html)) !== null) {
  scripts.push(m[1]);
}
if (scripts.length < 2) {
  console.error('Did not find second script block');
  process.exit(1);
}
fs.writeFileSync('temp2.js', scripts[1], 'utf8');
console.log('written temp2.js with length', scripts[1].length);
