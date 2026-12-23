/** Small drawings of plants, so the shelf is easy to scan. */
const pot = '<path d="M15 33h18l-2.4 10.2a2 2 0 0 1-2 1.6h-9.2a2 2 0 0 1-2-1.6z" fill="#c9794b"/><path d="M13.5 30.5h21v4h-21z" fill="#b5673b"/>';
const leaf = (x, y, w, h, turn, color) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" transform="rotate(${turn} ${x} ${y})" fill="${color}"/>`;

const shapes = {
  fern: () => [-52, -26, 0, 26, 52].map((turn, i) => `<g transform="rotate(${turn} 24 31)">${Array.from({ length: 6 }, (_, n) => leaf(21.6 - n * 0.1, 27 - n * 3.6, 3 - n * 0.32, 1.15, 28, i % 2 ? '#2f8a5c' : '#1f6f4a') + leaf(26.4 + n * 0.1, 27 - n * 3.6, 3 - n * 0.32, 1.15, -28, i % 2 ? '#2f8a5c' : '#1f6f4a')).join('')}</g>`).join(''),
  broad: () => leaf(16, 20, 5, 9, -34, '#2f8a5c') + leaf(32, 20, 5, 9, 34, '#1f6f4a') + leaf(24, 14, 5.4, 11, 0, '#3f9d6b'),
  spear: () => leaf(18, 19, 2.6, 13, -14, '#1f6f4a') + leaf(30, 19, 2.6, 13, 14, '#1f6f4a') + leaf(24, 16, 2.9, 15, 0, '#5aa777'),
  trail: () => leaf(14, 27, 5, 3.6, -30, '#7fb23c') + leaf(34, 27, 5, 3.6, 30, '#5f9a34') + leaf(19, 20, 5, 3.8, 20, '#5f9a34') + leaf(29, 19, 5, 3.8, -20, '#7fb23c') + leaf(24, 13, 4.6, 3.8, 0, '#8dc04a'),
  round: () => leaf(17, 26, 5, 4, 0, '#4b9b79') + leaf(31, 26, 5, 4, 0, '#4b9b79') + leaf(19, 18, 4.4, 3.8, 0, '#3a8767') + leaf(29, 18, 4.4, 3.8, 0, '#3a8767') + leaf(24, 12, 4, 3.6, 0, '#62b08f'),
};
export const drawing = (shape) => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#e6f0e8"/>${shapes[shape]()}${pot}</svg>`;
