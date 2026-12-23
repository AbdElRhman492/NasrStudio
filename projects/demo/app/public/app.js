import { customersPage } from './pages/customers.js';
import { orderPage, ordersPage } from './pages/orders.js';
import { plantsPage } from './pages/plants.js';
import { drawing } from './plant.js';

const state = await (await fetch('/api/start')).json();
document.documentElement.lang = state.language;
document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';

/** `t('orders.left', { n: 4 })` reads the dictionary and fills the slots. */
export const t = (key, values = {}) => key.split('.').reduce((at, part) => at[part], state.labels).replace(/\{(\w+)\}/g, (_, slot) => values[slot]);
export const money = (amount) => t('app.money', { amount: amount.toFixed(2) });
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const send = async (action, body) => {
  const answer = await fetch(`/api/${action}`, { method: 'POST', body: JSON.stringify(body) });
  if (!answer.ok) throw new Error(await answer.text());
  return answer.json();
};

const pages = [
  { path: /^\/$|^\/plants$/, nav: 'plants', draw: plantsPage },
  { path: /^\/orders$/, nav: 'orders', draw: ordersPage },
  { path: /^\/orders\/(\d+)$/, nav: 'orders', draw: orderPage },
  { path: /^\/customers$/, nav: 'customers', draw: customersPage },
];

export const go = (path) => { history.pushState(null, '', path); draw(); };

export const draw = () => {
  const page = pages.find((p) => p.path.test(location.pathname)) ?? pages[0];
  const links = ['plants', 'orders', 'customers'].map((id) => `<a href="/${id}"${id === page.nav ? ' aria-current="page"' : ''}>${t(`nav.${id}`)}</a>`);
  document.title = t('app.name');
  document.body.innerHTML = `<aside><div class="brand">${drawing('fern')}${t('app.name')}</div><nav>${links.join('')}</nav></aside><main></main>`;
  document.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
  page.draw(document.querySelector('main'), state, page.path.exec(location.pathname)?.slice(1) ?? []);
};

export const head = (title, count, button) => `<div class="head"><div><h1>${title}</h1><p>${count}</p></div>${button ? `<button data-open>${button}</button>` : ''}</div>`;

/** A form in a dialog. `save` gets the values and returns when they are stored. */
export const openForm = ({ title, fields, action, extra = '', onInput, save }) => {
  const box = document.createElement('dialog');
  box.setAttribute('aria-labelledby', 'form-title');
  const inputs = fields.map((f) => `<div class="field${f.wide ? ' wide' : ''}"><label for="${f.id}">${f.label}</label>${f.options
    ? `<select id="${f.id}" name="${f.id}" required><option value="" hidden>${t('orders.choose')}</option>${f.options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`
    : `<input id="${f.id}" name="${f.id}" inputmode="${f.number ? 'decimal' : 'text'}" autocomplete="off" required />`}</div>`);
  box.innerHTML = `<h2 id="form-title">${esc(title)}</h2><form method="dialog">${inputs.join('')}<div class="foot">${extra}<button>${action}</button></div></form>`;
  document.body.append(box);
  const form = box.querySelector('form');
  const values = () => Object.fromEntries(fields.map((f) => { const v = form.elements[f.id].value.trim(); return [f.id, f.number ? Number(v) : v]; }));
  form.addEventListener('input', () => onInput?.(values(), box));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await save(values());
      box.close();
    } catch (err) {
      form.querySelector('.wrong')?.remove();
      form.insertAdjacentHTML('afterbegin', `<p class="wrong" role="alert">${esc(err.message)}</p>`);
    }
  });
  box.addEventListener('close', () => { box.remove(); draw(); });
  box.showModal();
  box.querySelector('input, select').blur();
};

addEventListener('popstate', draw);
draw();
