// Protocolo compartido cliente/servidor. Los mensajes son JSON con campo `t` (tipo).
// El servidor es autoritativo para roles, respuestas, muertes, sabotajes, votos y victoria.

export const PROTOCOL_VERSION = 'glitch-c2-v2';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const TASKS_PER_PLAYER = 6; // una por sala

export const PHASES = {
  LOBBY: 'lobby',
  INTRO: 'intro',
  PLAYING: 'playing',
  MEETING: 'meeting',
  EJECTED: 'ejected',
  END: 'end',
};

export const ROLES = { CREW: 'crew', IMPOSTOR: 'impostor' };

export const DEFAULT_SETTINGS = {
  impostors: 0, // 0 = automático
  killCooldown: 25, // segundos
  discussionTime: 30,
  votingTime: 30,
  confirmEject: true,
  maxPlayers: MAX_PLAYERS,
};

export const LIMITS = {
  nameMax: 14,
  nameMin: 2,
  chatMax: 140,
  chatMinIntervalMs: 1200,
  msgPerSec: 60,
  maxMsgBytes: 4096,
  reconnectGraceMs: 60_000,
  roomIdleMs: 5 * 60_000,
};

export const KILL_RANGE = 115;
export const REPORT_RANGE = 160;
export const USE_RANGE = 135;
export const EMERGENCY_RANGE = 205;
export const VENT_RANGE = 95;

/** Genera código de sala de 5 caracteres sin caracteres ambiguos. */
export function genRoomCode(rnd = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += alphabet[Math.floor(rnd() * alphabet.length)];
  return s;
}

const BAD_WORDS = [
  'puta', 'puto', 'mierda', 'pendejo', 'pendeja', 'cabron', 'cabrón', 'gilipollas', 'joder', 'hostia',
  'fuck', 'shit', 'bitch', 'asshole', 'nigger', 'retrasado', 'retrasada', 'maricon', 'maricón', 'zorra',
];

/** Sanea nombre. Devuelve '' si no es válido. */
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  // quitar caracteres de control y etiquetas html
  let s = raw.replace(/[\u0000-\u001f\u007f<>\\]/g, '').replace(/\s+/g, ' ').trim();
  s = s.slice(0, LIMITS.nameMax);
  if (s.length < LIMITS.nameMin) return '';
  return s;
}

export function sanitizeChat(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').replace(/[ \t]+/g, ' ').trim();
  s = s.slice(0, LIMITS.chatMax);
  if (!s) return '';
  const low = s.toLowerCase();
  for (const w of BAD_WORDS) {
    if (low.includes(w)) return '*'.repeat(Math.min(6, s.length));
  }
  return s;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

export function isStr(v, max = 64) {
  return typeof v === 'string' && v.length <= max;
}

export function clampSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (!s || typeof s !== 'object') return out;
  if (Number.isInteger(s.impostors) && s.impostors >= 0 && s.impostors <= 2) out.impostors = s.impostors;
  if (isNum(s.killCooldown)) out.killCooldown = clamp(Math.round(s.killCooldown), 10, 60);
  if (isNum(s.discussionTime)) out.discussionTime = clamp(Math.round(s.discussionTime), 10, 120);
  if (isNum(s.votingTime)) out.votingTime = clamp(Math.round(s.votingTime), 15, 120);
  if (typeof s.confirmEject === 'boolean') out.confirmEject = s.confirmEject;
  out.maxPlayers = MAX_PLAYERS;
  return out;
}

/** Número de impostores según jugadores y ajuste. */
export function resolveImpostorCount(n, setting) {
  if (setting > 0) {
    // 2 impostores solo con 7+ jugadores; nunca más de n-3
    if (setting === 2 && n < 7) return 1;
    return clamp(setting, 1, Math.max(1, Math.floor((n - 1) / 3)));
  }
  return n >= 7 ? 2 : 1;
}
