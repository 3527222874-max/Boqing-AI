import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze, MAX_BYTES, readNotebook} from '../src/guard.mjs';

const sample = name => readNotebook(readFileSync(new URL('../examples/' + name + '.ipynb', import.meta.url), 'utf8'));
const parse = obj => readNotebook(JSON.stringify(obj));

test('demo locates the synthetic credential without echoing content', () => {
  const {report, clean} = analyze(sample('demo'));
  assert.equal(clean, null);
  assert.equal(report.review, 1);
  assert.equal(report.outputs, 1);
  assert.deepEqual(report.findings[0], {cell: 3, line: 2, action: 'review', rule: 'LITERAL'});
  assert.doesNotMatch(JSON.stringify(report), /DEMO_VALUE_ONLY|api_key|budget/);
});

test('cleaning is idempotent, preserves sources and leaves input untouched', () => {
  const book = sample('demo');
  book.cells[2].source = 'api_key = os.environ["KEY"]';
  book.cells[1].outputs.push({data:{'text/html':'private-value'}});
  book.metadata.widgets = {name:'private-value'};
  book.cells[0].custom = 'private-value';
  book.extra = 'private-value';
  const before = structuredClone(book);
  const {clean} = analyze(book);
  assert.deepEqual(book, before);
  assert.doesNotMatch(clean, /private-value/);
  const copy = readNotebook(clean);
  assert.deepEqual(copy.cells.map(c => c.source), book.cells.map(c => c.source));
  assert.deepEqual(copy.cells[1].outputs, []);
  assert.equal(copy.cells[1].execution_count, null);
  assert.equal(analyze(copy).clean, clean);
  assert.equal(analyze(copy).report.removed, 0);
});

test('attachments block by default and require explicit removal', () => {
  const book = sample('clean');
  book.cells[0].attachments = {'image.png': {'image/png':'private-value'}};
  assert.equal(analyze(book).clean, null);
  assert.doesNotMatch(analyze(book, {dropAttachments:true}).clean, /private-value/);
});

test('source fragments, raw cells and CRLF are scanned by physical line', () => {
  const book = sample('clean');
  book.cells[0].cell_type = 'raw';
  book.cells[0].source = ['public\r', '\npass', 'word="synthetic"\rnext'];
  assert.equal(analyze(book).report.findings[0].line, 2);
});

for (const [rule, line] of [
  ['TOKEN', 'sk-' + 'a'.repeat(22)],
  ['TOKEN', 'ghp_' + 'a'.repeat(34)],
  ['TOKEN', 'hf_' + 'a'.repeat(32)],
  ['TOKEN', 'AIza' + '0'.repeat(33)],
  ['BEARER', 'Authorization: Bearer example-value-only'],
  ['LITERAL', 'os.environ["OPENAI_API_KEY"] = "example"'],
  ['LITERAL', 'TOKEN=synthetic'],
  ['LITERAL', '{"api_key": "example"}'],
  ['CREDENTIAL_URL', 'https://sample:example@example.invalid'],
  ['SIGNED_LINK', 'https://example.invalid/?X-Amz-Signature=example'],
  ['KEY_BLOCK', '-----BEGIN ' + 'RSA PRIVATE KEY-----']
]) {
  test('detects ' + rule + ' in markdown (' + line.slice(0, 4) + ')', () => {
    const book = sample('clean');
    book.cells[0].source = line;
    const {report, clean} = analyze(book);
    assert.equal(clean, null);
    assert.ok(report.findings.some(f => f.rule === rule));
  });
}

test('ordinary environment and Colab lookups do not block export', () => {
  const book = sample('clean');
  book.cells[1].source = 'token = userdata.get("TOKEN")\napi_key = os.getenv("API_KEY")';
  assert.ok(analyze(book).clean);
});

test('legacy v4.0 stays v4.0 without cell ids', () => {
  const book = sample('clean');
  book.nbformat_minor = 0;
  book.cells.forEach(c => delete c.id);
  assert.deepEqual(JSON.parse(analyze(parse(book)).clean), book);
});

test('invalid notebook structures and duplicates fail closed', () => {
  for (const mutate of [
    b => b.nbformat = 3, b => b.nbformat_minor = 6, b => b.metadata = null,
    b => b.cells[0].source = [1], b => b.cells[1].outputs = null,
    b => b.cells[0].cell_type = 'unknown', b => delete b.cells[0].id,
    b => b.cells[0].id = b.cells[1].id, b => b.cells[0].id = 'bad id',
    b => b.cells[1].execution_count = -1, b => b.cells[1].attachments = {}
  ]) {
    const book = sample('clean');
    mutate(book);
    assert.throws(() => parse(book));
  }
  assert.throws(() => readNotebook('sensitive input'), /^Error: JSON$/);
  assert.throws(() => readNotebook(' '.repeat(MAX_BYTES + 1)), /SIZE/);
});

test('blockers remain visible even after hundreds of removable items', () => {
  const book = sample('clean');
  book.cells = Array.from({length: 210}, (_, i) => ({
    ...book.cells[0], id: 'sample-' + i, source: i === 209 ? "password='sample'" : ''
  }));
  const {report, clean} = analyze(parse(book));
  assert.equal(clean, null);
  assert.equal(report.findings.length, 200);
  assert.equal(report.omitted, 11);
  assert.equal(report.findings[0].cell, 210);
});
