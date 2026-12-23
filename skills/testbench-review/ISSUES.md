# Findings in the issue tracker

For the faults of a hunt and the tasks of a review. **Nothing goes to an issue tracker before the user says yes to the exact list.** An issue is seen by others, sends notifications, and is hard to take back.

## When to ask

[Matt Pocock's skills](https://github.com/mattpocock/skills) are installed: you see `to-tickets` or `triage` in your list or in the skill folders, or the user says so. (`/to-tickets` and `/triage` start only when the user types them, so your list may not have them.) Then ask, when the list of findings is ready and not before:

> Do you want these as issues in <tracker>? <n> issues, seen by <who can read it>. All, only some, or none?

- `docs/agents/issue-tracker.md` in the project says which tracker it is and how to write to it. Follow that file, and the label names in `docs/agents/triage-labels.md`. No file with labels: use the names below.
- The file is missing: ask the user to run `/setup-matt-pocock-skills` first. It also has a choice without a server: files in `.scratch/`.
- The skills are not installed: do not ask. The report has a copy button for each task.

## Before you show the list

1. **One issue for each task,** not for each finding. For a hunt: one for each cause. Leave out what is low, unless the user wants it.
2. **Look for the same thing** in the tracker, open and closed, and in `.testbench/issues.md`. Found: propose a comment there, not a new issue.
3. **Who can read the tracker?** In a public one, an open security hole tells everybody how to break in. Leave those out and say so. Propose the private way of the tracker, such as a security advisory on GitHub.
4. No keys, no names of people or customers, no paths from this computer. Pictures stay in the report: ask before you upload one.

Show a table: title, how bad, confirmed or suspected, new or already there.

## Write them

After the yes, only the ones that the user chose. The text is what a new agent needs, the same as the copy button of the report gives:

- **Title:** starts with a verb, one result.
- **What happens,** and what it costs the user of the product.
- **How to see it:** the steps or the call. **Evidence:** what somebody saw. "Suspected" stands first when nobody saw it.
- **Where:** file and line. **Suggested change.**
- **Done when:** the points as a list to tick, with the test that must pass.
- Last line: made by an agent, with agentic-testbench.

Label: `bug` or `enhancement`, and `needs-triage`. Use `ready-for-agent` only when it is confirmed and the user agrees. A task that must wait for another one names it.

Write a line for each in `.testbench/issues.md`: the rule or the finding id, and the address of the issue. The next hunt then knows it. In a review, put the address in the task too (`"issue": "https://..."` in `summary.json`), and make the report again: it shows the link.

One failed? Stop, and say which exist and which do not. Do not send all again.

Then tell the user what is possible now: `/triage` sorts them, and `testbench-fix` takes one from the tracker to a proved fix.
