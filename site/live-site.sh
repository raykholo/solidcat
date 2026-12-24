#!/usr/bin/env bash
# Fetch the main site that is live now, as pages.yml built it (its artifact site-live).
#   live-site.sh <folder>     needs GH_TOKEN and GITHUB_REPOSITORY
# Without one it says so, makes no folder, and still succeeds: look for <folder>/index.html. When GitHub can't be asked, it fails.
set -euo pipefail
folder=${1:?a folder for the site}
runs=$(gh run list -R "$GITHUB_REPOSITORY" --workflow pages.yml --branch main --status success --limit 60 --json databaseId -q '.[].databaseId')
for run in $runs; do
  # A scheduled run with no new release succeeds without a site.
  count=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts" -q '[.artifacts[] | select(.name == "site-live" and (.expired | not))] | length')
  if [ "$count" -eq 0 ]; then continue; fi
  # A run that was only to be looked at (deploy off) has a site too, but that one never went live.
  deployed=$(gh run view "$run" -R "$GITHUB_REPOSITORY" --json jobs -q '[.jobs[] | select(.name == "deploy" and .conclusion == "success")] | length')
  if [ "$deployed" -eq 0 ]; then echo "run $run built a site that didn't go live"; continue; fi
  echo "the live site is from run $run"
  gh run download "$run" -R "$GITHUB_REPOSITORY" -n site-live -D "$folder"
  exit 0
done
echo "no recent Pages run has the live site"
