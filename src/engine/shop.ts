// The Shop (Dec 14): dice skins bought with bankroll. Classic is free; the rest
// open up one every 10 levels (Jet from the start). Looks live in app/skins.js.

export interface SkinItem {
  id: string;
  name: string;
  price: number;
  level: number; // level needed to buy it
}

export const SKINS: SkinItem[] = [
  { id: 'classic', name: 'Classic', price: 0, level: 1 },
  { id: 'jet', name: 'Jet', price: 5_000, level: 1 },
  { id: 'marble', name: 'Marble', price: 10_000, level: 10 },
  { id: 'carbon', name: 'Carbon', price: 25_000, level: 20 },
  { id: 'bmarble', name: 'Black Marble', price: 50_000, level: 30 },
  { id: 'gold', name: 'Gold', price: 250_000, level: 40 },
  { id: 'diamond', name: 'Diamond', price: 1_000_000, level: 50 },
];

export const skinById = (id: string | undefined) => SKINS.find((s) => s.id === id);
