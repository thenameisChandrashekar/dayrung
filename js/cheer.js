// The feeling of finishing something: paper confetti, an optional chime, a small buzz on phones.
const PAPER = ['#25C862', '#25C862', '#0B6B34', '#FFFFFF', '#FFFFFF', '#0B0B0B'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Throws `count` scraps of paper from a point on the screen. */
export function confetti(x, y, count, { host = document.body, power = 1 } = {}) {
  if (calm()) return;
  const canvas = document.createElement('canvas');
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const w = innerWidth;
  const h = innerHeight;
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  host.append(canvas);
  const g = canvas.getContext('2d');
  const bits = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const speed = (240 + Math.random() * 460) * power;
    const rung = Math.random() < 0.4; // long thin rungs among small square notes
    return {
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      w: rung ? 16 : 9, h: rung ? 4 : 9, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 14,
      flip: Math.random() * 6, color: PAPER[Math.floor(Math.random() * PAPER.length)],
    };
  });
  const LIFE = 2.2;
  let then = performance.now();
  let age = 0;
  const frame = (now) => {
    const dt = Math.min((now - then) / 1000, 0.05);
    then = now;
    age += dt;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (LIFE - age) * 2);
    for (const b of bits) {
      b.vy += 980 * dt;
      b.vx *= 1 - 1.1 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      b.flip += 9 * dt;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.turn);
      g.scale(1, Math.cos(b.flip));
      g.fillStyle = b.color;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.strokeStyle = 'rgba(0,0,0,.28)';
      g.lineWidth = 0.6;
      g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
    if (age < LIFE && canvas.isConnected) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export const buzz = (pattern) => { if (!calm()) navigator.vibrate?.(pattern); };

let audio;
/** Short rising notes, like steps up a ladder. */
export function chime(steps) {
  try {
    audio ??= new AudioContext();
    audio.resume();
    [523, 659, 784, 1047, 1319].slice(0, steps).forEach((hz, i) => {
      const at = audio.currentTime + i * 0.09;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = 'triangle';
      tone.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.16, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
      tone.connect(gain).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.35);
    });
  } catch { /* no sound on this device */ }
}
