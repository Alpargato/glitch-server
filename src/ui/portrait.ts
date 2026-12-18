// Retratos de los héroes (lobby, reuniones, votaciones, final) dibujados desde la hoja de sprites
// con su accesorio encima, en un <canvas>. Las imágenes se cargan una vez y se reutilizan.
import { ASSET, DIR, HATS, HERO_FRAME_H, HERO_FRAME_W, headBox } from '../game/art/heroes';

const cache = new Map<string, HTMLImageElement>();
function img(src: string): HTMLImageElement {
  let i = cache.get(src);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.src = src;
    cache.set(src, i);
  }
  return i;
}

/** Precarga (llamar pronto para que los retratos salgan al instante). */
export function preloadPortraits() {
  img(ASSET.heroes);
  for (let i = 0; i < 6; i++) img(ASSET.hat(i));
}

function whenLoaded(list: HTMLImageElement[], fn: () => void) {
  const pending = list.filter((i) => !i.complete || !i.naturalWidth);
  if (!pending.length) { fn(); return; }
  let n = pending.length;
  for (const p of pending) {
    const done = () => { n--; if (n === 0) fn(); };
    p.addEventListener('load', done, { once: true });
    p.addEventListener('error', done, { once: true });
  }
}

export function heroPortrait(colorIdx: number, topper: number, size = 72, opts: { impostor?: boolean; ghost?: boolean; dead?: boolean } = {}): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = Math.round(size * dpr);
  c.height = Math.round(size * dpr);
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  c.className = 'hero-portrait';
  const atlas = img(ASSET.heroes);
  const t = Math.max(0, Math.min(5, topper | 0));
  const hat = img(ASSET.hat(t));
  whenLoaded([atlas, hat], () => {
    const g = c.getContext('2d');
    if (!g) return;
    const S = c.width;
    g.clearRect(0, 0, S, S);
    if (opts.impostor) {
      const gr = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.5);
      gr.addColorStop(0, 'rgba(255,46,136,0.45)');
      gr.addColorStop(1, 'rgba(255,46,136,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
    }
    // la celda (100x104) cabe con margen para el accesorio
    const k = (S * 0.86) / HERO_FRAME_H;
    const ox = (S - HERO_FRAME_W * k) / 2;
    const oy = S - HERO_FRAME_H * k - S * 0.02;
    g.save();
    if (opts.ghost || opts.dead) g.globalAlpha = 0.55;
    if (opts.dead) g.filter = 'grayscale(0.8) brightness(0.8)';
    const row = Math.max(0, Math.min(9, colorIdx | 0));
    g.drawImage(atlas, DIR.FRONT * HERO_FRAME_W, row * HERO_FRAME_H, HERO_FRAME_W, HERO_FRAME_H, ox, oy, HERO_FRAME_W * k, HERO_FRAME_H * k);
    const conf = HATS[t];
    if (conf && hat.naturalWidth) {
      const hb = headBox(DIR.FRONT);
      const W = hb.w;
      const hw = conf.w * W;
      const hh = (hw * hat.naturalHeight) / hat.naturalWidth;
      const left = hb.cx - W / 2 + conf.dx * W;
      const bottom = hb.top + conf.k * W;
      g.drawImage(hat, ox + left * k, oy + (bottom - hh) * k, hw * k, hh * k);
    }
    g.restore();
    if (opts.dead) {
      g.strokeStyle = 'rgba(255,46,136,0.9)';
      g.lineWidth = Math.max(2, S * 0.05);
      g.beginPath();
      g.moveTo(S * 0.28, S * 0.3); g.lineTo(S * 0.72, S * 0.74);
      g.moveTo(S * 0.72, S * 0.3); g.lineTo(S * 0.28, S * 0.74);
      g.stroke();
    }
  });
  return c;
}
