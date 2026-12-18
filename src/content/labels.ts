// Textos y metadatos de contenido (español).
export const GAME_TITLE = 'GLITCH A BORDO';
export const GAME_SUBTITLE = 'PROTOCOLO C2';
export const GAME_TAGLINE = 'Seis salas. Seis pruebas. Un impostor.';

export interface RoomMeta {
  id: string;
  name: string;
  short: string;
  subject: string;
  icon: string;
  hint: string;
  color: string;
}

export const ROOM_META: RoomMeta[] = [
  { id: 'hub', name: 'Muelle de Tripulación', short: 'Muelle', subject: 'Fundamentos de la web', icon: '◎', hint: 'Cliente-servidor, HTTP, URL, DNS, W3C, formatos y estructura de proyecto.', color: '#19f0ff' },
  { id: 'html', name: 'Laboratorio HTML', short: 'HTML', subject: 'Estructura y etiquetas HTML5', icon: '</>', hint: 'Etiquetas semánticas, formularios, enlaces, listas, imágenes y accesibilidad básica.', color: '#ff9f43' },
  { id: 'css', name: 'Estudio CSS', short: 'CSS', subject: 'Estilos, maquetación y responsive', icon: '{ }', hint: 'Selectores, especificidad, box model, Flexbox, Grid, unidades y media queries.', color: '#38e8ff' },
  { id: 'js', name: 'Núcleo JavaScript', short: 'JS', subject: 'Programación, DOM y eventos', icon: '( )', hint: 'DOM, eventos, variables, arrays, JSON, fetch, async, localStorage y jQuery.', color: '#ffe14d' },
  { id: 'a11y', name: 'Módulo Accesibilidad', short: 'A11Y', subject: 'Accesibilidad y usabilidad web', icon: '◉', hint: 'WCAG, ARIA, contraste, alt, teclado, lectores de pantalla, usabilidad y Lighthouse.', color: '#a879ff' },
  { id: 'pub', name: 'Torre de Publicación', short: 'Publicación', subject: 'Alojamiento, dominio y despliegue', icon: '➤', hint: 'Hosting, DNS, HTTPS, FTP/SFTP, validación W3C, SEO, robots.txt y sitemap.', color: '#ff4d6d' },
];

export const ROOM_BY_ID: Record<string, RoomMeta> = Object.fromEntries(ROOM_META.map((r) => [r.id, r]));

export const QUICK_CHAT = [
  'Hola',
  'Sí',
  'No',
  '¿Dónde estabas?',
  'Te vi cerca de un cuerpo',
  'Soy inocente',
  'Votad a…',
  '¡Rápido, hace falta ayuda!',
  'Estoy haciendo tareas',
  'Salta el voto',
];

export const CONTROLS = [
  ['W A S D / Flechas', 'Moverse'],
  ['E', 'Usar terminal / reparar / botón de emergencia'],
  ['R', 'Reportar un cuerpo'],
  ['Q', 'Matar (solo impostor)'],
  ['V', 'Respiradero (solo impostor)'],
  ['F', 'Sabotaje (solo impostor)'],
  ['M', 'Mapa'],
  ['Enter', 'Chat de reunión / lobby'],
  ['Esc', 'Cerrar ventana'],
];

export const HOW_TO = [
  {
    title: '1. Elige tu rol',
    text: 'Al empezar la partida aparece una tarjeta con tu rol. La mayoría sois TRIPULACIÓN; uno o dos sois EL GLITCH. Los demás no saben quién es.',
  },
  {
    title: '2. Tripulación: completa las tareas',
    text: 'Ve a cada una de las 6 salas y usa su terminal. En cada terminal hay una pregunta de Confección de páginas web (CP2). Si aciertas, la tarea queda completada. Si fallas, te explico el porqué y puedes reintentarlo a los pocos segundos.',
  },
  {
    title: '3. El Glitch: elimina y disimula',
    text: 'Como impostor puedes eliminar a un tripulante cercano (Q), usar respiraderos (V) para aparecer en otra sala y sabotear: apagar luces, provocar una alarma de reactor o cerrar compuertas (F). Tus tareas son falsas: practica las preguntas, pero no cuentan.',
  },
  {
    title: '4. Reporta y debate',
    text: 'Si encuentras un cuerpo, pulsa R para reunir a todos. Hay un botón de emergencia en el Muelle (1 uso por jugador). Durante la reunión todos pueden hablar y votar. Gana la mayoría; si hay empate o gana "saltar", nadie es expulsado.',
  },
  {
    title: '5. Cómo se gana',
    text: 'La TRIPULACIÓN gana si completa todas las tareas o expulsa a todos los Glitch. EL GLITCH gana si elimina a tantos que los vivos se igualan o si el reactor explota sin repararse. Los eliminados se convierten en fantasmas: siguen aprendiendo y completan tareas.',
  },
];

export const TIPS = [
  'Un h1 por página y jerarquía ordenada: h2, h3… sin saltar niveles.',
  'Alt vacío (alt="") solo para imágenes decorativas.',
  'Contraste mínimo AA: 4,5:1 para texto normal.',
  'class puede repetirse; id debe ser único y pesa más en especificidad.',
  'box-sizing: border-box incluye padding y borde en width/height.',
  'rem se basa en el tamaño de fuente del elemento raíz.',
  'map() devuelve un array nuevo; forEach no devuelve nada.',
  'preventDefault() cancela el comportamiento por defecto; stopPropagation() detiene la propagación.',
  'localStorage persiste; sessionStorage dura solo la pestaña.',
  'JSON.parse() texto → objeto; JSON.stringify() objeto → texto.',
  'HTTPS = HTTP cifrado con TLS/SSL.',
  'SFTP cifra las transferencias; FTP no.',
  'robots.txt dice qué no rastrear; sitemap.xml lista qué indexar.',
  'Minificar CSS y JS reduce el peso de la web en producción.',
];
