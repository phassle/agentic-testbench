# agentic-testbench

**The user wants to be guided, to do everything, or does not know where to start?** Install as below, then follow `skills/testbench-guide/SKILL.md`: it leads through all the others.

**You are here to set up a testbench in the user's project?** Clone this repo to a temporary folder outside the project, run `./install.sh <project>`, then follow `skills/testbench-setup/SKILL.md`.

**The user wants to run Bombadil, or to find faults for some hours?** Install if `.testbench/` is missing, then follow `skills/testbench-hunt/SKILL.md`.

**The user has a task or a fault to correct?** Install if `.testbench/` is missing, then follow `skills/testbench-fix/SKILL.md`.

**The user wants a full review of the code?** Install in the same way, then follow `skills/testbench-review/SKILL.md`.

**The user wants to learn it first?** Follow `skills/testbench-tutorial/SKILL.md`.

**You change this repo?**

- `kit/` is what lands in a project: `tb` (shell), `tb.mjs` (Docker and commands), `lib.mjs` (logic without Docker), `random.mjs` (the random tests: the image, the trace, the verdict), `status.mjs` (the status page of a hunt), `context.mjs` (what an agent reads at the start), `review.mjs` and `report.html` (the full review), `fakes/`. No packages, no build. `install.sh` copies it.
- `examples/demo-shop/` is a real review and a real hunt of `demo/`. After a change in `kit/report.html` or `kit/review.mjs`, run `node examples/build.mjs`: a test fails when `report.html` there is old.
- The diagrams in the README are drawn by `docs/diagrams.mjs`. Change that file, not the SVG files.
- `demo/` has faults on purpose (`skills/testbench-tutorial/FAULTS.md`). Leave them.
- Before you hand over: `node --test test/*.test.mjs`, `test/demo.test.sh`, `test/demo.test.sh --no-node` (these two can run at the same time), and `test/private-words.sh`.
- The tool must never say pass for something it did not check. Each new command needs a test that tries to get a false pass.
- Nothing from a customer or employer: no names, addresses, code or pictures.
