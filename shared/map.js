// Datos compartidos del mapa de la Estación. Usado por el cliente (render/collision) y el servidor (validación).
// Coordenadas en píxeles del mundo. Mapa de 2560 x 1760.

export const MAP_WIDTH = 2560;
export const MAP_HEIGHT = 1760;
export const WALL_T = 22; // grosor de pared
export const PLAYER_RADIUS = 13;

/** @typedef {{x:number,y:number,w:number,h:number}} Rect */

/** Salas jugables (piso). La primera es el muelle central (spawn + botón de emergencia). */
export const ROOMS = [
  {
    id: 'hub',
    name: 'Muelle de Tripulación',
    short: 'Muelle',
    subject: 'Fundamentos de la web',
    color: '#19f0ff',
    accent: '#19f0ff',
    floor: { x: 920, y: 440, w: 860, h: 880 },
    task: true,
  },
  {
    id: 'html',
    name: 'Laboratorio HTML',
    short: 'HTML',
    subject: 'Estructura y etiquetas HTML5',
    color: '#ff9f43',
    accent: '#ff9f43',
    floor: { x: 1000, y: 60, w: 660, h: 240 },
    task: true,
  },
  {
    id: 'css',
    name: 'Estudio CSS',
    short: 'CSS',
    subject: 'Estilos, maquetación y responsive',
    color: '#38e8ff',
    accent: '#38e8ff',
    floor: { x: 240, y: 740, w: 540, h: 300 },
    task: true,
  },
  {
    id: 'js',
    name: 'Núcleo JavaScript',
    short: 'JS',
    subject: 'Programación, DOM y eventos',
    color: '#ffe14d',
    accent: '#ffe14d',
    floor: { x: 1920, y: 740, w: 540, h: 300 },
    task: true,
  },
  {
    id: 'a11y',
    name: 'Módulo Accesibilidad',
    short: 'A11Y',
    subject: 'Accesibilidad y usabilidad web',
    color: '#a879ff',
    accent: '#a879ff',
    floor: { x: 620, y: 1460, w: 540, h: 260 },
    task: true,
  },
  {
    id: 'pub',
    name: 'Torre de Publicación',
    short: 'Publicación',
    subject: 'Alojamiento, dominio y despliegue',
    color: '#ff4d6d',
    accent: '#ff4d6d',
    floor: { x: 1400, y: 1460, w: 540, h: 260 },
    task: true,
  },
];

export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
export const ROOM_ORDER = ROOMS.map((r) => r.id);

/** Pasillos (piso). Forman un anillo alrededor del muelle. */
export const CORRIDORS = [
  { id: 'ctop', floor: { x: 780, y: 300, w: 1140, h: 140 } },
  { id: 'cright', floor: { x: 1780, y: 440, w: 140, h: 880 } },
  { id: 'cbottom', floor: { x: 780, y: 1320, w: 1140, h: 140 } },
  { id: 'cleft', floor: { x: 780, y: 440, w: 140, h: 880 } },
];

export const FLOORS = [...ROOMS.map((r) => r.floor), ...CORRIDORS.map((c) => c.floor)];

/**
 * Puertas (huecos en la pared). Cada puerta está en un borde de una sala y conecta con un pasillo.
 * orient 'h' = puerta horizontal (hueco en pared horizontal, x..x+w), 'v' = vertical.
 * Cuando el impostor cierra una sala (sabotaje de compuertas) se bloquea `rect`.
 */
