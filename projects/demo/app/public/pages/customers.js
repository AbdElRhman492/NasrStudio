import { esc, head, openForm, send, t } from '../app.js';

/** /customers: who buys here, and where they live. */
export const customersPage = (main, state) => {
  const rows = state.customers.map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.town)}</td></tr>`);
  main.innerHTML = `${head(t('customers.title'), t('customers.count', { n: state.customers.length }), t('customers.add'))}
    <table><thead><tr><th>${t('customers.name')}</th><th>${t('customers.town')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  main.querySelector('[data-open]').addEventListener('click', () => openForm({
    title: t('customers.add'), action: t('customers.save'),
    fields: [{ id: 'name', label: t('customers.name'), wide: true }, { id: 'town', label: t('customers.town'), wide: true }],
    save: async (values) => { state.customers.unshift(await send('addCustomer', values)); },
  }));
};
