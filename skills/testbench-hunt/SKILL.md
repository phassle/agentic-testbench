---
name: testbench-hunt
description: Hunt for faults with random tests (Bombadil) for as long as the user says, then list what was found or turn each fault into a test in the project. Use when the user says "run Bombadil on my codebase", "run it for 2 hours and find stuff", "find bugs overnight", or wants tests made from what the random tests find.
---

# testbench-hunt

The user gives a time and one of two goals: **only find** (a list), or **find and make tests**. When they mention tests, it is the second. No time given? Take 30 minutes, and say so.

No `.testbench/` in the project: do `testbench-setup` first. The hunt clicks at random, so it runs only in the sealed stack.

## 1. Write rules, from the code

The hunt finds only what a rule can see. Bombadil's default rules see crashes. Wrong prices, lost work and missing texts need your rules.

Read the pages and the code behind them, and ask for each page: what would a user call wrong here? Write 5 to 10 rules in `.testbench/random/`; `Random tests` in the REFERENCE.md of `testbench-setup` shows how. Look for:

- the same fact in two places: a price on a button and in a list, a count and its rows;
- text that must never show: `null`, `undefined`, `NaN`, a raw error;
- before and after: a click adds one row, a reload loses nothing, a saved value comes back;
- waiting that ends, and a page that works again after an error.

Take each rule from what the product promises to a user, not from what the code does now. Add an entry in `random` for each start that shows another side of the product: another page, another address, an empty account. One entry starts at the plain address, without anything after `?`: a page that gets no name or id is where `null` shows.

Then a trial, in the background: `.testbench/tb hunt --for 2m`, or 1 minute for each entry in `random` when that is more. Did every entry get a round? Does each rule see its element? A rule about something that is never on the page finds nothing. Open the pictures. A wrong rule: correct it now, not after two hours.

## 2. Hunt

First ask where the user wants to follow the hunt, unless they said it already. Ask it together with your other questions, before the work starts. Nobody answers? Take the local file.

| Place | For whom | How |
|---|---|---|
| **A local file** | somebody at this computer | `--every 1m`. Open `.testbench/run/hunt/status.html` in the browser; it loads itself again. `--status <file.html>` puts it in another place. |
| **Your artifact**, a page that you can publish | somebody who wants to follow it on a phone or share it | `--every 10m`. Publish the same file, and publish it again to the same address after each report. |

Say this before you choose the artifact: the page has pictures of the product and a list of its faults, and it leaves the computer. Keep it private. No way to publish a page, or to wake up again by yourself while the hunt runs? Say so, and use the local file.

Run `.testbench/tb hunt --for <time> --every <time>` in the background. The page has the faults so far with pictures, the time that is left, load, CPU, free disk, and **when the next report comes**. A new fault gives a report at once. The same numbers are in `.testbench/run/hunt/hunt.json`: `state`, `faults`, `errors`, `measure`, `nextReport`.

A rule such as "nothing in the error log" is **one** fault, also when ten different errors break it. So the hunt also keeps each different error that the browser reported: `errors` in `hunt.json`, with its steps, how many rounds had it, and a picture in `.testbench/run/hunt/errors/<number>.jpeg`. This needs a rules file that takes something from Bombadil's `defaults`.

Give the user the path or the address, and the time of the next report. For an artifact, repeat at each `nextReport`: read `hunt.json`, publish the page, and tell the user only about a new fault or a warning (little disk, too much load). `state` is no longer `running`? Publish the last page and go on with step 3.

Do not change the product or use the stack while the hunt runs. To stop early, send the process an interrupt (Ctrl+C, or `kill <pid>`): it writes the last report and the list. Do not use `kill -9`.

## 3. Sort

Sort the broken rules in `faults` and the list in `errors`. For each one, look at the picture and do the steps by hand. Then it is one of these:

- **a fault**: you saw it in the product, and you found the line in the code;
- **the rule was wrong**: correct the rule, and say what you misunderstood. Do not make a rule weaker only to get a pass;
- **not seen again**: keep it, with the steps and "suspected";
- **not the product**: it comes from the sealed copy, such as an address on the internet that the seal stops, or from test data that is missing.

Two rules or errors with the same cause are one fault.

Write one file for each fault, `.testbench/run/hunt-findings/<id>.json`, with ids `HUNT-01`, `HUNT-02` and so on. The format and the severities are the ones of a review: [FINDING.md](../testbench-review/FINDING.md). These things are special here:

- `covers`: the names of the broken rules, and texts from `errors`, that this fault explains: `["everyOrderHasAPrice", "orders is not iterable"]`. Take a text that only this fault has: the report lists under "Seen in the hunt as" what each fault covers, so check that list. A rule or an error that no file covers stays in the report as "not sorted".
- `steps`, `expected`, `actual` and `part`: always write them. The steps are the shortest way that you repeated by hand, not the random clicks.
- A wrong rule, or something that is not the product: `"status": "rejected"`, with `rejectedBecause` and `checkedBy`. It lands under "False alarms", so that nobody looks at it again.
- Pictures: put them in `.testbench/run/hunt-findings/<id>/`, as `.jpeg`.

A line number in an error can differ from your files, because Bombadil changes the scripts before they run. Repeat the error in a normal browser, or search for the name of the function.

Then run `.testbench/tb review report`: the page "Bug hunt" shows the faults, worst first, with filters. These files stay when a new hunt starts. Move them away when they are about an old version of the product.

## 4a. Only find

Give the list, worst first, with the severity of each: what the user sees, the steps, the cause with file and line, and how often it came. Change nothing in the product. Offer to make tests, or to correct them. With Matt Pocock's skills installed, also ask if the user wants the faults as issues: [ISSUES.md](../testbench-review/ISSUES.md).

## 4b. Make tests

With [Matt Pocock's skills](https://github.com/mattpocock/skills) installed, follow `tdd` here. One test for each fault, in the project's own test tool and next to its other tests, so that `tb check` runs it:

1. Test at the lowest place where the fault shows: a function before an address, an address before a page. The expected value comes from the rule, not from the code.
2. Run it with `.testbench/tb check <file> --test <name>`. It must fail with the wrong value that the hunt saw.
3. The user did not ask for a fix? Mark it as a known fault, in a way that **fails when the fault is gone**, so that somebody removes the mark: `@unittest.expectedFailure`, `xfail(strict=True)` in pytest, `test.fails` in Vitest, `test.failing` in Jest. Without such a mark, as in Node's own test tool, .NET or Go, turn it round: the test passes when the check inside it throws, as in `assert.throws(() => { ...the check... }, assert.AssertionError)`. `todo` and `skip` say nothing when the fault is gone.
   Prove the mark: correct the fault for a moment, see `tb check` fail with the name of the test, and put the code back.
4. The user did ask for a fix? Go on with `testbench-fix`, one fault at a time.

The rules stay in `.testbench/random/`. `tb verify` runs them from now on, and gives exit 1 until the faults are corrected. Say that.

## 5. Report

The time, rounds and actions from the last lines of the hunt. Then one line per fault: what a user sees, the cause, the test. Then the rules that found nothing, and the pages that the hunt never reached: `pages` in `hunt.json`. "No faults" means none that these rules can see. Did the user not get the question about issues yet? Ask it now, as in [ISSUES.md](../testbench-review/ISSUES.md).
