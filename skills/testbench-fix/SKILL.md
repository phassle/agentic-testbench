---
name: testbench-fix
description: Correct a fault and prove it - a failing test first, a rule that the random test keeps checking, then the whole chain on the running product. Use when the user pastes a task from a testbench report, or asks to correct a finding or a fault in a project that has .testbench/.
---

# testbench-fix

One task in, one proved change out. Nothing is "fixed" until you saw it fail before the change and work after it, in the running product.

Two packages by other people fit here. When they are installed, use them; this skill works without them. When they are missing, tell the user once, and give the link to the whole package:

- **Test first:** [Matt Pocock's skills](https://github.com/mattpocock/skills). Use `tdd` in step 2, and `diagnosing-bugs` when you do not find the cause. The points for "done" in the task are the agreed seams for `tdd`.
- **Proof:** [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan. Use `principle-prove-it-works` in step 4, and `/pstack:create-verification-skill` (the user types it) when the product has no scripted way to be driven. The project has a skill from one of its verification generators, such as `verify-<app>`? Use it in step 4 when the change touches what it covers.

To see the cause: does the project start with [Aspire](https://aspire.dev)? Read the logs and traces of the failed request with its MCP server or `aspire otel logs|traces <service>`. That stack is not sealed: use only test data and fake services there. Without Aspire: `.testbench/tb logs <service>`.

The task can also be an issue in the tracker of the project: `docs/agents/issue-tracker.md` says how to read it. Do not comment on it or close it without a yes.

## 1. See the fault

Run `.testbench/tb up` and `.testbench/tb seed`. Then make the fault happen in the product: with `.testbench/tb random`, or with one small call or click that shows the wrong value. Keep the command and the output: they are the "before", and you run the same command again at the end.

The fault does not happen? Then stop and say so. The code can be newer than the task.

## 2. One test, red, then green

For each point under "Done when", one at a time:

1. Write one test at the public side of the code: a function that others call, an address, a page. Take the expected value from the task, not from the code.
2. `.testbench/tb check <test file> --test <name>`: it must fail on the wrong value from the task. "Cannot import" or "is not defined" is not that failure: for a new function, first add an empty one.
3. Write the smallest change that corrects it.
4. The same command again: it must pass. Then `.testbench/tb check`.

Write the tests one by one, not all at the end. A test that you never saw fail proves nothing.

## 3. A rule for the random test

A test checks the case you thought of. A rule holds after every click, also the ones nobody thought of. When a user can see the fault, add the rule to the file in `.testbench/random/`: what must always be true on the page? "The order costs what the button says" is a rule. "The order costs 19.99" is a test. How to write one: `Random tests` in the REFERENCE.md of the `testbench-setup` skill.

See the rule fail on the old code, also when it was there already: only then do you know that it covers this fault. The old code no longer runs? `git stash`, `tb up`, `tb random`, `git stash pop`, `tb up`.

A user cannot see the fault? Then write that, and leave this step out.

## 4. Prove it

1. `.testbench/tb verify`: starts from empty, seals, puts in the test data, runs all checks and all random tests.
2. `.testbench/tb prove`, when you wrote or changed a check or a rule.
3. Do in the product what you did in step 1. This is the "after".

A rule that breaks here for another reason is a new fault. Do not make the rule weaker: report it, and correct it only when it belongs to the task.

## 5. Report

```text
Fault     what the user saw
Before    the command and what it showed
Test      its name, red and then green
Rule      its name, or why there is none
After     the same command as "Before", and what it shows now
Chain     the last line of tb verify, and of tb prove
Open      what you did not do or could not run
```

Go through every point under "Done when". Is one not done? Then the task is not finished, and that is the first line of the report.

Copy real output into it. "The tests pass" is not an "After": show the product. Leave the changes uncommitted, unless the user asked for a commit.
