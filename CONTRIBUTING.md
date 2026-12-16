# Contributing / 参与维护

Start with a minimal synthetic example. Check the issue tracker for related cases.
For a new rule, describe the disclosure risk and an ordinary safe pattern that looks similar.

1. Use Node.js 20+ and Git. Run `npm test` and `npm run check`. No npm install required.
2. Update `src/guard.mjs` for shared behavior. Add a positive case, negative case and report privacy assertion. Keep UI labels in `web/ui.js` in sync.
3. Run `npm run build`, copy `dist/CellSweep.html` to `CellSweep.html`, and include the regenerated file. Keep the build deterministic. Do not edit the bundled file by hand.
4. Optional browser test with Python Playwright and Chromium installed: `python test/browser.py`. Set `CHROME_BIN` if using a system browser. The test opens the local bundle, downloads the report and copy, and verifies the copy at two viewport widths.
5. Explain the effect on notebook content and compatibility in the pull request. Tell reviewers what you actually tested.

## Maintainer review

Reproduce reports with made-up values and confirm which versions are affected. Review changes to the cleaning policy separately from cosmetic changes. Reject changes that send notebook data off-device, run notebook content or log raw matches. Before a release, check the bundle against a fresh build, rerun browser tests, document behavioral changes and verify the version in the UI and package.json.

## 中文说明

请用虚构数据复现问题，并写清版本、操作和预期。新增规则时同时覆盖命中、误报和报告脱敏。修改源文件后运行 `npm test`、`npm run check` 和 `npm run build`，将生成的 HTML 同步到仓库根目录。提交前检查差异，避免带上个人文件。
