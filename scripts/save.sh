#!/usr/bin/env bash
# =========================================================
# save.sh — 一次完成 add + commit + push
# ---------------------------------------------------------
# 用法：
#   ./scripts/save.sh "fix: 統一 DB_VERSION 為 2"
#   ./scripts/save.sh            # 沒給訊息時自動產生時間戳訊息
#
# 行為：
#   1. 確認在 git repo 內、remote 已設定
#   2. 沒有改動就直接結束（不會產生空 commit）
#   3. 顯示將提交的檔案摘要
#   4. commit 後 push 到目前分支
# =========================================================
set -euo pipefail

msg="${1:-chore: 更新 $(date '+%Y-%m-%d %H:%M')}"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "錯誤：目前目錄不是 git repo。先執行 git clone 或 git init。" >&2
  exit 1
fi

branch="$(git branch --show-current)"
if [ -z "$branch" ]; then
  echo "錯誤：目前是 detached HEAD，請先 git switch <branch>。" >&2
  exit 1
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  echo "錯誤：尚未設定 remote origin。" >&2
  echo "修正：git remote add origin https://github.com/<你的帳號>/expense-tracker.git" >&2
  exit 1
fi

if [ -z "$(git status --porcelain)" ]; then
  echo "沒有需要提交的改動。"
  exit 0
fi

echo "分支：$branch"
echo "改動摘要："
git status --short
echo

git add -A
git commit -m "$msg"

echo
echo "推送中..."
if git push -u origin "$branch"; then
  echo "完成：$msg"
else
  echo "推送失敗。常見原因：remote 有新提交，先執行 git pull --rebase 再重試。" >&2
  exit 1
fi
