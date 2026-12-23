# Why the steps are in this order

These rules come from work with coding agents on a product with many services in several languages.

1. **Seal before you test.** Our first testbench got its block 40 minutes after the first test. By then the product had already called an email service and an analytics service. Now the block is there before the first container starts.
2. **Prove the block, and prove the probe.** A computer that is offline looks sealed too. So the tool first shows that a normal container can call out, and then that yours can't.
3. **Plant a fault to prove a check.** Agents trust green. If a check can never fail, the search stops too early.
4. **"Could not run" is its own answer.** When it looks like a pass, the agent goes on with broken code. When it looks like a fail, the agent "corrects" code that was right.
5. **Run what the change needs.** An agent runs the check after each small step, so seconds there decide how much it gets done in an hour. One test after each step, the checks of the change when a step is finished, everything at the end.
6. **Print the failures.** Everything a check prints takes space in the agent's memory.
7. **Measure before you change anything.** Without the first number, nobody can say what got better.
8. **Let something else choose the cases.** The person or agent that writes the code also writes the tests, and has the same blind spots both times. A random test doesn't know what you expected.
9. **Keep the rule after the fix.** The unit test covers the fault you found. The rule covers its relatives, on every page and in every run from then on.
10. **Look at the product before you say it works.** Passing tests are a sign. A before and an after from the running product is evidence.
