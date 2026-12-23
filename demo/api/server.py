import json
import os
import sqlite3
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from prices import to_cents


def database():
    db = sqlite3.connect("/data/shop.db")
    db.row_factory = sqlite3.Row
    return db


def send_mail(user, item):
    body = json.dumps({"to": f"{user}@example.com", "text": f"Thank you for your order: {item}"}).encode()
    request = urllib.request.Request(os.environ["MAIL_URL"], body, {"content-type": "application/json"})
    urllib.request.urlopen(request, timeout=3).read()


class Shop(BaseHTTPRequestHandler):
    def answer(self, status, value):
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(value).encode())

    def user(self):
        return (self.headers.get("authorization") or "").removeprefix("Bearer token-")

    def do_GET(self):
        if self.path == "/health":
            return self.answer(200, {"ok": True})
        if self.path == "/orders" and self.user():
            rows = database().execute("select * from orders order by id").fetchall()
            return self.answer(200, [dict(row) for row in rows])
        self.answer(404 if self.user() else 401, {"error": "No"})

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers.get("content-length") or 0)) or "{}")
        db = database()
        if self.path == "/signin":
            row = db.execute("select 1 from users where name = ? and password = ?", (data.get("name"), data.get("password"))).fetchone()
            return self.answer(200, {"token": f"token-{data['name']}"}) if row else self.answer(401, {"error": "Wrong name or password"})
        if self.path == "/orders" and self.user():
            db.execute("insert into orders (user, item, cents) values (?, ?, ?)", (self.user(), data["item"], to_cents(data["price"])))
            db.commit()
            try:
                send_mail(self.user(), data["item"])
            except OSError as error:
                return self.answer(502, {"error": f"The mail service does not answer: {error}"})
            return self.answer(201, {"ok": True})
        self.answer(404 if self.user() else 401, {"error": "No"})


ThreadingHTTPServer(("", 8000), Shop).serve_forever()
