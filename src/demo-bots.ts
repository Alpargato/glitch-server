import { PROTOCOL_VERSION } from '../shared/protocol.js';
import type { App } from './app/app';

// Demo offline-asistida: el jugador entra en una sala real junto a tres clientes bot.
// No se activa en la versión normal; solo con ?demo=1.
type Bot = { name: string; color: number; topper: number; ws: WebSocket | null; joined: boolean; ready: boolean };

const BOT_PROFILES: Omit<Bot, 'ws' | 'joined' | 'ready'>[] = [
  { name: 'NOVA-BOT', color: 1, topper: 1 },
  { name: 'PIXEL-BOT', color: 2, topper: 2 },
  { name: 'BYTE-BOT', color: 3, topper: 3 },
];

function send(ws: WebSocket, msg: any) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function banner(text: string) {
  const el = document.createElement('div');
  el.className = 'demo-banner';
  el.textContent = text;
  document.body.appendChild(el);
}

export function startDemoBots(app: App) {
  banner('DEMO · 3 bots conectados · partida de prueba');
  let roomCode = '';
  let started = false;
  const bots: Bot[] = BOT_PROFILES.map((p) => ({ ...p, ws: null, joined: false, ready: false }));

  const openBot = (bot: Bot) => {
    if (!roomCode || bot.ws) return;
    const ws = new WebSocket(app.settings.serverUrl);
    bot.ws = ws;
    ws.onopen = () => send(ws, {
      t: 'hello', v: PROTOCOL_VERSION, name: bot.name, color: bot.color, topper: bot.topper,
    });
    ws.onmessage = (ev) => {
      let msg: any;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;
      if (msg.t === 'hello_ok' && !bot.joined) {
        bot.joined = true;
        send(ws, { t: 'join_room', code: roomCode, name: bot.name, color: bot.color, topper: bot.topper });
      } else if (msg.t === 'room_state' && msg.phase === 'lobby' && !bot.ready) {
        bot.ready = true;
        send(ws, { t: 'set_ready', ready: true });
      } else if (msg.t === 'ping') {
        send(ws, { t: 'pong', t0: msg.t0 });
      }
    };
    ws.onclose = () => { bot.ws = null; bot.joined = false; };
  };

  const tick = window.setInterval(() => {
    if (!roomCode && app.state?.phase === 'lobby' && app.code) {
      roomCode = app.code;
      bots.forEach(openBot);
    }
    const state = app.state;
    if (state?.phase === 'lobby') {
      const me = state.players.find((p) => p.id === app.selfId);
      if (me && !me.ready) app.setReady(true);
    }
    if (!started && state?.phase === 'lobby' && state.players.length >= 4 && state.players.every((p) => p.ready)) {
      started = true;
      // El usuario crea la sala y por tanto conserva el control de anfitrión.
      window.setTimeout(() => app.startGame(), 900);
    }
    if (started && (state?.phase === 'end' || !state)) {
      window.clearInterval(tick);
      bots.forEach((b) => { try { b.ws?.close(); } catch { /* noop */ } });
    }
  }, 350);

  // Perfil y sala se preparan automáticamente: basta con abrir el lanzador.
  window.setTimeout(() => {
    app.applyProfile({ ...app.settings.profile, name: 'DEMO-JUGADOR', color: 0, topper: 0 });
    app.createRoom();
  }, 700);
}
