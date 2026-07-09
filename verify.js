#!/usr/bin/env node

// Setup verification script - run this to check if everything is ready

const fs = require('fs');
const path = require('path');

console.log('🔍 Shop Manager - Setup Verification\n');

let allGood = true;

// Check Node.js version
console.log('1. Checking Node.js...');
const nodeVersion = process.version;
console.log(`   ✓ Node.js ${nodeVersion} installed`);

// Check package.json exists
console.log('\n2. Checking package.json...');
if (fs.existsSync('./package.json')) {
  console.log('   ✓ package.json found');
} else {
  console.log('   ✗ package.json NOT found');
  allGood = false;
}

// Check node_modules
console.log('\n3. Checking dependencies...');
if (fs.existsSync('./node_modules')) {
  console.log('   ✓ Dependencies installed (node_modules found)');
} else {
  console.log('   ✗ Dependencies NOT installed');
  console.log('   Run: npm install');
  allGood = false;
}

// Check critical files
console.log('\n4. Checking required files...');
const requiredFiles = [
  'server.js',
  'index.html',
  'package.json'
];

requiredFiles.forEach(file => {
  if (fs.existsSync(file)) {
    console.log(`   ✓ ${file}`);
  } else {
    console.log(`   ✗ ${file} NOT found`);
    allGood = false;
  }
});

// Check essential npm packages
console.log('\n5. Checking npm packages...');
const packages = ['express', 'sqlite3', 'cors'];
packages.forEach(pkg => {
  try {
    require.resolve(pkg);
    console.log(`   ✓ ${pkg}`);
  } catch (e) {
    console.log(`   ✗ ${pkg} NOT installed`);
    allGood = false;
  }
});

// Summary
console.log('\n' + '='.repeat(50));
if (allGood) {
  console.log('\n✅ Everything looks good! Ready to start.\n');
  console.log('Next step: npm start\n');
} else {
  console.log('\n⚠️  Some issues found. Run: npm install\n');
}
console.log('='.repeat(50) + '\n');

process.exit(allGood ? 0 : 1);
