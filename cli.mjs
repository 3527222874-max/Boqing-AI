#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {openSync, fstatSync, readFileSync, closeSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {analyze, readNotebook, MAX_BYTES} from './src/guard.mjs';

const usage = [
  'node cli.mjs check [--json] FILE.ipynb ...',
  'node cli.mjs staged [--json]',
  'node cli.mjs clean [--drop-attachments] INPUT.ipynb OUTPUT.ipynb'
].join('\n');

function readDisk(file) {
  const fd = openSync(file, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw Error('SIZE');
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function git(...args) {
  return execFileSync('git', args, {
    stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: MAX_BYTES
  });
}

function decode(bytes) {
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  } catch {
    throw Error('UTF8');
  }
}

function staged() {
  // Use immutable blob IDs from the index. Working-tree content can differ.
  if (decode(git('rev-parse', '--show-prefix')) !== '\n') throw Error('ROOT');
  const names = decode(git('diff', '--cached', '--no-renames', '--name-only',
    '--diff-filter=AMT', '-z', '--')).split('\0').filter(s => /\.ipynb$/i.test(s));
  return names.map(name => () => {
    const entry = decode(git('--literal-pathspecs', 'ls-files', '--stage', '-z',
      '--full-name', '--', name));
    const match = /^100(?:644|755) ([0-9a-f]{40,64}) 0\t/.exec(entry);
    if (!match || entry !== match[0] + name + '\0') throw Error('INDEX');
    return git('cat-file', 'blob', match[1]);
  });
}

function run([mode, ...args]) {
  if (mode === '--help') { console.log(usage); return 0; }
  const json = args[0] === '--json' && mode !== 'clean';
  const dropAttachments = mode === 'clean' && args[0] === '--drop-attachments';
  if (json || dropAttachments) args.shift();
  if (!['staged', 'check', 'clean'].includes(mode) ||
      args.some(s => !/\.ipynb$/i.test(s) || s.startsWith('-')) ||
      (mode === 'check' && !args.length) || (mode === 'staged' && args.length) ||
      (mode === 'clean' && (args.length !== 2 || resolve(args[0]) === resolve(args[1])))) {
    console.error(usage);
    return 2;
  }
  const files = mode === 'staged' ? staged() :
    (mode === 'clean' ? args.slice(0, 1) : args).map(path => () => readDisk(path));
  let status = 0;
  const results = files.map((read, i) => {
    const file = i + 1; // No untrusted filenames in CI logs.
    try {
      const {report, clean} = analyze(readNotebook(decode(read())), {dropAttachments});
      if (report.review || (mode !== 'clean' && report.removed)) {
        status = Math.max(1, status);
      } else if (mode === 'clean') {
        writeFileSync(args[1], clean, {flag: 'wx', mode: 0o600});
      }
      return {file, ...report};
    } catch (err) {
      status = 2;
      const allowed = ['FORMAT', 'CELL', 'ID', 'SIZE', 'JSON', 'UTF8', 'INDEX'];
      const error = err.code === 'EEXIST' ? 'EXISTS' :
        (allowed.includes(err.message) ? err.message : 'IO');
      return {file, error};
    }
  });
  if (json) console.log(JSON.stringify({status, results}));
  else for (const row of results) {
    console.log('File', row.file, row.error ||
      'cells=' + row.cells + ' remove=' + row.removed + ' review=' + row.review);
    for (const item of row.findings || []) {
      console.log(' ', item.action, item.rule, 'cell', item.cell, 'line', item.line);
    }
    if (row.omitted) console.log('  omitted:', row.omitted);
  }
  return status;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch {
  console.error('Unable to read Git index. Run staged at the repository root.');
  process.exitCode = 2;
}
