// The Shop (Dec 14): dice skins bought with bankroll. Classic is free; the rest
// open up by level (Jet from the start). Marble, Black Marble and Carbon were
// cut on Dec 14 (Alec); saves that bought them get the money back. Looks live in app/skins.js.

export interface SkinItem {
  id: string;
  name: string;
  price: number;
  level: number; // level needed to buy it
}

export const SKINS: SkinItem[] = [
  { id: 'classic', name: 'Classic', price: 0, level: 1 },
  { id: 'jet', name: 'Jet', price: 5_000, level: 1 },
  { id: 'gold', name: 'Gold', price: 250_000, level: 10 },
  { id: 'diamond', name: 'Diamond', price: 1_000_000, level: 20 },
];

export const skinById = (id: string | undefined) => SKINS.find((s) => s.id === id);

/** Skins taken out of the Shop: what they cost, refunded on load. */
export const RETIRED_SKINS: Record<string, number> = { marble: 10_000, bmarble: 50_000, carbon: 25_000 };
