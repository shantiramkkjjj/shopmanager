const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scriptMatch = /<script[^>]*>([\s\S]*?)<\/script>/i.exec(html);
if (!scriptMatch) {
  console.error('No script block found');
  process.exit(1);
}
const code = scriptMatch[1];
const lines = code.split(/\r?\n/);
const targets = [35, 683, 1315, 1319];
for (const target of targets) {
  console.log('=== around line', target, '===');
  const start = Math.max(0, target - 5 - 1);
  const end = Math.min(lines.length, target + 5);
  for (let i = start; i < end; i++) {
    console.log((i+1).toString().padStart(4, ' ') + ': ' + lines[i]);
  }
  console.log('');
}
