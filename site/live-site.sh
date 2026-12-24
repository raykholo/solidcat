#!/usr/bin/env bash
# Fetch what is live now, as its workflow built it: the main site (pages.yml's artifact site-live), or another part of it.
#   live-site.sh <new folder> [<workflow> <artifact>]     needs GH_TOKEN and GITHUB_REPOSITORY
#   live-site.sh <new folder> learn-preview.yml learn-preview
# Without one it says so, makes no folder, and still succeeds: look for <folder>/index.html. When GitHub can't be asked, it fails.
set -euo pipefail
folder=${1:?a folder for the site} workflow=${2:-pages.yml} artifact=${3:-site-live}
if [ -e "$folder" ]; then echo "::error::$folder is there already"; exit 1; fi

again() { # GitHub doesn't answer now and then, and this comes after hours of building.
  for wait in 10 30 0; do
    if "$@"; then return 0; fi
    sleep "$wait"
  done
  return 1
}
fetch() { # <run>: a broken try leaves files that the next one would stumble over
  rm -rf "$folder.part"
  gh run download "$1" -R "$GITHUB_REPOSITORY" -n "$artifact" -D "$folder.part"
}

# Not only the runs that succeeded: a site is live from its deploy on, also while the checks after that run, or when they fail.
runs=$(again gh run list -R "$GITHUB_REPOSITORY" --workflow "$workflow" --branch main --limit 100 --json databaseId -q '.[].databaseId')
for run in $runs; do
  # A scheduled run with no new release has no site.
  count=$(again gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts" -q "[.artifacts[] | select(.name == \"$artifact\" and (.expired | not))] | length")
  if [ "$count" -eq 0 ]; then continue; fi
  # A run that was only to be looked at (deploy off) has a site too, but that one never went live.
  deployed=$(again gh run view "$run" -R "$GITHUB_REPOSITORY" --json jobs -q '[.jobs[] | select(.name == "deploy" and .conclusion == "success")] | length')
  if [ "$deployed" -eq 0 ]; then echo "run $run built $artifact, but it didn't go live"; continue; fi
  echo "$artifact is live from run $run"
  again fetch "$run"
  mv "$folder.part" "$folder"
  exit 0
done
echo "no recent run of $workflow has $artifact"
