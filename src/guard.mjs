// Shared by the browser and the CLI. Keep this module free of I/O.
export const MAX_BYTES = 16 * 1024 * 1024;

const record = x => !!x && typeof x === 'object' && !Array.isArray(x);
const sourceOK = x => typeof x === 'string' ||
  (Array.isArray(x) && x.every(part => typeof part === 'string'));

export function readNotebook(text) {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw Error('SIZE');
  let book;
  try {
    book = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    // JSON.parse messages in recent engines can echo sensitive input.
    throw Error('JSON');
  }
  if (!record(book) || book.nbformat !== 4 || !record(book.metadata) ||
      !Number.isSafeInteger(book.nbformat_minor) || book.nbformat_minor < 0 ||
      book.nbformat_minor > 5 || !Array.isArray(book.cells)) throw Error('FORMAT');
  const ids = new Set();
  for (const cell of book.cells) {
    if (!record(cell) || !['code', 'markdown', 'raw'].includes(cell.cell_type) ||
        !sourceOK(cell.source) || !record(cell.metadata)) throw Error('CELL');
    if (cell.cell_type === 'code' && (!Array.isArray(cell.outputs) ||
        !(cell.execution_count === null ||
          (Number.isSafeInteger(cell.execution_count) && cell.execution_count >= 0)))) {
      throw Error('CELL');
    }
    if ('attachments' in cell && (cell.cell_type === 'code' || !record(cell.attachments))) {
      throw Error('CELL');
    }
    if ('id' in cell || book.nbformat_minor >= 5) {
      if (typeof cell.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(cell.id) ||
          ids.has(cell.id)) throw Error('ID');
      ids.add(cell.id);
    }
  }
  return book;
}

const patterns = [
  ['TOKEN', /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[\w]{20,}|hf_[A-Za-z0-9]{16,}|AIza[\w-]{30,}|AKIA[A-Z0-9]{16})/],
  ['BEARER', /\bBearer[ \t]+[a-z0-9._~+/-]{8,}/i],
  ['KEY_BLOCK', /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
  ['CREDENTIAL_URL', /\b[a-z][\w+.-]{1,20}:\/\/[^\s/:@]+:[^\s/@]+@/i],
  ['SIGNED_LINK', /[?&](?:X-Amz-Signature|X-Goog-Signature|access_token|sig)=[^&\s"']{6,}/i],
  ['LITERAL', /(?:^|[^\w]|_)(?:api[_-]?key|access[_-]?key|token|password|passwd|secret|auth[_-]?token)["']?\]?[ \t]*[:=][ \t]*(?:["'][^"'\r\n]{4,}["']|[a-z0-9_+./=-]{6,}(?=[\s,;#]|$))/i],
];

function inspect(text, cell, add) {
  // Split after joining source fragments. Never attach the match to a finding.
  let line = 1;
  for (const part of text.matchAll(/[^\r\n]+|\r\n?|\n/g)) {
    if (part[0][0] === '\r' || part[0][0] === '\n') {
      line++;
      continue;
    }
    for (const [rule, re] of patterns) {
      if (re.test(part[0])) add(rule, cell, line, 'review');
    }
  }
}

export function sourceText(cell) {
  return Array.isArray(cell.source) ? cell.source.join('') : cell.source;
}

// Construct an allow-listed copy. No unrecognized keys are copied through.
export function analyze(book, {dropAttachments = false} = {}) {
  const blockers = [], changes = [];
  let removed = 0, review = 0, outputs = 0;
  function add(rule, cell = 0, line = 0, action = 'remove') {
    if (action === 'review') review++;
    else removed++;
    const target = action === 'review' ? blockers : changes;
    if (target.length < 200) target.push({rule, cell, line, action});
  }
  const extra = (obj, keys) => Object.keys(obj).some(k => !keys.includes(k));
  if (Object.keys(book.metadata).length) add('BOOK_META');
  if (extra(book, ['metadata', 'cells', 'nbformat', 'nbformat_minor'])) add('EXTENSION');
  const cells = book.cells.map((cell, index) => {
    const n = index + 1;
    const out = {cell_type: cell.cell_type, metadata: {}, source: cell.source};
    if (book.nbformat_minor >= 5) {
      // Stable, non-identifying IDs; custom IDs can themselves contain tokens.
      out.id = 'cell-' + n;
    }
    if (out.id !== cell.id) add('CELL_ID', n);
    if (Object.keys(cell.metadata).length) add('CELL_META', n);
    if (cell.cell_type === 'code') {
      outputs += cell.outputs.length;
      if (cell.outputs.length) add('OUTPUT', n);
      if (cell.execution_count !== null) add('COUNT', n);
      out.execution_count = null;
      out.outputs = [];
    }
    if (extra(cell, [...Object.keys(out), 'id', 'attachments'])) add('EXTENSION', n);
    if (cell.attachments && Object.keys(cell.attachments).length) {
      add('ATTACHMENT', n, 0, dropAttachments ? 'remove' : 'review');
    }
    inspect(sourceText(cell), n, add);
    return out;
  });
  const result = {nbformat: 4, nbformat_minor: book.nbformat_minor, metadata: {}, cells};
  const clean = review ? null : JSON.stringify(result, null, 1) + '\n';
  if (clean && new TextEncoder().encode(clean).length > MAX_BYTES) throw Error('SIZE');
  const findings = [...blockers, ...changes].slice(0, 200);
  const report = {cells: cells.length, outputs, removed, review, findings,
    omitted: review + removed - findings.length};
  return {clean, report};
}
