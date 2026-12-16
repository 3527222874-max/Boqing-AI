import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const fixture = n => readFileSync(new URL('../examples/' + n + '.ipynb', import.meta.url), 'utf8');

function setup(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'cellsweep-'));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  const file = name => join(cwd, name);
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {cwd, encoding:'utf8'});
  const git = (...args) => execFileSync('git', args, {cwd});
  return {file, run, git};
}

test('batch reports omit filenames and input data, input errors take precedence', t => {
  const {file, run} = setup(t);
  writeFileSync(file('secretname.ipynb'), fixture('demo'));
  writeFileSync(file('bad.ipynb'), 'private-string');
  const r = run('check', '--json', 'bad.ipynb', 'secretname.ipynb');
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stdout + r.stderr, /secretname|private-string|DEMO_VALUE/);
  assert.equal(JSON.parse(r.stdout).results[1].review, 1);
});

test('refuses malformed UTF-8 and missing files', t => {
  const {file, run} = setup(t);
  writeFileSync(file('bad.ipynb'), Buffer.from([255]));
  assert.match(run('check', 'bad.ipynb').stdout, /UTF8/);
  assert.equal(run('check', 'missing.ipynb').status, 2);
});

test('unresolved source blocks writing and existing output is never overwritten', t => {
  const {file, run} = setup(t);
  writeFileSync(file('in.ipynb'), fixture('demo'));
  const clean = () => run('clean', 'in.ipynb', 'out.ipynb');
  assert.equal(clean().status, 1);
  assert.ok(!existsSync(file('out.ipynb')));
  const fixed = fixture('demo').replace("api_key = 'DEMO_VALUE_ONLY'", 'api_key = os.environ["KEY"]'.replaceAll('"', '\\"'));
  writeFileSync(file('in.ipynb'), fixed);
  assert.equal(clean().status, 0);
  assert.equal(run('check', 'out.ipynb').status, 0);
  assert.equal(readFileSync(file('in.ipynb'), 'utf8'), fixed);
  assert.equal(clean().status, 2);
  assert.equal(run('clean', 'in.ipynb', 'in.ipynb').status, 2);
});

test('staged reads the index, not the working tree, including unusual names', t => {
  const {file, run, git} = setup(t);
  git('init', '-q');
  const name = 'notebook [01]\n测试.ipynb';
  writeFileSync(file(name), fixture('demo'));
  git('add', '--', name);
  writeFileSync(file(name), fixture('clean'));
  assert.equal(run('staged').status, 1);
  git('add', '--', name);
  writeFileSync(file(name), fixture('demo'));
  assert.equal(run('staged').status, 0);
});

test('unknown commands and staged outside Git produce usage errors', t => {
  const {run} = setup(t);
  assert.equal(run('clean').status, 2);
  assert.equal(run('staged').status, 2);
  assert.equal(run('check', '--unknown').status, 2);
});
