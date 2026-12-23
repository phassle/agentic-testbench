#!/bin/bash
# Runs the whole testbench on a copy of the demo, and tries to make it give a false answer. Needs Docker and port 18080 (28080 with --no-node, so both can run at the same time).
# --no-node: run the tool in its container, as on a computer without Node.
cd "$(dirname "$0")/.." && here=$PWD
work=$(mktemp -d "${TMPDIR:-/tmp}/testbench.XXXXXX") || exit 2 && work=$(cd "$work" && pwd -P)
port=18080; offset=0
[ "$1" = --no-node ] && export TB_IN_DOCKER=1 && port=28080 offset=10000 subnet='"subnetBase": "10.213",'
name=small-shop-test-$$
trap 'cd "$work" && .testbench/tb down --data >/dev/null 2>&1; docker volume ls -q | grep "^$name-testbench" | xargs docker volume rm >/dev/null 2>&1; rm -rf "$work"' EXIT
bad=0
expect() { # expect <exit code> <text in the output> <what> <command...>
  local code=$1 text=$2 what=$3 out; shift 3
  out=$("$@" 2>&1); local got=$?
  if [ $got = "$code" ] && [[ $out == *"$text"* ]]; then echo "ok    $what"; else echo "WRONG $what (exit $got, expected $code)"; echo "$out" | tail -15; bad=1; fi
}
cp -R demo/. "$work" && cd "$work" && git init -q && git add -A && git -c user.name=t -c user.email=t@t.invalid commit -qm start
"$here/install.sh" . >/dev/null
tb=.testbench/tb; json=.testbench/testbench.json; solution=$here/skills/testbench-tutorial/solution
expect 2 "does not exist" "no settings is not a pass" $tb up
sed "s/\"small-shop\"/\"$name\", \"portOffset\": $offset, $subnet \"startSeconds\": 180/; s/18080/$port/; s/\"seconds\": 15/\"seconds\": 6/" "$solution/testbench.json" > $json
order() { curl -s -o /dev/null -w '%{http_code}' -X POST localhost:$port/api/orders -H 'authorization: Bearer token-alice' -d '{"item":"Cup","price":10}'; }

cp $json all.json; sed 's#, ".testbench/fakes/fakes.yml"##' all.json > $json
expect 0 "PASS  sealed" "the demo starts sealed" $tb up
expect 0 "502" "without a fake, the mail cannot go out" order
cp all.json $json && cp "$solution/fakes.yml" .testbench/fakes/ && cp "$solution/random/shop.ts" .testbench/random/
expect 0 "PASS  start" "it starts with the fake" $tb up
expect 0 "201" "with the fake, an order works" order
expect 0 "alice@example.com" "the fake shows the mail" $tb logs fake-outside
expect 0 "PASS  sign in" "test data and sign in" $tb seed
docker network connect bridge "$name-testbench-api-1"
expect 1 "api can call out" "a hole in the seal is found" $tb sealed
docker network disconnect bridge "$name-testbench-api-1"
expect 0 "PASS  sealed" "the closed hole passes again" $tb sealed

expect 0 "PASS  api" "all checks pass" $tb check --all
expect 1 "PASS  api  finds the planted fault" "each check finds a planted fault, and the random test cannot be proved yet" $tb prove
expect 0 "" "the planted fault did not touch the code" git diff --exit-code -- api web
git add -A; git -c user.name=t -c user.email=t@t.invalid commit -qm bench
expect 2 "Nothing changed" "no change is not a pass" $tb check
sed -i.bak 's/max(0, cents/min(0, cents/' api/prices.py && rm api/prices.py.bak
expect 1 "FAIL  api" "a real fault fails" $tb check
expect 1 "FAIL  api" "one test by name" $tb check --test never_negative
expect 2 "No test has the name" "a test name that does not exist is not a pass (Python)" $tb check api/prices.py --test NoSuchTest
expect 2 "No test has the name" "a test name that does not exist is not a pass (Node)" $tb check web/page.mjs --test NoSuchTest
expect 2 "does not exist on this computer" "a command that is not there gives no time" $tb time before -- no-such-command
expect 0 "PASS  web" "only the named part runs" $tb check web/page.mjs
git checkout -q api; echo x > other.txt
expect 2 "no check covers other.txt" "a file without a check is not a pass" $tb check
sed 's/python:3.13-alpine/python:0.0-does-not-exist/' all.json > $json
expect 2 "COULD NOT RUN  api" "a missing image is not a pass or a fail" $tb check api/prices.py
sed 's/"find": "max(0, cents"/"find": "is not there"/' all.json > $json
expect 1 "exactly once" "a wrong plant is reported" $tb prove
sed 's/"dir": /"only": "build", "dir": /' all.json > $json
$tb prove >/dev/null; expect 0 "[~] 5. Fast check" "checks that only build are not shown as done" $tb status
cp all.json $json

