// Héroes (hoja de sprites 10 personajes x 8 posiciones) y accesorios recortados de las capturas.
// heroes-atlas.png: celdas de 100 x 104, fila = color (0..9), columna = dirección.

export const HERO_FRAME_W = 100;
export const HERO_FRAME_H = 104;
/** Fila de los pies dentro de la celda (los sprites están alineados por abajo). */
export const HERO_FEET_Y = 101;
/** Escala de dibujo en el mundo. */
export const HERO_SCALE = 0.9;

export const DIR = {
  FRONT: 0,
  DOWN: 1,
  UP: 2,
  LEFT: 3,
  RIGHT: 4,
  UP_LEFT: 5,
  UP_RIGHT: 6,
  ACTION: 7,
} as const;

export const ASSET = {
  heroes: 'assets/heroes/heroes-atlas.png',
  map: 'assets/map/station.png',
  hat: (i: number) => `assets/heroes/hat-${String(i + 1).padStart(2, '0')}.png`,
  lobbyHero: (i: number) => `assets/lobby/character-${String(i + 1).padStart(2, '0')}-idle.png`,
  lobbyAccessory: (i: number) => `assets/lobby/accessory-${String(i + 1).padStart(2, '0')}.png`,
};

export function heroFrame(color: number, dir: number): number {
  return Math.max(0, Math.min(9, color | 0)) * 8 + Math.max(0, Math.min(7, dir | 0));
}

/** Dirección del sprite a partir de un vector de movimiento (o null si está quieto). */
export function dirFromVector(x: number, y: number): number | null {
  if (Math.abs(x) < 0.05 && Math.abs(y) < 0.05) return null;
  const a = (Math.atan2(y, x) * 180) / Math.PI; // 0 = derecha, 90 = abajo
  if (a >= -22.5 && a < 22.5) return DIR.RIGHT;
  if (a >= 22.5 && a < 67.5) return DIR.RIGHT; // abajo-derecha
  if (a >= 67.5 && a < 112.5) return DIR.DOWN;
  if (a >= 112.5 && a < 157.5) return DIR.LEFT; // abajo-izquierda
  if (a >= 157.5 || a < -157.5) return DIR.LEFT;
  if (a >= -157.5 && a < -112.5) return DIR.UP_LEFT;
  if (a >= -112.5 && a < -67.5) return DIR.UP;
  return DIR.UP_RIGHT;
}

/** Cabeza dentro de la celda según dirección: centro x, borde superior y anchura del casco. */
export function headBox(dir: number): { cx: number; top: number; w: number } {
  // los accesorios se dibujan un 15 % más grandes que el casco para que se lean bien a tamaño de juego
  if (dir === DIR.LEFT) return { cx: 46, top: 11, w: 50 };
  if (dir === DIR.RIGHT) return { cx: 54, top: 11, w: 50 };
  if (dir === DIR.ACTION) return { cx: 63, top: 14, w: 55 };
  return { cx: 50, top: 11, w: 55 };
}

/**
 * Colocación de cada accesorio respecto al casco (unidades = anchura del casco).
 * dx: borde izquierdo del accesorio, w: anchura, k: borde inferior del accesorio medido desde la parte de arriba del casco.
 * front: solo se ve de frente o de lado (p. ej. el post-it pegado en el visor).
 */
export const HATS = [
  { dx: 0.02, w: 0.96, k: 0.31, front: false },
  { dx: 0.04, w: 0.95, k: 0.28, front: false },
  { dx: 0.17, w: 0.64, k: 0.14, front: false },
  { dx: 0.13, w: 0.84, k: 0.14, front: false },
  { dx: -0.02, w: 1.04, k: 0.31, front: false },
  { dx: 0.46, w: 0.46, k: 0.52, front: true },
];

