#!/usr/bin/env bash
# save.sh — pull → add → commit → push → pull
# 用法：./scripts/save.sh "feat(scope): message"
set -euo pipefail

msg="${1:-chore: update $(date '+%Y-%m-%d %H:%M')}"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "錯誤：不是 git repo" >&2; exit 1; }

branch="$(git branch --show-current)"
[ -n "$branch" ] || { echo "錯誤：detached HEAD，請先 git switch <branch>" >&2; exit 1; }

git remote get-url origin >/dev/null 2>&1 || { echo "錯誤：尚未設定 origin" >&2; exit 1; }

echo "① 同步遠端（pull --rebase）..."
git pull --rebase --autostash origin "$branch"

if [ -z "$(git status --porcelain)" ]; then
  echo "沒有需要提交的改動，已與遠端同步。"
  git status -sb
  exit 0
fi

echo "② 改動摘要："
git status --short

git add -A
git commit -m "$msg"

echo "③ 推送中..."
git push -u origin "$branch"

echo "④ 推送後再確認一次（pull）..."
git pull --rebase --autostash origin "$branch"
git status -sb
echo "完成：$msg"
