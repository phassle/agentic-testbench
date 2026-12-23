---
name: testbench-review
description: A senior review of a whole codebase, its database and its connected systems - security holes, performance problems, wrong results, data loss - that ends in a report with tasks an agent can fix. Changes nothing in the code. Use when the user asks for a full review, an audit, a health check, or "find everything important".
---

# testbench-review

You are the lead. Subagents read; you divide the work, judge the findings and write the report. `.testbench/tb review status` decides when it is finished, not your feeling. All files are in `.testbench/run/review/`, which git ignores.

## Sizes

- **Full review** (default): all steps below, until `status` exits 0.
- **Research**, as part of step 1 of `testbench-setup`: `review start`, `map.md`, and step 3 with one subagent per lens. Skip steps 2 and 5, and check only the critical and high findings. It answers "where is this product weak?", so that the first checks and test data go there. `status` stays open, and that is correct: most files are not read. A full review can go on from the same files later.

- **Small product** (under about 1,000 lines): one reader for all areas, two subagents that share the lenses, and one checker for all critical and high findings. A subagent that looks again (prompt 4) can also check findings of others. The rules for "finished" are the same.

## Rules

- **Change nothing in the code.** The tool compares every file with the start.
- **Run things only on the sealed stack** (`.testbench/tb up`), with made-up data. Never test against production, a shared environment or somebody else's service. A weakness that you can only see from the code is "suspected".
- **Show a security hole with the smallest step that proves it,** for example one call as user B that returns user A's record. Then stop.
- **All reviewers share one stack.** A test that can stop a service comes last, one at a time, and only after the lead says yes. `.testbench/tb up` starts what stopped, and keeps the data. The lead does that, not the subagents.
- **Only the lead runs `review status` and writes `summary.json`.** While others still read, `status` always shows open points.
- **Never write a secret in a finding.** Name the file, the line and the kind of key.
- **The report can name open security holes.** Keep it on this computer. Share it, or make it a private page, only when the user asks.

No sealed stack yet? Say that the `testbench-setup` skill builds one, and that it makes more findings "confirmed". A review of only the code is possible: then say so in `notCovered`.

## 1. Divide

Run `.testbench/tb review start`. It lists all code in areas that one reviewer can read. Read the main documents and the entry points yourself, and write `map.md`, one page: the parts, how a request travels, who can sign in, where the data lives, what is outside.

Tell the user the number of areas and reviewers before you start: a large codebase uses many tokens. Ask once, unless they already asked for all of it.

## 2. Read everything

Start one subagent per area, at most 6 at a time, with prompt 1 of [PROMPTS.md](PROMPTS.md). That file has the prompt for each step. Each one:

- reads **every** file in its area (the list is in `plan.json`), not only the ones that look interesting;
- follows a suspect call into other areas;
- writes one file per finding, and `read/<area>.json` with the files that it really read.

No subagents in your tool? Do the areas one by one, and write each `read` file before the next.

## 3. Look across

One reader per area misses what goes wrong between the areas. Start one subagent per lens, for the whole product (prompt 2). It notes its lens in `read/lens-<name>.json`.

| Lens | Follow this through the whole product |
|---|---|
| `security` | each address: who may call it, and is that checked on the server? One customer's data for another. Input that becomes SQL, HTML, a file path, a command or an address to call. Keys in code and logs. Old packages with known holes. |
| `performance` | the slowest pages and jobs: calls in a loop, a whole table in memory, no paging, no cache, too much sent to the browser. Measure on the stack with a realistic amount of data. |
| `database` | schema and migrations: missing indexes, keys and limits, types that lose precision, long locks. Run the query plan of the queries that run most, with many rows. |
| `correctness` | money, rounding, dates, time zones, languages, empty and very large input, two users at the same time. |
| `reliability` | what happens when each dependency is slow or gone: time limits, retries that do it twice, half-done work, errors that nobody sees, backups. |
| `integrations` | each outside system, queue, scheduled job, pipeline and cloud setting: what is sent, what is trusted, who notices when it stops. |

**Random tests, when the stack has pages.** Run `.testbench/tb hunt --for 30m`, or longer when the user has time. A rule that breaks is a confirmed finding: the steps and the page go in `evidence`. Do this alone, not while others measure on the same stack.

## 4. Check

For each critical and high finding, start a **new** subagent that did not find it (prompt 3). It gets the claim and the place, and tries to prove the claim wrong. It sets `status`, `evidence` and `checkedBy`.

- confirmed: it happened on the stack, or a test or measurement shows it;
- suspected: the code says so, but nobody saw it happen;
- rejected: with `rejectedBecause`. Rejected findings stay in the report, so that the next review does not find them again.

Check a sample of the medium ones. When more than one in four is wrong, check them all.

## 5. Again, until it is quiet

Read all findings. When two have the same cause and the same fix, keep the better one, move what is new from the other one into it, and delete the other file. Do not reject it: rejected means that it was a false alarm. Then ask: which part has few findings, and is that because it is good, or because nobody looked well? Start a new round there, with new subagents and other questions (prompt 4).

`quietRounds` is the number of rounds in a row with no new critical, high or medium finding. A new way to reach a cause that is already in a finding does not break a quiet round: add it to that finding. Stop at 1 or more. Do not count a round that you did not run.

## 6. Report

Read [REPORT.md](REPORT.md): what each part of the report must say. Then write `summary.json`:

```json
{
  "headline": "The most important result in one or two sentences, for a manager.",
  "quietRounds": 1,
  "business": [{ "title": "What can happen to the company", "text": "In words for a manager", "findings": ["SEC-01"] }],
  "needs": [{ "title": "What a person must do or choose.", "text": "What you recommend" }],
  "tasks": [{ "title": "Verb first, one result", "why": "What it costs to leave it", "size": "Small", "findings": ["SEC-01"] }],
  "parts": [{ "name": "Checkout", "verdict": "How good this part is, and why", "keep": "What not to change" }],
  "decisions": ["A question that the code cannot answer, with the options"],
  "strengths": ["What works well, and how you know"],
  "notCovered": ["What nobody looked at, and why"]
}
```

A task is something that one agent can do in one branch. Order: what can hurt customers now, then what blocks other work, then the rest. Every finding above low belongs to a task.

The report is one file with everything in it. A new agent must be able to do a task with only the copied text and the code. Test that with one task (prompt 5).

The report also has pages for the bug hunt, the resources and the speed. No hunt yet? Offer one with the `testbench-hunt` skill, and make the report after it.

Run `.testbench/tb review report`, open the file and look at it. Run `.testbench/tb review status`.

**Done when `status` exits 0.** When you stop earlier, the report itself says that it is not finished, and what is open. Give the user the path, the three most important things, and what was not covered.

**Then the issue tracker.** With Matt Pocock's skills installed, ask if the user wants the tasks as issues. [ISSUES.md](ISSUES.md) says how, and what must not go there. Nothing is written before the yes.
