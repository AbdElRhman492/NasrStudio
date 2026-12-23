/** Small drawings of plants, so the shelf is easy to scan. */
const pot = '<path d="M15 33h18l-2.4 10.2a2 2 0 0 1-2 1.6h-9.2a2 2 0 0 1-2-1.6z" fill="#ffffff"/><path d="M13.5 30.5h21v4h-21z" fill="#b9c8ff"/>';
const leaf = (x, y, w, h, turn, color) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" transform="rotate(${turn} ${x} ${y})" fill="${color}"/>`;

const shapes = {
  fern: () => [-52, -26, 0, 26, 52].map((turn, i) => `<g transform="rotate(${turn} 24 31)">${Array.from({ length: 6 }, (_, n) => leaf(21.6 - n * 0.1, 27 - n * 3.6, 3 - n * 0.32, 1.15, 28, i % 2 ? '#6d8bf6' : '#3d63ee') + leaf(26.4 + n * 0.1, 27 - n * 3.6, 3 - n * 0.32, 1.15, -28, i % 2 ? '#6d8bf6' : '#3d63ee')).join('')}</g>`).join(''),
  broad: () => leaf(16, 20, 5, 9, -34, '#6d8bf6') + leaf(32, 20, 5, 9, 34, '#3d63ee') + leaf(24, 14, 5.4, 11, 0, '#8aa2fa'),
  spear: () => leaf(18, 19, 2.6, 13, -14, '#3d63ee') + leaf(30, 19, 2.6, 13, 14, '#3d63ee') + leaf(24, 16, 2.9, 15, 0, '#8aa2fa'),
  trail: () => leaf(14, 27, 5, 3.6, -30, '#8aa2fa') + leaf(34, 27, 5, 3.6, 30, '#5678f2') + leaf(19, 20, 5, 3.8, 20, '#5678f2') + leaf(29, 19, 5, 3.8, -20, '#8aa2fa') + leaf(24, 13, 4.6, 3.8, 0, '#a9bcff'),
  round: () => leaf(17, 26, 5, 4, 0, '#6d8bf6') + leaf(31, 26, 5, 4, 0, '#6d8bf6') + leaf(19, 18, 4.4, 3.8, 0, '#4a6ef0') + leaf(29, 18, 4.4, 3.8, 0, '#4a6ef0') + leaf(24, 12, 4, 3.6, 0, '#9db1fb'),
};
export const drawing = (shape) => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#eaefff"/>${shapes[shape]()}${pot}</svg>`;