export const DOORS = [
  { id: 'hub-top', room: 'hub', orient: 'h', x: 1260, y: 440, w: 140, h: WALL_T + 4 },
  { id: 'hub-bottom', room: 'hub', orient: 'h', x: 1260, y: 1320 - WALL_T - 4, w: 140, h: WALL_T + 4 },
  { id: 'hub-left', room: 'hub', orient: 'v', x: 920 - WALL_T - 4, y: 830, w: WALL_T + 4, h: 100 },
  { id: 'hub-right', room: 'hub', orient: 'v', x: 1780, y: 830, w: WALL_T + 4, h: 100 },
  { id: 'html', room: 'html', orient: 'h', x: 1290, y: 300 - WALL_T - 4, w: 100, h: WALL_T + 4 },
  { id: 'css', room: 'css', orient: 'v', x: 780, y: 830, w: WALL_T + 4, h: 100 },
  { id: 'js', room: 'js', orient: 'v', x: 1920 - WALL_T - 4, y: 830, w: WALL_T + 4, h: 100 },
  { id: 'a11y', room: 'a11y', orient: 'h', x: 840, y: 1460 - WALL_T - 4, w: 100, h: WALL_T + 4 },
  { id: 'pub', room: 'pub', orient: 'h', x: 1640, y: 1460 - WALL_T - 4, w: 100, h: WALL_T + 4 },
];

/** Terminales de tarea: una por sala. */
export const TERMINALS = [
  { id: 't-hub', room: 'hub', x: 1150, y: 1200, kind: 'console', label: 'Terminal de Fundamentos' },
  { id: 't-html', room: 'html', x: 1330, y: 180, kind: 'console', label: 'Terminal HTML' },
  { id: 't-css', room: 'css', x: 500, y: 890, kind: 'console', label: 'Terminal CSS' },
  { id: 't-js', room: 'js', x: 2190, y: 890, kind: 'console', label: 'Terminal JavaScript' },
  { id: 't-a11y', room: 'a11y', x: 890, y: 1580, kind: 'console', label: 'Terminal de Accesibilidad' },
  { id: 't-pub', room: 'pub', x: 1670, y: 1580, kind: 'console', label: 'Terminal de Publicación' },
];

/** Botón de emergencia. */
export const EMERGENCY = { x: 1350, y: 880, r: 42 };

/** Puntos de reparación de sabotajes. */
export const FIX_POINTS = {
  lights: { id: 'fix-lights', kind: 'lights', x: 2380, y: 980, room: 'js', label: 'Cuadro eléctrico' },
  reactorA: { id: 'fix-reactorA', kind: 'reactor', x: 1500, y: 1650, room: 'pub', label: 'Consola del reactor A' },
  reactorB: { id: 'fix-reactorB', kind: 'reactor', x: 1840, y: 1650, room: 'pub', label: 'Consola del reactor B' },
};

/** Respiraderos: solo el impostor los usa para teletransportarse. */
export const VENTS = [
  { id: 'v-html', x: 1560, y: 250, room: 'html' },
  { id: 'v-css', x: 320, y: 800, room: 'css' },
  { id: 'v-js', x: 2380, y: 800, room: 'js' },
  { id: 'v-a11y', x: 700, y: 1650, room: 'a11y' },
  { id: 'v-pub', x: 1470, y: 1650, room: 'pub' },
];

