import { draw, esc, go, head, money, openForm, send, t } from '../app.js';
import { drawing } from '../plant.js';

const status = (order) => (order.packed ? `<span class="tag">${t('orders.packed')}</span>` : `<span class="tag warm">${t('orders.toPack')}</span>`);

/** /orders: every order, newest first. */
export const ordersPage = (main, state) => {
  const rows = state.orders.map((o) => `<tr><td>${o.number}</td><td>${esc(o.customer)}</td><td>${esc(o.plant)}</td><td>${o.quantity}</td><td>${money(o.total)}</td><td>${status(o)}</td></tr>`);
  main.innerHTML = `${head(t('orders.title'), t('orders.count', { n: state.orders.length }), t('orders.new'))}
    <table><thead><tr>${['number', 'customer', 'plant', 'quantity', 'total', 'status'].map((c) => `<th>${t(`orders.${c}`)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  main.querySelector('[data-open]').addEventListener('click', () => newOrder(state));
};

const newOrder = (state) => {
  let placed;
  openForm({
    title: t('orders.new'), action: t('orders.place'),
    extra: `<div class="sum" data-testid="order-total">${t('orders.total')}<strong>${money(0)}</strong></div>`,
    fields: [
      { id: 'customer', label: t('orders.customer'), wide: true, options: state.customers.map((c) => ({ value: c.name, label: c.name })) },
      { id: 'plant', label: t('orders.plant'), options: state.plants.map((p) => ({ value: p.name, label: p.name })) },
      { id: 'quantity', label: t('orders.quantity'), number: true },
    ],
    onInput: ({ plant, quantity }, box) => {
      const chosen = state.plants.find((p) => p.name === plant);
      box.querySelector('strong').textContent = money((chosen?.price ?? 0) * (quantity || 0));
    },
    save: async (values) => {
      const plant = state.plants.find((p) => p.name === values.plant);
      if (values.quantity > plant.quantity) throw new Error(t('orders.tooMany', { n: plant.quantity }));
      placed = await send('placeOrder', values);
      state.orders.unshift(placed);
      plant.quantity -= values.quantity;
      history.pushState(null, '', `/orders/${placed.number}`);
    },
  });
};

/** /orders/1042: one order, what it comes to, and how many of that plant are left. */
export const orderPage = (main, state, [number]) => {
  const order = state.orders.find((o) => o.number === Number(number));
  if (!order) return go('/orders');
  const plant = state.plants.find((p) => p.name === order.plant);
  main.innerHTML = `<div class="head"><div><h1>${t('orders.heading', { number: order.number })}</h1></div>${status(order)}</div>
    <section class="receipt" aria-label="${t('orders.heading', { number: order.number })}"><div class="plant">${drawing(plant.shape)}${esc(order.plant)}</div>
    <dl><div><dt>${t('orders.customer')}</dt><dd>${esc(order.customer)}</dd></div><div><dt>${t('orders.quantity')}</dt><dd>${order.quantity}</dd></div><div><dt>${t('orders.total')}</dt><dd>${money(order.total)}</dd></div></dl>
    <p>${t('orders.left', { n: plant.quantity })}</p></section>
    ${order.packed ? '' : `<p><button data-pack>${t('orders.pack')}</button></p>`}`;
  main.querySelector('[data-pack]')?.addEventListener('click', async () => { Object.assign(order, await send('packOrder', { number: order.number })); draw(); });
};
