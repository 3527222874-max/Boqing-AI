# CellSweep · Boqing-AI

**清空了 Colab 的运行输出，代码里的 API Key 还在吗？**

[**免费试用 · 打开内置示例**](https://cellsweep-boqing.wbqnb6660411.chatgpt.site/#demo) · [Try the demo](https://cellsweep-boqing.wbqnb6660411.chatgpt.site/#demo) · [反馈问题](https://github.com/3527222874-max/Boqing-AI/issues/new/choose)

CellSweep 在浏览器本地检查 Jupyter 和 Colab 的 `.ipynb` 文件。它会标出疑似凭据所在的单元和行，移除输出及元数据，生成一份可复查的副本。原文件保持不变。命令行还能直接检查 Git 暂存区。无需注册、上传笔记本或运行 Python。

[下载单文件版](https://github.com/3527222874-max/Boqing-AI/raw/refs/heads/main/CellSweep.html) · [English](#english) · [规则和限制](#规则和限制) · [贡献指南](CONTRIBUTING.md) · [MIT](LICENSE)

## 一分钟试用

1. [打开在线示例](https://cellsweep-boqing.wbqnb6660411.chatgpt.site/#demo)，不用准备自己的文件。也可以下载上方的单文件版，用电脑浏览器离线打开，点击 **试用示例**。
2. 示例有 3 个单元和 1 条输出。第 3 个单元第 2 行包含模拟凭据，下载按钮会锁定。
3. 点击 **演示修复**，再下载清理副本。重新导入副本，待移除输出和待复核项均应为 0。
4. 处理自己的文件时，点击 **查看并修改**，将敏感文本移出源码，再点 **应用并复查**。导出报告只记录规则、位置和计数。检查完成后点 **清空**。

<details>
<summary>查看手机实测截图 · 定位模拟凭据</summary>

<img src="docs/cellsweep-demo.png" width="320" alt="CellSweep 标出了示例笔记本第 3 个单元第 2 行的模拟凭据，等待人工复核">

</details>

发现误报或漏报？请用虚构值写一个能复现问题的最小例子，提交时请勿附上真实密钥或私人笔记本。

代码里的 `os.environ["API_KEY"]` 需要在运行环境中另行设置对应变量。清理工具从不读取这个值。

## 命令行

需要 Node.js 20 或更新版本。没有第三方运行依赖，可直接在仓库根目录执行。

```sh
node cli.mjs check examples/clean.ipynb
# 模拟凭据会触发退出码 1
node cli.mjs check --json examples/demo.ipynb
# 输入、输出必须为两个不同的路径，输出文件必须尚不存在
node cli.mjs clean examples/clean.ipynb copy.cleaned.ipynb
node cli.mjs check copy.cleaned.ipynb
```

| 操作 | 行为 |
| --- | --- |
| `check [--json] A.ipynb B.ipynb` | 按参数顺序批量检查，遇到可清理项或待复核项均返回 1 |
| `clean [--drop-attachments] IN.ipynb OUT.ipynb` | 只新建副本。存在待复核项时不写出文件 |
| `staged [--json]` | 在目标 Git 仓库根目录检查已暂存的新增、改动或类型变化的笔记本。需要 Git |

退出码为 0 表示本次操作成功，1 表示需要处理，2 表示输入、格式、参数或读写错误。多文件取最高值。文件、单元和行从 1 开始编号，0 表示该位置不适用。报告最多展示 200 项，优先显示待复核项，`omitted` 记录省略数。文件名不会出现在报告里。

### 防止提交旧版本

假设你用 `git add` 暂存了一份笔记本，随后只在编辑器里删掉了密钥。直接检查磁盘文件会漏掉准备提交的旧版本。在**目标仓库根目录**运行以下命令，路径替换成 CellSweep 的实际位置。

```sh
node /path/to/Boqing-AI/cli.mjs staged --json
```

可把这条命令作为已有 pre-commit 钩子中的一步，并在非零状态时退出。先在仓库外清理原件，人工核对副本，再把要发布的文件放入 Git。工具不会替你暂存、提交或推送。仓库自带的 `examples/demo.ipynb` 故意包含模拟命中，检查全部示例时会报告它。

## 规则和限制

| 位置 | 默认处理 |
| --- | --- |
| 代码、Markdown、raw 单元 | 检查常见密钥前缀、Bearer、私钥起始行、带密码或签名的网址及疑似明文赋值。命中后暂停导出，源码由用户修改 |
| 输出、执行次数 | 删除全部输出，包括图表和错误堆栈，执行计数设为 null |
| 元数据和扩展字段 | 移除笔记本及单元元数据、未知字段。内核、标签、折叠状态和 GPU 偏好也会丢失 |
| 单元 ID | 4.5 按位置重建，较早格式移除可选 ID。外部锚点可能失效 |
| 附件 | 默认阻止导出，需明确同意删除全部附件。Markdown 图片引用可能失效 |

支持 UTF-8 编码的 nbformat 4.0–4.5，输入和清理结果各限 16 MiB。只做结构检查，不做完整 JSON Schema 校验。仅对源码按行匹配，输出和元数据直接丢弃，不对其内容逐条检测。可能漏掉拆分、编码、混淆、无已知前缀的凭据、私人路径、个人信息和外部链接。正常示例也可能命中。**保留原件，分享前人工检查。** 已泄露的密钥应立即撤销，见 [安全说明](SECURITY.md)。

## English

[Try the sample notebook](https://cellsweep-boqing.wbqnb6660411.chatgpt.site/#demo) without uploading a file. Select **演示修复** to replace a mock credential with an environment variable reference and unlock the download.

CellSweep is a local preflight tool for sharing Jupyter and Colab notebooks. Download the root HTML file and open it locally, or run the CLI with Node.js 20+. The browser UI is in Chinese. The CLI and machine-readable reports use English rule IDs.

- Run `node cli.mjs check --json file.ipynb` for a report with positions and counts, without names or source text.
- Run `node cli.mjs clean input.ipynb new.ipynb` to create a new copy. Existing files are never overwritten. Source findings block export. Removing embedded attachments requires explicit opt-in via `--drop-attachments`.
- From the target repository root, run `node /path/to/cli.mjs staged` to inspect the Git index even when the working tree differs.
- Exit codes are 0 for success, 1 for findings requiring action, 2 for invalid input or I/O failure.

The strict export discards outputs, execution counts, metadata (including kernel settings and tags) and unknown fields. It normalizes IDs and preserves the source of unedited cells. This can break links or change runtime defaults. The checks are heuristic and line-based. Keep backups and review the final file. Supported inputs are UTF-8 nbformat 4.0–4.5 up to 16 MiB.

Run `npm test`, `npm run check` and `npm run build` to verify the project. See [CONTRIBUTING.md](CONTRIBUTING.md) for browser tests and the maintenance process.
