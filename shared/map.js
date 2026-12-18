// Datos compartidos del mapa de la Estación. Usado por el cliente (dibujo, colisión) y el servidor (validación).
// La geometría se define sobre la imagen del mapa (shared/mapdata.js) y aquí se escala a coordenadas de mundo.
// La colisión usa una rejilla de celdas caminables generada a partir de los polígonos de suelo y los muebles:
// cliente y servidor generan exactamente la misma rejilla, así que nunca discrepan sobre dónde hay pared.

import {
  IMAGE_W, IMAGE_H, SCALE, FLOOR_SHAPES, OBSTACLES, TERMINAL_POINTS, EMERGENCY_POINT,
  FIX_POINTS_IMG, VENT_POINTS, DOOR_RECTS, SPAWN_CENTER,
} from './mapdata.js';

export const MAP_IMAGE = '/assets/map/station.png';
export const MAP_SCALE = SCALE;
export const MAP_WIDTH = IMAGE_W * SCALE;
export const MAP_HEIGHT = IMAGE_H * SCALE;
/** Radio de colisión de los pies del jugador (mundo). */
export const PLAYER_RADIUS = 15;

const S = SCALE;
const sp = (p) => [p[0] * S, p[1] * S];

/** Salas con tarea: el orden es el del banco de preguntas. */
const ROOM_INFO = {
  hub: { name: 'Muelle de Tripulación', short: 'Muelle', subject: 'Fundamentos de la web', color: '#19f0ff' },
  html: { name: 'Laboratorio HTML', short: 'HTML', subject: 'Estructura y etiquetas HTML5', color: '#ff9f43' },
  css: { name: 'Estudio CSS', short: 'CSS', subject: 'Estilos, maquetación y responsive', color: '#38e8ff' },
  js: { name: 'Núcleo JavaScript', short: 'JS', subject: 'Programación, DOM y eventos', color: '#ffe14d' },
  a11y: { name: 'Módulo Accesibilidad', short: 'A11Y', subject: 'Accesibilidad y usabilidad web', color: '#a879ff' },
  pub: { name: 'Torre de Publicación', short: 'Publicación', subject: 'Alojamiento, dominio y despliegue', color: '#ff4d6d' },
};

/** Todas las zonas (salas y pasillos) escaladas al mundo. */
export const AREAS = FLOOR_SHAPES.map((s) => {
  const poly = s.poly.map(sp);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const bbox = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  return { id: s.id, room: s.room, name: s.area, poly, bbox, cx: bbox.x + bbox.w / 2, cy: bbox.y + bbox.h / 2 };
});

export const ROOMS = Object.keys(ROOM_INFO).map((id) => {
  const a = AREAS.find((x) => x.id === id);
  return { id, ...ROOM_INFO[id], accent: ROOM_INFO[id].color, floor: a.bbox, poly: a.poly, task: true };
});
export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
export const ROOM_ORDER = ROOMS.map((r) => r.id);

/** Compuertas (se cierran con el sabotaje de compuertas). */
export const DOORS = DOOR_RECTS.map((d) => ({
  id: d.id, room: d.room, orient: d.w > d.h ? 'h' : 'v', x: d.x * S, y: d.y * S, w: d.w * S, h: d.h * S,
}));

export const TERMINALS = TERMINAL_POINTS.map((t) => ({ ...t, kind: 'console', x: t.x * S, y: t.y * S }));
export const EMERGENCY = { x: EMERGENCY_POINT.x * S, y: EMERGENCY_POINT.y * S, r: EMERGENCY_POINT.r * S };
export const FIX_POINTS = Object.fromEntries(Object.entries(FIX_POINTS_IMG).map(([k, f]) => [k, { ...f, x: f.x * S, y: f.y * S }]));
export const VENTS = VENT_POINTS.map((v) => ({ id: v.id, x: v.x * S, y: v.y * S, room: v.area, area: v.area }));

