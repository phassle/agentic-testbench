---
name: testbench-setup
description: Build a testbench around any codebase that can run in Docker - one command that starts everything, no calls to the outside, made-up test data, fast checks, and random tests in the browser, all proved to find faults. Use when the user asks to set up a testbench, to make a project safe or fast for coding agents, or to continue a setup (.testbench/ exists).
---

# testbench-setup

The testbench lives in `.testbench/` in the project. You write two files there: `testbench.json` and `PLAN.md`. The tool `.testbench/tb` does the rest and saves a **proof** for each step.

- Docker is the only thing the computer needs. The language of the project does not matter.
- `.testbench/tb status` shows which steps are proved. Start there, also when you continue somebody's setup.
- Exit codes: 0 pass, 1 fail, 2 could not run. Report 2 as "could not run", never as a pass.
- Every field of `testbench.json`, with examples per language: [REFERENCE.md](REFERENCE.md). Read it before you write the file.

## Rules for every step

- **Start the product only with `tb up`.** Then it is sealed from its first second. The project's own start script is not sealed: it can send real email.
- **Use made-up data.** Never a copy of customer data.
- **Secrets stay unread.** Do not open `.env` or other secret files. `tb up` passes them to Docker without showing them. When a service needs a key, give it a made-up one in `fakes.yml`.
- **The product's code stays as it is.** Your files go in `.testbench/`. When the product cannot run without a change in its own code, show the user the change and ask.
- A step is done when its command exits 0. Fix the cause, not the check. A test that you must skip goes in PLAN.md with the reason, and in your report.

## 0. Install

`.testbench/tb` exists in the project: go on. If not, run `<repo>/install.sh <project>`. `<repo>` is the testbench repo that you read this from: a clone, or the plugin's folder. Several repos that belong together: install in the folder that holds them.

## 1. Look

Run `.testbench/tb look`. Then read the compose files, the CI files and the README files it names. Write `.testbench/PLAN.md`, one page:

1. **Parts**: each service, its language, how it starts, its port.
2. **Outside calls**: who gets a call from this product (email, payment, sign-in, analytics, error reports), which setting holds the address, and which fake replaces it. Look for clients that have no address in the code too, such as a cloud SDK.
3. **Test data**: how a test user and some data get in.
4. **Checks**: for each part, the test command that CI runs.
5. **Rules**: 3 to 5 things that must always be true on the pages, for the random test. Take them from what would hurt a user most.
6. **Questions**: only what the code cannot answer.

**Offer the research.** For a codebase that nobody knows well, the `testbench-review` skill has a short variant: one subagent per lens (security, performance, database and so on). Ask the user, because it uses more tokens. Put the weak places it finds under "Checks" in PLAN.md: they get the first checks. The product is not sealed yet, so in this step it only reads code.

**Does a part need Windows** (.NET Framework, WinForms, WPF, an .exe with a window)? It cannot run here. Say so in PLAN.md now, not after a failed build. For a Windows desktop program, point the user to https://github.com/phassle/clicktest-framework. Go on here with the parts that run in Linux containers.

Show PLAN.md to the user and ask for a yes. After the yes, set `"approved": true` in `testbench.json`.

## 2. Start

Write `testbench.json` with `name`, `composeFiles` and `ready`. `ready` needs one address per part that a person or another part calls, and a text that only a working answer has.

No compose file, or one that starts only the database? Write `.testbench/compose.yml` with the missing parts. REFERENCE.md has an example. Copy versions and start commands from the CI files and Dockerfiles. Set `"projectDirectory": "."` so that paths start at the project's folder.

Run `.testbench/tb up`. When it fails, it shows the log of the service that stopped. The usual causes:

| In the log | Cause | Do |
|---|---|---|
| a name or address is not found, a timeout | the service calls outside | step 3, a fake |
| a package download fails | it installs packages at the start | install them in the Dockerfile: a build has internet |
| a port is in use | the normal stack runs too | `"portOffset": 10000`, and add it to the addresses in `ready` |
| no free network | other stacks use them all | `"subnetBase": "10.213"` |
| `ready` gets 404 | the address is wrong, often a missing `/` at the end | look in the code for the route, and call it with `curl` |

## 3. Seal

`tb up` proves the seal each time, and `.testbench/tb sealed` proves it alone. Every container tries to call out, and must fail.

