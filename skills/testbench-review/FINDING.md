# One finding: `.testbench/run/review/findings/<id>.json`

```json
{
  "id": "PERF-03",
  "title": "The order list asks the database once per order",
  "lens": "performance",
  "severity": "high",
  "status": "suspected",
  "where": ["api/orders/list.py:41", "api/orders/model.py:88"],
  "summary": "What happens, when, and to whom. Two or three sentences that a new developer understands.",
  "impact": "What it costs: a wrong result, lost data, a slow page (with the number), who can see what.",
  "evidence": "The steps, the call and the answer, the measurement, or the line of code that proves it.",
  "fix": "The smallest change that removes the cause. Name the function.",
  "acceptance": ["The list of 500 orders uses at most 3 queries"],
  "foundBy": "A04"
}
```

- `id`: a prefix for the lens (COR, SEC, PERF, DB, REL, INT), who you are and a number: `SEC-A04-1` for area A04, `SEC-X-1` for a lens, `SEC-R2-1` for round 2. Then two reviewers never use the same id.
- `foundBy`: your name, the same as in your `read` file.
- `lens`: correctness, security, performance, database, reliability, integrations.
- `where`: paths from the project's folder, with the line. The tool refuses a file that does not exist. It does not check the line number: you do.
- `acceptance`: something that a test or a measurement can answer with yes or no.
- `status`: **confirmed** means that somebody saw the fault happen with the real code, on the stack or in a test. That a check is missing in the code is not enough: then it is **suspected**. Say it in `evidence` when you ran a copy of the code. **rejected** needs `"rejectedBecause": "what stops it, with the file and line"`.
- `checkedBy`: leave it out when you write the finding. The second reviewer puts their own name there, also when they agree.

**What a finding can also have.** The report shows each one that is there. For critical and high findings, write all that you know: the next reader is somebody who must correct it.

| | |
|---|---|
| `part` | The part of the product, with the name that the team uses. The report filters on it. Use the same name in all findings. |
| `steps` | A list: how to see it, one action in each |
| `expected`, `actual` | What should happen, and what happens |
| `code` | `[{ "where": "api/orders/list.py:41", "text": "the lines that are wrong" }]`, at most 15 lines |
| `test` | `{ "file": "...", "text": "a test that fails now" }`. Say in `evidence` if you ran it, or that nobody did |
| `change` | `{ "file": "...", "text": "the lines after the correction" }`. A suggestion: say in `evidence` if you tried it, or that nobody did |
| `risk` | What the correction can break |
| `decision` | What a person must choose first |
| `related` | A list of ids that belong with this one |

**Severity**

| | Means |
|---|---|
| critical | It happens now to real users: data of others is visible, data is lost, or anybody can get in |
| high | A user loses data or gets a wrong result in normal use, or a signed-in user can do what they may not |
| medium | A real user meets it and has no easy way around it, or it breaks when the data grows |
| low | Rare, cosmetic, or only harder to maintain |

**Worth a finding:** something that a senior developer would stop a release for, or put in the plan. **Not worth one:** style, names, "could use a newer version" without a reason, and a risk that something else already stops. Look for that something else first.

**The report stands alone.** Its reader has the code, but not this computer. Write the numbers, the call and the answer in the text itself. A script or an input file that somebody needs to repeat the fault goes in `.testbench/run/review/files/<id>/`: the report includes it. The tool refuses a finding that names a file on this computer. Do not write about the review itself ("the lead", "as I said", "by the table"): write what happened to the product.

# What you read: `.testbench/run/review/read/<area>.json`

```json
{ "reviewer": "A04", "files": ["api/orders/list.py"], "lenses": [] }
```

Name only files that you read from start to end and that are in `plan.json`. Each reader, lens and new round writes one. A checker does not need to. `lenses` is for reviewers who followed one lens through the whole product: `["security"]`.
