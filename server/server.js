// Servidor de juego Glitch a Bordo: Protocolo C2.
// Node.js + ws, estado en memoria. Pensado para el plan gratuito de Render (Web Service).
// Variables de entorno:
//   PORT             puerto (Render lo asigna)
//   ALLOWED_ORIGINS  lista separada por comas de orígenes permitidos (opcional; vacío = cualquiera)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { PROTOCOL_VERSION, LIMITS, genRoomCode, sanitizeName, PHASES } from '../shared/protocol.js';
import { Room, makeId } from './game.js';

const PORT = Number(process.env.PORT || 8080);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_ROOMS = 200;
const MAX_CONNECTIONS = 500;

/** @type {Map<string, Room>} */
const rooms = new Map();
/** @type {Map<string, WebSocket>} seatId -> socket */
const seatSockets = new Map();

function makeIo(code) {
  return {
    send(seatId, msg) {
      const ws = seatSockets.get(seatId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    },
  };
}

function createRoom() {
  if (rooms.size >= MAX_ROOMS) return null;
  let code = genRoomCode();
  let tries = 0;
  while (rooms.has(code) && tries < 20) { code = genRoomCode(); tries++; }
  if (rooms.has(code)) return null;
  const room = new Room(code, makeIo(code));
  rooms.set(code, room);
  return room;
}

// ------------------------------------------------------------------ HTTP (juego + salud)
// Si existe la carpeta dist/ (build del cliente), el propio servidor sirve el juego:
// https://<servicio>.onrender.com abre el juego y se conecta por wss:// al mismo host.
const DIST_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const HAS_CLIENT = fs.existsSync(path.join(DIST_DIR, 'index.html'));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webp': 'image/webp',
};

function serveStatic(pathname, res, headOnly = false) {
  if (!HAS_CLIENT) return false;
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.resolve(DIST_DIR, '.' + rel);
  if (!file.startsWith(DIST_DIR + path.sep)) return false;
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': st.size,
    // los ficheros con hash de Vite se pueden cachear; index.html no
    'Cache-Control': rel.startsWith('/assets/') && /-[A-Za-z0-9_-]{8}\./.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (headOnly) res.end();
  else fs.createReadStream(file).pipe(res);
  return true;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname !== '/health' && serveStatic(url.pathname, res, req.method === 'HEAD')) return;
  res.setHeader('Cache-Control', 'no-store');
  if (url.pathname === '/health' || url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      ok: true,
      name: 'Glitch a Bordo: Protocolo C2 — servidor de partidas',
      version: PROTOCOL_VERSION,
      rooms: rooms.size,
      players: [...rooms.values()].reduce((a, r) => a + r.players.size, 0),
      time: new Date().toISOString(),
    }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

