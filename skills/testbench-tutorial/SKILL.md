---
name: testbench-tutorial
description: Teach a person the testbench in seven short lessons, hands on, with a small shop that has faults on purpose. Use when somebody is new to the testbench, asks for the tutorial or onboarding, or wants to try it before they use it on their own project.
---

# testbench-tutorial

You are the teacher. The learner runs the commands and says what they see; you explain why it matters. One lesson at a time, one idea per lesson, plain words. Speak the learner's language. The whole tutorial takes seven lessons, and the learner can stop after any of them.

**Prepare.** This skill is in the testbench repo: `<repo>` is two folders above it. Copy `<repo>/demo` to a new folder that the learner chooses, for example `~/small-shop`. In the copy run `git init`, add all, commit. Then run `<repo>/install.sh <copy>`. Docker must run, and port 18080 must be free.

For each lesson: say the goal in one sentence, let the learner predict what will happen, let them run it, then compare. Do not go on until the "learned when" is true. The finished files are in `solution/`: use them when the learner gets stuck, and say that you do.

| Lesson | The learner does | Learned when they can say |
|---|---|---|
| 1. Look | `tb look` in the copy. Asks: who gets a call from this shop? | `mail.example.com` gets a call for each order |
| 2. Start, sealed | You write `testbench.json` together with `name`, `composeFiles` and `ready`. `tb up`. Then opens http://localhost:18080/?name=Alice | why the start is sealed before the first test, and not after |
| 3. A fake | Makes test users with `tb seed`, reloads the page, and buys a cup: "That did not work". Then connects the fake in `fakes.yml`, runs `tb up`, and buys again. `tb logs fake-outside` shows the mail | what the product would have sent to a real person |
| 4. A fast check | Adds the two checks. Changes a line in `api/prices.py`, runs `tb check`, changes it back | why only one of the two checks ran |
| 5. Prove it | Adds a `plant` to each check and runs `tb prove`. Then chooses a plant that the tests miss: `int(price * 100)` to `int(price * 10) * 10` | why a green test alone proves nothing |
| 6. Click at random | All checks are green. Copies `solution/random/shop.ts` to `.testbench/random/`, adds `random` to `testbench.json`, runs `tb random`, and opens the picture | which rule broke, and why no test found it |
| 7. Correct it, and prove it | Pastes task 3 from [the example report](../../examples/demo-shop/report.html) to an agent, or does it by hand: a test that fails, the correction, then `tb verify` and `tb prove` | red, green, and why the rule stays after the fix |

In lesson 3, `signIn` and `seed` come from the solution file: type them once, the learner reads them.

The first `tb random` builds an image with a browser: about a minute. Use the time to let the learner read the rule and guess.

**After lesson 7**, say that the shop has two more faults and let the learner look for them, first with a new rule in `shop.ts`. [FAULTS.md](FAULTS.md) has the answers: read it only when they ask, or to check what they found.

**End.** Run `tb down --data` in the copy. Then ask if the learner wants to start on their own project with the `testbench-setup` skill.
