// Doodle faces for the 8 ladder opponents and The House. viewBox 0 0 52 52.
const INK = '#2A2723';
const PEN = '#5A544C';
const head = (skin) => `<path d="M26 9 C38 9 45 17 44 29 C43 41 36 47 26 47 C16 47 9 41 8 29 C7 17 14 9 26 9 Z" fill="${skin}" stroke="${PEN}" stroke-width="2.2"/>`;
const s = (d, w = 2.4, f = 'none') => `<path d="${d}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="${f}"/>`;

export const FACES = [
  // Tony: kid in a backwards cap, worried brows
  head('#F3D9B8') + s('M9 21 Q26 4 43 21 L45 24 L36 21 Z', 2, '#4FA8E0') + s('M18 24 l5 2 M34 24 l-5 2') + s('M20 29 l0.1 0 M32 29 l0.1 0', 4) + s('M21 39 Q26 36 31 39'),
  // Deb: big curly hair, wide grin
  `<path d="M4 30 Q0 14 12 8 Q20 0 30 4 Q44 2 47 16 Q54 28 46 36 L44 26 Q40 14 26 14 Q12 14 8 26 Z" fill="#C81E3A" stroke="${INK}" stroke-width="2"/>` + `<g transform="translate(0 3)">${head('#E8C39E')}</g>` + s('M18 27 q2 -3 4 0 M30 27 q2 -3 4 0') + s('M17 35 Q26 44 35 35 Z', 2.2, '#FFFDF7'),
  // The Professor: bald, round glasses, tiny smile
  head('#F1D3C2') + s('M10 22 Q12 15 16 16 M42 22 Q40 15 36 16', 2.2) + s('M14 27 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M28 27 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M24 27 L28 27', 2) + s('M22 39 Q26 41 30 39'),
  // Lucky Lou: fedora, smirk, wink
  head('#EBCFAE') + s('M6 19 L46 19 M14 19 L16 7 L36 7 L38 19', 2.4, '#3FA34D') + s('M18 27 l5 0') + s('M31 28 a2 2 0 1 0 0.1 0', 3) + s('M19 37 Q27 41 34 35'),
  // Rosa: hair bun, earrings, calm eyes
  `<circle cx="26" cy="6" r="6" fill="#2A2723"/>` + head('#D9A77E') + s('M9 26 Q10 10 26 11 Q42 10 43 26 Q38 16 26 17 Q14 16 9 26 Z', 2, '#2A2723') + s('M18 29 q3 2 6 0 M28 29 q3 2 6 0') + s('M21 38 Q26 41 31 38') + `<circle cx="8" cy="34" r="2.6" fill="#FFD400" stroke="${INK}" stroke-width="1.4"/><circle cx="44" cy="34" r="2.6" fill="#FFD400" stroke="${INK}" stroke-width="1.4"/>`,
  // Victor: slick hair, big mustache, raised brow
  head('#C98E62') + s('M10 20 Q14 8 30 9 Q42 10 43 20 Q34 13 22 15 Q14 16 10 20 Z', 2, '#2A2723') + s('M17 23 l5 -2 M30 24 l5 0') + s('M20 28 l0.1 0 M32 28 l0.1 0', 4) + s('M16 36 Q21 32 26 35 Q31 32 36 36 Q31 38 26 36 Q21 38 16 36 Z', 1.8, '#2A2723'),
  // Ice: sunglasses, flat mouth
  head('#B97A50') + s('M12 18 Q26 10 40 18', 2.2) + s('M12 25 L24 25 L23 31 L13 31 Z M28 25 L40 25 L39 31 L29 31 Z M24 26 L28 26', 2, '#2A2723') + s('M21 39 L31 39'),
  // Don: top hat, monocle, thin smile
  s('M10 14 L42 14 M16 14 L17 0 L35 0 L36 14', 2.4, '#2A2723') + `<g transform="translate(0 4)">${head('#F0DCC8')}</g>` + s('M17 28 l5 0') + s('M31 28 a4.5 4.5 0 1 0 0.1 0 M35 32 L37 44', 1.8) + s('M20 39 Q26 41 32 38'),
];
export const HOUSE = head('#E9E2D3') + s('M17 23 l3 0 M32 23 l3 0', 3) + s('M18 34 Q26 38 34 33');

export const faceSvg = (inner, size, dim = false) =>
  `<svg width="${size}" height="${size}" viewBox="0 -2 52 54" aria-hidden="true" style="opacity:${dim ? 0.45 : 1};overflow:visible">${inner}</svg>`;
