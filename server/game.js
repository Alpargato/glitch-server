// Lógica autoritativa de salas y partidas. Sin dependencias: se puede probar con node --test.
// El transporte (WebSocket) se inyecta mediante io.send(seatId, msg).

import {
  PHASES, ROLES, DEFAULT_SETTINGS, LIMITS, KILL_RANGE, REPORT_RANGE, USE_RANGE, EMERGENCY_RANGE, VENT_RANGE,
  genRoomCode, sanitizeName, sanitizeChat, clampSettings, resolveImpostorCount, clamp,
} from '../shared/protocol.js';
import { ROOMS, ROOM_ORDER, roomAt, terminalOfRoom, spawnPoints, canStand, EMERGENCY, FIX_POINTS, VENTS, DOORS, MAP_WIDTH, MAP_HEIGHT } from '../shared/map.js';
import { QUESTIONS, pickQuestion } from './questions.js';

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function makeId(n = 10, rnd = Math.random) {
  let s = '';
  for (let i = 0; i < n; i++) s += ID_CHARS[Math.floor(rnd() * ID_CHARS.length)];
  return s;
}

function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function qById(id) {
  for (const room of ROOM_ORDER) {
    const q = (QUESTIONS[room] || []).find((x) => x.id === id);
    if (q) return q;
  }
  return null;
}

export class Room {
  /**
   * @param {string} code
   * @param {{send:(seatId:string,msg:any)=>void}} io
   * @param {{now?:()=>number, rnd?:()=>number}} [opts]
   */
  constructor(code, io, opts = {}) {
    this.code = code;
    this.io = io;
    this.now = opts.now || (() => Date.now());
    this.rnd = opts.rnd || Math.random;
    this.players = new Map();
    this.settings = { ...DEFAULT_SETTINGS };
    this.phase = PHASES.LOBBY;
    this.hostId = null;
    this.phaseEndsAt = 0;
    this.createdAt = this.now();
    this.lastActivity = this.now();
    this.lastHumanActivity = this.now();
    this.lobbyChat = [];
    this.game = this.freshGame();
  }

  freshGame() {
    return {
      startedAt: 0,
      bodies: [], // {id, victimId, x, y, room}
      impostorIds: [],
      usedQuestions: Object.fromEntries(ROOM_ORDER.map((r) => [r, new Set()])),
      totalTasks: 0,
      doneTasks: 0,
      killReadyAt: new Map(), // seatId -> ts
      ventReadyAt: new Map(),
      emergencyUsed: new Map(),
      emergencyCooldownUntil: 0,
      sabotage: null, // {type:'lights'|'reactor'|'doors', ...}
      sabotageCooldownUntil: 0,
      stats: new Map(),
      ejectedLog: [],
      endMsgFor: new Map(),
    };
  }

  // ------------------------------------------------------------------ utilidades
  get(t) {
    return this.phase;
  }

  send(seatId, msg) {
    const p = this.players.get(seatId);
    if (!p || !p.connected) return;
    this.io.send(seatId, msg);
  }

