const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = __dirname;
const out = path.join(root, 'dist');

// Syntax check core files
for (const file of ['server.js', 'seed.js', 'init-db.js', 'db.js', 'public/app.js']) {
  const filePath = path.join(root, file);
  if (fs.existsSync(filePath)) {
    const r = spawnSync(process.execPath, ['--check', filePath], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status || 1);
  }
}

fs.mkdirSync(out, { recursive: true });

const filesToCopy = [
  'server.js',
  'seed.js',
  'init-db.js',
  'db.js',
  'schema.sql',
  'data.json',
  'package.json',
  '.env.example',
  'README.md'
];

for (const file of filesToCopy) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(out, file));
  }
}

fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true });
console.log('Production files successfully assembled in dist/.');
