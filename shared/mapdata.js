// Geometría de la Estación Protocolo C2 sobre la imagen del mapa (mapa1trans.png, 1344 x 756).
// TODAS las coordenadas de este archivo están en píxeles de la IMAGEN; shared/map.js las escala al mundo.
// Lo usan cliente (dibujo, colisión, minimapa) y servidor (validación), así que ambos ven las mismas paredes.

export const IMAGE_W = 1344;
export const IMAGE_H = 756;
/** Escala imagen → mundo. */
export const SCALE = 3;

/**
 * Suelo caminable: unión de polígonos (salas y pasillos).
 * `room` = id de sala con tarea (hub/html/css/js/a11y/pub) o null.
 * `area` = nombre visible de la zona.
 */
export const FLOOR_SHAPES = [
  // --- Salas con tarea -----------------------------------------------------------
  { id: 'hub', room: 'hub', area: 'Muelle de Tripulación',
    poly: [[645, 80], [835, 80], [895, 135], [895, 287], [835, 345], [645, 345], [583, 287], [583, 135]] },
  { id: 'html', room: 'html', area: 'Laboratorio HTML',
    poly: [[325, 293], [378, 293], [397, 312], [397, 452], [322, 452], [304, 432], [304, 312]] },
  { id: 'css', room: 'css', area: 'Estudio CSS',
    poly: [[963, 146], [1043, 146], [1098, 198], [1098, 252], [963, 252]] },
  { id: 'js', room: 'js', area: 'Núcleo JavaScript',
    poly: [[810, 428], [950, 428], [950, 516], [810, 516]] },
  { id: 'a11y', room: 'a11y', area: 'Módulo Accesibilidad',
    poly: [[818, 614], [930, 614], [950, 634], [950, 708], [930, 726], [818, 726], [800, 708], [800, 634]] },
  { id: 'pub', room: 'pub', area: 'Torre de Publicación',
    poly: [[441, 430], [586, 430], [586, 520], [552, 574], [441, 574]] },
  // --- Zonas sin tarea --------------------------------------------------------------
  { id: 'bridge', room: null, area: 'Puente de Mando',
    poly: [[183, 180], [312, 180], [312, 262], [183, 262]] },
  { id: 'comms', room: null, area: 'Comunicaciones',
    poly: [[420, 112], [544, 112], [544, 160], [420, 160]] },
  { id: 'grid', room: null, area: 'Sala de Maquetación',
    poly: [[429, 253], [557, 253], [557, 313], [588, 368], [583, 390], [446, 390], [429, 370]] },
  { id: 'lab', room: null, area: 'Laboratorio de Pruebas',
    poly: [[62, 300], [100, 270], [142, 270], [182, 300], [182, 444], [62, 444]] },
  { id: 'storage', room: null, area: 'Almacén de Assets',
    poly: [[179, 496], [317, 496], [317, 624], [196, 624], [179, 606]] },
  { id: 'network', room: null, area: 'Sala de Redes (Reactor)',
    poly: [[625, 522], [745, 522], [776, 552], [776, 680], [742, 712], [628, 712], [593, 680], [593, 552]] },
  { id: 'electric', room: null, area: 'Sala Eléctrica',
    poly: [[972, 522], [1099, 522], [1099, 600], [1063, 640], [972, 640]] },
  { id: 'security', room: null, area: 'Cámaras',
    poly: [[889, 302], [982, 302], [982, 377], [889, 377]] },
  { id: 'nav', room: null, area: 'Navegación',
    poly: [[1188, 344], [1268, 344], [1285, 362], [1285, 420], [1262, 444], [1188, 444]] },
  // --- Pasillos ------------------------------------------------------------------
  { id: 'c-top', room: null, area: 'Pasillo norte', poly: rect(305, 187, 590, 216) },
  { id: 'c-comms', room: null, area: 'Pasillo norte', poly: rect(441, 150, 505, 195) },
  { id: 'c-grid', room: null, area: 'Pasillo norte', poly: rect(466, 205, 505, 258) },
  { id: 'c-west', room: null, area: 'Pasillo oeste', poly: rect(229, 255, 262, 502) },
  { id: 'c-west-h', room: null, area: 'Pasillo oeste', poly: rect(176, 362, 308, 396) },
  { id: 'c-sw1', room: null, area: 'Pasillo sur', poly: rect(312, 524, 405, 580) },
  { id: 'c-sw2', room: null, area: 'Pasillo sur', poly: rect(366, 572, 405, 664) },
  { id: 'c-south', room: null, area: 'Pasillo sur', poly: rect(366, 628, 598, 662) },
  { id: 'c-servers', room: null, area: 'Pasillo sur', poly: rect(453, 566, 488, 636) },
  { id: 'c-hub-s', room: null, area: 'Pasillo central', poly: rect(701, 336, 738, 530) },
  { id: 'c-hub-js', room: null, area: 'Pasillo central', poly: rect(735, 450, 815, 480) },
  { id: 'c-east', room: null, area: 'Pasillo este', poly: rect(888, 188, 968, 220) },
  { id: 'c-css-s', room: null, area: 'Pasillo este', poly: rect(1013, 245, 1057, 528) },
  { id: 'c-sec', room: null, area: 'Pasillo este', poly: rect(975, 320, 1015, 362) },
  { id: 'c-nav', room: null, area: 'Pasillo este', poly: rect(1050, 322, 1195, 360) },
  { id: 'c-nav2', room: null, area: 'Pasillo este', poly: rect(1055, 358, 1178, 418) },
  { id: 'c-se', room: null, area: 'Pasillo sureste', poly: rect(770, 566, 980, 600) },
  { id: 'c-a11y', room: null, area: 'Pasillo sureste', poly: rect(855, 592, 890, 620) },
];

