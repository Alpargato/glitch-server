import type { Profile } from '../types';

export interface Settings {
  serverUrl: string;
  sfx: number; // 0..1
  music: number; // 0..1
  profile: Profile;
}

const KEY = 'glitchc2.settings.v1';

const DEFAULT_SETTINGS: Settings = {
  serverUrl: 'wss://glitch-server-kkmo.onrender.com',
  sfx: 0.7,
  music: 0.35,
  profile: { name: '', color: -1, topper: 0 },
};

export function loadSettings(): Settings {
  let s: Settings = { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile } };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      s = {
        ...s,
        ...p,
        profile: { ...s.profile, ...(p.profile || {}) },
      };
    }
  } catch { /* ignorar */ }
  // Migración de versiones anteriores: conservar la partida conectada al servidor actual.
  if (/^wss?:\/\/glitch-a-bordo-c2\.onrender\.com$/i.test(s.serverUrl)) {
    s.serverUrl = DEFAULT_SETTINGS.serverUrl;
    saveSettings(s);
  }
  // Si el juego se sirve desde el propio servidor de partidas (Render), se usa ese mismo host.
  if (/\.onrender\.com$/i.test(location.hostname) && location.protocol === 'https:') {
    s.serverUrl = `wss://${location.host}`;
  }
  // ?server=wss://... sobreescribe (útil para pruebas y enlaces)
  const q = new URLSearchParams(location.search).get('server');
  if (q) s.serverUrl = normalizeServerUrl(q);
  return s;
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignorar */ }
}

/** Convierte https://host o host en wss://host. Acepta rutas. */
export function normalizeServerUrl(raw: string): string {
  let s = (raw || '').trim();
  if (!s) return '';
  if (!/^(wss?|https?):\/\//i.test(s)) s = 'wss://' + s;
  try {
    const u = new URL(s);
    let proto = u.protocol;
    if (proto === 'https:') proto = 'wss:';
    if (proto === 'http:') proto = 'ws:';
    const port = u.port ? ':' + u.port : '';
    let path = u.pathname === '/' ? '' : u.pathname;
    path = path.replace(/\/+$/, '');
    return `${proto}//${u.host}${path}`;
  } catch {
    return '';
  }
}

export function isSecureLocal(url: string): boolean {
  return /^wss?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);
}

// Token de asiento: por pestaña, para que dos pestañas no compartan asiento.
const TOKEN_KEY = 'glitchc2.token';
export function loadToken(): string {
  try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function saveToken(t: string | null) {
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, t);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* ignorar */ }
}

// Código de sala en el hash para compartir enlaces
export function roomFromHash(): string {
  const m = location.hash.match(/room=([A-Z0-9]{4,8})/i);
  return m ? m[1].toUpperCase() : '';
}
export function setRoomHash(code: string) {
  try {
    history.replaceState(null, '', code ? `#room=${code}` : location.pathname + location.search);
  } catch { /* ignorar */ }
}
