const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const re = /<script(?:\s[^>]*)?>([\s\S]*)<\/script>\s*$/mi;
const m = html.match(re);
if (!m) { console.error('no match'); process.exit(1); }
const script = m[1];
let inSingle=false, inDouble=false, inTemplate=false, inLineComment=false, inBlockComment=false, escaped=false;
let line=1, col=0;
const lines = script.split(/\r?\n/);
for (let li=0; li<lines.length; li++) {
  const lineText = lines[li];
  for (let ci=0; ci<lineText.length; ci++) {
    const ch=lineText[ci];
    const next = lineText[ci+1] || '\n';
    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch==='*' && next==='/' ) { inBlockComment=false; ci++; col+=2; continue; }
      continue;
    }
    if (inTemplate) {
      if (escaped) { escaped=false; }
      else if (ch==='\\') { escaped=true; }
      else if (ch==='`') { inTemplate=false; }
    } else if (inSingle) {
      if (escaped) { escaped=false; }
      else if (ch==='\\') { escaped=true; }
      else if (ch==="'") { inSingle=false; }
    } else if (inDouble) {
      if (escaped) { escaped=false; }
      else if (ch==='\\') { escaped=true; }
      else if (ch==='"') { inDouble=false; }
    } else {
      if (ch==='/' && next==='/' ) { inLineComment=true; ci++; continue; }
      if (ch==='/' && next==='*') { inBlockComment=true; ci++; continue; }
      if (ch==='`') { inTemplate=true; }
      else if (ch==="'") { inSingle=true; }
      else if (ch==='"') { inDouble=true; }
    }
  }
  if (inDouble || inSingle || inTemplate) {
    console.log(`line ${li+1} after scan inDouble=${inDouble} inSingle=${inSingle} inTemplate=${inTemplate} text=${lineText}`);
  }
}
console.log('end state', { inDouble, inSingle, inTemplate });
