import { createServer } from 'node:http';
import { page } from './page.mjs';

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://shop');
  if (url.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page(url.searchParams));
  if (!url.pathname.startsWith('/api/')) return res.writeHead(404).end('Not found');
  const body = [];
  for await (const part of req) body.push(part);
  const answer = await fetch(process.env.API_URL + url.pathname.slice(4), {
    method: req.method,
    headers: { authorization: req.headers.authorization ?? '' },
    body: req.method === 'GET' ? undefined : Buffer.concat(body),
  });
  res.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text());
}).listen(3000);
