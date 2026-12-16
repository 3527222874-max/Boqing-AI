# Handling sensitive data

CellSweep is a best-effort sharing aid. Never run an untrusted notebook to check it.
Keep originals outside the repository. Avoid displaying source on a shared screen and
disable untrusted browser extensions or cloud input methods when editing private text.

If a secret was published, revoke it at the provider first. Cleaning a local copy does not
remove Git history, old uploads, cached previews or other people's copies.

For a suspected disclosure bug, use GitHub's private vulnerability reporting if available.
Otherwise open a minimal issue requesting a private contact channel without publishing
the sensitive details. Never paste real values or attach private notebooks.

如已泄露凭据，先撤销并轮换。清理副本不会删除 Git 历史。请使用模拟值报告问题。
