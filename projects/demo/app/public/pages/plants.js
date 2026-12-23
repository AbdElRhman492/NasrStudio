import { draw, esc, head, money, openForm, send, t } from '../app.js';
import { drawing } from '../plant.js';

const LOW = 5;
let newest;

/** /plants: everything on the shelf, with what it costs and how many are left. */
export const plantsPage = (main, state) => {
  const rows = state.plants.map((p) => `<tr${p.id === newest ? ' class="fresh"' : ''}>
    <td><div class="plant">${drawing(p.shape)}${esc(p.name)}</div></td><td>${t(`light.${p.light}`)}</td><td>${money(p.price)}</td>
    <td>${p.quantity}${p.quantity < LOW ? ` <span class="tag warm">${t('plants.low')}</span>` : ''}</td>
    <td><button class="quiet" data-restock="${p.id}" aria-label="${esc(t('plants.restockTitle', { name: p.name }))}">${t('plants.restock')}</button></td></tr>`);
  main.innerHTML = `${head(t('plants.title'), t('plants.count', { n: state.plants.length }), t('plants.add'))}
    <table><thead><tr><th>${t('plants.plant')}</th><th>${t('plants.light')}</th><th>${t('plants.price')}</th><th>${t('plants.stock')}</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  main.querySelector('[data-open]').addEventListener('click', () => addPlant(state));
  main.querySelectorAll('[data-restock]').forEach((b) => b.addEventListener('click', () => restock(state, state.plants.find((p) => p.id === Number(b.dataset.restock)))));
};

const addPlant = (state) => openForm({
  title: t('plants.add'), action: t('plants.save'),
  fields: [
    { id: 'name', label: t('plants.name'), wide: true },
    { id: 'light', label: t('plants.light'), wide: true, options: ['bright', 'indirect', 'shade'].map((l) => ({ value: l, label: t(`light.${l}`) })) },
    { id: 'price', label: t('plants.price'), number: true },
    { id: 'quantity', label: t('plants.quantity'), number: true },
  ],
  save: async (values) => {
    const plant = await send('addPlant', values);
    state.plants.unshift(plant);
    newest = plant.id;
    setTimeout(() => { newest = undefined; }, 2000);
  },
});

const restock = (state, plant) => openForm({
  title: t('plants.restockTitle', { name: plant.name }), action: t('plants.saveStock'),
  fields: [{ id: 'arrived', label: t('plants.arrived'), number: true, wide: true }],
  save: async ({ arrived }) => { Object.assign(plant, await send('restock', { id: plant.id, arrived })); draw(); },
});
