#!/usr/bin/env bash
# publish.sh <built folder> [pr/N]   put a build on gh-pages (root if no second argument)
# publish.sh --remove pr/N           take a preview down
set -euo pipefail
source_dir=$1
target=${2:-}
if [[ -n $target && ! $target =~ ^pr/[0-9]+$ ]]; then echo "Bad target: $target" >&2; exit 1; fi
if [[ $source_dir == --remove && -z $target ]]; then echo "Nothing to remove" >&2; exit 1; fi

work=$(mktemp -d)
trap 'git worktree remove --force "$work/site" 2>/dev/null || true; rm -rf "$work"' EXIT
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if [[ -z $(git ls-remote origin refs/heads/gh-pages) ]]; then
  blob=$(git hash-object -w --stdin </dev/null)
  tree=$(printf '100644 blob %s\t.nojekyll\n' "$blob" | git mktree)
  git push --quiet origin "$(git commit-tree "$tree" -m 'Start site'):refs/heads/gh-pages" || true
fi

# Two publishes can race, so start again from the newest gh-pages if the push is refused.
for attempt in 1 2 3 4 5; do
  git fetch --quiet --depth=1 origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages
  git worktree remove --force "$work/site" 2>/dev/null || true
  git worktree add --quiet --detach "$work/site" origin/gh-pages
  (
    cd "$work/site"
    if [[ -n $target ]]; then
      rm -rf "./$target"
    else
      # Replace the live game, but leave the previews alone.
      find . -mindepth 1 -maxdepth 1 ! -name .git ! -name .nojekyll ! -name pr -exec rm -rf {} +
    fi
    if [[ $source_dir != --remove ]]; then
      mkdir -p "./$target"
      cp -R "$source_dir/." "./$target"
    fi
    git add -A
    git diff --cached --quiet || git commit --quiet -m "Publish ${target:-main}"
  )
  if git -C "$work/site" push --quiet origin HEAD:refs/heads/gh-pages; then exit 0; fi
  echo "Push refused, retrying ($attempt)"
  sleep $((RANDOM % 4 + 1))
done
echo "Could not publish" >&2
exit 1
