// src/ + three.js -> 외부 요청이 전혀 없는 단일 index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const { outputFiles } = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: 'es2022', write: false, legalComments: 'none',
});
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/template.html', 'utf8').replace('/*__APP__*/', () => js);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
