const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
let m;
let idx = 0;
while ((m = scriptRegex.exec(html)) !== null) {
  idx++;
  const code = m[1];
  console.log('--- script', idx, '---');
  try {
    new Function(code);
    console.log('parse ok');
  } catch (e) {
    console.log('parse FAILED:', e.message);
    if (e.stack) {
      console.log('stack:', e.stack.split('\n').slice(0, 5).join('\n'));
    }
    if (e.lineNumber) console.log('lineNumber', e.lineNumber);
    if (e.columnNumber) console.log('columnNumber', e.columnNumber);
    const lines = code.split(/\r?\n/);
    const extract = (l) => {
      const start = Math.max(0, l - 6);
      const end = Math.min(lines.length, l + 4);
      for (let i = start; i < end; i++) {
        console.log(`${i + 1}: ${lines[i]}`);
      }
    };
    extract(1);
    break;
  }
}
