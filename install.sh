#!/bin/sh
# Copies the testbench into ONE project. It never writes to your personal folder.
# Use: ./install.sh <project-folder> [--update] [--skills-dir <folder in the project>]
set -e
from=$(cd "$(dirname "$0")" && pwd)
project= update= skills=.claude/skills
while [ $# -gt 0 ]; do
  case $1 in
    --update) update=1 ;;
    --skills-dir) shift; skills=${1:?--skills-dir needs a folder} ;;
    -*) echo "Unknown option $1" >&2; exit 2 ;;
    *) project=$1 ;;
  esac
  shift
done
[ -n "$project" ] && [ -d "$project" ] || { echo "Use: ./install.sh <project-folder> [--update] [--skills-dir <folder>]" >&2; exit 2; }
project=$(cd "$project" && pwd)
case $skills in /*|*..*) echo "--skills-dir must be a folder inside the project." >&2; exit 2 ;; esac
[ "$project" != "$(cd "$HOME" && pwd)" ] || { echo "This is your personal folder, not a project." >&2; exit 2; }
if [ -e "$project/.testbench/tb" ] && [ -z "$update" ]; then
  echo "The testbench is already in $project. Use --update to get the new version of the tool. Your settings stay." >&2; exit 2
fi
mkdir -p "$project/.testbench/fakes" "$project/.testbench/random"
cp "$from/kit/tb" "$from/kit/tb.mjs" "$from/kit/lib.mjs" "$from/kit/review.mjs" "$from/kit/random.mjs" "$from/kit/status.mjs" "$from/kit/context.mjs" "$from/kit/report.html" "$project/.testbench/"
cp "$from/kit/gitignore" "$project/.testbench/.gitignore"
cp "$from/kit/fakes/fake-outside.mjs" "$project/.testbench/fakes/"
# fakes.yml belongs to the project after the first install.
[ -e "$project/.testbench/fakes/fakes.yml" ] || cp "$from/kit/fakes/fakes.yml" "$project/.testbench/fakes/"
for skill in testbench-guide testbench-setup testbench-hunt testbench-fix testbench-review; do
  mkdir -p "$project/$skills/$skill"
  cp "$from/skills/$skill/"*.md "$project/$skills/$skill/"
done
echo "Installed in $project: .testbench/, and the skills testbench-guide, testbench-setup, testbench-hunt, testbench-fix and testbench-review in $skills/"
echo "Next: read $skills/testbench-guide/SKILL.md for all steps, or $skills/testbench-setup/SKILL.md for only the testbench. Then run .testbench/tb status"
