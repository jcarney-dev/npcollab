#!/usr/bin/env bash
# Ships the current feature branch: PR into dev, wait for checks, confirm, merge,
# watch the deploy run, then sync local dev.
# Usage: ./scripts/ship.sh ["PR title"] [-y]
#   -y skips the confirmation, except when the PR contains a database migration.
set -euo pipefail

TITLE=""
YES="no"
for arg in "$@"; do
  case "$arg" in
    -y|--yes) YES="yes" ;;
    *) TITLE="$arg" ;;
  esac
done

BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [ "$BRANCH" = "dev" ] || [ "$BRANCH" = "main" ]; then
  echo "Run this from a feature branch, not $BRANCH."
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "You have uncommitted changes. Commit or stash them first."
  git status --short
  exit 1
fi

git fetch origin dev
git push -u origin HEAD

if gh pr view "$BRANCH" --json number >/dev/null 2>&1; then
  echo "Pull request already exists for $BRANCH."
else
  if [ -z "$TITLE" ]; then TITLE=$(git log -1 --pretty=%s); fi
  BODY=$(git log origin/dev..HEAD --pretty='- %s')
  gh pr create --base dev --head "$BRANCH" --title "$TITLE" --body "$BODY"
fi
PR=$(gh pr view "$BRANCH" --json number --jq .number)

FILES=$(gh pr diff "$PR" --name-only)
if echo "$FILES" | grep -q '^\.github/workflows/'; then
  echo "This PR changes a workflow file. Those need a manual merge to main. Stopping."
  exit 1
fi
MIGRATION="no"
if echo "$FILES" | grep -q '^drizzle/.*\.sql$'; then
  MIGRATION="yes"
  echo "NOTE: this PR includes a database migration. Merging will back up and migrate PRODUCTION."
fi

echo "Waiting for checks on PR #$PR..."
sleep 15
if ! gh pr checks "$PR" --watch --fail-fast; then
  echo "Checks failed. Not merging. Paste the output above into the chat."
  exit 1
fi

if [ "$YES" != "yes" ] || [ "$MIGRATION" = "yes" ]; then
  read -r -p "Checks passed. Merge into dev and deploy to production? (y/N) " ans
  if [ "$ans" != "y" ] && [ "$ans" != "Y" ]; then
    echo "Not merged."
    exit 0
  fi
fi

gh pr merge "$PR" --squash --delete-branch
SHA=$(gh pr view "$PR" --json mergeCommit --jq '.mergeCommit.oid')

echo "Waiting for the deploy run..."
RUN=""
for i in $(seq 1 30); do
  RUN=$(gh run list --branch dev --limit 5 --json databaseId,headSha --jq ".[] | select(.headSha==\"$SHA\") | .databaseId" | head -1)
  if [ -n "$RUN" ]; then break; fi
  sleep 5
done
if [ -z "$RUN" ]; then
  echo "Could not find the deploy run. Check with: gh run list --branch dev"
  exit 1
fi

if ! gh run watch "$RUN" --exit-status; then
  echo "The deploy run failed. Do not re-run it. Paste the output above into the chat."
  exit 1
fi

git checkout dev
git pull origin dev
echo "Done. Production is updated and local dev is in sync."
