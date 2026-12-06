// Doodle faces for the 8 ladder opponents and The House.
// One shared head shape, so hats and hair are drawn to sit on it exactly.
const INK = '#2A2723';
const PEN = '#5A544C';
const s = (d, w = 2.4, f = 'none') =>
  `<path d="${d}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="${f}"/>`;

// Head: top at y=10, chin at y=48, sides at x=8 / x=44.
const HEAD = 'M26 10 C36.5 10 44.2 17.5 44 28.5 C43.8 40 36.5 48 26 48 C15.5 48 8.2 40.5 8 28.8 C7.8 17.5 15.5 10 26 10 Z';
const head = (skin) =>
  `<path d="${HEAD}" fill="${skin}" stroke="${PEN}" stroke-width="2.4"/>` +
  `<path d="M27 11.2 C37 11.4 43.6 18.4 43 29 M9.4 31 C10.4 40.5 17 46.6 26.4 46.8" stroke="${PEN}" stroke-width="1" fill="none" opacity=".45"/>` +
  `<path d="M37 39 l3 -4 M35 42 l4 -5 M38.5 41.5 l2.6 -3.4" stroke="${PEN}" stroke-width="1.2" stroke-linecap="round" opacity=".35"/>`;
// Hair that follows the top of the head: from the temples over the crown.
const cap = (fill, low = 26) =>
  `<path d="M8.2 ${low} C8.4 15.5 16 9.2 26 9.2 C36 9.2 43.8 15.5 43.8 ${low} C40 19.5 33.5 17.4 26 17.6 C18.5 17.4 12 19.5 8.2 ${low} Z" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;

export const FACES = [
  // Tony: backwards baseball cap, worried brows
  head('#F3D9B8') +
    `<path d="M8.6 24 C8.8 14.5 16.5 8.4 26 8.4 C35.5 8.4 43.2 14.5 43.4 24 C37.5 21.2 14.5 21.2 8.6 24 Z" fill="#4FA8E0" stroke="${INK}" stroke-width="2"/>` +
    s('M26 8.6 L26 21.6', 1.4) +
    `<path d="M9.2 21.8 C5 21 1.6 22.6 0.6 25.4 C4 26.6 7.4 26 10 25" fill="#3B8CC0" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    s('M17.5 26.5 l5 2 M34.5 26.5 l-5 2') + s('M20 31.5 l0.1 0 M32 31.5 l0.1 0', 4) + s('M21.5 40 Q26 37 30.5 40'),
  // Deb: big red curls framing the face, wide grin
  `<path d="M4 34 C0 28 2 20 6 17 C4 10 11 4 17 6 C20 1 31 1 34 5 C40 3 47 9 46 16 C51 20 52 28 48 34 C47 27 44 21 40 18 C34 15 18 15 12 18 C8 21 5 27 4 34 Z" fill="#C81E3A" stroke="${INK}" stroke-width="2"/>` +
    head('#E8C39E') +
    `<path d="M10 22 C12 14 19 11 26 11 C33 11 40 14 42 22 C38 17 34 19 31 16 C28 19 24 19 21 16 C18 19 14 17 10 22 Z" fill="#C81E3A" stroke="${INK}" stroke-width="1.8"/>` +
    s('M17.5 29 q2.5 -3 5 0 M29.5 29 q2.5 -3 5 0') + s('M17 36 Q26 46 35 36 Z', 2.2, '#FFFDF7'),
  // The Professor: bald, side tufts, round glasses
  head('#F1D3C2') +
    `<path d="M8.4 27 C7 22 8 18 10.5 16 C11 20 12.5 22 14 23 Z M43.6 27 C45 22 44 18 41.5 16 C41 20 39.5 22 38 23 Z" fill="#E9E2D3" stroke="${INK}" stroke-width="1.8"/>` +
    s('M14 29 a5.2 5.2 0 1 0 10.4 0 a5.2 5.2 0 1 0 -10.4 0 M27.6 29 a5.2 5.2 0 1 0 10.4 0 a5.2 5.2 0 1 0 -10.4 0 M24.4 28.6 L27.6 28.6', 2) +
    s('M22 41 Q26 43 30 41'),
  // Lucky Lou: green fedora sitting on the head, wink, smirk
  head('#EBCFAE') +
    `<path d="M14.5 16.5 C14 10 15.5 5 18 3.5 C21 5.5 23.5 5.5 26 3.8 C28.5 5.5 31 5.5 34 3.5 C36.5 5 38 10 37.5 16.5 Z" fill="#3FA34D" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M14.6 13.4 L37.4 13.4 L37.5 16.4 L14.5 16.4 Z" fill="${INK}"/>` +
    `<path d="M3.5 18.5 C10 15 42 15 48.5 18.5 C42 20.5 10 20.5 3.5 18.5 Z" fill="#3FA34D" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    s('M17.5 29 l5 0') + s('M31.5 29 a2 2 0 1 0 0.1 0', 3) + s('M19.5 39 Q27 43 34 37'),
  // Rosa: dark hair over the crown, bun on top, gold earrings, calm eyes
  `<circle cx="26" cy="5.5" r="5.5" fill="${INK}"/>` +
    head('#D9A77E') + cap(INK, 27) +
    s('M17.5 30 q3 2 6 0 M28.5 30 q3 2 6 0') + s('M21.5 40 Q26 43 30.5 40') +
    `<circle cx="7.6" cy="35" r="2.6" fill="#FFD400" stroke="${INK}" stroke-width="1.4"/><circle cx="44.4" cy="35" r="2.6" fill="#FFD400" stroke="${INK}" stroke-width="1.4"/>`,
  // Victor: slicked-back hair with a part, sideburns, big mustache, raised brow
  head('#C98E62') +
    `<path d="M8.2 28 C8.4 15.5 16 9.2 26 9.2 C36 9.2 43.8 15.5 43.8 28 L41.5 28 C41 20.5 36 17.5 30 17.2 L29 13.5 C25 16.5 16 16.8 11 21.5 L10.5 28 Z" fill="${INK}" stroke="${INK}" stroke-width="1.6"/>` +
    s('M17 24.5 l5 -2 M30 26 l5 0') + s('M20 30 l0.1 0 M32 30 l0.1 0', 4) +
    s('M16 38 Q21 34 26 37 Q31 34 36 38 Q31 40.5 26 38.4 Q21 40.5 16 38 Z', 1.6, INK),
  // Ice: buzz cut, dark shades, flat mouth
  head('#B97A50') + cap('#4A3B30', 22) +
    s('M11.5 26 L24 26 L23 32.5 L12.5 32.5 Z M28 26 L40.5 26 L39.5 32.5 L29 32.5 Z M24 27 L28 27', 2, INK) +
    s('M21 41 L31 41'),
  // Don: top hat on the crown, monocle, thin smile
  `<path d="M16 15.5 L17 -6 L35 -6 L36 15.5 Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M16.4 10.5 L35.6 10.5 L35.8 14 L16.2 14 Z" fill="#C81E3A"/>` +
    head('#F0DCC8') +
    `<path d="M8 16.6 C14 13.8 38 13.8 44 16.6 C38 18.4 14 18.4 8 16.6 Z" fill="${INK}" stroke="${INK}" stroke-width="1.8"/>` +
    s('M17 30 l5 0') + s('M31.5 30 a4.5 4.5 0 1 0 0.1 0 M35.6 33.6 L37.5 45', 1.8) + s('M20.5 41 Q26 43 31.5 40'),
];

// The House: a butler-dealer. Neat side part, thin mustache, collar and bow tie.
export const HOUSE =
  `<path d="M17 47 L22 53 L26 48.5 L30 53 L35 47 Z" fill="#FFFDF7" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
  head('#EFD9C3') +
  `<path d="M8.2 26 C8.4 15.5 16 9.2 26 9.2 C36 9.2 43.8 15.5 43.8 26 C42 20 39 17.5 34 16.6 C28 15.8 22 13.5 19.5 11.6 C18 15 13 18 8.2 26 Z" fill="#B9B2A6" stroke="${INK}" stroke-width="1.8"/>` +
  s('M19.5 11.8 C21 14.5 24 16 26.5 16.6', 1.2) +
  s('M17.5 29.5 q2 -1.6 4 0 M30.5 29.5 q2 -1.6 4 0', 2.2) +
  s('M20 36.5 Q23 35 26 36.6 Q29 35 32 36.5', 2) + s('M22 40.5 Q26 42 30 40.5', 2) +
  `<path d="M26 50.5 L19 47 L19.5 54.5 Z M26 50.5 L33 47 L32.5 54.5 Z" fill="${INK}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="26" cy="50.6" r="2" fill="${INK}"/>`;

export const faceSvg = (inner, size, dim = false) =>
  `<svg width="${size}" height="${size}" viewBox="-5 -8 62 64" aria-hidden="true" style="opacity:${dim ? 0.45 : 1}">${inner}</svg>`;
