const el = id => document.getElementById(id);
const names = {
  TOKEN: '疑似服务密钥', BEARER: '授权令牌', KEY_BLOCK: '私钥标记',
  CREDENTIAL_URL: '网址含账号和密码', SIGNED_LINK: '签名链接',
  LITERAL: '疑似写在代码中的凭据', BOOK_META: '移除笔记本元数据',
  CELL_META: '移除单元元数据', OUTPUT: '删除运行输出', COUNT: '重置执行计数',
  CELL_ID: '规范化单元 ID', EXTENSION: '移除非标准字段', ATTACHMENT: '内嵌附件'
};
let current, analysis, editing, generation = 0, isDemo = false;
function closeEditor() {
  el('editor').hidden = true;
  el('source').value = '';
  editing = null;
  el('download').disabled = !analysis?.clean;
}
function reset() {
  generation++;
  current = analysis = null;
  isDemo = false;
  closeEditor();
  el('file').value = '';
  el('drop').checked = false;
  el('result').hidden = true;
  el('filename').textContent = el('message').textContent = '';
  el('issues').replaceChildren();
  el('changes').replaceChildren();
}
function edit(number) {
  if (editing !== null && number !== editing) {
    el('message').textContent = '请先应用或取消当前编辑。';
    return;
  }
  if (editing === number) return;
  editing = number;
  el('editLabel').textContent = '第 ' + number + ' 个单元 · 请将凭据改用环境变量，或手动删除敏感内容。';
  el('source').value = sourceText(current.cells[number - 1]);
  el('editor').hidden = false;
  el('download').disabled = true;
  el('source').focus();
}
function showItem(item) {
  const row = document.createElement('div');
  row.className = 'item row';
  const label = document.createElement('div');
  const title = document.createElement('b');
  title.textContent = names[item.rule];
  const pos = document.createElement('small');
  pos.textContent = (item.cell ? '单元 ' + item.cell : '整个笔记本') +
    (item.line ? ' · 第 ' + item.line + ' 行' : '') + ' · ' + item.rule;
  label.append(title, pos);
  row.append(label);
  if (item.action === 'review' && item.line) {
    const btn = document.createElement('button');
    btn.textContent = '查看并修改';
    btn.onclick = () => edit(item.cell);
    row.append(btn);
  }
  el(item.action === 'review' ? 'issues' : 'changes').append(row);
}
function refresh() {
  el('message').textContent = '';
  analysis = analyze(current, {dropAttachments: el('drop').checked});
  const r = analysis.report;
  el('result').hidden = false;
  el('cells').textContent = r.cells;
  el('outputs').textContent = r.outputs;
  el('reviews').textContent = r.review;
  el('issues').replaceChildren();
  el('changes').replaceChildren();
  el('state').className = r.review ? '' : 'ready';
  el('state').textContent = r.review ?
    '请先处理下列项目，完成后可下载副本。' :
    '未发现需要复核的规则命中。请在分享前自行复查副本。';
  if (r.omitted) el('state').textContent += ' 另有 ' + r.omitted + ' 项未显示，建议分拆文件后检查。';
  for (const item of r.findings) showItem(item);
  if (isDemo && r.review) {
    const fix = document.createElement('button');
    fix.textContent = '演示修复 · 改用环境变量';
    fix.onclick = () => {
      current.cells[2].source = ['import os\n', 'api_key = os.environ["API_KEY"]'];
      closeEditor();
      refresh();
    };
    el('issues').append(fix);
  }
  el('summary').textContent = '自动清理明细（' + r.removed + ' 项）';
  el('attachLabel').hidden = !current.cells.some(c => Object.keys(c.attachments || {}).length);
  el('download').disabled = !analysis.clean || editing !== null;
}
function fail(err) {
  reset();
  el('message').textContent = err.message === 'SIZE' ? '文件或副本超过 16 MiB，请分拆后重试。' :
    '无法打开。请检查 UTF-8、文件格式、单元结构和 ID，支持 nbformat 4.0–4.5。';
}
async function openFile(file) {
  if (!file) return;
  reset();
  const id = generation;
  try {
    if (file.size > MAX_BYTES) throw Error('SIZE');
    const buffer = await file.arrayBuffer();
    if (generation !== id) return;
    current = readNotebook(new TextDecoder('utf-8', {fatal:true}).decode(buffer));
    el('filename').textContent = file.name;
    refresh();
  } catch (err) {
    if (generation === id) fail(err);
  }
}
function download(content, name) {
  if (!content) return;
  const url = URL.createObjectURL(new Blob([content], {type: 'application/octet-stream'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
el('clear').onclick = reset;
el('choose').onclick = () => el('file').click();
el('file').onchange = e => openFile(e.target.files[0]);
el('example').onclick = () => {
  reset();
  isDemo = true;
  current = readNotebook(JSON.stringify(demo));
  el('filename').textContent = 'demo.ipynb';
  refresh();
};
el('upload').ondragover = e => { e.preventDefault(); el('upload').classList.add('over'); };
el('upload').ondragleave = () => el('upload').classList.remove('over');
el('upload').ondrop = e => {
  e.preventDefault();
  el('upload').classList.remove('over');
  openFile(e.dataTransfer.files[0]);
};
el('cancel').onclick = () => { closeEditor(); el('message').textContent = ''; };
el('save').onclick = () => {
  current.cells[editing - 1].source = el('source').value;
  isDemo = false;
  closeEditor();
  try { refresh(); } catch (err) { fail(err); }
};
el('drop').onchange = () => {
  try { refresh(); } catch (err) { fail(err); }
};
el('download').onclick = () => download(analysis.clean, 'notebook.cleaned.ipynb');
el('report').onclick = () => download(JSON.stringify(analysis.report, null, 2), 'cellsweep-report.json');
