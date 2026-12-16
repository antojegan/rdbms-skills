import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
const files = ['index.html','course.js','classroom.js','sql-practice.js', ...readdirSync('dist/vendor').map(file => 'vendor/'+file),'diagrams.js','face-prep.svg','signature-logo.webp',
  ...readdirSync('dist/tasks').map(file => 'tasks/'+file)];
const assets = Object.fromEntries(files.map(file => ['/'+file,readFileSync('dist/'+file).toString(/\.(pdf|wasm|webp)$/.test(file)?'base64':'utf8')]));
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const assets = '+JSON.stringify(assets)+';\n'+readFileSync('worker/index.js','utf8'));