  broadcast(msg, filter) {
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      if (filter && !filter(p)) continue;
      this.io.send(p.id, msg);
    }
  }

  err(seatId, code, message) {
    this.send(seatId, { t: 'error', code, message });
  }

  alivePlayers() {
    return [...this.players.values()].filter((p) => p.alive && !p.left);
  }

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected && !p.left);
  }

  impostorsAlive() {
    return this.alivePlayers().filter((p) => p.role === ROLES.IMPOSTOR);
  }

  crewAlive() {
    return this.alivePlayers().filter((p) => p.role !== ROLES.IMPOSTOR);
  }

  playerByToken(token) {
    if (!token || typeof token !== 'string') return null;
    for (const p of this.players.values()) if (p.token === token) return p;
    return null;
  }

  colorTaken(color, exceptId = null) {
    for (const p of this.players.values()) {
      if (p.id !== exceptId && p.color === color) return true;
    }
    return false;
  }

  uniqueName(name, exceptId = null) {
    let base = name;
    let n = 2;
    const names = new Set([...this.players.values()].filter((p) => p.id !== exceptId).map((p) => p.name.toLowerCase()));
    while (names.has(base.toLowerCase())) {
      base = name.slice(0, 11) + ' ' + n;
      n++;
    }
    return base;
  }

  // ------------------------------------------------------------------ entrada / salida
  /**
   * @param {{name:string,color:number,topper:number}} profile
   * @param {{token?:string}} opts
   */
  addPlayer(profile, opts = {}) {
    if (this.phase !== PHASES.LOBBY) return { error: 'La partida ya ha comenzado. Espera a que termine o pide al anfitrión que vuelva al lobby.' };
    const name = sanitizeName(profile.name);
    if (!name) return { error: 'Nombre no válido (2-14 caracteres, sin símbolos raros).' };
    if (this.players.size >= this.settings.maxPlayers) return { error: 'La sala está llena.' };
    let color = Number.isInteger(profile.color) ? profile.color : -1;
    if (color < 0 || color > 9 || this.colorTaken(color)) {
      color = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((c) => !this.colorTaken(c));
    }
    const topper = Number.isInteger(profile.topper) && profile.topper >= 0 && profile.topper <= 5 ? profile.topper : 0;
    const p = this.makePlayer(this.uniqueName(name), color, topper);
    p.token = opts.token || makeId(24, this.rnd);
    this.players.set(p.id, p);
    if (!this.hostId) this.hostId = p.id;
    this.lastActivity = this.now();
    this.lastHumanActivity = this.now();
    this.broadcast({ t: 'chat', ch: 'system', text: `${p.name} se ha unido a la sala`, ts: this.now() });
    return { player: p };
  }

  makePlayer(name, color, topper) {
    return {
      id: makeId(10, this.rnd),
      token: null,
      name,
      color,
      topper,
      ready: false,
      connected: true,
      alive: true,
      left: false,
      role: null,
      ejected: false,
      deadReason: null,
      tasks: null, // [{roomId,qid,done,attempts,retryAt,fake}]
      tasksDone: 0,
      tasksTotal: 0,
      chatAt: 0,
      chatWarnAt: 0,
      lastPosSent: 0,
      lastMoveAt: 0,
      voted: null,
      vote: null,
      pos: { x: 0, y: 0, vx: 0, vy: 0, facing: 1, anim: 'idle' },
      joinedAt: this.now(),
    };
  }

  removePlayer(seatId) {
    const p = this.players.get(seatId);
    if (!p) return;
    if (this.phase === PHASES.LOBBY) {
      this.players.delete(seatId);
      this.broadcast({ t: 'chat', ch: 'system', text: `${p.name} ha salido de la sala`, ts: this.now() });
      this.reassignHost();
      this.broadcastState();
    } else if (p.alive && !p.left) {
      // abandona durante la partida: queda como fantasma
      p.left = true;
      p.alive = false;
      p.connected = false;
      p.deadReason = 'abandono';
      this.broadcastState();
      this.checkWin();
    } else {
      p.left = true;
      p.connected = false;
      this.broadcastState();
    }
    this.lastActivity = this.now();
  }

  reassignHost() {
    if (this.hostId && this.players.has(this.hostId)) return;
    const list = this.connectedPlayers();
    this.hostId = list.length ? list[0].id : (this.players.values().next().value?.id || null);
  }

  detach(seatId) {
    const p = this.players.get(seatId);
    if (!p) return;
    p.connected = false;
    this.broadcastState();
    this.lastActivity = this.now();
    if (this.phase === PHASES.LOBBY) {
      // en lobby se elimina tras 30 s sin reconectar (lo gestiona tick)
      p.disconnectedAt = this.now();
    }
  }

  attach(seatId) {
    const p = this.players.get(seatId);
    if (!p) return null;
    p.connected = true;
    p.disconnectedAt = 0;
    this.lastHumanActivity = this.now();
    return p;
  }

  // ------------------------------------------------------------------ mensajes
  /** @param {string} seatId @param {any} msg */
  handle(seatId, msg) {
    const p = this.players.get(seatId);
    if (!p || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    if (p.left) return;
    this.lastActivity = this.now();
    const now = this.now();
    switch (msg.t) {
      case 'list_rooms':
        break; // se gestiona en server.js
      case 'set_profile': return this.onSetProfile(p, msg, now);
      case 'set_ready': return this.onSetReady(p, msg);
      case 'update_settings': return this.onUpdateSettings(p, msg);
      case 'start_game': return this.onStart(p);
      case 'restart_game': return this.onRestart(p);
      case 'kick': return this.onKick(p, msg);
      case 'chat': return this.onChat(p, msg, now);
      case 'move': return this.onMove(p, msg, now);
      case 'interact': return this.onInteract(p, msg, now);
      case 'answer': return this.onAnswer(p, msg, now);
      case 'kill': return this.onKill(p, msg, now);
      case 'report': return this.onReport(p, now);
      case 'sabotage': return this.onSabotage(p, msg, now);
      case 'fix': return this.onFix(p, msg, now);
      case 'vote': return this.onVote(p, msg, now);
      case 'leave_room': return this.removePlayer(p.id);
      default:
        break;
    }
  }

  onSetProfile(p, msg, now) {
    if (this.phase !== PHASES.LOBBY) return;
    if (typeof msg.name === 'string') {
      const n = sanitizeName(msg.name);
      if (n) p.name = this.uniqueName(n, p.id);
    }
    if (Number.isInteger(msg.color) && msg.color >= 0 && msg.color <= 9 && !this.colorTaken(msg.color, p.id)) p.color = msg.color;
    if (Number.isInteger(msg.topper) && msg.topper >= 0 && msg.topper <= 5) p.topper = msg.topper;
    this.broadcastState();
  }

  onSetReady(p, msg) {
    if (this.phase !== PHASES.LOBBY) return;
    p.ready = !!msg.ready;
    this.broadcastState();
  }

  onUpdateSettings(p, msg) {
    if (p.id !== this.hostId) return this.err(p.id, 'host_only', 'Solo el anfitrión puede cambiar los ajustes.');
    if (this.phase !== PHASES.LOBBY) return;
    const s = clampSettings({ ...this.settings, ...(msg.settings || {}) });
    this.settings = s;
    this.broadcastState();
  }

  onStart(p) {
    if (p.id !== this.hostId) return this.err(p.id, 'host_only', 'Solo el anfitrión puede iniciar la partida.');
    if (this.phase !== PHASES.LOBBY) return;
    const list = [...this.players.values()].filter((x) => x.connected && !x.left);
    if (list.length < 4) return this.err(p.id, 'too_few', 'Se necesitan al menos 4 jugadores para empezar.');
    const now = this.now();
    // limpiar jugadores desconectados del lobby
    for (const x of this.players.values()) if (!x.connected) this.players.delete(x.id);
    this.reassignHost();

    this.game = this.freshGame();
    const n = list.length;
    const nImp = resolveImpostorCount(n, this.settings.impostors);
    const impostors = shuffle(list, this.rnd).slice(0, nImp);
    const spawns = shuffle(spawnPoints(n), this.rnd);
    let i = 0;
    for (const x of list) {
      x.alive = true;
      x.left = false;
      x.ejected = false;
      x.role = impostors.includes(x) ? ROLES.IMPOSTOR : ROLES.CREW;
      x.tasks = [];
      x.tasksDone = 0;
      x.ready = false;
      x.vote = null;
      x.voted = null;
      const sp = spawns[i++ % spawns.length];
      x.pos = { x: sp.x, y: sp.y, vx: 0, vy: 0, facing: 1, anim: 'idle' };
      this.game.stats.set(x.id, { correct: 0, wrong: 0, mistakes: [], kills: 0, deaths: 0, tasksDone: 0, fakeTasksDone: 0 });
    }
    this.game.impostorIds = impostors.map((x) => x.id);
    for (const x of list) this.assignTasks(x);
    this.game.totalTasks = this.crewAlive().length * ROOMS.filter((r) => r.task).length;
    this.game.doneTasks = 0;
    this.game.sabotage = null;
    this.game.sabotageCooldownUntil = now + 15000;
    this.game.emergencyCooldownUntil = now + 15000;
    for (const x of list) this.game.killReadyAt.set(x.id, now + 20000);
    this.game.startedAt = now;
    this.phase = PHASES.INTRO;
    this.phaseEndsAt = now + 6500;
    this.broadcastState();
    for (const x of list) this.sendRole(x);
  }

  sendRole(p) {
    const mates = p.role === ROLES.IMPOSTOR
      ? this.impostorsAlive().filter((m) => m.id !== p.id).map((m) => ({ id: m.id, name: m.name, color: m.color }))
      : [];
    this.send(p.id, { t: 'role', role: p.role, teammates: mates, impostorsCount: this.game.impostorIds.length });
  }

  assignTasks(p) {
    const fake = p.role === ROLES.IMPOSTOR;
    p.tasks = [];
    for (const room of ROOMS) {
      if (!room.task) continue;
      const q = pickQuestion(room.id, this.game.usedQuestions[room.id], this.rnd);
      this.game.usedQuestions[room.id].add(q.id);
      p.tasks.push({ roomId: room.id, qid: q.id, done: false, attempts: 0, retryAt: 0, fake });
    }
    p.tasksTotal = p.tasks.length;
  }

  beginPlaying() {
    const now = this.now();
    this.phase = PHASES.PLAYING;
    this.phaseEndsAt = 0;
    for (const p of this.players.values()) {
      if (p.role === ROLES.IMPOSTOR) this.game.killReadyAt.set(p.id, Math.max(this.game.killReadyAt.get(p.id) || 0, now + 15000));
    }
    this.game.sabotageCooldownUntil = now + 10000;
    this.broadcastState();
    this.broadcast({ t: 'ev', kind: 'start_playing' });
    this.broadcastPositionsAll();
  }

  /** Posiciones de todos. A los vivos no se les envían los fantasmas. */
  broadcastPositionsAll() {
    const all = [...this.players.values()].filter((p) => p.connected && !p.left).map((p) => ({ id: p.id, alive: p.alive, ...p.pos }));
    for (const q of this.players.values()) {
      if (!q.connected || q.left) continue;
      const list = all.filter((e) => e.alive || !q.alive).map(({ alive, ...rest }) => rest);
      this.send(q.id, { t: 'pos_all', list });
    }
  }

  onRestart(p) {
    if (p.id !== this.hostId) return;
    if (this.phase !== PHASES.END) return;
    this.phase = PHASES.LOBBY;
    this.game = this.freshGame();
    for (const x of this.players.values()) {
      x.alive = true;
      x.left = false;
      x.ejected = false;
      x.role = null;
      x.tasks = null;
      x.tasksDone = 0;
      x.ready = false;
      x.vote = null;
      x.voted = null;
    }
    this.reassignHost();
    this.broadcastState();
  }

  onKick(host, msg) {
    if (host.id !== this.hostId) return;
    if (this.phase !== PHASES.LOBBY) return;
    const t = this.players.get(msg.seatId);
    if (!t || t.id === host.id) return;
    this.players.delete(t.id);
    this.broadcastState();
  }

  // ------------------------------------------------------------------ chat
  onChat(p, msg, now) {
    const text = sanitizeChat(msg.text);
    if (!text) return;
    if (now - p.chatAt < LIMITS.chatMinIntervalMs) {
      if (now - p.chatWarnAt > 3000) {
        p.chatWarnAt = now;
        this.err(p.id, 'slow_down', 'Espera un momento antes de enviar otro mensaje.');
      }
      return;
    }
    p.chatAt = now;
    const out = { t: 'chat', from: { id: p.id, name: p.name, color: p.color }, text, ts: now };
    if (this.phase === PHASES.LOBBY || this.phase === PHASES.END) {
      if (p.left) return;
      out.ch = 'lobby';
      this.lobbyChat.push(out);
      if (this.lobbyChat.length > 40) this.lobbyChat.shift();
      this.broadcast(out);
    } else if (this.phase === PHASES.MEETING && p.alive && !p.left) {
      out.ch = 'meeting';
      this.broadcast(out, (q) => q.alive && !q.left);
    } else if (!p.alive) {
      out.ch = 'dead';
      this.broadcast(out, (q) => !q.alive || q.left);
    }
  }

  // ------------------------------------------------------------------ movimiento
  onMove(p, msg, now) {
    if (this.phase !== PHASES.PLAYING && this.phase !== PHASES.INTRO && this.phase !== PHASES.EJECTED) return;
    if (!p.alive && !p.left === false) { /* fantasma: se permite */ }
    const { x, y } = msg;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const dt = Math.max(0.001, (now - (p.lastMoveAt || now)) / 1000);
    p.lastMoveAt = now;
    const cx = clamp(x, 0, MAP_WIDTH);
    const cy = clamp(y, 0, MAP_HEIGHT);
    const d = dist(p.pos.x, p.pos.y, cx, cy);
    const ghost = !p.alive;
    if (!ghost) {
      // anti-trampas: velocidad máxima razonable
      if (d > 130 + 2600 * dt) return;
      const closed = this.closedDoorRooms();
      if (!canStand(cx, cy, 13, closed)) {
        // ignorar posición inválida (pared)
        return;
      }
    }
    p.pos.x = cx;
    p.pos.y = cy;
    p.pos.vx = typeof msg.vx === 'number' && Number.isFinite(msg.vx) ? clamp(msg.vx, -600, 600) : 0;
    p.pos.vy = typeof msg.vy === 'number' && Number.isFinite(msg.vy) ? clamp(msg.vy, -600, 600) : 0;
    // facing: -1/1 (compatibilidad) o 0..7 = dirección del sprite (0 frente, 1 abajo, 2 arriba, 3 izq, 4 der, 5 arriba-izq, 6 arriba-der)
    p.pos.facing = Number.isInteger(msg.facing) && msg.facing >= -1 && msg.facing <= 7 ? msg.facing : 1;
    const anims = ['idle', 'walk', 'kill', 'task', 'ghost'];
    p.pos.anim = anims.includes(msg.anim) ? msg.anim : 'idle';
    // relay con throttling (20 Hz por jugador)
    if (now - p.lastPosSent < 45 && anims.indexOf(msg.anim) === 0) return;
    p.lastPosSent = now;
    const out = { t: 'pos', id: p.id, x: cx, y: cy, vx: p.pos.vx, vy: p.pos.vy, facing: p.pos.facing, anim: p.pos.anim };
    this.broadcast(out, (q) => q.id !== p.id);
  }

  closedDoorRooms() {
    if (this.game.sabotage && this.game.sabotage.type === 'doors') {
      return DOORS.filter((d) => d.room === this.game.sabotage.room).map((d) => d.id);
    }
    return null;
  }

  // ------------------------------------------------------------------ interacción
  onInteract(p, msg, now) {
    if (this.phase !== PHASES.PLAYING && this.phase !== PHASES.INTRO) return;
    const kind = msg.kind;
    if (kind === 'terminal') {
      const term = ROOMS.find((r) => r.id === msg.roomId) && terminalOfRoom(msg.roomId);
      if (!term) return;
      const t = p.tasks && p.tasks.find((x) => x.roomId === msg.roomId);
      if (!t) return;
      if (dist(p.pos.x, p.pos.y, term.x, term.y) > USE_RANGE + 20) return this.err(p.id, 'far', 'Acércate a la terminal.');
      if (t.done) return this.err(p.id, 'done', 'Esta tarea ya está completada.');
      const q = qById(t.qid);
      if (!q) return;
      this.send(p.id, {
        t: 'task_question',
        qid: t.qid,
        roomId: t.roomId,
        terminalId: term.id,
        fake: t.fake,
        attempts: t.attempts,
        cooldownMs: Math.max(0, t.retryAt - now),
        question: { text: q.q, code: q.code || null, options: q.options },
      });
      return;
    }
    if (kind === 'emergency') {
      if (!p.alive || p.left) return;
      if (roomAt(p.pos.x, p.pos.y) !== 'hub') return this.err(p.id, 'far', 'El botón de emergencia está en el Muelle.');
      if (dist(p.pos.x, p.pos.y, EMERGENCY.x, EMERGENCY.y) > EMERGENCY_RANGE) return this.err(p.id, 'far', 'Acércate al botón de emergencia.');
      if ((this.game.emergencyUsed.get(p.id) || 0) >= 1) return this.err(p.id, 'used', 'Ya has usado tu reunión de emergencia.');
      if (now < this.game.emergencyCooldownUntil) return this.err(p.id, 'cooldown', 'Espera un poco antes de otra reunión.');
      this.game.emergencyUsed.set(p.id, 1);
      this.startMeeting('emergency', p.id, null);
      return;
    }
    if (kind === 'vent') {
      if (!p.alive || p.role !== ROLES.IMPOSTOR) return;
      const vent = VENTS.find((v) => v.id === msg.ventId);
      if (!vent) return;
      if (dist(p.pos.x, p.pos.y, vent.x, vent.y) > VENT_RANGE) return;
      if (now < (this.game.ventReadyAt.get(p.id) || 0)) return this.err(p.id, 'cooldown', 'Espera un instante antes de volver a usar un respiradero.');
      p.pos.x = vent.x;
      p.pos.y = vent.y;
      this.game.ventReadyAt.set(p.id, now + 2500);
      this.send(p.id, { t: 'ev', kind: 'vented', ventId: vent.id, x: vent.x, y: vent.y });
      this.broadcast({ t: 'ev', kind: 'vent_used', x: vent.x, y: vent.y, room: vent.room }, (q) => q.id === p.id);
      this.broadcastPositionsAll();
      return;
    }
  }

  // ------------------------------------------------------------------ respuestas
  onAnswer(p, msg, now) {
    if (this.phase !== PHASES.PLAYING) return;
    if (!p.tasks) return;
    const t = p.tasks.find((x) => x.qid === msg.qid);
    if (!t || t.done) return;
    if (typeof msg.option !== 'number' || !Number.isInteger(msg.option) || msg.option < 0 || msg.option > 3) return;
    if (now < t.retryAt) return this.err(p.id, 'wait', 'Espera unos segundos antes de volver a intentarlo.');
    const term = terminalOfRoom(t.roomId);
    if (!term) return;
    if (dist(p.pos.x, p.pos.y, term.x, term.y) > USE_RANGE + 30) return this.err(p.id, 'far', 'Te has alejado de la terminal.');
    const q = qById(t.qid);
    if (!q) return;
    const stats = this.game.stats.get(p.id) || { correct: 0, wrong: 0, mistakes: [], kills: 0, deaths: 0, tasksDone: 0, fakeTasksDone: 0 };
    this.game.stats.set(p.id, stats);
    const correct = msg.option === q.correct;
    if (!correct) {
      t.attempts++;
      t.retryAt = now + 6000;
      stats.wrong++;
      if (stats.mistakes.length < 40) stats.mistakes.push({ qid: q.id, chosen: msg.option });
      this.send(p.id, {
        t: 'answer_result', qid: t.qid, correct: false, correctIndex: q.correct, why: q.why,
        done: false, fake: t.fake, retryAfterMs: 6000, attempts: t.attempts,
      });
      return;
    }
    t.done = true;
    stats.correct++;
    let winNow = false;
    if (!t.fake) {
      stats.tasksDone++;
      p.tasksDone++;
      this.game.doneTasks++;
      winNow = this.game.doneTasks >= this.game.totalTasks;
      this.broadcast({ t: 'ev', kind: 'task_done', byId: p.id, name: p.name, room: t.roomId });
    } else {
      stats.fakeTasksDone++;
    }
    this.send(p.id, {
      t: 'answer_result', qid: t.qid, correct: true, correctIndex: q.correct, why: q.why,
      done: true, fake: t.fake, retryAfterMs: 0, attempts: t.attempts,
    });
    this.broadcastState();
    if (winNow) this.endGame(ROLES.CREW, 'tasks');
    else this.checkWin();
  }

  // ------------------------------------------------------------------ eliminar / reportar
  onKill(p, msg, now) {
    if (this.phase !== PHASES.PLAYING) return;
    if (!p.alive || p.role !== ROLES.IMPOSTOR) return;
    if (now < (this.game.killReadyAt.get(p.id) || 0)) return;
    const target = this.players.get(msg.target);
    if (!target || !target.alive || target.id === p.id || target.left) return;
    if (dist(p.pos.x, p.pos.y, target.pos.x, target.pos.y) > KILL_RANGE) return this.err(p.id, 'far', 'Estás demasiado lejos.');
    // matar
    target.alive = false;
    target.deadReason = 'asesinato';
    const body = { id: makeId(8, this.rnd), victimId: target.id, x: target.pos.x, y: target.pos.y, room: roomAt(target.pos.x, target.pos.y) || 'pasillo', ts: now };
    this.game.bodies.push(body);
    this.game.killReadyAt.set(p.id, now + this.settings.killCooldown * 1000);
    const stats = this.game.stats.get(p.id);
    if (stats) stats.kills++;
    const vStats = this.game.stats.get(target.id);
    if (vStats) vStats.deaths++;
    this.send(target.id, { t: 'dead', byId: p.id, byName: p.name, reason: 'asesinato' });
    this.send(p.id, { t: 'ev', kind: 'kill', targetId: target.id, name: target.name, x: target.pos.x, y: target.pos.y, cooldownMs: this.settings.killCooldown * 1000 });
    this.broadcast({ t: 'ev', kind: 'body_new', body }, (q) => q.id !== p.id && q.id !== target.id && q.alive && dist(q.pos.x, q.pos.y, target.pos.x, target.pos.y) < 420);
    this.broadcastState();
    this.checkWin();
  }

  onReport(p, now) {
    if (this.phase !== PHASES.PLAYING) return;
    if (!p.alive || p.left) return;
    const body = this.game.bodies.find((b) => dist(p.pos.x, p.pos.y, b.x, b.y) <= REPORT_RANGE);
    if (!body) return this.err(p.id, 'far', 'No hay ningún cuerpo cerca.');
    const victim = this.players.get(body.victimId);
    this.game.bodies = this.game.bodies.filter((b) => b.id !== body.id);
    this.startMeeting('body', p.id, body.victimId);
  }

  startMeeting(reason, callerId, victimId) {
    if (this.phase !== PHASES.PLAYING) return;
    const now = this.now();
    this.phase = PHASES.MEETING;
    this.game.bodies = [];
    const meeting = {
      reason,
      callerId,
      victimId: victimId || null,
      x: this.players.get(callerId)?.pos.x ?? 0,
      y: this.players.get(callerId)?.pos.y ?? 0,
      stage: 'discuss',
      discussionEndsAt: now + this.settings.discussionTime * 1000,
      votingEndsAt: 0,
      votes: new Map(),
      pausedAt: now,
    };
    this.game.meeting = meeting;
    for (const q of this.players.values()) { q.vote = null; q.voted = null; }
    this.phaseEndsAt = meeting.discussionEndsAt;
    const caller = this.players.get(callerId);
    const victim = victimId ? this.players.get(victimId) : null;
    this.broadcast({
      t: 'ev', kind: 'meeting', reason, callerId, callerName: caller?.name || '', victimId: victimId || null, victimName: victim?.name || null,
      x: meeting.x, y: meeting.y, discussionMs: this.settings.discussionTime * 1000, votingMs: this.settings.votingTime * 1000,
    });
    this.broadcastState();
  }

  onVote(p, msg, now) {
    if (this.phase !== PHASES.MEETING || !this.game.meeting) return;
    if (!p.alive || p.left) return;
    if (this.game.meeting.stage !== 'vote') return this.err(p.id, 'not_yet', 'Espera a que termine la discusión.');
    if (this.game.meeting.votes.has(p.id)) return this.err(p.id, 'voted', 'Ya has votado.');
    const target = msg.target;
    if (target !== 'skip' && !this.players.has(target)) return;
    if (target !== 'skip' && !this.players.get(target).alive) return;
    this.game.meeting.votes.set(p.id, target);
    p.vote = target;
    p.voted = true;
    this.broadcastState();
    const alive = this.alivePlayers();
    if (alive.every((q) => this.game.meeting.votes.has(q.id))) {
      this.game.meeting.votingEndsAt = Math.min(this.game.meeting.votingEndsAt, now + 1500);
    }
  }

  finishVoting() {
    const now = this.now();
    const m = this.game.meeting;
    if (!m) return;
    const counts = new Map();
    let skip = 0;
    for (const t of m.votes.values()) {
      if (t === 'skip') skip++;
      else counts.set(t, (counts.get(t) || 0) + 1);
    }
    let best = 0;
    let bestIds = [];
    for (const [id, c] of counts) {
      if (c > best) { best = c; bestIds = [id]; }
      else if (c === best) bestIds.push(id);
    }
    let ejectedId = null;
    let noEject = false;
    if (bestIds.length === 1 && best > skip) ejectedId = bestIds[0];
    else noEject = true;
    const ejected = ejectedId ? this.players.get(ejectedId) : null;
    const rolesVotes = [...m.votes.entries()].map(([voter, target]) => ({ voter, target }));
    let revealedRole = null;
    if (ejected) {
      ejected.alive = false;
      ejected.ejected = true;
      ejected.deadReason = 'expulsado';
      revealedRole = ejected.role;
      const st = this.game.stats.get(ejected.id);
      if (st) st.deaths++;
      this.game.ejectedLog.push({ id: ejected.id, role: ejected.role, name: ejected.name });
      this.send(ejected.id, { t: 'dead', reason: 'expulsado', role: ejected.role, votes: rolesVotes });
    }
    this.phase = PHASES.EJECTED;
    this.phaseEndsAt = now + 8000;
    this.game.meeting = null;
    this.game.emergencyCooldownUntil = now + 20000;
    this.broadcast({
      t: 'ev', kind: 'ejected',
      ejectedId: ejectedId, ejectedName: ejected?.name || null, role: revealedRole,
      noEject, tie: bestIds.length > 1 && !noEject,
      votes: rolesVotes, confirm: this.settings.confirmEject,
    });
    this.broadcastState();
    if (ejectedId) this.checkWin();
  }

  // ------------------------------------------------------------------ sabotajes
  onSabotage(p, msg, now) {
    if (this.phase !== PHASES.PLAYING) return;
    if (!p.alive || p.role !== ROLES.IMPOSTOR) return;
    if (this.game.sabotage) return this.err(p.id, 'busy', 'Ya hay un sabotaje activo.');
    if (now < this.game.sabotageCooldownUntil) return this.err(p.id, 'cooldown', 'Espera antes de otro sabotaje.');
    const type = msg.type;
    if (type === 'lights') {
      this.game.sabotage = { type: 'lights', holder: null, since: 0 };
    } else if (type === 'reactor') {
      this.game.sabotage = { type: 'reactor', endsAt: now + 45000, holdA: null, holdB: null };
    } else if (type === 'doors') {
      const roomId = msg.room;
      if (!ROOMS.find((r) => r.id === roomId)) return;
      this.game.sabotage = { type: 'doors', room: roomId, until: now + 12000 };
    } else return;
    this.game.sabotageCooldownUntil = now + 30000;
    this.broadcast({ t: 'ev', kind: 'sabotage', stype: type, room: msg.room || null, byName: null });
    this.broadcastState();
  }

  onFix(p, msg, now) {
    if (this.phase !== PHASES.PLAYING || !this.game.sabotage) return;
    if (!p.alive || p.left || p.role === ROLES.IMPOSTOR) return;
    const s = this.game.sabotage;
    const action = msg.action === 'stop' ? 'stop' : 'start';
    if (msg.kind === 'lights' && s.type === 'lights') {
      const fp = FIX_POINTS.lights;
      if (dist(p.pos.x, p.pos.y, fp.x, fp.y) > USE_RANGE + 10) return;
      if (action === 'start') {
        s.holder = p.id;
        s.since = now;
        this.send(p.id, { t: 'ev', kind: 'fix_started', ftype: 'lights', durationMs: 3500 });
      } else if (s.holder === p.id) {
        s.holder = null;
        s.since = 0;
        this.send(p.id, { t: 'ev', kind: 'fix_cancelled', ftype: 'lights' });
      }
    } else if (msg.kind === 'reactor' && s.type === 'reactor') {
      const key = msg.console === 'B' ? 'holdB' : 'holdA';
      const fp = FIX_POINTS[key === 'holdB' ? 'reactorB' : 'reactorA'];
      if (dist(p.pos.x, p.pos.y, fp.x, fp.y) > USE_RANGE + 10) return;
      if (action === 'start') {
        s[key] = { seat: p.id, since: now };
        this.send(p.id, { t: 'ev', kind: 'fix_started', ftype: 'reactor', console: msg.console === 'B' ? 'B' : 'A', durationMs: 3500 });
      } else if (s[key] && s[key].seat === p.id) {
        s[key] = null;
        this.send(p.id, { t: 'ev', kind: 'fix_cancelled', ftype: 'reactor', console: msg.console === 'B' ? 'B' : 'A' });
      }
    }
  }

  clearSabotage(kindName) {
    const now = this.now();
    this.game.sabotage = null;
    this.game.sabotageCooldownUntil = now + 20000;
    this.broadcast({ t: 'ev', kind: 'fix', ftype: kindName });
    this.broadcastState();
  }

  // ------------------------------------------------------------------ victoria
  checkWin() {
    if (this.phase === PHASES.END) return;
    if (![PHASES.PLAYING, PHASES.EJECTED, PHASES.MEETING].includes(this.phase)) return;
    const imps = this.impostorsAlive().length;
    const crew = this.crewAlive().length;
    if (imps === 0) return this.endGame(ROLES.CREW, 'ejected_all');
    if (imps >= crew) return this.endGame(ROLES.IMPOSTOR, 'numbers');
  }

  endGame(winner, reason) {
    if (this.phase === PHASES.END) return;
    this.phase = PHASES.END;
    this.phaseEndsAt = 0;
    this.game.bodies = [];
    this.game.meeting = null;
    this.game.sabotage = null;
    const players = [...this.players.values()].filter((p) => !p.left || p.left);
    const list = [...this.players.values()].map((p) => ({
      id: p.id, name: p.name, color: p.color, topper: p.topper, role: p.role, alive: p.alive, ejected: p.ejected,
      connected: p.connected, left: p.left,
    }));
    for (const p of this.players.values()) {
      const st = this.game.stats.get(p.id) || { correct: 0, wrong: 0, mistakes: [], kills: 0, deaths: 0, tasksDone: 0, fakeTasksDone: 0 };
      const review = (st.mistakes || []).map((m) => {
        const q = qById(m.qid);
        if (!q) return null;
        return { room: this.roomOfQuestion(q.id), qid: q.id, text: q.q, code: q.code || null, options: q.options, correctIndex: q.correct, chosen: m.chosen, why: q.why };
      }).filter(Boolean);
      const endMsg = {
        t: 'end',
        winner,
        reason,
        players: list,
        me: p.id,
        stats: { correct: st.correct, wrong: st.wrong, kills: st.kills, deaths: st.deaths, tasksDone: st.tasksDone, fakeTasksDone: st.fakeTasksDone },
        review,
        isHost: p.id === this.hostId,
      };
      this.game.endMsgFor.set(p.id, endMsg);
      this.send(p.id, endMsg);
    }
    this.broadcast({ t: 'ev', kind: 'win', winner, reason });
    this.broadcastState();
  }

  /** Reenvía el mensaje final a un jugador que se reconecta en fase end. */
  resendEnd(seatId) {
    const m = this.game.endMsgFor.get(seatId);
    if (m) this.send(seatId, m);
  }

  roomOfQuestion(qid) {
    for (const r of ROOM_ORDER) if ((QUESTIONS[r] || []).some((q) => q.id === qid)) return r;
    return null;
  }

  // ------------------------------------------------------------------ estado
  stateFor(seatId) {
    const self = this.players.get(seatId);
    const isImp = self && self.role === ROLES.IMPOSTOR;
    const showAll = this.phase === PHASES.END || this.phase === PHASES.LOBBY;
    const players = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      topper: p.topper,
      ready: p.ready,
      connected: p.connected,
      alive: p.alive,
      ejected: p.ejected,
      host: p.id === this.hostId,
      role: showAll || isImp || p.id === seatId ? p.role : null,
      tasksDone: p.tasksDone,
      tasksTotal: p.tasksTotal || (ROOMS.filter((r) => r.task).length),
      voted: !!p.vote,
      left: p.left,
    }));
    const now = this.now();
    const m = this.game.meeting;
    return {
      t: 'room_state',
      code: this.code,
      phase: this.phase,
      selfId: seatId,
      hostId: this.hostId,
      settings: this.settings,
      phaseEndsAt: this.phaseEndsAt,
      players,
      myRole: self?.role || null,
      myTasks: self?.tasks ? self.tasks.map((t) => ({ roomId: t.roomId, qid: t.qid, done: t.done, attempts: t.attempts, fake: t.fake })) : null,
      progress: { done: this.game.doneTasks, total: this.game.totalTasks },
      bodies: this.game.bodies.map((b) => ({ id: b.id, x: b.x, y: b.y, room: b.room, victimId: b.victimId })),
      sabotage: this.game.sabotage
        ? (this.game.sabotage.type === 'doors'
          ? { type: 'doors', room: this.game.sabotage.room, endsAt: this.game.sabotage.until }
          : this.game.sabotage.type === 'reactor'
            ? { type: 'reactor', endsAt: this.game.sabotage.endsAt, hasA: !!this.game.sabotage.holdA, hasB: !!this.game.sabotage.holdB }
            : { type: 'lights', holder: this.game.sabotage.holder })
        : null,
      doorsClosed: this.game.sabotage && this.game.sabotage.type === 'doors' ? [this.game.sabotage.room] : [],
      killCooldownEndsAt: this.game.killReadyAt.get(seatId) || 0,
      emergencyReady: self ? (this.game.emergencyUsed.get(seatId) || 0) < 1 && now >= this.game.emergencyCooldownUntil : false,
      emergencyCooldownEndsAt: this.game.emergencyCooldownUntil,
      meeting: m
        ? {
          reason: m.reason,
          callerId: m.callerId,
          victimId: m.victimId,
          stage: m.stage,
          discussionEndsAt: m.discussionEndsAt,
          votingEndsAt: m.votingEndsAt,
          votesCast: m.votes.size,
          aliveCount: this.alivePlayers().length,
          myVote: self?.vote || null,
        }
        : null,
      introEndsAt: this.phase === PHASES.INTRO ? this.phaseEndsAt : 0,
    };
  }

  broadcastState() {
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      this.io.send(p.id, this.stateFor(p.id));
    }
  }

  // ------------------------------------------------------------------ tick
  tick() {
    const now = this.now();
    const g = this.game;
    // reconexión / limpieza en lobby
    for (const p of [...this.players.values()]) {
      if (this.phase === PHASES.LOBBY && !p.connected && p.disconnectedAt && now - p.disconnectedAt > 30000) {
        this.players.delete(p.id);
        this.reassignHost();
        this.broadcastState();
      }
      if (this.phase === PHASES.PLAYING && p.alive && !p.connected && p.disconnectedAt && now - p.disconnectedAt > 45000) {
        p.alive = false;
        p.deadReason = 'desconexión';
        this.send(p.id, { t: 'dead', reason: 'desconexión' });
        this.checkWin();
      }
    }
    if (this.phase === PHASES.PLAYING && now - (this.lastPosAllAt || 0) > 2500) {
      this.lastPosAllAt = now;
      this.broadcastPositionsAll();
    }
    if (this.phase === PHASES.INTRO && now >= this.phaseEndsAt) this.beginPlaying();
    if (this.phase === PHASES.MEETING && g.meeting) {
      const m = g.meeting;
      if (m.stage === 'discuss' && now >= m.discussionEndsAt) {
        m.stage = 'vote';
        m.votingEndsAt = now + this.settings.votingTime * 1000;
        this.phaseEndsAt = m.votingEndsAt;
        this.broadcast({ t: 'ev', kind: 'vote_stage', endsAt: m.votingEndsAt });
        this.broadcastState();
      } else if (m.stage === 'vote' && now >= m.votingEndsAt) {
        this.finishVoting();
      }
    }
    if (this.phase === PHASES.EJECTED && now >= this.phaseEndsAt) {
      this.phase = PHASES.PLAYING;
      this.phaseEndsAt = 0;
      // pausar sabotaje durante reunión: desplazar tiempos
      if (g.sabotage && g.sabotage.type === 'reactor') {
        const paused = now - (g.meeting ? g.meeting.pausedAt : now);
        g.sabotage.endsAt += Math.max(0, paused);
      }
      this.broadcastState();
      this.broadcastPositionsAll();
      this.checkWin();
    }
    if (g.sabotage) {
      const s = g.sabotage;
      const inMeeting = this.phase === PHASES.MEETING;
      if (s.type === 'lights') {
        if (s.holder) {
          const hp = this.players.get(s.holder);
          const fp = FIX_POINTS.lights;
          if (!hp || !hp.alive || hp.left || this.phase !== PHASES.PLAYING || dist(hp.pos.x, hp.pos.y, fp.x, fp.y) > USE_RANGE + 20) {
            s.holder = null;
            s.since = 0;
          } else if (now - s.since >= 3500) {
            this.clearSabotage('lights');
          }
        }
      } else if (s.type === 'reactor') {
        if (!inMeeting && now >= s.endsAt) {
          this.broadcast({ t: 'ev', kind: 'reactor_boom', x: (FIX_POINTS.reactorA.x + FIX_POINTS.reactorB.x) / 2, y: (FIX_POINTS.reactorA.y + FIX_POINTS.reactorB.y) / 2 });
          return this.endGame(ROLES.IMPOSTOR, 'reactor');
        }
        for (const k of ['holdA', 'holdB']) {
          const h = s[k];
          if (!h) continue;
          const hp = this.players.get(h.seat);
          const fp = FIX_POINTS[k === 'holdA' ? 'reactorA' : 'reactorB'];
          if (!hp || !hp.alive || hp.left || this.phase !== PHASES.PLAYING || dist(hp.pos.x, hp.pos.y, fp.x, fp.y) > USE_RANGE + 20) {
            s[k] = null;
          }
        }
        if (s.holdA && s.holdB && now - Math.max(s.holdA.since, s.holdB.since) >= 3500) {
          this.clearSabotage('reactor');
        }
      } else if (s.type === 'doors' && now >= s.until) {
        this.clearSabotage('doors');
      }
    }
  }

  get roomPublic() {
    return {
      code: this.code,
      players: this.players.size,
      max: this.settings.maxPlayers,
      phase: this.phase,
      host: this.hostId ? this.players.get(this.hostId)?.name || '' : '',
      connected: this.connectedPlayers().length,
    };
  }
}
