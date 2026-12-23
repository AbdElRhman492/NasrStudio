import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, posix } from 'node:path';
import { seed } from './data.mjs';

const HERE = import.meta.dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

/** What the app may do with its data. Each rule lives here, not in the page. */
const actions = {
  addPlant: (db, { name, light, price, quantity }) => {
    if (!name || !(price > 0) || !(quantity >= 0)) throw new Error('A plant needs a name, a price and a quantity');
    const plant = { id: db.plants.length + 1, name, shape: 'fern', light, price, quantity };
    db.plants.unshift(plant);
    return plant;
  },
  restock: (db, { id, arrived }) => {
    const plant = db.plants.find((p) => p.id === id);
    if (!plant || !(arrived > 0)) throw new Error('Say how many arrived');
    plant.quantity += arrived;
    return plant;
  },
  placeOrder: (db, { customer, plant: name, quantity }) => {
    const plant = db.plants.find((p) => p.name === name);
    if (!plant || !db.customers.some((c) => c.name === customer)) throw new Error('Choose a customer and a plant');
    if (!(quantity > 0) || quantity > plant.quantity) throw new Error('There are not that many on the shelf');
    plant.quantity -= quantity;
    const order = { number: db.orders[0].number + 1, customer, plant: name, quantity, total: plant.price * quantity, packed: false };
    db.orders.unshift(order);
    return order;
  },
  packOrder: (db, { number }) => {
    const order = db.orders.find((o) => o.number === number);
    if (!order) throw new Error('There is no such order');
    order.packed = true;
    return order;
  },
  addCustomer: (db, { name, town }) => {
    if (!name || !town) throw new Error('A customer needs a name and a town');
    const customer = { id: db.customers.length + 1, name, town };
    db.customers.unshift(customer);
    return customer;
  },
};

const bodyOf = async (req) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  return JSON.parse(text || '{}');
};

const fileOf = (path) => {
  // An address always has `/` in it, also on Windows.
  const safe = posix.normalize(path).replace(/^(\.\.\/)+/, '');
  if (safe.startsWith('/fonts/')) return join(HERE, '../../../core', safe);
  return join(HERE, 'public', extname(safe) ? safe : 'index.html');
};

/** Starts the app and resolves to its address and a way to stop it. */
export const startApp = async ({ port = 0, language = 'en' } = {}) => {
  const db = seed(language);
  const labels = await readFile(join(HERE, 'locales', `${language}.json`), 'utf8');
  const server = createServer(async (req, res) => {
    const send = (status, type, body) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (pathname === '/api/start') return send(200, TYPES['.json'], JSON.stringify({ language, labels: JSON.parse(labels), ...db }));
      const action = actions[pathname.replace('/api/', '')];
      if (req.method === 'POST' && action) return send(200, TYPES['.json'], JSON.stringify(action(db, await bodyOf(req))));
      const file = fileOf(pathname);
      return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    } catch (err) {
      return send(err.code === 'ENOENT' ? 404 : 400, 'text/plain; charset=utf-8', err.message);
    }
  });
  await new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', done); });
  return { url: `http://fernhouse.localhost:${server.address().port}`, stop: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); }) };
};

if (process.argv[1]?.endsWith('server.mjs')) {
  const { url } = await startApp({ port: Number(process.env.PORT ?? 4310), language: process.argv[2] ?? 'en' });
  console.log(`Fernhouse is open at ${url}`);
}
