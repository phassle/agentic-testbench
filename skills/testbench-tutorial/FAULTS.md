# The faults in the small shop (answers)

1. **The price loses a cent.** `int(19.99 * 100)` is 1998. `api/prices.py`, `to_cents`: use `round`. A test with 10.50 does not find it. The rule `theOrderCostsWhatTheButtonSays` does.
2. **Alice sees Bob's orders.** `GET /orders` in `api/server.py` has no filter on the user. To see it: sign in as both users and place an order with each.
3. **"Welcome, null!"** when the address has no name. `web/page.mjs`, `greeting`. A rule finds it when the random test starts on `/` without a name.

A design fault, for those who want more: when the mail service does not answer, the order is saved, but the customer sees "That did not work" and orders again.