/** Colores de tripulantes: mismo orden que las filas de la hoja de héroes. */
export const COLORS = [
  { id: 0, name: 'Naranja HTML', hex: '#ff7a1a' },
  { id: 1, name: 'Violeta Estilo', hex: '#9b5cf0' },
  { id: 2, name: 'Amarillo Script', hex: '#ffc928' },
  { id: 3, name: 'Azul Nube', hex: '#2f6fe0' },
  { id: 4, name: 'Petróleo Firewall', hex: '#1f6f86' },
  { id: 5, name: 'Verde Debug', hex: '#5ccf3a' },
  { id: 6, name: 'Rosa Píxel', hex: '#f04fa8' },
  { id: 7, name: 'Blanco Lienzo', hex: '#eef1f7' },
  { id: 8, name: 'Rojo Error', hex: '#e8344a' },
  { id: 9, name: 'Cian Cable', hex: '#2ec9e6' },
];

/** Accesorios (mismo orden que la hoja de accesorios). */
export const TOPPERS = [
  { id: 0, name: 'Diadema de código' },
  { id: 1, name: 'Boina de estilos' },
  { id: 2, name: 'Cascos cursor' },
  { id: 3, name: 'Mini bug bot' },
  { id: 4, name: 'Gorra firewall' },
  { id: 5, name: 'Post-it 404' },
];

// ---------------------------------------------------------------------------
// Geometría básica
// ---------------------------------------------------------------------------

export function pointInRect(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function pointInPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function circleHitsRect(cx, cy, r, rect) {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

// ---------------------------------------------------------------------------
// Rejilla caminable
// ---------------------------------------------------------------------------

/** Tamaño de celda de la rejilla (mundo). */
export const CELL = 6;
export const GRID_W = Math.ceil(MAP_WIDTH / CELL);
export const GRID_H = Math.ceil(MAP_HEIGHT / CELL);

function buildGrid() {
  const g = new Uint8Array(GRID_W * GRID_H);
  for (const a of AREAS) {
    const x0 = Math.max(0, Math.floor(a.bbox.x / CELL));
    const y0 = Math.max(0, Math.floor(a.bbox.y / CELL));
    const x1 = Math.min(GRID_W - 1, Math.ceil((a.bbox.x + a.bbox.w) / CELL));
    const y1 = Math.min(GRID_H - 1, Math.ceil((a.bbox.y + a.bbox.h) / CELL));
    for (let gy = y0; gy <= y1; gy++) {
      const cy = gy * CELL + CELL / 2;
      for (let gx = x0; gx <= x1; gx++) {
        if (g[gy * GRID_W + gx]) continue;
        if (pointInPoly(a.poly, gx * CELL + CELL / 2, cy)) g[gy * GRID_W + gx] = 1;
      }
    }
  }
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') {
      const cx = o.x * S;
      const cy = o.y * S;
      const r = o.r * S;
      for (let gy = Math.floor((cy - r) / CELL); gy <= Math.ceil((cy + r) / CELL); gy++) {
        for (let gx = Math.floor((cx - r) / CELL); gx <= Math.ceil((cx + r) / CELL); gx++) {
          if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) continue;
          const dx = gx * CELL + CELL / 2 - cx;
          const dy = gy * CELL + CELL / 2 - cy;
          if (dx * dx + dy * dy <= r * r) g[gy * GRID_W + gx] = 0;
        }
      }
    } else {
      const rx0 = Math.floor((o.x * S) / CELL);
      const ry0 = Math.floor((o.y * S) / CELL);
      const rx1 = Math.ceil(((o.x + o.w) * S) / CELL);
      const ry1 = Math.ceil(((o.y + o.h) * S) / CELL);
      for (let gy = ry0; gy < ry1; gy++) {
        for (let gx = rx0; gx < rx1; gx++) {
          if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) continue;
          g[gy * GRID_W + gx] = 0;
        }
      }
    }
  }
  return g;
}

export const WALK_GRID = buildGrid();

/** ¿La celda que contiene (x,y) es suelo libre? */
export function isWalkable(x, y) {
  if (x < 0 || y < 0 || x >= MAP_WIDTH || y >= MAP_HEIGHT) return false;
  return WALK_GRID[Math.floor(y / CELL) * GRID_W + Math.floor(x / CELL)] === 1;
}

/** Punto dentro de algún suelo (sin radio). Compatibilidad. */
export function isOnFloor(x, y) {
  return isWalkable(x, y);
}

const RING = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)]);

/**
 * ¿Puede un jugador con pies en (x,y) y radio r estar aquí?
 * @param {string[]|null} [closedDoors] ids de compuertas cerradas
 */
