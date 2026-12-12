#!/usr/bin/env bash
# Ships the current feature branch: PR into dev, wait for checks, confirm, merge,
# watch the deploy run, then sync local dev.
# Usage: ./scripts/ship.sh ["PR title"] [-y]
#   -y skips the confirmation, except when the PR contains a database migration.
# GitHub sometimes answers 502/503/504. Every gh call is retried up to 4 times
# (waits of 5s, 15s, 30s), but only when the error looks temporary; any other
# failure stops the script at once. If the script stops early, its last line says
# whether the PR was merged.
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

SHIP_TMP=$(mktemp -d "${TMPDIR:-/tmp}/ship.XXXXXX")
PR=""
STAGE="not merged"
on_exit() {
  local rc=$1
  rm -rf "$SHIP_TMP"
  if [ "$rc" -ne 0 ]; then
    case "$STAGE" in
      merged)  echo "State: PR #$PR IS merged into dev, so CI is deploying it. Check with: gh run list --branch dev" >&2 ;;
      deploy-failed) echo "State: PR #$PR IS merged into dev, and its deploy run failed." >&2 ;;
      deployed) echo "State: PR #$PR is merged and deployed. Only syncing local dev failed." >&2 ;;
      merging) echo "State: UNKNOWN whether PR #$PR was merged. Check with: gh pr view $PR --json state" >&2 ;;
      *)       echo "State: nothing was merged." >&2 ;;
    esac
  fi
}
trap 'on_exit $?' EXIT
# gh's watch commands may catch Ctrl-C and exit 1 instead of dying, which the
# retry and re-watch loops below would otherwise take as a lost connection.
trap 'exit 130' INT

# Errors that are worth retrying: gateway errors, timeouts, dropped connections.
GH_TRANSIENT='(^|[^0-9#])50[234]([^0-9]|$)|bad gateway|gateway timeout|timeout|connection reset'
GH_GAVE_UP=75

# gh_retry [--quiet] [--done-check FUNC] command [args...]
# Runs the command. If it fails and its error output looks transient, waits 5s, 15s,
# then 30s and tries again (4 attempts in all). Any other failure returns at once
# with the command's own exit code. Returns GH_GAVE_UP if every attempt was transient.
# stdout is passed straight through, so $(gh_retry gh ...) works.
#   --quiet       don't show the command's error output (retry notices still show)
#   --done-check  before each retry, run FUNC; if it succeeds the failed attempt
#                 went through after all, so stop and return 0
gh_retry() {
  local quiet="no" done_check="" attempt=1 rc wait err
  while [ $# -gt 0 ]; do
    case "$1" in
      --quiet) quiet="yes"; shift ;;
      --done-check) done_check=$2; shift 2 ;;
      *) break ;;
    esac
  done
  err=$(mktemp "$SHIP_TMP/err.XXXXXX")
  while true; do
    "$@" 2>"$err" && rc=0 || rc=$?
    if [ "$quiet" = "no" ]; then cat "$err" >&2; fi
    if [ "$rc" -eq 0 ]; then return 0; fi
    if ! grep -Eqi "$GH_TRANSIENT" "$err"; then return "$rc"; fi
    if [ "$attempt" -ge 4 ]; then
      echo "GitHub still failing after 4 attempts: $*" >&2
      return "$GH_GAVE_UP"
    fi
    case "$attempt" in
      1) wait=5 ;;
      2) wait=15 ;;
      *) wait=30 ;;
    esac
    echo "GitHub error looks temporary. Retrying in ${wait}s (attempt $attempt of 4 failed)..." >&2
    sleep "$wait"
    if [ -n "$done_check" ] && "$done_check"; then
      echo "The previous attempt went through after all. Carrying on." >&2
      return 0
    fi
    attempt=$((attempt + 1))
  done
}

pr_exists() { gh_retry --quiet gh pr view "$BRANCH" --json number >/dev/null; }
pr_state() { gh_retry --quiet gh pr view "$PR" --json state --jq .state; }
pr_is_merged() {
  local state
  state=$(pr_state) || return 1
  [ "$state" = "MERGED" ]
}

git fetch origin dev
git push -u origin HEAD

EXISTS_RC=0
pr_exists || EXISTS_RC=$?
if [ "$EXISTS_RC" -eq 0 ]; then
  echo "Pull request already exists for $BRANCH."
elif [ "$EXISTS_RC" -eq "$GH_GAVE_UP" ]; then
  echo "GitHub isn't responding, so couldn't check for an existing pull request. Try again shortly."
  exit 1
else
  if [ -z "$TITLE" ]; then TITLE=$(git log -1 --pretty=%s); fi
  BODY=$(git log origin/dev..HEAD --pretty='- %s')
  gh_retry --done-check pr_exists gh pr create --base dev --head "$BRANCH" --title "$TITLE" --body "$BODY"