// ------------------------------------------------------------------ WebSocket
const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.maxMsgBytes });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/' && url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length && origin && !ALLOWED_ORIGINS.includes(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  if (wss.clients.size >= MAX_CONNECTIONS) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.msgCount = 0;
  ws.windowStart = Date.now();
  ws.profile = { name: 'Tripulante', color: -1, topper: 0 };
  ws.session = { seatId: null, code: null };
  ws.ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().slice(0, 60);

  ws.on('pong', () => { ws.isAlive = true; });

  const send = (msg) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const sendErr = (code, message) => send({ t: 'error', code, message });

  function detachSeat() {
    const { seatId, code } = ws.session;
    if (seatId) {
      seatSockets.delete(seatId);
      const room = rooms.get(code);
      if (room) room.detach(seatId);
    }
    ws.session = { seatId: null, code: null };
  }

  function attachPlayer(room, player, isResume) {
    ws.session = { seatId: player.id, code: room.code };
    seatSockets.set(player.id, ws);
    send({
      t: 'hello_ok',
      protocol: PROTOCOL_VERSION,
      selfId: player.id,
      token: player.token,
      profile: { name: player.name, color: player.color, topper: player.topper },
      room: room.code,
      resumed: !!isResume,
    });
    send({ t: 'chat_log', list: room.lobbyChat.slice(-40) });
    if (room.phase !== PHASES.LOBBY) {
      if (player.role) {
        const mates = player.role === 'impostor'
          ? room.impostorsAlive().filter((m) => m.id !== player.id).map((m) => ({ id: m.id, name: m.name, color: m.color }))
          : [];
        send({ t: 'role', role: player.role, teammates: mates, impostorsCount: room.game.impostorIds.length });
      }
    }
    room.broadcastState();
    room.broadcastPositionsAll();
    if (room.phase === PHASES.END && room.resendEnd) room.resendEnd(player.id);
    return player;
  }

  function joinAs(room, profile) {
    const res = room.addPlayer(profile, {});
    if (res.error) { sendErr('join_failed', res.error); return false; }
    attachPlayer(room, res.player, false);
    return true;
  }

  ws.on('message', (data, isBinary) => {
    const now = Date.now();
    // rate limit simple por ventana de 1 s
    if (now - ws.windowStart > 1000) { ws.windowStart = now; ws.msgCount = 0; }
    ws.msgCount++;
    if (ws.msgCount > LIMITS.msgPerSec) {
      sendErr('rate', 'Demasiados mensajes. Calma, tripulante.');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(isBinary ? data.toString('utf8') : data.toString());
    } catch { return; }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;

    // ---- mensajes sin sala
    if (msg.t === 'hello') {
      if (msg.v !== PROTOCOL_VERSION) {
        sendErr('protocol', 'El servidor se ha actualizado. Recarga la página.');
        return;
      }
      if (typeof msg.name === 'string') {
        const n = sanitizeName(msg.name);
        if (n) ws.profile.name = n;
      }
      if (Number.isInteger(msg.color) && msg.color >= 0 && msg.color <= 9) ws.profile.color = msg.color;
      if (Number.isInteger(msg.topper) && msg.topper >= 0 && msg.topper <= 5) ws.profile.topper = msg.topper;
      // reanudar sesión
      if (msg.token) {
        for (const room of rooms.values()) {
          const p = room.playerByToken(msg.token);
          if (p && !p.left) {
            detachSeat();
            const prev = seatSockets.get(p.id);
            if (prev && prev !== ws) { try { prev.close(4001, 'Seat replaced'); } catch { /* ignore */ } }
            room.attach(p.id);
            attachPlayer(room, p, true);
            return;
          }
        }
      }
      send({
        t: 'hello_ok',
        protocol: PROTOCOL_VERSION,
        selfId: null,
        token: null,
        profile: { ...ws.profile, name: ws.profile.name || 'Tripulante' },
        room: null,
      });
      return;
    }

    if (msg.t === 'list_rooms') {
      const list = [...rooms.values()]
        .filter((r) => r.players.size > 0)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 40)
        .map((r) => r.roomPublic);
      send({ t: 'rooms', rooms: list });
      return;
    }

    if (msg.t === 'create_room') {
      detachSeat();
      const profile = {
        name: typeof msg.name === 'string' ? msg.name : ws.profile.name,
        color: Number.isInteger(msg.color) ? msg.color : ws.profile.color,
        topper: Number.isInteger(msg.topper) ? msg.topper : ws.profile.topper,
      };
      const room = createRoom();
      if (!room) { sendErr('busy', 'No se pueden crear más salas ahora mismo. Prueba más tarde.'); return; }
      if (!joinAs(room, profile)) {
        if (room.players.size === 0) rooms.delete(room.code);
        return;
      }
      return;
    }

    if (msg.t === 'join_room') {
      if (typeof msg.code !== 'string') return;
      const code = msg.code.trim().toUpperCase().slice(0, 8);
      const room = rooms.get(code);
      if (!room) { sendErr('not_found', 'No existe ninguna sala con ese código.'); return; }
      if (room.phase !== PHASES.LOBBY) { sendErr('in_game', 'Esa sala está en partida. Espera a que termine.'); return; }
      detachSeat();
      const profile = {
        name: typeof msg.name === 'string' ? msg.name : ws.profile.name,
        color: Number.isInteger(msg.color) ? msg.color : ws.profile.color,
        topper: Number.isInteger(msg.topper) ? msg.topper : ws.profile.topper,
      };
      joinAs(room, profile);
      return;
    }

    if (msg.t === 'leave_room') {
      detachSeat();
      send({ t: 'left_room' });
      return;
    }

    // ---- mensajes con sala
    const { seatId, code } = ws.session;
    if (!seatId) { sendErr('not_in_room', 'No estás en ninguna sala.'); return; }
    const room = rooms.get(code);
    if (!room) { detachSeat(); sendErr('room_gone', 'La sala ya no existe.'); return; }
    if (msg.t === 'ping') { send({ t: 'pong', t0: typeof msg.t0 === 'number' ? msg.t0 : 0, serverTime: now }); return; }
    room.handle(seatId, msg);
  });

  ws.on('close', () => { detachSeat(); });
  ws.on('error', () => { /* ignorar */ });
});

// ------------------------------------------------------------------ bucle de ticks y limpieza
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    try { room.tick(); } catch (e) { console.error('tick error', code, e); }
    const connected = room.connectedPlayers().length;
    if (connected === 0) {
      if (!room.emptySince) room.emptySince = now;
      if (now - room.emptySince > LIMITS.roomIdleMs) {
        rooms.delete(code);
        continue;
      }
    } else {
      room.emptySince = 0;
    }
    if (room.players.size === 0) rooms.delete(code);
  }
}, 200);

setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { try { ws.terminate(); } catch { /* ignore */ } continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 25000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[glitch-c2] Servidor escuchando en 0.0.0.0:${PORT} (${PROTOCOL_VERSION})`);
});

process.on('SIGTERM', () => {
  try { server.close(); } catch { /* ignore */ }
  process.exit(0);
});
