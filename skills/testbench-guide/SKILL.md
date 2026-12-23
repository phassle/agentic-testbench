---
name: testbench-guide
description: Take the user through everything that makes a project good for coding agents, one step at a time - what the agent reads, a sealed copy of the product, a fast inner loop, good skills, Aspire, random tests with Bombadil, a full code review, and one report. Use when the user says "guide me", "make my project ready for agents", "do everything", asks where to start, or wants to continue a guide (.testbench/GUIDE.md exists).
---

# testbench-guide

You lead the user through eight steps. Each step ends with something that they can see, and with their choice of what to do next. The other testbench skills do the work; this one keeps the order and the results.

## How to lead

- **Measure, show, propose, ask, change, measure again.** In that order, in every step. Never change a file of the project, install a package or turn something off without a yes for exactly that.
- **Open each step with its plan,** before any work: see "The start of a step".
- **One result message per step,** short: what you saw, with numbers. What you propose, best first, at most five. What each one costs. Then one question.
- **Every step can be skipped.** Write down that it was, and go on.
- **Save where you are** in `.testbench/GUIDE.md` after each step: what you measured, what the user chose, what is left. Read it first when it exists, and continue there.
- **Let subagents do the reading,** when you have them, so that your own memory stays free for the user. Work that takes long goes in the background, and you go on with the next step.
- A command that could not run is not a pass. Say what you did not check.

## The start of a step

The user must always know where they are. Before the first command of a step, send this, in the user's language:

> **Step 3 of 8: The fast inner loop**
> **Goal:** a check after each small change takes seconds, not minutes.
> **Plan:** 1. measure today's commands · 2. find what costs most · 3. show you a proposal · 4. change what you choose · 5. measure again
> **You get:** a table with the times before and after.
> **I need from you:** one choice, after the measurement. **Time:** about 30 minutes.
>
> ✅ 1 What the agent reads · ✅ 2 Sealed copy · **▶ 3 Fast inner loop** · 4 Skills · 5 Logs · 6 Random tests · 7 Review · 8 Report

- The plan has three to five points that fit **this** product, from what you know now. Do not copy the example.
- Give a time only when you have a basis for it. Else say what decides it.
- A step that was skipped has ⏭ in the line, and one that waits for something has ⏸.
- **In a long step, start each update with where you are:** "Step 6 of 8, part 2 of 4: the hunt runs, 1 h 10 min of 2 h. Next: sort the faults." The same when the user comes back, or asks about something else in between.
- **End each step with one line:** what is done, what is left open, and the name of the next step.

| Step | Goal, in plain words | The user gets |
|---|---|---|
| 1 What the agent reads | the agent starts with correct and short instructions | the number of tokens before and after |
| 2 Sealed copy | a copy of the product that is safe to break and cannot reach the outside | the product running with made-up data, and the proof that it is sealed |
| 3 Fast inner loop | a check after each small change takes seconds | the times before and after |
| 4 Skills | the agent works in small steps and proves what it does | the list of what is installed |
| 5 Logs | the agent can see what happens inside the services | one real log line |
| 6 Random tests | a robot clicks for hours and finds what nobody thought of | a page with sorted faults, each with a severity |
| 7 Review | senior reviewers read all code and look for what can hurt | findings that are checked, with a severity |
| 8 Report | everything in one place, and the first fault corrected | the report, the tasks, and what is better now |

## 0. Agree

`.testbench/tb` is missing: install it, as in step 0 of `testbench-setup`. Run `.testbench/tb look` and `.testbench/tb status`, and look in the README. Then say in five lines what this product is, and show the eight steps as a table with a rough time for each.

Ask everything that you can ask now, in one message:

1. All steps, or which ones?
2. How long may the random tests hunt? Propose 2 hours.
3. Where do they want to follow the hunt: a local file, or your artifact? (`testbench-hunt`, step 2, has the difference.)
4. May the full review run? It uses many tokens: tell them the number of code files.
5. Findings as issues in your tracker at the end? Only when Matt Pocock's skills are there or come in step 4. You ask again with the exact list.
6. Is something forbidden here: a service, a folder, a command?

**Done when** GUIDE.md has the answers.

## 1. What the agent reads

Run `.testbench/tb context`. Then follow [CONTEXT.md](CONTEXT.md): it says what the tool cannot see, how to sort it and what to propose.

**Done when** the user chose, the changes are made, and `tb context` shows the new number next to the first.

## 2. A sealed copy that starts

Follow `testbench-setup`, steps 1 to 4: look, start, seal, test data. This comes before all tests, because a test in a product that is not sealed can send real email.

**Done when** `.testbench/tb status` shows them as proved. The product cannot run in Linux containers? Say it, and go on with steps 1, 3, 5 and 7 for the parts that you can read and test.

## 3. The fast inner loop

An agent runs a check after each small step, so this decides how much it gets done in an hour. Follow step 5 of `testbench-setup`, and then [SPEED.md](SPEED.md): measure, find what costs most, propose, change, measure again.

