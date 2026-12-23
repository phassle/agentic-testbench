import sqlite3

db = sqlite3.connect("/data/shop.db")
for name in ("alice", "bob"):
    db.execute("insert or replace into users values (?, ?)", (name, "test"))
db.commit()
print("Two test users: alice and bob")