/** Obstáculos con colisión y dibujo. */
export const PROPS = [
  // Muelle
  { id: 'p1', kind: 'podium', x: 1310, y: 840, w: 80, h: 80 },
  { id: 'p2', kind: 'plant', x: 960, y: 470, w: 44, h: 44 },
  { id: 'p3', kind: 'plant', x: 1696, y: 470, w: 44, h: 44 },
  { id: 'p4', kind: 'plant', x: 960, y: 1246, w: 44, h: 44 },
  { id: 'p5', kind: 'plant', x: 1696, y: 1246, w: 44, h: 44 },
  { id: 'p6', kind: 'bench', x: 1000, y: 640, w: 130, h: 40 },
  { id: 'p7', kind: 'bench', x: 1570, y: 640, w: 130, h: 40 },
  { id: 'p8', kind: 'bench', x: 1000, y: 1080, w: 130, h: 40 },
  { id: 'p9', kind: 'bench', x: 1570, y: 1080, w: 130, h: 40 },
  { id: 'p10', kind: 'console', x: 990, y: 780, w: 56, h: 40 },
  { id: 'p11', kind: 'console', x: 1654, y: 780, w: 56, h: 40 },
  { id: 'p12', kind: 'vending', x: 990, y: 980, w: 56, h: 60 },
  { id: 'p13', kind: 'vending', x: 1654, y: 980, w: 56, h: 60 },
  { id: 'p14', kind: 'crate', x: 1400, y: 520, w: 44, h: 40 },
  { id: 'p15', kind: 'crate', x: 1256, y: 1230, w: 44, h: 40 },
  // HTML
  { id: 'p20', kind: 'terminal', x: 1300, y: 160, w: 60, h: 40, link: 't-html' },
  { id: 'p21', kind: 'crate', x: 1040, y: 110, w: 60, h: 54 },
  { id: 'p22', kind: 'crate', x: 1120, y: 220, w: 50, h: 46 },
  { id: 'p23', kind: 'plant', x: 1590, y: 230, w: 44, h: 44 },
  { id: 'p24', kind: 'tagblock', x: 1150, y: 120, w: 70, h: 70 },
  { id: 'p25', kind: 'desk', x: 1420, y: 200, w: 120, h: 56 },
  // CSS
  { id: 'p30', kind: 'terminal', x: 470, y: 870, w: 60, h: 40, link: 't-css' },
  { id: 'p31', kind: 'barrel', x: 300, y: 780, w: 40, h: 40 },
  { id: 'p32', kind: 'barrel', x: 350, y: 780, w: 40, h: 40 },
  { id: 'p33', kind: 'barrel', x: 300, y: 960, w: 40, h: 40 },
  { id: 'p34', kind: 'canvas', x: 600, y: 760, w: 120, h: 40 },
  { id: 'p35', kind: 'plant', x: 700, y: 970, w: 44, h: 44 },
  // JS
  { id: 'p40', kind: 'terminal', x: 2160, y: 870, w: 60, h: 40, link: 't-js' },
  { id: 'p41', kind: 'rack', x: 1990, y: 760, w: 90, h: 50 },
  { id: 'p42', kind: 'rack', x: 2100, y: 760, w: 90, h: 50 },
  { id: 'p43', kind: 'rack', x: 1990, y: 980, w: 90, h: 50 },
  { id: 'p44', kind: 'rack', x: 2100, y: 980, w: 90, h: 50 },
  { id: 'p45', kind: 'panel', x: 2400, y: 940, w: 24, h: 80, link: 'fix-lights' },
  { id: 'p46', kind: 'plant', x: 2320, y: 960, w: 44, h: 44 },
  // A11y
  { id: 'p50', kind: 'terminal', x: 860, y: 1560, w: 60, h: 40, link: 't-a11y' },
  { id: 'p51', kind: 'bench', x: 1040, y: 1540, w: 100, h: 40 },
  { id: 'p52', kind: 'crate', x: 660, y: 1490, w: 50, h: 46 },
  { id: 'p53', kind: 'plant', x: 1100, y: 1660, w: 44, h: 44 },
  // Publicación
  { id: 'p60', kind: 'terminal', x: 1640, y: 1560, w: 60, h: 40, link: 't-pub' },
  { id: 'p61', kind: 'reactor', x: 1470, y: 1630, w: 60, h: 40, link: 'fix-reactorA' },
  { id: 'p62', kind: 'reactor', x: 1810, y: 1630, w: 60, h: 40, link: 'fix-reactorB' },
  { id: 'p63', kind: 'crate', x: 1890, y: 1500, w: 50, h: 46 },
  { id: 'p64', kind: 'antenna', x: 1420, y: 1500, w: 44, h: 44 },
];

/** Colores de tripulantes (10). */
export const COLORS = [
  { id: 0, name: 'Coral', hex: '#ff4d6d' },
  { id: 1, name: 'Cobalto', hex: '#3aa0ff' },
  { id: 2, name: 'Menta', hex: '#3ddc84' },
  { id: 3, name: 'Fresa', hex: '#ff7ad9' },
  { id: 4, name: 'Mandarina', hex: '#ff9f43' },
  { id: 5, name: 'Limón', hex: '#ffe14d' },
  { id: 6, name: 'Grafito', hex: '#3b3f5c' },
  { id: 7, name: 'Blanco', hex: '#f4f6ff' },
  { id: 8, name: 'Lavanda', hex: '#a879ff' },
  { id: 9, name: 'Cian', hex: '#38e8ff' },
];

