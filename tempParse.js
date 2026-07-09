const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scripts = html.split(/<script(?:\s[^>]*)?>/i).slice(1).map(s => s.split(/<\/script>/i)[0]);
console.log('script count', scripts.length);
scripts.forEach((code, idx) => {
  console.log('--- script', idx + 1, 'length', code.length);
  const lines = code.split(/\r?\n/);
  console.log('first 10 lines:');
  lines.slice(0, 10).forEach((line, i) => console.log((i+1) + ': ' + line));
  console.log('has class token', /\bclass\b/.test(code));
  if (idx === 1) {
    try { new Function(code); console.log('parse ok'); }
    catch (e) { console.error('parse error', e.message); console.error(e.stack); }
  }
});
