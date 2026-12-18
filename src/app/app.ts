// Controlador principal: conecta red, pantallas, mundo Phaser, HUD y audio.
import { h, icon, toast, openModal, clear } from '../ui/dom';
import { MenuScreen, SettingsScreen, HelpScreen, BrowserScreen } from '../ui/screens';
import { LobbyScreen } from '../ui/lobby';
import { Hud } from '../ui/hud';
import { ProfileEditor, sanitizeNameClient } from '../ui/profileEditor';
import { loadSettings, saveSettings, normalizeServerUrl, roomFromHash, setRoomHash, Settings } from './settings';
import { GameSocket } from '../net/client';
import { audio } from '../game/audio';
import { World } from '../game/world';
import { installInput } from '../game/input';
import { ROOM_META } from '../content/labels';
import type { ConnStatus, RoomState, Role, ChatMsg, EndMsg, EvMsg, RoomPublic, Profile, TaskQuestion, AnswerResult } from '../types';

type View = 'menu' | 'settings' | 'help' | 'browser' | 'room' | 'game';
const ROOM = (id: string) => ROOM_META.find((m) => m.id === id);

export class App {
  settings: Settings;
  sock: GameSocket;
  connStatus: ConnStatus = 'idle';
  statusDetail = '';
  latency = 0;
  serverOffset = 0;
  rooms: RoomPublic[] = [];
  state: RoomState | null = null;
  selfId = '';
  role: Role | null = null;
  teammates: { id: string; name: string; color: number }[] = [];
  code = '';
  lobbyChat: ChatMsg[] = [];
  recentMeetingChat: ChatMsg[] = [];
  recentDeadChat: ChatMsg[] = [];
  deadInfo: { text: string; reason: string } | null = null;
  tasksOpen = typeof window === 'undefined' || window.innerWidth > 760; // en móvil, cerrado por defecto
  muted = false;
  pendingCode = '';
  thumbnail = '';
  view: View = 'menu';
  world: World | null = null;
  hud: Hud | null = null;
  menu: MenuScreen;
  settingsView: SettingsScreen;
  help: HelpScreen;
  browser: BrowserScreen;
  lobby: LobbyScreen;
  private viewHost: HTMLElement;
  private loader: HTMLElement;
  private views: Record<Exclude<View, 'game'>, HTMLElement>;
  private pending: { type: 'create' } | { type: 'join'; code: string } | null = null;
  private autoJoin = '';
  private helloDone = false;
  private introKey = '';
  private worldPromise: Promise<World> | null = null;
  private pendingPos = new Map<string, { id: string; x: number; y: number; facing: number; anim: string }>();
  private saveTimer = 0;
  private startPlayingShown = false;

  constructor(private root: HTMLElement) {
    this.settings = loadSettings();
    const p = this.settings.profile;
    if (p.color < 0 || p.color > 9) p.color = Math.floor(Math.random() * 10);
    if (p.topper < 0 || p.topper > 5) p.topper = 0;
    p.name = sanitizeNameClient(p.name || '');

    this.menu = new MenuScreen(this);
    this.settingsView = new SettingsScreen(this);
    this.help = new HelpScreen(this);
    this.browser = new BrowserScreen(this);
    this.lobby = new LobbyScreen(this);
    this.views = { menu: this.menu.root, settings: this.settingsView.root, help: this.help.root, browser: this.browser.root, room: this.lobby.root };
    this.viewHost = h('div', { class: 'views' }, this.menu.root, this.settingsView.root, this.help.root, this.browser.root, this.lobby.root);
    this.root.appendChild(this.viewHost);
    this.loader = h('div', { class: 'load-ov hidden', 'aria-live': 'polite' },
      h('div', { class: 'load-box' },
        h('div', { class: 'load-glitch', 'data-t': 'GLITCH - CP2', text: 'GLITCH - CP2' }),
        h('p', { text: 'Montando la estación…' }),
        h('div', { class: 'load-bar' }, h('div', { class: 'load-fill' }))));
    this.root.appendChild(this.loader);
    audio.setVolumes(this.settings.sfx, this.settings.music);

    this.sock = new GameSocket((t, m) => this.onMessage(t, m), (s, d) => this.onStatus(s, d));
    installInput({ onKeyDown: (c, r) => this.onKeyDown(c, r), onKeyUp: (c) => this.onKeyUp(c) });
    window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
    window.addEventListener('keydown', () => audio.unlock(), { once: true });
    this.autoJoin = roomFromHash();
    this.goto('menu');
    this.connect();
    setInterval(() => { if (this.view === 'browser' && this.sock.isOpen) this.sock.send({ t: 'list_rooms' }); }, 3000);
    window.addEventListener('hashchange', () => {
      const c = roomFromHash();
      if (c && !this.state && this.helloDone && this.view !== 'room') this.joinRoom(c);
    });
  }

