# How the report must look

`.testbench/tb review report` makes the page from `.testbench/report.html`, the template. You write the content, in the finding files and in `summary.json`. You do not write HTML, and two reviews of two products look the same.

An example: `examples/demo-shop/` in https://github.com/phassle/agentic-testbench has a report and the files that it was made from.

## The pages

The menu at the top has five pages. Each page has its own parts, as tabs under its title.

| Page | Parts | Comes from |
|---|---|---|
| **Start** | Summary, The next change, How to read the report | `headline`, `business`, `needs`, `tasks`, `decisions`, `strengths`, and the number of findings of each severity. When the review is not finished, a box says what is open |
| **Bug hunt** | What to correct, All errors, By rule, What we tested, False alarms, Run the tests | the last `tb hunt`: `.testbench/run/hunt/`, and the sorted faults in `.testbench/run/hunt-findings/` |
| **Code review** | What to correct, All findings, State of each part, False alarms, How far to trust this | `summary.json`, `findings/*.json`, `files/<id>/` |
| **Resources** | During the hunt, All numbers | load, CPU, memory and disk that the hunt measured |
| **Speed** | How long it takes, Measure a change | the times that `tb` saved. Runs that failed are not in it |

Each finding shows its severity in words and colour. The lists have filters for severity, part, kind and status, and a search. A number in a coloured field opens the list with that filter. An error of the hunt that nobody judged is "not sorted": sort it first, as in step 3 of the `testbench-hunt` skill.

The menu always has all five. A page without numbers says which command to run, so run `tb hunt` before you make the report. The hunt and the review can be from different days: the report shows both dates.

## What to write

- **headline:** one sentence of at most 15 words, because it is the title of the page. It says what the reader must do or fear, not what you did. "Anyone can act as any user, and one odd request closes the whole shop." Not: "The review found 23 findings."
- **A task title** starts with a verb and names one result: "Make each order visible only to its owner". Not: "Security problems in orders".
- **why:** what it costs to leave it, for a person who does not read code.
- **size:** Small (hours), Medium (days) or Large (a plan of its own). A low finding can be in a task when it fits there, but it does not need one.
- **business:** 2 to 4 points, for a person who decides about money. What can happen, to whom. No names of files or functions.
- **needs:** what you wait for from a person, the most urgent first. Leave it out when there is nothing.
- **decisions:** a question with the options, and which one you recommend.
- **parts:** 3 to 10 parts, with names that the team uses. The verdict is honest, also when it is good.
- **strengths:** something to keep, and how you know. Prompt 4 sends back what stops the worst things: use that. Leave it out before you make one up.
- **notCovered:** every report has some. An empty list is not believable.
- Short sentences, common words. Explain a term once, or do not use it.
- **One name for one thing,** in all findings.

## Check it before you hand it over

1. Open the file, wide and as narrow as a phone. Click each page and each part, one finding and one copy button. If you cannot open a browser, ask the user to do it, and say so.
2. Give one copied task to a new subagent with prompt 5 of [PROMPTS.md](PROMPTS.md).
3. Search the page for names of people, customers and keys.

## As an artifact

The page is one file with nothing outside it, so it works as an artifact (in Claude) or on any private page. It can name open security holes: ask the user first, make it private, and let the user choose who sees it. Send the file as `index.html`, and do not change it by hand: make the report again and update the same artifact.

Do you want another look? Change `.testbench/report.html`. Keep the line `const D=/*DATA*/null;`, where the tool puts the data. `install.sh --update` puts the original back.