Now make the product work without the outside. For each outside call in PLAN.md, point its setting at the fake in `.testbench/fakes/fakes.yml`, and name that file last in `composeFiles`. The fake answers 200 and `{}`. A service that needs a real answer (sign-in, payment) needs a small fake of its own, in the same folder.

Done when you did one action that calls outside, for example an order that sends an email, and `.testbench/tb logs fake-outside` shows that call.

No outside calls at all? Write that in PLAN.md, with where you looked. Then this step is done without a fake.

**What the seal does not cover: the browser.** A page that a person opens can still load analytics from the internet. List those scripts in PLAN.md and turn them off with the product's own settings.

## 4. Test data

Put the commands in `seed`, and one sign-in call in `signIn`. Use the product's own way first (its seed command, its API), and SQL last. A seed command must work twice in a row. Mail addresses end with `.invalid`.

A seed command that exits 0 does not prove that the data is there. Let the last command read the data back, for example with `grep`. Run `.testbench/tb seed` two times. Done when both exit 0.

## 5. Fast check

1. **Measure first.** Run what a developer runs today: `.testbench/tb time before-<part> -- <command>`. The tool for it is not on this computer? Run the same command in the image that CI uses: `tb time before-<part> -- docker run --rm -v "$PWD:/work" -w /work <image> sh -c '<command>'`. Not possible? Write that in PLAN.md. Never time something else.
2. Write one check per part: the smallest command that finds a fault in that part. Types, lint and unit tests belong here. Slow tests get their own check.
3. Add `testCommand` where the test tool can run one test by name.
4. Add a `plant` to each check: a small fault in real product code that a test must find. Choose the logic, not a syntax error.
5. Run `.testbench/tb prove`. "does NOT find the planted fault" means that the tests have a hole. Tell the user; do not choose an easier fault only to get a pass.
6. **No tests in the project?** Then a check can only build the code. Set `"only": "build"`: `status` shows `[~]`, partly done. Offer the user to write the first real tests, for the logic that hurts most when it is wrong. They go in `.testbench/checks/`, so that the product stays as it is, and the check's `command` runs them.
7. Run `.testbench/tb check --all` two times: the second time is the real one, the first also installs packages.

Done when `prove` exits 0, or when each check without a proof is in PLAN.md with the reason.

## 6. Random test

A program clicks at random in the product and checks your rules after every action. This finds the faults that nobody wrote a test for, so do not leave it out because the checks are green. How to write rules: `Random tests` in REFERENCE.md.

1. Add one entry to `random` for each part that has pages, and its rules file in `.testbench/random/`. Start with only the default rules and run `.testbench/tb random`. Look at the picture or the trace: is the browser signed in, and does it reach the real pages? A test that stays on the sign-in page proves nothing.
2. Add the rules from PLAN.md, one at a time. Run it after each one.
3. A rule breaks? Look at the product before you touch the rule. A real fault: write it down with the steps, and tell the user. Correct it only after a yes, with the `testbench-fix` skill. The rule was wrong: correct the rule, and say what you misunderstood.
4. Give each random test a `plant` that breaks one of your own rules, and run `.testbench/tb prove`. This works only when the product passes without the fault. Until the real faults are corrected, the step stays open: say so.

No pages at all? Set `"random": []` and write it in PLAN.md.

Done when `prove` exits 0, or when each open fault is in your report. Offer a longer search: the `testbench-hunt` skill.

## 7. Hand over

1. Run `.testbench/tb status` and show it, with the times before and after. When a check is slower than before, say so.
2. Propose these lines for the project's `AGENTS.md` or `CLAUDE.md`, and add them after a yes:

   > **Testbench.** Start: `.testbench/tb up`. After each change: `.testbench/tb check`. One test: `.testbench/tb check --test <name>`. Before you say that you are finished: `.testbench/tb verify`, which also clicks at random in the product. A task from a report, or a fault: the `testbench-fix` skill. Exit 2 means "could not run", not a pass. Start the product only this way: it cannot call outside.
3. Offer `tb verify` in CI. REFERENCE.md has a file to start from.
4. List what is not covered: parts with no check, outside calls with no fake, tests that need a human.
5. After a change in `testbench.json`, `status` asks for new proofs. Run those commands again.
6. Leave the changes uncommitted, unless the user asks for a commit. `.testbench/` and the skills belong in git; `.testbench/run/` is ignored.