expect 2 "No review yet" "a review that nobody did has no pass" $tb review status
expect 0 "nobody did a code review" "a report without a review says so" $tb review report
mkdir -p .claude/rules; echo 'Read `docs/gone.md`.' > .claude/rules/r.md
expect 0 ".claude/rules/r.md names docs/gone.md" "the context has the rules in hidden folders, and finds a broken path" $tb context
rm .claude/rules/r.md
expect 1 "theOrderCostsWhatTheButtonSays" "the random test finds the price fault that all checks miss" $tb random
expect 0 "" "it keeps a picture" test -s .testbench/run/random/shop/fault.jpeg
expect 1 "1 different fault" "a hunt lists each fault once" $tb hunt --for 12s
expect 0 "" "the hunt wrote a last status page" grep -q "This is the last report" .testbench/run/hunt/status.html
expect 0 "" "the status page has the picture" grep -q "data:image/jpeg;base64" .testbench/run/hunt/status.html
echo mine > mine.html; expect 2 "is not a status page" "a hunt does not write over another file" $tb hunt --for 12s --status mine.html; rm mine.html
expect 0 "" "the hunt keeps a picture" test -s .testbench/run/hunt/theOrderCostsWhatTheButtonSays.jpeg
expect 2 "--for needs a time" "a time that is not a time is not a hunt" $tb hunt --for soon
cp web/page.mjs page.keep
sed -i.bak "s/^show();\$/show(); console.error('planted line', 1); setTimeout(() => { throw new Error('planted error'); }); Promise.reject(new Error('planted rejection'));/" web/page.mjs && rm web/page.mjs.bak
expect 1 "note: the browser reported" "a hunt says that the browser reported errors" $tb hunt --for 12s
for e in line error rejection; do expect 0 "" "the hunt keeps the error of the browser on its own: planted $e" grep -q "\"text\": \"[^\"]*planted $e" .testbench/run/hunt/hunt.json; done
expect 0 "" "an error of the browser has a picture" test -s .testbench/run/hunt/errors/1.jpeg
expect 0 "" "the report is made with the errors" $tb review report
expect 0 "" "an error that nobody judged is in the report as not sorted" grep -q '"id":"ERROR-1"' .testbench/run/review/report.html
mv page.keep web/page.mjs
expect 1 "does not pass before the fault" "a random test that already fails cannot be proved" $tb prove
expect 1 "verify stopped at: random tests" "verify does not pass with the fault" $tb verify
sed -i.bak 's/int(price \* 100)/round(price * 100)/' api/prices.py && rm api/prices.py.bak
expect 0 "PASS  verify" "after the fix, the whole chain passes" $tb verify
expect 0 "finds the planted fault after" "the random test finds a planted fault" $tb prove
expect 0 "" "the planted fault did not touch the code" git diff --exit-code -- web
expect 0 "PASS  shop" "the product is back without the planted fault" $tb random --seconds 5 --phone
expect 0 "[x] 6. Random test" "the step is shown as proved" $tb status
sed "s#\"url\": \"http://localhost:$port/?name=Alice\",\$#\"url\": \"http://localhost:$port/api/health\",#" all.json > $json
expect 2 "found nothing to click" "a page with nothing to click is not a pass" $tb random --seconds 5
sed 's#random/shop.ts#random/gone.ts#' all.json > $json
expect 2 "does not exist" "missing rules are not a pass" $tb random
cp all.json $json
sed -i.bak 's/from .@antithesishq.bombadil.;/from "nowhere";/' .testbench/random/shop.ts
expect 2 "did not run" "broken rules are not a pass" $tb random
mv .testbench/random/shop.ts.bak .testbench/random/shop.ts
docker network connect bridge "$name-testbench-api-1"
expect 2 "is not sealed" "no random clicks in an open stack" $tb random
docker network disconnect bridge "$name-testbench-api-1"
git checkout -q api
sed -i.bak 's/"python", "server.py"/"python", "gone.py"/' api/Dockerfile
expect 1 "api" "a service that stops makes the start fail" $tb up
mv api/Dockerfile.bak api/Dockerfile
expect 0 "deleted" "stop and delete the test data" $tb down --data
expect 1 "" "nothing is left" bash -c "docker ps -aq --filter label=com.docker.compose.project=$name-testbench | grep ."
expect 1 "" "no volume is left" bash -c "docker volume ls -q | grep ${name}-testbench"
[ $bad = 0 ] && echo "ALL OK"; exit $bad
