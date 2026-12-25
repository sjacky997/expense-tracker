#!/usr/bin/env bash
# 一鍵提交並推送：git add -A → commit → pull --rebase → push → pull。
# 用法：./scripts/save.sh "feat: 說明變更"
set -euo pipefail

# 1) 必須在 Git repo 內
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "❌ 目前不在 Git repo 內，請先 cd 到專案目錄。" >&2
  exit 1
fi

# 2) 必須已設定 remote origin
if ! git remote get-url origin >/dev/null 2>&1; then
  echo "❌ 沒有設定 remote origin，無法推送。" >&2
  exit 1
fi

# 3) 必須提供 commit message
MESSAGE="${1:-}"
if [ -z "$MESSAGE" ]; then
  echo "❌ 請提供 commit message，例如：./scripts/save.sh \"feat: add x\"" >&2
  exit 1
fi

# 4) 沒有改動就不產生空 commit
if [ -z "$(git status --porcelain)" ]; then
  echo "ℹ️  沒有任何改動，結束。"
  exit 0
fi

git add -A
git commit -m "$MESSAGE"
git pull --rebase
git push
git pull

echo "✅ 已提交並推送：$MESSAGE"
