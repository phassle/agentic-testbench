# agentic-testbench

> **This is a proof of concept.** The way of working comes from a large product with many services, and this repo makes it usable for any project. Commands and files can still change. Read what the agent proposes before you say yes.

Coding agents are quick to say "fixed, all tests pass". This repo gives them somewhere to prove it: a closed copy of your product in Docker, on your own computer, where a program clicks around at random and checks your rules after every click.

![You ask an agent to run Bombadil on your code for 2 hours. It writes rules, hunts, lists two faults with pictures, and makes a test of each](docs/img/hunt.gif)

*The [demo shop](demo), where all unit tests were green. The output is from a real hunt that we stopped after 25 minutes, because both faults turned up in the first four. Some lines are left out.*

Any language works, on Mac, Linux and Windows (through WSL 2). Your computer only needs containers.

## Install

You need a coding agent, such as Claude Code, Codex or Copilot, and a container engine that is running. [Docker](https://docs.docker.com/get-started/get-docker/) is the simplest choice. You don't need to install anything else.

<details>
<summary>Podman, Rancher Desktop or another engine</summary>

The testbench calls `docker` and `docker compose`, so the engine must answer to those two commands. [Podman](https://podman-desktop.io/docs/migrating-from-docker/managing-docker-compatibility), Rancher Desktop and Colima can do that. We have only completed the tests with Docker, so expect to adjust something with the others.

[Aspire supports](https://aspire.dev/get-started/prerequisites/) Docker and Podman, and WSLc on Windows with some limits. Its documentation lists Rancher Desktop as reported to work by users.

</details>

**Let the agent do it.** Open your project in the agent and paste:

```text
Read https://github.com/phassle/agentic-testbench and guide me through everything, step by step.
```

**Or do it yourself:**

```sh
git clone https://github.com/phassle/agentic-testbench
agentic-testbench/install.sh <your-project>
```

Then open your project in the agent and say `Use the testbench-guide skill`.

Both ways write only to your project: the folder `.testbench/`, and five skills in `.claude/skills/`. If your agent reads another folder, add `--skills-dir .agents/skills`. To get a new version, run `install.sh` again with `--update`. To remove it, run `.testbench/tb down --data` and delete those folders.

## Start

The guide goes through all of it. If you only want one part, paste one of these:

| You want | Paste this |
|---|---|
| To find faults while you do something else | `Read https://github.com/phassle/agentic-testbench. Run Bombadil on my codebase for 2 hours and find stuff.` |
| The same, and tests of what it finds | `Read https://github.com/phassle/agentic-testbench. Run Bombadil on my codebase for 2 hours, find stuff, and make tests of it.` |
| A testbench for your project | `Read https://github.com/phassle/agentic-testbench and set up a testbench in this project.` |
| A full review with a report | `Read https://github.com/phassle/agentic-testbench and do a full review of this project.` |
| To learn it first, with the demo shop | `Read https://github.com/phassle/agentic-testbench and give me the tutorial.` |

The agent shows you a one-page plan and waits for your yes.

## The guide, step by step

The [`testbench-guide`](skills/testbench-guide/SKILL.md) skill takes you through eight steps. Every step works the same way: the agent measures, shows you what it saw, proposes a few changes, and waits for your choice. It changes nothing in your project without a yes. You can skip any step, or stop and continue another day, because it saves where you are in `.testbench/GUIDE.md`.

**Before the first step** the agent looks at your project, tells you in a few lines what it thinks the product is, and asks its questions all at once: which steps you want, how long the random tests may run, if the full review may run, and what it must not touch.

### 1. What the agent reads

An agent reads your instruction files (`AGENTS.md`, `CLAUDE.md` and others) and the names of all its skills before you type a word. Old rules in there cost memory and lead it wrong. `tb context` counts how much it is, and finds paths and commands that no longer exist. The agent then reads the rules itself and looks for the ones that disagree or say the same thing twice.

*You choose* what to remove or correct. *You end up with* a shorter set of rules that is true, and the size before and after.

### 2. A sealed copy that starts

The agent starts your whole product in containers, on networks with no way out. It writes stand-ins for services such as email and payment, and fills the database with made-up data. This comes before all tests, because a test in an open product can send real email.

*You choose* the plan, before anything starts. *You end up with* a copy that starts with one command, and a proof that it can't call out.

### 3. The fast inner loop

An agent should run a check after each small change, so a slow check slows down everything. The agent measures your checks, finds what costs the most time, and proposes ways to make them faster. Then it plants a fault, to see that the faster checks still find it. If nothing is slow, it says so and changes nothing.

*You choose* which proposals to use. *You end up with* one test that runs by its name, and a table with the times.

### 4. Skills for how to work, and how to prove it

The agent looks at which skills you already have. If they are missing, it proposes two packages: [Matt Pocock's skills](https://github.com/mattpocock/skills), about how to write the code, and [pstack](https://github.com/cursor/plugins/tree/main/pstack), about how to prove that it works.

If pstack is installed, the guide also has you run two of its commands as a set. You type them yourself, and each one writes a skill that stays in your project:

| Stage | When | You type | Your project gets |
|---|---|---|---|
| 1 | once there is code with logic that must be right | `/pstack:create-formal-verification-skill` | A check of one important promise, such as "nobody pays twice". It tries every case within a stated limit, not only the ones in your tests. |
| 2 | once there is an app that starts | `/pstack:create-verification-skill` | A scripted way to start your app, use it as a user does, and save the evidence. It uses the sealed copy from step 2. |

Bombadil in step 6 is the third part: it looks for the faults that nobody thought of.

*You choose* one package, both or none, and if they are for this project or for all of them. *You end up with* an agent that writes a failing test first, and with skills that later agents use to check their changes.

### 5. Logs that the agent can read

When something breaks, the agent needs the logs from all services. If your product has two services or more, and you don't have [Aspire](https://aspire.dev), the agent proposes it: only the dashboard next to your compose file, or all of Aspire. With one service, `tb logs` is enough.

*You choose* the size, or no. *You end up with* logs that the agent finds itself, so you don't have to copy them.

### 6. Random tests with Bombadil

The agent reads your code and writes rules for what must always be true. Then Bombadil clicks around in the sealed copy for as long as you said, for example two hours. You follow it on a status page, with the faults so far, the load of your computer and the time of the next report.

*You choose* if you only want the list, or a test for each fault too. *You end up with* the faults, each with a picture and the way to it.

### 7. A senior review

Agents read all the code, the database and the connections to other systems. They look for security holes, slow parts, wrong results and lost data. Other agents then try to prove each serious finding wrong. The review changes nothing, but it uses many tokens, so you see the number of files before you say yes.

*You choose* if it runs. *You end up with* a list of findings, each with the place in the code and how sure the reviewers are.

### 8. One report, and the first fix

Everything goes into one HTML file: the bug hunt, the review, the load of the computer and the speed. Each task has a button that copies what an agent needs to correct it. If you skipped the review or the hunt, its page says "Not done". With Matt Pocock's skills, the agent can also put the findings in your issue tracker, after you said yes to the exact list.

*You choose* what to correct first. *You end up with* the report, and the first fix with a test that proves it, if you want it.

## Random tests find what nobody thought of

A normal test checks the case you had in mind when you wrote it. The demo shop has a test for 10.50, which works, so nobody noticed that 19.99 loses a cent.

A random test needs no cases. You write down what must always be true, and [Bombadil](https://github.com/antithesishq/bombadil), an open source tool from Antithesis, clicks, types, reloads and goes back until it isn't. This is the whole rule that found the price fault:

```ts
export const theOrderCostsWhatTheButtonSays = always(() =>
  orders.current.every((order) => order === `Cup ${price.current} EUR`));
```

```console
$ .testbench/tb check --all
PASS  web  0.5 s
PASS  api  0.7 s

$ .testbench/tb random
FAIL  shop  1 rule broke  (353 actions on 1 page, 16 s)

  Rule    theOrderCostsWhatTheButtonSays
  Page    /?name=Alice
  Steps   open the page  >  click button "Buy a cup for 19.99"  >  click button "Buy a cup for 19.99"

  Picture .testbench/run/random/shop/fault.jpeg
```

You also get four rules for free: no uncaught error, no unhandled rejection, nothing in the browser's error log, and no page that answers 400 or more.

The browser runs inside the sealed stack, so a wild click can't send an email or buy anything. Each run is different. A pass means this run found nothing, which is why you run it after every change and let it go for longer at night.

## Let it hunt for two hours

`tb hunt --for 2h` is the long version. It runs round after round, each from fresh test data, on a large and a small screen. A fault shows as soon as it turns up, and the same fault counts once. At the end you have a list with a picture and the shortest way to each fault. It also keeps each different error that the browser reported, so ten script errors are ten lines and not one.

You can follow it while it runs. A status page shows the faults so far with pictures, the load, CPU and free disk of your computer, and when the next report comes. The agent asks where you want it: as a file on your computer that updates every minute, or as an artifact that you can open on your phone. The artifact leaves your computer, and it shows pictures of your product and its faults, so keep it private.

Before the hunt, the agent reads your code and writes the rules: a price is the same in two places, a reload loses nothing, no page says `null`. The hunt can only find what a rule can see.

The agent then goes through the list, repeats each fault by hand and gives it a severity: critical, high, medium or low. An error that nobody has judged says "not sorted" in the report.

Then you choose what happens with the list. The [`testbench-hunt`](skills/testbench-hunt/SKILL.md) skill can stop there. Or it writes a test for each fault, next to your other tests, so `tb check` and your CI run it from then on. Until somebody corrects the fault, the test is marked as known, and it tells you when the fault is gone.

## From a fault to a proved fix

![A random test finds a wrong price that all unit tests missed. The task is copied from the report to an agent, which writes a failing test, corrects the code and runs the whole chain again](docs/img/loop.gif)

*The price fault, from the report to a proved fix. Real output, shortened.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/fix-loop-dark.svg">
  <img src="docs/img/fix-loop-light.svg" alt="A fault becomes a task. The agent writes a failing test, corrects the code and adds a rule. tb verify runs everything again. If a rule breaks, the agent goes back to the test. If all pass, you see the product before and after.">
</picture>

Each task in the report has a button that copies what an agent needs: what is wrong, how somebody saw it, a suggested change and how to know when it is done. Paste it into your agent. The [`testbench-fix`](skills/testbench-fix/SKILL.md) skill takes it from there.

It works best together with two packages that other people made. They are not included here, so install both, each as a whole:

| Package | What it adds | Install in Claude Code |
|---|---|---|
| [Matt Pocock's skills](https://github.com/mattpocock/skills) | How to write the code. The agent writes a failing test first and takes one small step at a time (`tdd`), finds the cause of hard bugs (`diagnosing-bugs`), and reviews its own work (`code-review`). | `claude plugin install mattpocock-skills@claude-plugins-official` |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan | How to prove it. "It compiles" and "I did it" are not evidence, so the agent checks the real thing (`principle-prove-it-works`) and builds a scripted way to drive your app (`create-verification-skill`). | `/plugin marketplace add cursor/plugins`, then `/plugin install pstack@cursor-plugins` |

Both READMEs have the commands for other agents.

With Matt Pocock's skills installed, the agent also asks if you want the findings in your issue tracker (GitHub, GitLab, Linear or plain files). It shows you the exact list first, looks for issues that already exist, and keeps open security holes out of a public tracker.

`tb verify` starts from nothing: it builds the product, checks the seal, puts in the test data, and runs all checks and random tests. Use the same command in CI. The [reference](skills/testbench-setup/REFERENCE.md#run-it-automatically) has a GitHub Actions file to start from.

## The fast inner loop

The hunt is the slow part, and it runs without you. While an agent writes code, it needs an answer after every small step:

| When | Command | In the demo shop |
|---|---|---|
| After each small step | `tb check <file> --test <name>` runs one test | 0.4 to 0.7 s |
| When a step is finished | `tb check` runs the checks that the change needs | 1 to 2 s |
| When the change is finished | `tb verify` runs everything from an empty start | 29 s |

The shop is tiny, so your times will be longer. The idea stays the same: one test in seconds, everything at the end. A check needs no running stack unless its tests use the database, and it prints only what failed, so the output doesn't fill up the agent's memory. `tb time <label> -- <command>` measures a command, so you can see if a change made the loop faster.

## See inside with Aspire

A test tells you that something broke. To see why, you need logs from several services at once, and that is what [Aspire](https://aspire.dev) is good at. It is a free, open source tool from Microsoft that starts all parts of a product on your computer and collects what they say. It isn't included here and you don't need it, but the two fit well together.

- **Your agent can read the logs itself.** Aspire has an [MCP server](https://aspire.dev/get-started/aspire-mcp-server/). The agent asks for the logs of one service, or for everything that belongs to one failed request, and you don't have to copy text from a terminal. The same data is there as commands, such as `aspire otel logs` and `aspire otel traces`.
- **You can follow one request through all services.** A trace shows each call and how long it took, so you see which service was slow or failed.
- **You get metrics for each service.** The dashboard draws charts of what a service measures, such as request times and errors, next to the logs. Metrics are only in the dashboard; the MCP server doesn't have them.
- **It can restart one service.** The agent changes the API and restarts only that, not the whole product.
- **You can keep your compose file.** The [dashboard runs on its own](https://aspire.dev/dashboard/standalone/) too, for any language that can send OpenTelemetry. You then get logs, traces and metrics, but no container output and no restart button.

Traces and metrics only show up for services that send [OpenTelemetry](https://opentelemetry.io/docs/languages/). For the CPU and memory of a container that doesn't, use `docker stats`.

Aspire doesn't seal anything. Look for the cause there, with test data and fake services, and run the random tests here. We have not tried to run Aspire inside the sealed stack.

Read more in the Aspire documentation:

- [Use AI coding agents with Aspire](https://aspire.dev/get-started/ai-coding-agents/): how to set it up for your agent
- [The Aspire MCP server](https://aspire.dev/get-started/aspire-mcp-server/): which tools the agent gets, and what it can't see
- [Debug a failed request with an agent](https://aspire.dev/dashboard/ai-coding-agents/): an example from start to finish
- [The dashboard on its own](https://aspire.dev/dashboard/standalone/): next to a compose file, without the rest of Aspire

## How the testbench is built

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/steps-dark.svg">
  <img src="docs/img/steps-light.svg" alt="Six steps: look, start, seal, test data, fast check, random test">
</picture>

Every step ends with a command that proves it, so another agent can continue where the first one stopped. You get one folder, `.testbench/`, and one command:

| Command | What it does |
|---|---|
| `tb context` | shows what an agent reads before it starts, and what is broken in it |
| `tb up` | starts everything and waits until it answers |
| `tb sealed` | proves that no container can call out |
| `tb seed` | puts in made-up data and signs in as a test user |
| `tb check` | runs the checks that your change needs |
| `tb random` | clicks at random and checks your rules |
| `tb hunt` | does that for hours, and lists each different fault once |
| `tb prove` | plants a fault for every check and random test, and sees if they find it |
| `tb verify` | does all of it from an empty start |
| `tb review` | keeps track of a full review and makes the report |
| `tb status` | shows which steps are proved |

`tb prove` is there because a test that can't fail looks exactly like a test that passes. It plants the fault in a copy, so your code stays as it is.

## The seal: no real email, no real payment

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/seal-dark.svg">
  <img src="docs/img/seal-light.svg" alt="Your browser reaches web through a small door. The random test, web, api, the database and a stand-in for the mail service are on sealed networks. The way from api to the internet is blocked.">
</picture>

Your compose files don't change. The tool reads them and puts every container on Docker networks with no way out. It uses its own names and volumes, so it leaves your normal containers and their data alone.

Two things are outside the seal. Your own browser can still load scripts from the internet when you open a page. And a service that can write to a folder on your computer still can; the tool lists those folders.

## The full review

![The example report with its five pages: the start, the bug hunt with pictures, the code review with a task that is copied for an agent, the load of the computer during the hunt, and the speed of the checks](docs/img/report.gif)

For a codebase that nobody has gone through properly, ask for the full review. One agent per area reads every file. Then others follow one question each through the whole product, such as security, performance, the database or money. New agents try to prove each serious finding wrong, and the round starts again until nothing new turns up.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/review-dark.svg">
  <img src="docs/img/review-light.svg" alt="Divide the code, read every file, look across, doubt each serious finding, and repeat while something new turns up. Then the report.">
</picture>

The review doesn't touch your code. The tool shows files that nobody read, findings that nobody checked, and whether the code changed since the start. It can't prove that a reviewer really read a file; for that you have only their word.

You get one HTML file. Keep it to yourself, because it can name open security holes. A review of a large codebase uses a lot of tokens, and the agent tells you how many areas there are before it starts.

- [An example report](examples/demo-shop/report.html) of the demo shop. It has five pages: the start, the bug hunt, the code review with 25 findings that you can filter by severity and part, the resources that the hunt used, and how fast the checks are. Download it and open it in a browser.
- [The template](kit/report.html), and [what each part must say](skills/testbench-review/REPORT.md).
- [The prompts](skills/testbench-review/PROMPTS.md) for each agent.

## Limits

- The product must run in Linux containers. If you have no compose file, the agent can write one.
- The build step has internet, because it downloads packages.
- The first random test builds an image with a browser, about 1 GB. That took a minute here.
- Random tests need web pages. For a product with only an API, you have the checks and the review.
- The tests of this repo ran with Docker on a Mac and on Linux, not yet on Windows. The longest hunt so far was 25 minutes, and the GitHub Actions file is an example that has not run.

## A Windows program? Use clicktest-framework

Parts that need Windows, such as .NET Framework, don't run in Linux containers. Does only a part of your product need it? Use this repo for the rest, and clicktest-framework for the Windows program.

With [clicktest-framework](https://github.com/phassle/clicktest-framework), an agent starts a Windows desktop program, clicks in its real window and sees what happened. It needs a Windows machine, your own or one you reach over SSH. Start with [its tutorial](https://github.com/phassle/clicktest-framework/blob/HEAD/docs/tutorial.md).

It has no seal, so make sure yourself that the program uses test data and can't reach real services. The [full review](#the-full-review) works for Windows code too, since reading needs no containers, but what nobody could run stays "suspected". Neither repo has a ready solution for an old website on .NET Framework.

## What is in this repo

| Folder | What |
|---|---|
| [`skills/`](skills) | the instructions for the agent: guide, setup, hunt, fix, review and tutorial |
| [`kit/`](kit) | the tool that lands in your project, with no packages to install |
| [`demo/`](demo) | a small shop with faults on purpose |
| [`examples/`](examples) | a real review of that shop |

[Why the steps are in this order](docs/why.md) has the background.

## License

[MIT](LICENSE). The font in the report, [Outfit](https://github.com/Outfitio/Outfit-Fonts), has its own license, the SIL Open Font License 1.1.
