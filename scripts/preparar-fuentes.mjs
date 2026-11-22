// Genera hojas de estilo con solo fuentes WOFF2 (más livianas) para empaquetarlas en un único HTML.
import { readFileSync, writeFileSync } from 'node:fs';

function soloWoff2(css, prefijo) {
  return css
    .replace(/url\(([^)]+?\.woff2)\)\s*format\(["']woff2["']\)\s*,?\s*url\([^)]+?\.woff\)\s*format\(["']woff["']\)\s*,?\s*url\([^)]+?\.ttf\)\s*format\(["']truetype["']\)/g, 'url($1) format("woff2")')
    .replace(/url\(([^)]+?\.woff2)\)\s*format\(["']woff2["']\)\s*,\s*url\([^)]+?\.woff\)\s*format\(["']woff["']\)/g, 'url($1) format("woff2")')
    .replace(/url\((?:\.\/)?(fonts|files)\//g, `url(${prefijo}$1/`);
}

const katex = readFileSync('node_modules/katex/dist/katex.min.css', 'utf8');
writeFileSync('src/vendor/katex.css', soloWoff2(katex, '../../node_modules/katex/dist/'));

let fuentes = '';
for (const [pkg, pesos] of [['inter', [400, 500, 600, 700]], ['jetbrains-mono', [400, 500]]]) {
  for (const p of pesos) {
    const css = readFileSync(`node_modules/@fontsource/${pkg}/latin-${p}.css`, 'utf8');
    fuentes += soloWoff2(css, `../../node_modules/@fontsource/${pkg}/`) + '\n';
  }
}
writeFileSync('src/vendor/fuentes.css', fuentes);
console.log('ok', (katex.match(/woff2/g) || []).length);