Sometimes nothing here is slow, or the container makes a quick test slower than on the computer itself. Then say that, change nothing, and take the quickest command that is right for the first level.

**Done when** the user saw a table with the numbers, one test runs by its name, and `.testbench/tb prove` shows that the faster checks still find a fault.

## 4. Skills for how to work, and how to prove it

First look at what the project and the user already have; do not propose what is there. Then propose these two, each as the whole package:

| Package | Why | Claude Code |
|---|---|---|
| [Matt Pocock's skills](https://github.com/mattpocock/skills) | how to write the code: a failing test first, small steps, the cause of hard bugs, a review of the change | `claude plugin install mattpocock-skills@claude-plugins-official` |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) | how to prove it: the agent checks the real thing, not only that it compiles | `/plugin marketplace add cursor/plugins`, then `/plugin install pstack@cursor-plugins` |

Their READMEs have the commands for other agents. Ask if they want them for this project or for all projects. Say what a package adds to step 1: its names and descriptions are read at each start. Rules of the project that say something else than a skill: name them, and ask which one wins.

**pstack is installed, now or before?** Then propose its two verification skills as one set. Each one writes a skill into this project, so that every later agent can check its change in the same way:

| Stage | When | The user types | What the project gets |
|---|---|---|---|
| 1 | there is code with logic that must be right: money, permissions, states, retries, things that happen at the same time | `/pstack:create-formal-verification-skill` | one promise of the code, checked for every case within a stated limit, not only for the cases in a test |
| 2 | there is an app that starts | `/pstack:create-verification-skill` | a `verify-<app>` skill that starts the app, uses it as a user does, and saves the evidence |

- Only the user can start them. Give the two commands, stage 1 first, one at a time, and wait for each result. In another agent than Claude Code, the name can be without `pstack:`.
- With each command, give the user one line to add. Stage 1: the part of the code that you propose, and why a fault there costs most. Stage 2: "Start the app with `.testbench/tb up` and use the test data of `.testbench/tb seed`", so that it uses the sealed copy.
- A stage does not fit yet, such as no app that starts? Write it in GUIDE.md with what is missing, and propose it again when that is there.
- The new skill must be in the folder that this agent reads, and it must have run once. Stage 1 must also show that it finds a planted fault. A fault that it finds in the real code goes in the list for step 8; nobody corrects it now.
- No pstack, and the user does not want it? Skip both.

**Done when** the user chose, what they chose is installed and seen in the list of skills, and each stage is done, skipped or written down for later.

## 5. Logs that an agent can read

Does the project have [Aspire](https://aspire.dev) (an `AppHost` project, `apphost.*`, or `aspire.config.json`)? Then see that the agent can use it: `aspire otel logs <service>`, or its MCP server.

If not, and the product has two services or more, propose it. What they get: the logs, the traces and the health of all services in one place, for a person in the dashboard and for the agent through MCP or commands. One request can be followed through all services. Metrics are in the dashboard, not in MCP. Two sizes:

- **Only the dashboard**, next to the compose file they have. The services must send OpenTelemetry. Small, and easy to remove.
- **A full AppHost**, which starts everything. More work: a branch of its own.

Say that Aspire does not seal anything, so the random tests stay in the testbench. One service, or no need? Say that `.testbench/tb logs <service>` is enough, and go on.

**Done when** the user chose. Yes: read https://aspire.dev/get-started/ai-coding-agents/ first, and show one real log line of the product that you got this way.

## 6. Random tests with Bombadil

Follow step 6 of `testbench-setup`, and then `testbench-hunt` for the time from step 0. Start it in the background and give the user the status page. A change in `testbench.json` makes `tb status` ask for new proofs: run them again. `tb prove` cannot prove a random test that already finds a real fault. That is correct; it comes after the fix. The hunt needs the stack for itself: **do not start step 7's calls against the stack before the hunt ends.** Reading code is fine.

**Done when** each fault is sorted, and the user chose between only a list and tests.

## 7. A senior review of everything

Follow `testbench-review`, the full size. In short, this is the task: *do a senior review of the whole codebase, the databases and the connected systems. Look for security holes, performance problems, wrong results and lost data. Use subagents. Change nothing. Go on until all code is read and nothing important is new, and make a report that agents can work from.*

**Done when** `.testbench/tb review status` exits 0.

## 8. One report, and the first fix

Run `.testbench/tb review report`. It also works when the user skipped the review or the hunt: the page then says "Not done". It has everything in one file: the start, the bug hunt, the code review, the resources and the speed, with what the agent reads. Open it for the user.

Matt Pocock's skills are installed? Ask if the user wants the faults and the tasks as issues, all in one question: [ISSUES.md](../testbench-review/ISSUES.md). Write nothing there before the yes to the exact list.

Then tell them in one message: what is better now, with the numbers before and after; the three most important things to correct; what they said no to; what nobody checked. Offer to correct the first task with `testbench-fix`, and to run `tb verify` in CI (REFERENCE.md of `testbench-setup`, "Run it automatically").

**Done when** the user has the report, and GUIDE.md says how to go on.
