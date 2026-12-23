# What the agent reads

Everything that an agent reads at each start takes space from the work, and rules that are old or that disagree make it do the wrong thing. The aim is not the smallest number. It is that each line that stays changes what an agent does.

`.testbench/tb context` counts the files of the project and finds broken paths, scripts that do not exist and lines that are there twice. It has false alarms, for example for a path that belongs to another repo. Check each one before you show it. It finds only names and paths: in a trial, half of the old facts were found by reading.

## Then read yourself

The tool cannot judge. Read each file that is always read, and look for:

| Look for | Example | Propose |
|---|---|---|
| **Rules that disagree** | "always ask before a commit" and "commit after each step" | keep one; ask the user which |
| **Old facts** | another test tool, a folder that moved, a version | correct it from the code or the CI file, and say where you saw it |
| **What the agent sees anyway** | a list of all folders, a copy of the scripts in package.json | remove it |
| **What the agent does anyway** | "write clean code", "be careful" | remove it |
| **For some tasks only** | how to make a release, in the file that everybody reads | move it to its own file, and leave one line that says when to read it |
| **Shouting** | "IMPORTANT", "NEVER" on small things | plain words, so that the real limits stand out |
| **Missing** | the command that runs one test, how to start the product | add it: step 3 gives the answer |

Then what only you can see: the lists that your own tool loaded in this session.

- **Skills and plugins** that this project never uses, or two that do the same thing.
- **MCP servers** with many tools that nobody used.

In Claude Code, `/context` shows what takes the space, and `/doctor` finds more. Ask the user to run them when you cannot.

## Limits

- Do not open settings files that can hold keys (`.mcp.json`, `settings.local.json`, `~/.claude.json`). The names that you see in your own lists are enough.
- **Skills and packages by others stay as they are.** Turn one off, or let a rule of the project win. A changed copy never gets updates.
- What the user has for all projects is theirs. Propose to turn something off **for this project**. Change the personal folder only when they ask for exactly that.
- A limit about safety, money or customers stays, also when it looks old. Ask.

## Propose

A table: what, where (file and line), why, about how many tokens. Best first. Wait for the choice, change only that, show the difference, and run `tb context` again.
