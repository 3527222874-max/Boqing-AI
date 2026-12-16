import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const script = [
  "'use strict';",
  read('src/guard.mjs').replace(/^export /gm, ''),
  'const demo = ' + JSON.stringify(JSON.parse(read('examples/demo.ipynb'))) + ';',
  read('web/ui.js')
].join('\n');
if (/<\/script/i.test(script)) throw Error('Unexpected script terminator');
const html = read('web/index.html').replace('/*__APP__*/', () => script);
mkdirSync(new URL('dist/', root), {recursive: true});
const out = new URL('dist/CellSweep.html', root);
writeFileSync(out, html);
console.log(fileURLToPath(out));
