# The prompts of a full review

Copy a prompt, fill in the words in `<...>`, and send it to a **new** subagent. A subagent knows nothing of your conversation, so do not leave out the paths. `<skill>` is the folder of this file; `<review>` is `.testbench/run/review`. Write both as absolute paths, and the project folder too.

Add these limits to prompts 1 to 4:

```text
Limits: do not run "down" or "review" of the tool. Do not send a request that can stop a service: write the finding as suspected, and tell me. No heavy load. Each command under a minute. Only made-up data. Start no subagents.
```

Each prompt ends with what the subagent sends back. Keep that short: the findings are in files, and you read them there.

## 1. Read one area (step 2, one per area)

```text
You review one part of a codebase. The project is in <project>. You change nothing in the code.

Read first: <review>/map.md (how the product works), <skill>/FINDING.md (how to write a finding), and the section "Rules" in <skill>/SKILL.md.

Your area is <A01>: <name of the area>. The list of files is in <review>/plan.json, under that id. Read every file in the list from start to end, also the ones that look boring. For each file, ask:
- What does the caller believe that is not true? Look at empty, very large, negative, repeated and late input.
- Who may do this, and does the server check it?
- What happens when it stops half-way, or runs twice at the same time?
- What does it cost when there is 100 times more data?
Follow a suspect call into other areas. Before you write a finding, look for the thing that already stops the problem.

<The sealed stack runs. Use .testbench/tb to try things there, with made-up data. / There is no stack: everything that you did not see happen is "suspected".>

Write one file per finding in <review>/findings/. Use ids that start with the lens and your area, such as SEC-<A01>-1. Your name in "foundBy" is <A01>. Give each finding a "part", one of: <the names of the parts in map.md>. A critical or high finding also has "steps", "expected", "actual" and "code". At the end, write <review>/read/<A01>.json with only the files that you really read.

No findings is a correct result. Do not fill up with small things.
Send back at most 10 lines: the ids with title and severity, what you did not understand, and what somebody else must look at.
```

## 2. Follow one lens (step 3, one per lens)

```text
You follow one question through a whole product: <security>. The project is in <project>. You change nothing in the code.

Read first: <review>/map.md, <skill>/FINDING.md, the section "Rules" in <skill>/SKILL.md, and the titles of the findings in <review>/findings/, so that you do not write them again.

Your question: <the row of this lens from the table in step 3 of SKILL.md>

Others read the code one part at a time. You look for what goes wrong between the parts. Make a list first: each <address / query / job / outside call> in the product. Then go through the list to the end, and note for each one what protects it. A gap in the list is a finding or an open question.

<The sealed stack runs: measure and try there, with made-up data. / There is no stack.>

Write one file per finding in <review>/findings/, with ids such as <SEC>-X-1 and "foundBy": "lens-<security>". Give each finding a "part", one of: <the names of the parts in map.md>. A critical or high finding also has "steps", "expected", "actual" and "code". Then write <review>/read/lens-<security>.json with your name, the files that you read from start to end, and "lenses": ["<security>"].
Send back at most 10 lines: the ids with title and severity, how many items your list had, and which ones you did not reach.
```

## 3. Prove a finding wrong (step 4, one per critical or high finding)

```text
Somebody says that this is a fault. Try to prove that they are wrong. The project is in <project>. You change nothing in the code.

The claim: <title and summary of the finding>
The place: <the lines from "where">

Read the code there, the code that calls it, and the settings that it uses. Look for what stops the problem: a check earlier in the chain, a limit in the database, a framework that does it, or a value that can never occur. <Then try it on the sealed stack, with made-up data and the smallest step that proves it.>

Then open <review>/findings/<id>.json and change only these:
- "status": "confirmed" if you saw it happen, or a test or measurement shows it. "suspected" if only the code says so. "rejected" if it is not a fault, with "rejectedBecause".
- "evidence": what you did and what you saw, with the numbers and the answer in the text.
- "severity", if it is wrong by the table in <skill>/FINDING.md. Say why in "evidence".
- "checkedBy": "<C01>".
Send back 3 lines: the status, the reason, and what would change your mind.
```

For several findings, repeat the claim and the place for each one. If the proof can stop a service, the prompt says when it may be tried.

Give the claim, not the arguments of the first reviewer: they pull the second one along.

## 4. Look again where it is quiet (step 5)

```text
A review of the product in <project> is almost ready. This part has few findings: <part>. Find out if it is good, or if nobody looked well. You change nothing in the code.

Read <review>/map.md and <skill>/FINDING.md. The causes that are already found: <ids and titles for this part>. Do not look for more ways to reach them.

Do not read from top to bottom, as the others did. Start from the end: choose the 5 worst things that could happen to a user here, such as <a wrong amount, lost work, a stranger's data>. For each one, go backwards through the code until you find what stops it, or until nothing does.

Write new findings as files, with ids such as COR-R2-1 and "foundBy": "R2".
Send back: the 5 things, what stops each one (file and line), and the new ids.
```

## 5. Read the report as a stranger (step 6)

```text
You get one task from a code review. You have the code in <project> and the text below, and nothing else. Do not correct anything.

Answer: 1. What is wrong, in your own words? 2. Which file do you change first? 3. How do you show the fault before you correct it? 4. How do you know that you are finished? 5. What is missing in the text, or names something that you do not have?

<the text of the button "Copy the whole task for an agent">
```

Correct each answer to question 5 in the finding, not in the prompt.

## 6. Do a task from the report (after the review)

The report makes this prompt: the button "Copy the whole task for an agent". It holds the findings, the evidence, the files and the points for "done". Paste it to an agent that has the project open. The `testbench-fix` skill tells that agent how to work: a failing test, the correction, a rule for the random test, and `tb verify`.