export function canStand(x, y, r = PLAYER_RADIUS, closedDoors = null) {
  if (!isWalkable(x, y)) return false;
  for (const [cx, cy] of RING) {
    if (!isWalkable(x + cx * r, y + cy * r * 0.7)) return false;
  }
  if (closedDoors && closedDoors.length) {
    for (const d of DOORS) {
      if (closedDoors.includes(d.id) && circleHitsRect(x, y, r, d)) return false;
    }
  }
  return true;
}

/**
 * Movimiento con colisión: sub-pasos (no atraviesa paredes aunque vaya rápido),
 * deslizamiento por ejes y "asistencia de esquina" (si chocas contra el canto de una
 * puerta te empuja suavemente hacia el hueco, como en Among Us).
 */
export function moveWithCollision(x, y, dx, dy, r = PLAYER_RADIUS, closedDoors = null) {
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return { x, y, moved: false, blockedX: false, blockedY: false };
  const steps = Math.max(1, Math.ceil(dist / 4));
  const sx = dx / steps;
  const sy = dy / steps;
  let nx = x;
  let ny = y;
  let blockedX = false;
  let blockedY = false;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && sy !== 0 && canStand(nx + sx, ny + sy, r, closedDoors)) { nx += sx; ny += sy; continue; }
    let movedStep = false;
    if (sx !== 0) {
      if (canStand(nx + sx, ny, r, closedDoors)) { nx += sx; movedStep = true; } else blockedX = true;
    }
    if (sy !== 0) {
      if (canStand(nx, ny + sy, r, closedDoors)) { ny += sy; movedStep = true; } else blockedY = true;
    }
    if (!movedStep) {
      // asistencia de esquina: probar a deslizar en perpendicular hacia el lado libre
      const len = Math.hypot(sx, sy) || 1;
      const ux = sx / len;
      const uy = sy / len;
      let nudged = false;
      for (const off of [3, 6, 9, 12, 15, 18]) {
        for (const sgn of [1, -1]) {
          const px = -uy * sgn;
          const py = ux * sgn;
          // ¿hay hueco más adelante si me desplazo `off` en perpendicular?
          if (canStand(nx + px * off + sx * 2, ny + py * off + sy * 2, r, closedDoors)) {
            const tx = nx + px * Math.min(len, 2.5);
            const ty = ny + py * Math.min(len, 2.5);
            if (canStand(tx, ty, r, closedDoors)) { nx = tx; ny = ty; nudged = true; }
            break;
          }
        }
        if (nudged) break;
      }
      if (!nudged) break;
    }
  }
  return { x: nx, y: ny, moved: nx !== x || ny !== y, blockedX, blockedY };
}

/** Sala con tarea donde está un punto (o null). */
export function roomAt(x, y) {
  for (const r of ROOMS) if (pointInRect(r.floor, x, y) && pointInPoly(r.poly, x, y)) return r.id;
  return null;
}

/** Nombre de la zona (sala o pasillo) donde está un punto. */
export function areaAt(x, y) {
  for (const a of AREAS) if (pointInRect(a.bbox, x, y) && pointInPoly(a.poly, x, y)) return a;
  return null;
}

export function terminalById(id) {
  return TERMINALS.find((t) => t.id === id) || null;
}

export function terminalOfRoom(roomId) {
  return TERMINALS.find((t) => t.room === roomId) || null;
}

/** Busca el punto caminable más cercano (espiral). */
export function nearestStandable(x, y, r = PLAYER_RADIUS, maxR = 400) {
  if (canStand(x, y, r)) return { x, y };
  for (let rad = 6; rad <= maxR; rad += 6) {
    const n = Math.max(8, Math.floor(rad / 4));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (canStand(px, py, r)) return { x: px, y: py };
    }
  }
  return { x, y };
}

/** Puntos de aparición en anillo alrededor de la mesa de emergencia del Muelle. */
export function spawnPoints(n) {
  const pts = [];
  const cx = SPAWN_CENTER.x * S;
  const cy = SPAWN_CENTER.y * S;
  const rx = SPAWN_CENTER.rx * S;
  const ry = SPAWN_CENTER.ry * S;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
    pts.push(nearestStandable(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return pts;
}

/** Compatibilidad: ya no se generan paredes rectangulares (la colisión va por rejilla). */
export const WALLS = [];
export const PROPS = [];
