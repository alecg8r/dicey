// Dice faces and fair random rolling.

export const FACES = ['$', 'D', 'I', 'C', 'E', 'Y'] as const;
export type Face = (typeof FACES)[number];

/** Source of uniform random integers in [0, n). */
export interface Rng {
  int(n: number): number;
}

/**
 * Production RNG: the platform's cryptographic generator, with rejection
 * sampling so every face is exactly 1 in 6 (no modulo bias).
 */
export const cryptoRng: Rng = {
  int(n: number): number {
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    const buf = new Uint32Array(1);
    for (;;) {
      globalThis.crypto.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % n;
    }
  },
};

/** Deterministic RNG for tests and simulations only (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
  return { int: (n) => Math.floor(next() * n) };
}

/** Uniform float in [0, 1) from an Rng. */
export function rand01(rng: Rng): number {
  return rng.int(1_000_000) / 1_000_000;
}

export function rollDice(count: number, rng: Rng): Face[] {
  return Array.from({ length: count }, () => FACES[rng.int(6)]);
}
