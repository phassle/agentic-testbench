#!/bin/sh
# Stops words that must not be in a shared repo, such as names of customers.
# The list is private: one word or grep pattern per line in .git/info/private-words. It is never committed.
cd "$(dirname "$0")/.." || exit 2
list=$(git rev-parse --git-common-dir)/info/private-words
[ -s "$list" ] || { echo "COULD NOT RUN  $list is empty or does not exist"; exit 2; }
if git ls-files -co --exclude-standard -z | xargs -0 grep -HniEf "$list"; then echo "FAIL  private words found"; exit 1; fi
if git log --all --format='%h %s %b' | grep -iEf "$list"; then echo "FAIL  private words in a commit message"; exit 1; fi
echo "PASS  no private words"