function rect(x0, y0, x1, y1) {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** Obstáculos (muebles) dentro del suelo. kind: 'rect' {x,y,w,h} o 'circle' {x,y,r}. */
export const OBSTACLES = [
  // Muelle (cafetería)
  { kind: 'circle', x: 737, y: 210, r: 47, id: 'emergency-table' },
  { kind: 'rect', x: 633, y: 120, w: 60, h: 44 },
  { kind: 'rect', x: 783, y: 120, w: 58, h: 44 },
  { kind: 'rect', x: 633, y: 258, w: 60, h: 46 },
  { kind: 'rect', x: 783, y: 258, w: 60, h: 46 },
  { kind: 'rect', x: 695, y: 78, w: 84, h: 26 },
  { kind: 'rect', x: 600, y: 78, w: 40, h: 50 },
  { kind: 'rect', x: 832, y: 80, w: 60, h: 66 },
  // Núcleo JS (taller)
  { kind: 'rect', x: 836, y: 428, w: 56, h: 34 },
  { kind: 'rect', x: 930, y: 446, w: 22, h: 50 },
  { kind: 'rect', x: 812, y: 498, w: 82, h: 20 },
  // Servidores
  { kind: 'rect', x: 444, y: 450, w: 72, h: 30 },
  { kind: 'rect', x: 444, y: 505, w: 72, h: 30 },
  // Estudio CSS
  { kind: 'rect', x: 963, y: 210, w: 40, h: 26 },
  // Almacén (cajas)
  { kind: 'rect', x: 179, y: 498, w: 40, h: 64 },
  { kind: 'rect', x: 270, y: 498, w: 44, h: 30 },
  { kind: 'rect', x: 182, y: 574, w: 48, h: 42 },
  { kind: 'rect', x: 270, y: 590, w: 40, h: 34 },
  // Laboratorio
  { kind: 'rect', x: 100, y: 404, w: 40, h: 40 },
  // Navegación
  { kind: 'rect', x: 1196, y: 400, w: 50, h: 26 },
  // Sala de Redes
  { kind: 'rect', x: 643, y: 696, w: 84, h: 18 },
];

/** Terminales (una por sala con tarea). Coordenadas = donde se interactúa. */
export const TERMINAL_POINTS = [
  { id: 't-hub', room: 'hub', x: 737, y: 114, label: 'Barra de Fundamentos' },
  { id: 't-html', room: 'html', x: 352, y: 410, label: 'Formulario HTML' },
  { id: 't-css', room: 'css', x: 1020, y: 160, label: 'Paleta CSS' },
  { id: 't-js', room: 'js', x: 864, y: 476, label: 'Depurador JS' },
  { id: 't-a11y', room: 'a11y', x: 905, y: 690, label: 'Escáner de accesibilidad' },
  { id: 't-pub', room: 'pub', x: 560, y: 470, label: 'Nube de despliegue' },
];

/** Botón de emergencia: en el centro de la mesa redonda del Muelle. */
export const EMERGENCY_POINT = { x: 737, y: 210, r: 22 };

/** Puntos de reparación de sabotajes. */
export const FIX_POINTS_IMG = {
  lights: { id: 'fix-lights', kind: 'lights', x: 1080, y: 548, room: 'electric', label: 'Cuadro eléctrico' },
  reactorA: { id: 'fix-reactorA', kind: 'reactor', x: 608, y: 590, room: 'network', label: 'Consola del reactor A' },
  reactorB: { id: 'fix-reactorB', kind: 'reactor', x: 762, y: 640, room: 'network', label: 'Consola del reactor B' },
};

/** Respiraderos (solo el Glitch). Conectados en red: desde uno se puede saltar a cualquiera. */
export const VENT_POINTS = [
  { id: 'v-bridge', x: 200, y: 245, area: 'Puente de Mando' },
  { id: 'v-lab', x: 160, y: 315, area: 'Laboratorio de Pruebas' },
  { id: 'v-storage', x: 300, y: 545, area: 'Almacén de Assets' },
  { id: 'v-grid', x: 540, y: 270, area: 'Sala de Maquetación' },
  { id: 'v-hub', x: 610, y: 290, area: 'Muelle de Tripulación' },
  { id: 'v-network', x: 700, y: 560, area: 'Sala de Redes' },
  { id: 'v-electric', x: 990, y: 625, area: 'Sala Eléctrica' },
  { id: 'v-nav', x: 1268, y: 380, area: 'Navegación' },
  { id: 'v-css', x: 1080, y: 240, area: 'Estudio CSS' },
];

/** Compuertas de cada sala con tarea (rectángulos que se bloquean en el sabotaje de compuertas). */
export const DOOR_RECTS = [
  { id: 'hub-w', room: 'hub', x: 576, y: 184, w: 12, h: 36 },
  { id: 'hub-e', room: 'hub', x: 890, y: 184, w: 12, h: 40 },
  { id: 'hub-s', room: 'hub', x: 698, y: 342, w: 44, h: 10 },
  { id: 'html', room: 'html', x: 298, y: 360, w: 12, h: 38 },
  { id: 'css', room: 'css', x: 1009, y: 248, w: 52, h: 10 },
  { id: 'js', room: 'js', x: 803, y: 446, w: 12, h: 38 },
  { id: 'a11y', room: 'a11y', x: 851, y: 606, w: 43, h: 10 },
  { id: 'pub', room: 'pub', x: 449, y: 570, w: 43, h: 10 },
];

/** Punto de reunión / aparición alrededor de la mesa del Muelle. */
export const SPAWN_CENTER = { x: 737, y: 210, rx: 82, ry: 78 };