  // ---------------------------------------------------------- infra
  now() { return Date.now() + this.serverOffset; }
  hasServer() { return !!this.settings.serverUrl; }
  serverDisplay() {
    const u = this.settings.serverUrl;
    return u ? u.replace(/^wss?:\/\//, '').replace(/^https?:\/\//, '') : '';
  }
  profile(): Profile { return this.settings.profile; }

  private connect() {
    if (!this.hasServer()) return;
    if (this.sock.status === 'open' || this.sock.status === 'connecting') return;
    this.sock.connect(this.settings.serverUrl, this.profile());
  }

  onStatus(s: ConnStatus, detail: string) {
    this.connStatus = s;
    this.statusDetail = detail;
    this.menu.refresh();
    if (s === 'open') {
      this.helloDone = false;
    } else if (s === 'closed') {
      this.helloDone = false;
      if (this.view === 'room' || this.view === 'game') toast('Conexión perdida. Reintentando…', 'warn', 3500);
    }
  }

  async testServer(url: string): Promise<{ ok: boolean; msg: string }> {
    const http = url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/+$/, '');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(`${http}/health`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!r.ok) return { ok: false, msg: `El servidor responde con HTTP ${r.status}.` };
      let j: any = null;
      try { j = await r.json(); } catch { /* no json */ }
      const rooms = j && typeof j.rooms === 'number' ? ` · ${j.rooms} salas` : '';
      const ver = j && (j.protocol || j.version) ? ` · ${j.protocol || j.version}` : '';
      return { ok: true, msg: `Servidor accesible${rooms}${ver}. Pulsa "Guardar y conectar".` };
    } catch {
      clearTimeout(t);
      return { ok: false, msg: 'No se pudo conectar. Comprueba la URL y que el servidor esté activo.' };
    }
  }

  saveSettings(partial: Partial<Settings>) {
    const oldUrl = this.settings.serverUrl;
    this.settings = { ...this.settings, ...partial };
    saveSettings(this.settings);
    audio.setVolumes(this.settings.sfx, this.settings.music, this.muted);
    if (partial.serverUrl !== undefined && this.settings.serverUrl !== oldUrl) {
      this.sock.disconnect();
      this.helloDone = false;
      this.rooms = [];
      this.connect();
    }
  }

  saveAndBack() {
    this.saveSettings({});
    if (this.view === 'room') return;
    this.goto('menu');
  }

  setSound(sfx: number, music: number) {
    this.settings.sfx = sfx;
    this.settings.music = music;
    audio.setVolumes(sfx, music, this.muted);
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => saveSettings(this.settings), 300);
  }

  toggleMute() {
    this.muted = !this.muted;
    audio.setVolumes(this.settings.sfx, this.settings.music, this.muted);
    toast(this.muted ? 'Sonido silenciado' : 'Sonido activado', 'info', 1400);
    this.hud?.refresh();
  }

  applyProfile(p: Profile, persist = true) {
    p.name = sanitizeNameClient(p.name);
    this.settings.profile = { ...p };
    this.sock.updateProfile(this.settings.profile);
    if (persist) saveSettings(this.settings);
    if (this.state && this.state.phase === 'lobby') this.sock.send({ t: 'set_profile', name: p.name, color: p.color, topper: p.topper });
  }

  private validName(): boolean {
    return sanitizeNameClient(this.settings.profile.name).length >= 1;
  }

  private requireServer(): boolean {
    if (this.hasServer()) return true;
    toast('Primero configura la URL de tu servidor en Ajustes', 'warn', 4200);
    this.goto('settings');
    return false;
  }

  // ---------------------------------------------------------- navegación
  goto(v: View, opts: { focus?: string; tab?: string } = {}) {
    this.view = v;
    for (const [name, el] of Object.entries(this.views)) el.classList.toggle('hidden', name !== v);
    document.body.classList.toggle('in-game', v === 'game');
    document.body.classList.toggle('in-lobby', v === 'room');
    if (this.hud) this.hud.root.classList.toggle('hidden', v !== 'game');
    // el motor solo dibuja cuando se ve la partida (ahorra CPU/batería en el lobby y los menús)
    this.world?.setActive(v === 'game');
    if (v !== 'game') { this.hud?.hide(); this.loader.classList.add('hidden'); }
    if (v === 'menu') this.menu.refresh();
    if (v === 'settings') this.settingsView.refresh();
    if (v === 'help') this.help.showTab(opts.tab || 'how');
    if (v === 'browser') { this.browser.refresh(); this.requestRooms(); if (opts.focus === 'code') this.browser.focusCode(); }
    if (v === 'room') this.lobby.refresh();
  }

  requestRooms(_force = false) {
    if (!this.sock.isOpen) { this.connect(); return; }
    this.sock.send({ t: 'list_rooms' });
  }

  // ---------------------------------------------------------- crear / unirse
  createRoom() {
    if (!this.requireServer()) return;
    if (!this.validName()) { this.goto('menu'); toast('Escribe primero el nombre de tu astronauta', 'warn'); return; }
    audio.unlock(); audio.play('click');
    const payload = { t: 'create_room', ...this.profile() };
    if (!this.sock.isOpen) { this.pending = { type: 'create' }; this.connect(); toast('Conectando con el servidor…', 'info'); return; }
    this.sock.send(payload);
  }

  joinRoom(code: string) {
    const c = code.trim().toUpperCase();
    if (!this.requireServer()) return;
    if (!this.validName()) { this.goto('menu'); toast('Escribe primero el nombre de tu astronauta', 'warn'); return; }
    audio.unlock(); audio.play('click');
    if (!this.sock.isOpen) { this.pending = { type: 'join', code: c }; this.pendingCode = c; this.connect(); toast('Conectando con el servidor…', 'info'); return; }
    this.sock.send({ t: 'join_room', code: c, ...this.profile() });
  }

  shareLink(): string {
    const u = new URL(location.origin + location.pathname + location.search);
    // Si el anfitrión tiene servidor configurado, el enlace lo lleva para que los
    // invitados conecten sin tocar Ajustes (https:// se lee mejor que wss://).
    const srv = this.settings.serverUrl;
    if (srv && !u.searchParams.get('server')) {
      u.searchParams.set('server', srv.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:'));
    }
    return `${u.origin}${u.pathname}${u.search}#room=${this.code}`;
  }

  confirmLeave() {
    const m = openModal(h('div', { class: 'confirm-card' },
      h('h2', { text: '¿Salir de la sala?' }),
      h('p', { class: 'muted', text: this.state && this.state.phase !== 'lobby' && this.state.phase !== 'end' ? 'La partida continúa sin ti. Podrás volver si usas el código.' : 'Volverás al menú principal.' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn-danger', type: 'button', onClick: () => { m.close(); this.leaveRoom(); } }, 'Salir'),
        h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => m.close() }, 'Seguir jugando'))));
  }

  leaveRoom() {
    if (this.sock.isOpen && this.state) this.sock.send({ t: 'leave_room' });
    this.cleanupRoom();
    this.goto('menu');
  }

  private cleanupRoom() {
    this.pendingPos.clear();
    this.code = '';
    this.state = null;
    this.role = null;
    this.teammates = [];
    this.deadInfo = null;
    this.introKey = '';
    this.startPlayingShown = false;
    setRoomHash('');
    audio.stopAmbience();
    this.hud?.hide();
    this.world?.reset();
  }

  // ---------------------------------------------------------- acciones de sala
  setReady(r: boolean) { audio.unlock(); audio.play('ready'); this.sock.send({ t: 'set_ready', ready: !!r }); }
  updateSettings(partial: any) {
    const s = this.state;
    if (!s) return;
    this.sock.send({ t: 'update_settings', settings: { ...s.settings, ...partial } });
  }
  startGame() { audio.play('beep'); this.sock.send({ t: 'start_game' }); }
  restart() { this.sock.send({ t: 'restart_game' }); }
  kick(seatId: string) { this.sock.send({ t: 'kick', seatId }); }
  sendChat(text: string, _ch?: string) {
    const t = text.trim().slice(0, 140);
    if (t) this.sock.send({ t: 'chat', text: t });
  }
  sendAnswer(qid: string, option: number) { this.sock.send({ t: 'answer', qid, option }); }
  sendVote(target: string) { this.sock.send({ t: 'vote', target }); audio.play('click'); }
  sabotage(type: 'lights' | 'reactor' | 'doors', room?: string) { this.sock.send({ t: 'sabotage', type, room }); audio.play('sabotage'); }
  onQuestionClosed() { /* reservado para futuras pausas */ }

  private interact(kind: 'terminal' | 'emergency' | 'vent', extra: { room?: string; ventId?: string }) {
    if (kind === 'emergency') {
      this.hud?.confirmEmergency(() => this.sock.send({ t: 'interact', kind: 'emergency' }));
      return;
    }
    if (kind === 'terminal') this.sock.send({ t: 'interact', kind, roomId: extra.room });
    else this.sock.send({ t: 'interact', kind, ...extra });
  }

  // ---------------------------------------------------------- mundo
  private async ensureWorld(): Promise<World> {
    if (this.world) return this.world;
    if (this.worldPromise) return this.worldPromise;
    const host = document.getElementById('game-host')!;
    this.worldPromise = World.create(host, this.profile(), {
      onMove: (x, y, vx, vy, facing, anim) => this.sock.send({ t: 'move', x, y, vx, vy, facing, anim }),
      onUse: (kind, extra) => { if (kind === 'terminal' || kind === 'emergency' || kind === 'vent') this.interact(kind, extra); },
      onFixHold: (kind, action, console) => this.sock.send({ t: 'fix', kind, action, console }),
      onReport: () => this.sock.send({ t: 'report' }),
      onKill: (id) => this.sock.send({ t: 'kill', target: id }),
      onVentOpen: () => this.hud?.openVentPick(),
      onSabotageOpen: () => this.hud?.openSabotage(),
      onActions: (a) => this.hud?.setActions(a),
      onThumbnail: (url) => { this.thumbnail = url; this.hud?.setThumbnail(url); if (this.view === 'room') this.lobby.refresh(); },
    }).then((w) => {
      this.world = w;
      w.setActive(this.view === 'game');
      this.hud = new Hud(this, w);
      this.root.appendChild(this.hud.root);
      this.hud.hide();
      this.hud.setRole(this.role);
      this.hud.setSelfId(this.selfId);
      if (w.thumbnail) this.hud.setThumbnail(w.thumbnail);
      this.loader.classList.add('hidden');
      if (this.pendingPos.size) { w.applyPosAll([...this.pendingPos.values()]); this.pendingPos.clear(); }
      if (this.state && this.state.phase === 'intro') this.maybeIntro(this.state);
      else if (this.state && this.state.phase === 'playing') this.showRoleIfMissing(this.state);
      if (this.state) { w.setSelfId(this.state.selfId || this.selfId); w.setState(this.state); w.setGhost(!(this.state.players.find((p) => p.id === this.selfId)?.alive ?? true)); }
      w.setRole(this.role, this.teammates);
      return w;
    });
    return this.worldPromise;
  }

  private onKeyDown(code: string, repeat: boolean) {
    if (this.view !== 'game' || !this.hud || !this.world) return;
    if (this.hud.hasBlocking()) return;
    if (repeat && ['KeyE', 'KeyR', 'KeyQ', 'KeyV', 'KeyF', 'KeyM', 'KeyT'].includes(code)) return;
    if (code === 'KeyM') { this.hud.openMap(); return; }
    if (code === 'KeyT') { this.hud.toggleTasks(); return; }
    this.world.handleKey(code, repeat);
  }

  private onKeyUp(code: string) { if (this.view === 'game') this.world?.handleKeyUp(code); }

  // ---------------------------------------------------------- mensajes del servidor
  private onMessage(type: string, msg: any) {
    switch (type) {
      case 'hello_ok': this.onHello(msg); break;
      case 'error': this.onError(msg); break;
      case 'rooms': this.rooms = msg.rooms || []; this.browser.setRooms(this.rooms); break;
      case 'room_state': this.onState(msg as RoomState); break;
      case 'role': this.onRole(msg); break;
      case 'chat': this.onChat(msg); break;
      case 'chat_log': this.lobbyChat = msg.list || []; this.lobby.setLog(this.lobbyChat); break;
      case 'task_question': audio.unlock(); audio.play('beep'); this.hud?.openQuestion(msg as TaskQuestion); break;
      case 'answer_result': this.onAnswer(msg as AnswerResult); break;
      case 'dead': this.onDead(msg); break;
      case 'end': this.onEnd(msg as EndMsg); break;
      case 'ev': this.onEv(msg as EvMsg); break;
      case 'pos': {
        // se guardan por si el mundo aún no existe (primera partida en un dispositivo lento)
        this.pendingPos.set(msg.id, { id: msg.id, x: msg.x, y: msg.y, facing: msg.facing, anim: msg.anim });
        if (this.pendingPos.size > 20) this.pendingPos.delete(this.pendingPos.keys().next().value as string);
        this.world?.applyPos(msg);
        break;
      }
      case 'pos_all': {
        for (const e of msg.list || []) this.pendingPos.set(e.id, { id: e.id, x: e.x, y: e.y, facing: e.facing, anim: e.anim });
        this.world?.applyPosAll(msg.list || []);
        break;
      }
      case 'pong': this.latency = msg.rtt ?? msg.latency ?? 0; this.serverOffset = (msg.serverTime || Date.now()) - Date.now() - (msg.rtt || 0) / 2; this.hud?.setLatency(this.latency); this.menu.refresh(); break;
      case 'left_room': this.cleanupRoom(); this.goto('menu'); break;
      case 'kicked': toast(msg.reason || 'Te han expulsado de la sala', 'bad'); this.cleanupRoom(); this.goto('menu'); break;
      default: break;
    }
  }

  private onHello(msg: any) {
    this.helloDone = true;
    if (msg.selfId) this.selfId = msg.selfId;
    if (msg.room) {
      this.code = msg.room;
      setRoomHash(this.code);
      if (msg.resumed) toast('Reconectado a la sala', 'ok', 2200);
      void this.ensureWorld().then(() => {
        if (this.view !== 'room' && this.view !== 'game') this.goto(this.state && this.state.phase !== 'lobby' ? 'game' : 'room');
      });
      return;
    }
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (p.type === 'create') this.sock.send({ t: 'create_room', ...this.profile() });
      else this.sock.send({ t: 'join_room', code: p.code, ...this.profile() });
      return;
    }
    if (this.autoJoin) {
      const c = this.autoJoin;
      this.autoJoin = '';
      this.joinRoom(c);
      return;
    }
    if (this.view === 'browser') this.requestRooms();
  }

  private onError(msg: any) {
    audio.play('error');
    const m = String(msg.message || 'Ha ocurrido un error');
    toast(m, 'bad', 4000);
    if (msg.code === 'room_gone' || msg.code === 'not_in_room') { this.cleanupRoom(); this.goto('menu'); }
    if (msg.code === 'protocol') { this.sock.disconnect(); }
    if (msg.code === 'not_found' || msg.code === 'in_game' || msg.code === 'join_failed') {
      this.pendingCode = '';
    }
  }

  private onState(s: RoomState) {
    const prev = this.state?.phase;
    this.state = s;
    this.selfId = s.selfId || this.selfId;
    this.code = s.code;
    if (this.role !== s.myRole) { this.role = s.myRole; }
    const me = s.players.find((p) => p.id === this.selfId);
    if (s.phase === 'lobby') {
      this.introKey = '';
      this.startPlayingShown = false;
      if (this.view !== 'room' || prev !== 'lobby') { this.hud?.hide(); this.world?.reset(); this.goto('room'); }
      this.lobby.update(s);
      if (this.hud) this.hud.updateState(s);
      this.world?.setFrozen(true);
      return;
    }
    // fases de partida
    if (!this.world) this.loader.classList.remove('hidden');
    void this.ensureWorld().then((w) => {
      w.setSelfId(this.selfId);
      w.setRole(this.role, this.teammates);
      w.setState(s);
      if (this.role && this.hud) this.hud.setRole(this.role);
      w.setGhost(!(me?.alive ?? true));
      if (this.view !== 'game') this.goto('game');
      if (this.hud) { this.hud.show(); this.hud.updateState(s); }
      if (s.phase === 'intro') {
        w.setFrozen(true);
        this.maybeIntro(s);
      } else if (s.phase === 'playing') {
        if (!this.introKey) this.showRoleIfMissing(s);
        w.setFrozen(false);
        this.hud?.closeModal('ejected'); this.hud?.closeMeeting();
        if (!this.startPlayingShown) { this.startPlayingShown = true; audio.play('beep'); }
        audio.startAmbience();
      } else if (s.phase === 'meeting') {
        w.setFrozen(true);
        if (this.hud) {
          if (!this.hud.hasMeeting() && s.meeting) this.hud.showMeeting(this.meetingInfo(s));
          else this.hud.updateMeeting(s);
        }
      } else if (s.phase === 'ejected') {
        w.setFrozen(true);
        this.hud?.closeMeeting();
      } else if (s.phase === 'end') {
        w.setFrozen(true);
        audio.stopAmbience();
      }
    });
  }

  private meetingInfo(s: RoomState) {
    const m = s.meeting!;
    const caller = s.players.find((p) => p.id === m.callerId);
    const victim = s.players.find((p) => p.id === m.victimId);
    return { reason: m.reason, callerId: m.callerId, callerName: caller?.name || '', victimId: m.victimId, victimName: victim?.name || null, discussionMs: s.settings.discussionTime * 1000, votingMs: s.settings.votingTime * 1000 };
  }

  private maybeIntro(s: RoomState) {
    if (s.phase !== 'intro' || !this.role || !this.hud) return;
    const key = `${s.code}:${s.phaseEndsAt}`;
    if (this.introKey === key) return;
    this.introKey = key;
    const count = this.teammates.length + 1;
    this.hud.showIntro(this.role, this.teammates, count, s.introEndsAt || this.now() + 6500);
  }

  /** Si el mundo tardó en cargar y la intro ya terminó, enseña igualmente el cartel de rol unos segundos. */
  private showRoleIfMissing(s: RoomState) {
    if (this.introKey || !this.role || !this.hud) return;
    this.introKey = `${s.code}:late`;
    this.hud.showIntro(this.role, this.teammates, this.teammates.length + 1, this.now() + 4500);
  }

  private onRole(msg: any) {
    this.role = msg.role;
    this.teammates = msg.teammates || [];
    void this.ensureWorld().then((w) => {
      w.setRole(this.role, this.teammates);
      this.hud?.setRole(this.role);
      this.hud?.refresh();
      if (this.state) this.maybeIntro(this.state);
    });
  }

  private onChat(m: ChatMsg) {
    if (m.ch === 'lobby') {
      this.lobbyChat.push(m);
      if (this.lobbyChat.length > 40) this.lobbyChat.shift();
      if (this.view === 'room') this.lobby.appendChat(m);
    } else if (m.ch === 'meeting') {
      this.recentMeetingChat.push(m);
      if (this.recentMeetingChat.length > 40) this.recentMeetingChat.shift();
      this.hud?.appendMeetingChat(m);
      if (m.from && m.from.id !== this.selfId) audio.play('chat');
    } else if (m.ch === 'dead') {
      this.recentDeadChat.push(m);
      if (this.recentDeadChat.length > 40) this.recentDeadChat.shift();
      this.hud?.appendDeadChat(m);
    } else if (m.ch === 'system') {
      if (this.view === 'room') this.lobby.appendChat(m);
      else toast(m.text, 'info', 3200);
    }
  }

  private onAnswer(r: AnswerResult) {
    this.hud?.showAnswer(r);
    if (r.correct) audio.play('correct'); else audio.play('wrong');
    if (r.correct && r.done) {
      audio.play('task_done');
      const roomId = this.hud?.questionRoomId();
      if (roomId && this.world) { const p = this.world.terminalPos(roomId); this.world.taskFx(p.x, p.y); }
    }
  }

  private onDead(msg: any) {
    const by = msg.byName ? `Te ha eliminado ${msg.byName}.` : '';
    const text = msg.reason === 'expulsado' ? 'Has sido expulsado de la estación por votación.' : msg.reason === 'desconexión' ? 'Estuviste demasiado tiempo desconectado.' : `${by} Ahora eres un fantasma: completa tareas y chatea solo con otros fantasmas.`;
    this.deadInfo = { text, reason: msg.reason };
    this.world?.setGhost(true);
    this.hud?.refresh();
    audio.play('ghost');
    toast(msg.reason === 'expulsado' ? 'Has sido expulsado' : 'Has sido eliminado. Ahora eres un fantasma.', 'bad', 5000);
  }

  private onEnd(e: EndMsg) {
    audio.stopAmbience();
    this.hud?.closeQuestion(false);
    this.hud?.closeMeeting();
    this.hud?.closeEjected();
    this.world?.setFrozen(true);
    this.hud?.showEnd(e);
  }

  private onEv(msg: EvMsg) {
    const k = msg.kind;
    switch (k) {
      case 'start_playing':
        // el cartel de rol se cierra con su propio temporizador (o con "Continuar"),
        // para no cerrarlo antes de tiempo si el mapa tardó en cargar
        break;
      case 'task_done': {
        if (msg.byId === this.selfId) break;
        audio.play('task_done');
        toast(`${msg.name} completó una tarea en ${ROOM(msg.room)?.short || 'una sala'}`, 'info', 2600);
        const p = this.world?.terminalPos(msg.room);
        if (p && this.world) this.world.floatText(p.x, p.y - 100, '✓ TAREA', '#38f5a0');
        break;
      }
      case 'kill':
        this.hud?.closeQuestion();
        this.world?.killFx(msg.x, msg.y);
        audio.play('kill');
        toast(`Has eliminado a ${msg.name}`, 'bad', 2600);
        break;
      case 'body_new':
        this.world?.addBody(msg.body);
        audio.play('beep');
        toast('Has encontrado un cuerpo… ¡repórtalo con R!', 'warn', 4500);
        break;
      case 'meeting': {
        this.world?.meetingFx();
        audio.play('meeting');
        this.hud?.closeQuestion();
        this.hud?.closeModal('map'); this.hud?.closeModal('sab'); this.hud?.closeModal('vent'); this.hud?.closeModal('emerg');
        this.hud?.showMeeting({ reason: msg.reason, callerId: msg.callerId, callerName: msg.callerName, victimId: msg.victimId, victimName: msg.victimName, discussionMs: msg.discussionMs, votingMs: msg.votingMs });
        this.world?.setFrozen(true);
        break;
      }
      case 'vote_stage':
        audio.play('beep');
        toast('Empieza la votación: elige a quién expulsar o salta el voto', 'info', 3200);
        if (this.state) this.hud?.updateMeeting(this.state);
        break;
      case 'ejected':
        audio.play('eject');
        this.hud?.showEjected(msg);
        break;
      case 'sabotage': {
        const byName = msg.byName || null;
        void byName;
        if (msg.stype === 'reactor') { audio.play('alarm'); toast('¡ALARMA DE REACTOR! La tripulación tiene 45 s para reparar A y B', 'bad', 6000); }
        else if (msg.stype === 'lights') { audio.play('sabotage'); toast('¡Luces apagadas! Repara el cuadro eléctrico en Núcleo JavaScript', 'warn', 5000); }
        else { audio.play('sabotage'); toast(`Compuertas cerradas en ${ROOM(msg.room)?.name || 'una sala'}`, 'warn', 4000); }
        break;
      }
      case 'fix':
        this.world?.cancelHold();
        this.hud?.refresh();
        audio.play('fix');
        toast(msg.ftype === 'lights' ? 'Luces reparadas' : 'Reactor estabilizado', 'ok', 2600);
        break;
      case 'fix_cancelled':
        this.world?.cancelHold();
        break;
      case 'fix_started':
        audio.play('beep');
        break;
      case 'vented':
        this.world?.ventFx(msg.x, msg.y);
        this.world?.applyPos({ id: this.selfId, x: msg.x, y: msg.y, facing: 1, anim: 'idle' });
        this.world?.teleportSelf(msg.x, msg.y);
        audio.play('vent');
        break;
      case 'vent_used':
        this.world?.ventFx(msg.x, msg.y);
        audio.play('vent');
        toast(`Alguien ha usado un respiradero en ${ROOM(msg.room)?.short || 'una sala'}`, 'warn', 3200);
        break;
      case 'reactor_boom':
        this.world?.killFx(msg.x, msg.y);
        audio.play('lose');
        break;
      case 'win':
        audio.play((msg.winner === 'crew' && this.role === 'crew') || (msg.winner === 'impostor' && this.role === 'impostor') ? 'win' : 'lose');
        break;
      default: break;
    }
  }
}
