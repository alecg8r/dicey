// Flat sketch dice. Used only when the 3D table can't start on a device, so
// the game is always playable. Same interface as view3d.

import { letterSvg } from './letters.js';
import { skinFace } from './skins.js';
let skinId = 'classic';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function create2D(table) {
  const layer = document.createElement('div');
  layer.className = 'v2';
  table.append(layer);
  let roll = [];
  let tray = [];
  let selectable = false;
  let onPick = null;

  function make(face) {
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'die2d';
    d.setAttribute('aria-label', `${face} die`);
    d.innerHTML = skinId === 'classic' ? letterSvg(face) : skinFace(skinId, face);
    layer.append(d);
    return d;
  }
  function place(d, x, y, rot, scale = 1) {
    d.style.left = `${x}%`;
    d.style.top = `${y}%`;
    d.style.transform = `translate(-50%,-50%) rotate(${rot}deg) scale(${scale})`;
  }
  const trayAt = (d, i) => place(d, 13 + i * 14.8, 9, 0, 0.62);

  return {
    skin2d(id) {
      skinId = id || 'classic';
    },
    kind: '2d',
    async throw(faces, from, instant) {
      roll.forEach((d) => d && d.remove());
      const n = faces.length;
      const cols = n > 4 ? 3 : n > 1 ? 2 : 1;
      const rows = Math.ceil(n / cols);
      roll = faces.map((face, i) => {
        const d = make(face);
        d.onclick = () => selectable && onPick && onPick(i);
        const x = ((i % cols) + 0.5) * (100 / cols) + (Math.random() * 10 - 5);
        const y = 30 + ((Math.floor(i / cols) + 0.5) * 58) / rows + (Math.random() * 6 - 3);
        const rot = Math.random() * 50 - 25;
        if (instant) place(d, x, y, rot);
        else {
          place(d, 50 + (Math.random() * 30 - 15), from === 'cpu' ? 10 : 108, rot + 500);
          requestAnimationFrame(() => requestAnimationFrame(() => place(d, x, y, rot)));
        }
        return d;
      });
      await wait(instant ? 0 : 720);
    },
    setSelectable(on, cb) {
      selectable = on;
      onPick = cb;
    },
    setSelected(indices) {
      roll.forEach((d, i) => d && d.classList.toggle('on', indices.includes(i)));
    },
    async keep(indices) {
      for (const i of indices) {
        const d = roll[i];
        if (!d) continue;
        roll[i] = null;
        d.classList.remove('on');
        d.onclick = null;
        d.classList.add('lock');
        trayAt(d, tray.length);
        tray.push(d);
      }
      await wait(430);
    },
    placeTray(faces) {
      for (const f of faces) {
        const d = make(f);
        d.classList.add('lock');
        trayAt(d, tray.length);
        tray.push(d);
      }
    },
    clearTray() {
      tray.forEach((d) => d.remove());
      tray = [];
    },
    // Hold, bust and hot-dice touches, kept simple for the flat fallback.
    setFx() {},
    setLooks() {},
    grab() {},
    power: 0.6,
    kick() {},
    bust() {
      for (const d of [...roll, ...tray]) if (d) d.style.filter = 'grayscale(1) opacity(.55)';
    },
    dim(on = true) {
      for (const d of [...roll, ...tray]) if (d) d.style.filter = on ? 'grayscale(1) opacity(.55)' : '';
    },
    hop(i) {
      tray[i]?.animate([{ translate: '0 0' }, { translate: '0 -14px' }, { translate: '0 0' }], { duration: 300, easing: 'ease-out' });
    },
    get trayCount() {
      return tray.length;
    },
    recallTray() {
      tray.forEach((d) => d.remove());
      tray = [];
    },
    clearAll() {
      layer.replaceChildren();
      roll = [];
      tray = [];
    },
  };
}