/**
 * Forma de moverse y de "hacer la tarea" de cada héroe (mismo orden que los colores).
 * walk: f = pasos por segundo, bob = rebote (px), sway = balanceo (rad), sq = aplastamiento, lean = inclinación hacia delante,
 *       gait = rasgo propio del paso.
 * task: fx = movimiento mientras resuelve la tarea, glyph = símbolo que va soltando, every = cada cuántos segundos.
 */
export type Gait = 'march' | 'skip' | 'stomp' | 'glide' | 'shuffle' | 'hop' | 'twirl' | 'float' | 'glitch' | 'spring';
export type TaskFx = 'hammer' | 'paint' | 'tap' | 'float' | 'scan' | 'hunt' | 'pixel' | 'sketch' | 'glitch' | 'plug';

export interface HeroStyle {
  walk: { f: number; bob: number; sway: number; sq: number; lean: number; gait: Gait };
  task: { fx: TaskFx; glyphs: string[]; every: number };
}

export const HERO_STYLES: HeroStyle[] = [
  // Naranja HTML: paso firme de obrero, martillea etiquetas
  { walk: { f: 10, bob: 6, sway: 0.06, sq: 0.03, lean: 0.03, gait: 'march' }, task: { fx: 'hammer', glyphs: ['</>', '<div>', '<p>'], every: 0.8 } },
  // Violeta Estilo: andar artístico con saltitos, pinta con la brocha
  { walk: { f: 8, bob: 9, sway: 0.1, sq: 0.05, lean: 0, gait: 'skip' }, task: { fx: 'paint', glyphs: ['{ }', 'color', '.css'], every: 0.9 } },
  // Amarillo Script: pasos rápidos y nerviosos, teclea a toda velocidad
  { walk: { f: 14, bob: 4, sway: 0.05, sq: 0.02, lean: 0.06, gait: 'shuffle' }, task: { fx: 'tap', glyphs: ['JS', '( )', '=>'], every: 0.55 } },
  // Azul Nube: flota suave como una nube, sube datos
  { walk: { f: 6, bob: 3, sway: 0.03, sq: 0.01, lean: 0, gait: 'float' }, task: { fx: 'float', glyphs: ['cloud', 'sync', 'git'], every: 1 } },
  // Petróleo Firewall: pisotón pesado de guardia, escanea la red
  { walk: { f: 7, bob: 5, sway: 0.03, sq: 0.06, lean: 0, gait: 'stomp' }, task: { fx: 'scan', glyphs: ['SSL', 'WAF', 'OK'], every: 1.1 } },
  // Verde Debug: saltitos de rana, caza bugs
  { walk: { f: 9, bob: 11, sway: 0.04, sq: 0.07, lean: 0.02, gait: 'hop' }, task: { fx: 'hunt', glyphs: ['bug', '✓', 'fix'], every: 0.85 } },
  // Rosa Píxel: andar con giro coqueto, pinta píxeles
  { walk: { f: 9, bob: 7, sway: 0.13, sq: 0.03, lean: 0, gait: 'twirl' }, task: { fx: 'pixel', glyphs: ['px', 'rgb', '#f4a'], every: 0.7 } },
  // Blanco Lienzo: se desliza tranquilo, boceta el diseño
  { walk: { f: 7, bob: 2, sway: 0.02, sq: 0.01, lean: 0.04, gait: 'glide' }, task: { fx: 'sketch', glyphs: ['<svg>', 'grid', 'wire'], every: 1.2 } },
  // Rojo Error: paso con tirones de glitch, todo parpadea
  { walk: { f: 11, bob: 6, sway: 0.07, sq: 0.03, lean: 0.02, gait: 'glitch' }, task: { fx: 'glitch', glyphs: ['500', 'ERR', '!?'], every: 0.65 } },
  // Cian Cable: muelle elástico, enchufa cables
  { walk: { f: 10, bob: 8, sway: 0.05, sq: 0.08, lean: 0, gait: 'spring' }, task: { fx: 'plug', glyphs: ['ping', '<->', 'LAN'], every: 0.9 } },
];