export const TOPPERS = [
  { id: 0, name: 'Ninguno' },
  { id: 1, name: 'Bombilla' },
  { id: 2, name: 'Estrella' },
  { id: 3, name: 'Corona' },
  { id: 4, name: 'Gorra' },
  { id: 5, name: 'Rayo' },
];

// ---------------------------------------------------------------------------
// Utilidades de geometría
// ---------------------------------------------------------------------------

/** @param {Rect} r @param {number} x @param {number} y */
export function pointInRect(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** @param {Rect} r @param {number} x @param {number} y */
export function pointInRectStrict(r, x, y) {
  return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
}

/** Punto dentro de algún piso (sin radio). */
export function isOnFloor(x, y) {
  for (const f of FLOORS) if (pointInRect(f, x, y)) return true;
  return false;
}

/** Círculo vs rectángulo. */
export function circleHitsRect(cx, cy, r, rect) {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/**
 * ¿Puede un jugador con centro (x,y) y radio r estar aquí?
 * @param {number} x @param {number} y @param {number} r
 * @param {string[]} [closedDoors] ids de puertas cerradas
 */
export function canStand(x, y, r = PLAYER_RADIUS, closedDoors = null) {
  if (x < 0 || y < 0 || x > MAP_WIDTH || y > MAP_HEIGHT) return false;
  // centro debe estar en un piso
  if (!isOnFloor(x, y)) return false;
  // prop obstáculos
  for (const p of PROPS) {
    if (circleHitsRect(x, y, r, p)) return false;
  }
  if (closedDoors) {
    for (const d of DOORS) {
      if (closedDoors.includes(d.id) && circleHitsRect(x, y, r, d)) return false;
    }
  }
  return true;
}

/** Deslizamiento por ejes: intenta mover dx/dy. Devuelve la nueva posición. */
export function moveWithCollision(x, y, dx, dy, r = PLAYER_RADIUS, closedDoors = null) {
  let nx = x;
  let ny = y;
  if (dx !== 0 && canStand(nx + dx, ny, r, closedDoors)) nx += dx;
  if (dy !== 0 && canStand(nx, ny + dy, r, closedDoors)) ny += dy;
  return { x: nx, y: ny, moved: nx !== x || ny !== y };
}

/** Sala donde está un punto (o null). */
export function roomAt(x, y) {
  for (const r of ROOMS) if (pointInRect(r.floor, x, y)) return r.id;
  return null;
}

export function terminalById(id) {
  return TERMINALS.find((t) => t.id === id) || null;
}

export function terminalOfRoom(roomId) {
  return TERMINALS.find((t) => t.room === roomId) || null;
}

/** Puntos de spawn en círculo alrededor del botón. */
export function spawnPoints(n) {
  const pts = [];
  const cx = 1350;
  const cy = 880;
  const rx = 250;
  const ry = 260;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
    let x = cx + Math.cos(a) * rx;
    let y = cy + Math.sin(a) * ry;
    // desplazar si choca con props
    let tries = 0;
    while (!canStand(x, y, PLAYER_RADIUS) && tries < 30) {
      x += 18;
      tries++;
    }
    pts.push({ x, y });
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Paredes (para dibujar y colisionar visualmente): segmentos fuera de cada piso
// ---------------------------------------------------------------------------

const SEG = 10;

function outsidePoint(edge, sx, sy, sw, sh) {
  switch (edge) {
    case 'top':
      return [sx + sw / 2, sy - 6];
    case 'bottom':
      return [sx + sw / 2, sy + sh + 6];
    case 'left':
      return [sx - 6, sy + sh / 2];
    default:
      return [sx + sw + 6, sy + sh / 2];
  }
}

function adjacentFloor(x, y, except) {
  for (const f of FLOORS) {
    if (f === except) continue;
    if (pointInRect(f, x, y)) return true;
  }
  return false;
}

/** Genera los rectángulos de pared (exteriores) del mapa. */
export function buildWalls() {
  /** @type {Rect[]} */
  const walls = [];
  const doorRects = DOORS;

  const inDoorGap = (x, y, w, h) =>
    doorRects.some((d) => !(x + w <= d.x || x >= d.x + d.w || y + h <= d.y || y >= d.y + d.h));

  for (const room of ROOMS) {
    const f = room.floor;
    // 4 bordes; en salas hay pared en todo el borde salvo la puerta.
    for (const edge of ['top', 'bottom', 'left', 'right']) {
      const horizontal = edge === 'top' || edge === 'bottom';
      const len = horizontal ? f.w : f.h;
      for (let s = 0; s < len; s += SEG) {
        const sl = Math.min(SEG, len - s);
        let sx, sy, sw, sh;
        if (edge === 'top') { sx = f.x + s; sy = f.y - WALL_T; sw = sl; sh = WALL_T; }
        else if (edge === 'bottom') { sx = f.x + s; sy = f.y + f.h; sw = sl; sh = WALL_T; }
        else if (edge === 'left') { sx = f.x - WALL_T; sy = f.y + s; sw = WALL_T; sh = sl; }
        else { sx = f.x + f.w; sy = f.y + s; sw = WALL_T; sh = sl; }
        if (inDoorGap(sx, sy, sw, sh)) continue;
        walls.push({ x: sx, y: sy, w: sw, h: sh });
      }
    }
  }

  // Pasillos: pared exterior solo donde no hay otro piso contiguo ni una puerta abierta.
  for (const c of CORRIDORS) {
    const f = c.floor;
    for (const edge of ['top', 'bottom', 'left', 'right']) {
      const horizontal = edge === 'top' || edge === 'bottom';
      const len = horizontal ? f.w : f.h;
      for (let s = 0; s < len; s += SEG) {
        const sl = Math.min(SEG, len - s);
        let sx, sy, sw, sh;
        if (edge === 'top') { sx = f.x + s; sy = f.y - WALL_T; sw = sl; sh = WALL_T; }
        else if (edge === 'bottom') { sx = f.x + s; sy = f.y + f.h; sw = sl; sh = WALL_T; }
        else if (edge === 'left') { sx = f.x - WALL_T; sy = f.y + s; sw = WALL_T; sh = sl; }
        else { sx = f.x + f.w; sy = f.y + s; sw = WALL_T; sh = sl; }
        const [ox, oy] = outsidePoint(edge, sx, sy, sw, sh);
        if (adjacentFloor(ox, oy, f)) continue; // hay piso al otro lado: la pared la pone esa sala
        walls.push({ x: sx, y: sy, w: sw, h: sh });
      }
    }
  }

  // Esquinas exteriores (pequeños postes)
  for (const f of FLOORS) {
    const corners = [
      [f.x, f.y],
      [f.x + f.w, f.y],
      [f.x, f.y + f.h],
      [f.x + f.w, f.y + f.h],
    ];
    for (const [cx, cy] of corners) {
      const ox = cx + (cx === f.x ? -6 : 6);
      const oy = cy + (cy === f.y ? -6 : 6);
      const fx = cx + (cx === f.x ? -WALL_T : 0);
      const fy = cy + (cy === f.y ? -WALL_T : 0);
      if (adjacentFloor(ox, oy, f)) continue;
      // evitar postes en el medio de una pared recta (solo esquinas exteriores)
      const insideX = pointInRect(f, fx + WALL_T / 2, fy + WALL_T / 2);
      if (insideX) continue;
      walls.push({ x: fx, y: fy, w: WALL_T, h: WALL_T });
    }
  }

  return walls;
}

/** Paredes del mapa (calculadas una vez). */
export const WALLS = buildWalls();
