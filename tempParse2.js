const fs = require('fs');
const html = fs.readFileSync('index.html','utf8');
const re = /<script(?:\s[^>]*)?>([\s\S]*)<\/script>\s*$/mi;
const m = html.match(re);
if (!m) {
  console.error('no match');
  process.exit(1);
}
const script = m[1];
let inSingle=false, inDouble=false, inTemplate=false, inLineComment=false, inBlockComment=false, escaped=false;
let line=1, col=0;
const report = [];
for (let i=0; i<script.length; i++) {
  const ch = script[i];
  const next = script[i+1];
  if (ch === '\n') {
    line++; col=0;
    inLineComment=false;
    continue;
  }
  if (inLineComment) { col++; continue; }
  if (inBlockComment) {
    if (ch === '*' && next === '/') { inBlockComment=false; i++; col+=2; continue; }
    col++; continue;
  }
  if (!inSingle && !inDouble && !inTemplate) {
    if (ch === '/' && next === '/') { inLineComment=true; i++; col+=2; continue; }
    if (ch === '/' && next === '*') { inBlockComment=true; i++; col+=2; continue; }
  }
  if (inTemplate) {
    if (escaped) { escaped=false; }
    else if (ch === '\\') { escaped=true; }
    else if (ch === '`') { inTemplate=false; }
  } else if (inSingle) {
    if (escaped) { escaped=false; }
    else if (ch === '\\') { escaped=true; }
    else if (ch === "'") { inSingle=false; }
  } else if (inDouble) {
    if (escaped) { escaped=false; }
    else if (ch === '\\') { escaped=true; }
    else if (ch === '"') { inDouble=false; }
  } else {
    if (ch === "'") { inSingle=true; }
    else if (ch === '"') { inDouble=true; }
    else if (ch === '`') { inTemplate=true; }
    else if (/\bclass\b/.test(script.slice(i, i+6))) {
      const prev = script[i-1] || ' ';
      const after = script[i+5] || ' ';
      if (!/[A-Za-z0-9_$]/.test(prev) && !/[A-Za-z0-9_$]/.test(after)) {
        report.push({line, col: col+1, snippet: script.slice(Math.max(0, i-30), Math.min(script.length, i+30))});
        break;
      }
    }
  }
  col++;
}
console.log('report', report);
console.log('final state inTemplate', inTemplate, 'inSingle', inSingle, 'inDouble', inDouble);
