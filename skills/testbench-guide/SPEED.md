# A faster inner loop

## 1. Measure first

Without the first number, nobody can say what got better. Take the commands that people and agents use today, from the README, the CI file and the instruction files:

```sh
.testbench/tb time "test before" -- <the command>
```

Do each one three times. The first run is often slower, because nothing is in the cache: note it apart. Do not measure while something heavy runs, such as a hunt.

For each part, get four numbers: **one test**, **all tests of the part**, **types and lint**, **start the product**.

`tb check` starts a container for each check. That costs some tenths of a second, and gives the same versions on every computer. For tests that take less than that, the project's own command can be quicker: keep it for the first level, and use `tb check` for the others.

One test by its name: name the file too, `.testbench/tb check <file> --test <name>`. With `--all`, a part that has no test with that name gives "could not run".

## 2. Find what costs most

Look at where the time goes before you propose. Most test and build tools have an option that shows it. The usual causes, the best first:

| What you see | Propose |
|---|---|
| All tests run after a small change | one test by its name (`testCommand`), and only the parts that changed (`paths`) |
| Nobody knows how to run one test | write the command in the instruction file |
| The tool starts again and again for each command | one start for several checks, or its watch or server mode |
| Packages are installed or restored each time | keep them in `keep`; install only when the lock file changed |
| Everything is built again | the build cache of the tool: incremental types, a lint cache, "do not build" for a second test run |
| Types, lint and tests wait for each other | run them at the same time, when the computer has free cores |
| Tests share one database, so they run one by one | a database or schema for each worker |
| A test sleeps for a fixed time | wait for the thing itself |
| Thousands of lines when all is well | print only what failed |
| Fails locally and passes in CI | the wrong version of the language: use the one that CI uses |
| Several agents, and everything is slow | a queue for the heavy checks |

**Three levels are the goal:** one test after each small step, the checks of the change when a step is finished, everything once at the end. The last one has the same gates as CI, so that nothing is found only there.

## 3. Propose, change, prove

Show a table: what, now, what you expect, what it costs. Mark what is a guess. After the yes, one change at a time, and then:

1. Measure with the same command: `.testbench/tb time "test after" -- <the command>`.
2. **Prove that it still finds faults:** `.testbench/tb prove`. A check that got fast because it runs less is not better.
3. Not faster than the noise between two runs? Take it back.

Do not: skip slow tests without saying so, make a rule weaker, or change what CI requires. When a slow test is worth its time, move it to the last level.

Write the three commands in the project's instruction file, with their times. Both numbers are in the report, on the page Speed.
