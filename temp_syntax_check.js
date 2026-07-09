const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
const script = scriptRegex.exec(html);
if (!script) {
  console.error('No <script> block found');
  process.exit(1);
}
const code = script[1];
let line = 1;
let col = 0;
const stack = [];
for (let i = 0; i < code.length; i++) {
  const ch = code[i];
  if (ch === '\n') { line++; col = 0; }
  else { col++; }
  if (ch === '\\') {
    if (stack.length) {
      stack[stack.length - 1].escaped = !stack[stack.length - 1].escaped;
    }
    continue;
  }
  const top = stack[stack.length - 1];
  if (ch === '`') {
    if (top && top.type === '`' && !top.escaped) {
      stack.pop();
    } else {
      stack.push({ type: '`', line, col, escaped: false });
    }
  } else if (ch === '"' || ch === "'") {
    if (top && top.type === ch && !top.escaped) {
      stack.pop();
    } else if (!top || top.type !== '`') {
      stack.push({ type: ch, line, col, escaped: false });
    }
  } else if (top) {
    top.escaped = false;
  }
}
console.log('unclosed stacks:', JSON.stringify(stack, null, 2));
const lines = code.split(/\r?\n/);
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('class ') || lines[i].includes('data-open-') || lines[i].includes('bill-history-search') || lines[i].includes('viewBillHistoryCategory')) {
    console.log(i+1, lines[i]);
  }
}
