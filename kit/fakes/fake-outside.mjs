// Stands in for the outside services: it answers every call with 200 and prints it, so that a test can see what the product sent.
// GET /__calls returns the calls as JSON. DELETE /__calls forgets them.
import { createServer } from 'node:http';

let calls = [];
createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const json = (value) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  if (req.url === '/__calls') {
    if (req.method === 'DELETE') calls = [];
    return json(calls);
  }
  const call = { method: req.method, host: req.headers.host, path: req.url, body };
  calls.push(call);
  console.log(JSON.stringify(call));
  json({});
}).listen(8080);
