import sqlite3

db = sqlite3.connect("/data/shop.db")
db.execute("create table if not exists users (name text primary key, password text)")
db.execute("create table if not exists orders (id integer primary key, user text, item text, cents integer)")
db.commit()
print("The tables are ready")
