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
    const lines = code.split(/\r?\n/);
    const stack = [];
    let line = 1, col = 0;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if (ch === '\n') { line++; col = 0; continue; }
      col++;
      if (ch === '\\') { if (stack.length) stack[stack.length - 1].escaped = !stack[stack.length - 1].escaped; continue; }
      const top = stack[stack.length - 1];
      if (ch === '`') {
        if (top && top.type === '`' && !top.escaped) stack.pop(); else stack.push({type:'`',line,col,escaped:false});
      } else if (ch === '"' || ch === "'") {
        if (top && top.type === ch && !top.escaped) stack.pop(); else if (!top || top.type !== '`') stack.push({type:ch,line,col,escaped:false});
      } else if (top) {
        top.escaped = false;
      }
    }
    console.log('unclosed', stack);
    console.log('first 200 chars of code:', code.slice(0,200));
    break;
  }
}
