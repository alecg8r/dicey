// Sound and haptics, all synthesized (no audio files). Sound starts on the
// first touch, as browsers require. Haptics: navigator.vibrate where the
// phone has it; on iPhone a hidden switch toggle gives a light tap.

let ac = null;
let master = null;
let noiseBuf = null;

export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.9;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
// Player settings (Settings screen): sound and vibration, kept on this device.
const KEY = 'dicey.settings';
export const settings = (() => { try { return { sound: true, haptics: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { sound: true, haptics: true }; } })();
export function setSetting(k, v) { settings[k] = v; try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} }
const ready = () => settings.sound && ac && ac.state === 'running';

function noise(t, dur, type, freq, q, vol) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.4);
  s.stop(t + dur + 0.02);
}
function tone(t, dur, type, f0, f1, vol) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  // Dice knocking together in a closed hand: short, woody, plasticky clicks.
  rattle(p = 0.5) {
    if (!ready()) return;
    const t = ac.currentTime;
    const v = 0.05 + 0.14 * p;
    noise(t, 0.035, 'bandpass', 1700 + Math.random() * 2400, 7, v);
    tone(t, 0.02, 'triangle', 900 + Math.random() * 900, 700, v * 0.35);
  },
  // A die landing: a felt thump, plus a click when it hits a die or a rail.
  hit(k = 0.5, kind = 'floor') {
    if (!ready()) return;
    const t = ac.currentTime;
    if (kind === 'floor') {
      noise(t, 0.09, 'lowpass', 500 + 700 * k, 1, 0.12 + 0.45 * k);
      tone(t, 0.08, 'sine', 140 + 40 * k, 70, 0.1 + 0.35 * k);
      noise(t, 0.025, 'bandpass', 2600, 5, 0.03 + 0.1 * k);
    } else {
      noise(t, 0.04, 'bandpass', kind === 'die' ? 2800 + Math.random() * 1200 : 1300, 6, 0.06 + 0.3 * k);
      tone(t, 0.025, 'triangle', kind === 'die' ? 1500 : 600, 900, 0.04 + 0.12 * k);
    }
  },
  // A rubber stamp hitting the table.
  stamp(heavy = 1) {
    if (!ready()) return;
    const t = ac.currentTime;
    tone(t, 0.22, 'sine', 110, 42, 0.55 * heavy);
    noise(t, 0.12, 'lowpass', 700, 1, 0.45 * heavy);
    noise(t, 0.03, 'bandpass', 2200, 3, 0.15 * heavy);
  },
  pop(step = 0) {
    if (!ready()) return;
    const t = ac.currentTime;
    const f = 520 * Math.pow(2, step / 6);
    tone(t, 0.11, 'triangle', f, f * 1.5, 0.22);
  },
  tick(i = 0) {
    if (!ready()) return;
    tone(ac.currentTime, 0.03, 'triangle', 1700 + (i % 4) * 90, 1500, 0.07);
  },
  chips() {
    if (!ready()) return;
    const t = ac.currentTime;
    for (let i = 0; i < 4; i++) {
      noise(t + i * 0.045, 0.04, 'bandpass', 3200 + Math.random() * 1500, 8, 0.12);
      tone(t + i * 0.045, 0.03, 'sine', 2400 + Math.random() * 600, 2200, 0.05);
    }
  },
  win() {
    if (!ready()) return;
    const t = ac.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, 0.22, 'triangle', f, f, 0.2));
  },
  lose() {
    if (!ready()) return;
    const t = ac.currentTime;
    tone(t, 0.3, 'triangle', 392, 370, 0.18);
    tone(t + 0.28, 0.5, 'triangle', 330, 262, 0.18);
  },
};

// ---- haptics ----
let sw = null;
function iosTap() {
  if (!sw) {
    const label = document.createElement('label');
    label.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0';
    label.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.append(input);
    document.body.append(label);
    sw = label;
  }
  sw.click();
}
const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;
export function buzz(pattern = 12) {
  if (!settings.haptics) return;
  try {
    if (canVibrate) navigator.vibrate(pattern);
    else iosTap();
  } catch {}
}
