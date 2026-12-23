/** Made-up people and plants. Every start begins from here, so each film starts from the same shelf. */
const words = {
  en: {
    plants: ['Boston fern', 'Fiddle-leaf fig', 'Snake plant', 'Golden pothos', 'Jade plant', 'Peace lily'],
    people: [['Nadia Cole', 'Ashford'], ['Tomas Reyes', 'Milton'], ['Grace Lindqvist', 'Harrow Bay']],
    prices: [14, 42, 22.5, 12, 16, 19.5],
  },
  ar: {
    plants: ['سرخس بوسطن', 'فيكس ليراتا', 'جلد النمر', 'بوتس ذهبي', 'شجرة اليشم', 'زنبق السلام'],
    people: [['نادية كمال', 'المنصورة'], ['طارق رياض', 'طنطا'], ['جيهان لطفي', 'دمياط']],
    prices: [140, 420, 225, 120, 160, 195],
  },
};
const shapes = ['fern', 'broad', 'spear', 'trail', 'round', 'broad'];
const lights = ['shade', 'bright', 'indirect', 'indirect', 'bright', 'shade'];
const stock = [18, 7, 24, 31, 3, 12];

export const seed = (language) => {
  const { plants, people, prices } = words[language];
  return {
    plants: plants.map((name, i) => ({ id: i + 1, name, shape: shapes[i], light: lights[i], price: prices[i], quantity: stock[i] })),
    customers: people.map(([name, town], i) => ({ id: i + 1, name, town })),
    orders: [
      { number: 1041, customer: people[1][0], plant: plants[3], quantity: 3, total: prices[3] * 3, packed: true },
      { number: 1040, customer: people[2][0], plant: plants[1], quantity: 1, total: prices[1], packed: false },
    ],
  };
};
