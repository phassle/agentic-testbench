export const money = (cents) => `${(cents / 100).toFixed(2)} EUR`;
export const greeting = (query) => `Welcome, ${query.get('name')}!`;

export const page = (query) => `<!doctype html><html lang="en"><title>Small shop</title>
<h1>${greeting(query).replace(/[<&]/g, '')}</h1>
<button id="buy">Buy a cup for 19.99</button> <p id="result" role="status"></p><ul id="orders"></ul>
<script type="module">
const money = ${money};
const call = (path, body, token) => fetch('/api' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) });
const { token } = await (await call('/signin', { name: 'alice', password: 'test' })).json();
const show = async () => { const list = await (await call('/orders', null, token)).json();
  orders.replaceChildren(...list.map((o) => Object.assign(document.createElement('li'), { textContent: o.item + ' ' + money(o.cents) }))); };
buy.onclick = async () => { const r = await call('/orders', { item: 'Cup', price: 19.99 }, token); result.textContent = r.ok ? 'Thank you!' : 'That did not work'; show(); };
show();
</script></html>`;