fi
PR=$(gh_retry gh pr view "$BRANCH" --json number --jq .number)

FILES=$(gh_retry gh pr diff "$PR" --name-only)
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
CHECKS_RC=0
gh_retry gh pr checks "$PR" --watch --fail-fast || CHECKS_RC=$?
if [ "$CHECKS_RC" -eq "$GH_GAVE_UP" ]; then
  echo "Lost contact with GitHub while waiting for checks. Not merging. Run the script again shortly."
  exit 1
elif [ "$CHECKS_RC" -ne 0 ]; then
  echo "Checks failed. Not merging. Paste the output above into the chat."
  exit 1
fi

if [ "$YES" != "yes" ] || [ "$MIGRATION" = "yes" ]; then
  # Throw away anything typed while waiting for checks, so an early keystroke can't
  # answer the question below. macOS bash 3.2 can't use read -t 0 to test for
  # waiting input, so this reads it one character at a time (a 1 second pause).
  if [ -t 0 ]; then
    while read -r -s -n 1 -t 1 _typeahead; do :; done
  fi
  read -r -p "Checks passed. Merge into dev and deploy to production? (y/N) " ans
  if [ "$ans" != "y" ] && [ "$ans" != "Y" ]; then
    echo "Not merged."
    exit 0
  fi
fi

STAGE="merging"
MERGE_RC=0
gh_retry --done-check pr_is_merged gh pr merge "$PR" --squash --delete-branch || MERGE_RC=$?
if [ "$MERGE_RC" -ne 0 ]; then
  # Real failures (conflicts, failing checks) aren't retried, but say which state we're in.
  STATE_RC=0
  STATE=$(pr_state) || STATE_RC=$?
  if [ "$STATE_RC" -ne 0 ]; then
    echo "The merge command failed and the PR's state can't be read."
    exit 1
  elif [ "$STATE" = "MERGED" ]; then
    echo "gh reported an error, but PR #$PR is merged (its branch may not have been deleted). Carrying on."
  else
    STAGE="not merged"
    echo "Merge failed. PR #$PR is $STATE, not merged."
    exit 1
  fi
fi
STAGE="merged"

SHA=""
for i in 1 2 3; do
  SHA=$(gh_retry gh pr view "$PR" --json mergeCommit --jq '.mergeCommit.oid // empty') || SHA=""
  if [ -n "$SHA" ]; then break; fi
  sleep 5
done
if [ -z "$SHA" ]; then
  echo "Couldn't read the merge commit of PR #$PR."
  exit 1
fi

find_run() {
  gh_retry gh run list --branch dev --limit 5 --json databaseId,headSha \
    --jq ".[] | select(.headSha==\"$SHA\") | .databaseId" | head -1
}

echo "Waiting for the deploy run..."
RUN=""
for i in $(seq 1 30); do
  if ! RUN=$(find_run); then
    echo "Couldn't list workflow runs."
    exit 1
  fi
  if [ -n "$RUN" ]; then break; fi
  sleep 5
done
if [ -z "$RUN" ]; then
  echo "Could not find the deploy run. Check with: gh run list --branch dev"
  exit 1
fi

# gh run watch --exit-status also fails when gh loses contact with GitHub, so a
# non-zero exit is only a failed deploy if GitHub says the run finished unsuccessfully.
WATCH_LOST=0
while true; do
  WATCH_RC=0
  gh run watch "$RUN" --exit-status || WATCH_RC=$?
  if [ "$WATCH_RC" -eq 0 ]; then break; fi
  NEW_RUN=$(find_run) || NEW_RUN=""
  if [ -n "$NEW_RUN" ]; then RUN=$NEW_RUN; fi
  RESULT=$(gh_retry --quiet gh run view "$RUN" --json status,conclusion --jq '.status + " " + .conclusion') || RESULT=""
  case "$RESULT" in
    "completed success")
      break ;;
    completed\ *)
      STAGE="deploy-failed"
      echo "The deploy run failed ($RESULT). Do not re-run it. Paste the output above into the chat."
      exit 1 ;;
  esac
  WATCH_LOST=$((WATCH_LOST + 1))
  if [ "$WATCH_LOST" -ge 6 ]; then
    echo "Kept losing contact with GitHub. Deploy status unknown; it may still be running. Watch it with: gh run watch $RUN"
    exit 1
  fi
  case "$WATCH_LOST" in
    1) wait=5 ;;
    2) wait=15 ;;
    *) wait=30 ;;
  esac
  SHOWN=${RESULT% }
  echo "Lost contact with GitHub while watching run $RUN (status: ${SHOWN:-unknown}). It isn't a failed deploy. Watching again in ${wait}s..."
  sleep "$wait"
done
STAGE="deployed"

git checkout dev
git pull origin dev
echo "Done. Production is updated and local dev is in sync."
