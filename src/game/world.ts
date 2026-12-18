// Escena Phaser: dibuja la estación, mueve al jugador, interpola a los demás, calcula la visión y las acciones.
import Phaser from 'phaser';
import * as M from '../../shared/map.js';
import { ASSET, DIR, HATS, HERO_STYLES, HERO_FEET_Y, HERO_FRAME_H, HERO_FRAME_W, HERO_SCALE, dirFromVector, headBox, heroFrame } from './art/heroes';
import { moveVector } from './input';
import { ROOM_META } from '../content/labels';
import type { RoomState, PlayerInfo, BodyInfo, Profile, Role, MyTask } from '../types';

const MAP_W = M.MAP_WIDTH as number;
const MAP_H = M.MAP_HEIGHT as number;
const PR = M.PLAYER_RADIUS as number;
const MAP_SCALE = M.MAP_SCALE as number;
// Física del jugador (unidades de mundo por segundo)
const SPEED = 330;
const GHOST_SPEED = 400;
const ACCEL = 16; // respuesta al pulsar (más alto = más directo)
const DECEL = 22; // frenada al soltar

// rangos de interacción (algo por debajo de los del servidor para no pedir acciones que rechazaría)
const R_USE = 128;
const R_REPORT = 150;
const R_EMERGENCY = 198;
const R_VENT = 88;
const R_KILL = 108;
const R_FIX = 135;
const VISION = 620;
const VISION_LIGHTS = 210;

const ROOMS = M.ROOMS as { id: string; name: string; short: string; floor: { x: number; y: number; w: number; h: number } }[];
const TERMINALS = M.TERMINALS as { id: string; room: string; x: number; y: number }[];
const VENTS = M.VENTS as { id: string; x: number; y: number; room: string }[];
const DOORS = M.DOORS as { id: string; room: string; orient: 'h' | 'v'; x: number; y: number; w: number; h: number }[];
const COLORS = M.COLORS as { id: number; name: string; hex: string }[];
const EMERGENCY = M.EMERGENCY as { x: number; y: number; r: number };
const FIX = M.FIX_POINTS as Record<string, { kind: 'lights' | 'reactor'; x: number; y: number; room: string; label: string }>;

export type UseKind = 'terminal' | 'emergency' | 'fix-lights' | 'fix-reactor' | 'vent';

export interface UseAction {
  kind: UseKind;
  label: string;
  room?: string;
  ventId?: string;
  console?: 'A' | 'B';
  d: number;
}

export interface ActionState {
  use: { enabled: boolean; kind: UseKind | null; label: string; room?: string; ventId?: string; console?: 'A' | 'B' };
  report: boolean;
  kill: { enabled: boolean; ready: boolean; pct: number; targetId: string | null; targetName: string };
  vent: boolean;
  sabotage: boolean;
  prompt: string | null;
}

const emptyActions = (): ActionState => ({
  use: { enabled: false, kind: null, label: '' },
  report: false,
  kill: { enabled: false, ready: false, pct: 1, targetId: null, targetName: '' },
  vent: false,
  sabotage: false,
  prompt: null,
});

export interface WorldHandlers {
  onMove: (x: number, y: number, vx: number, vy: number, facing: number, anim: string) => void;
  onUse: (kind: UseKind, extra: { room?: string; ventId?: string; console?: 'A' | 'B' }) => void;
  onFixHold: (kind: 'lights' | 'reactor', action: 'start' | 'stop', console?: 'A' | 'B') => void;
  onReport: () => void;
  onKill: (targetId: string) => void;
  onVentOpen: () => void;
  onSabotageOpen: () => void;
  onActions: (a: ActionState) => void;
  onThumbnail?: (url: string) => void;
}

export function colorHex(idx: number): string {
  const c = COLORS[Math.max(0, Math.min(COLORS.length - 1, idx | 0))];
  return c ? c.hex : '#3aa0ff';
}

// ------------------------------------------------------------------ vista de jugador
const PLAYER_LABEL_Y = -100;
const PLAYER_TAG_Y = -120;
const FEET_OX = HERO_FRAME_W / 2;

class PlayerView {
  id: string;
  name = '';
  colorIdx = 1;
  topper = 0;
  x: number;
  y: number;
  tx: number;
  ty: number;
  facing = 0;
  dir: number = DIR.DOWN;
  anim = 'idle';
  alive = true;
  ghost = false;
  connected = true;
  init = false;
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  hat: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  tag: Phaser.GameObjects.Text;
  isSelf: boolean;
  private walkT = 0;
  private taskT = 0;
  private glyphT = 0;
  private glyphN = 0;
  private lastX = 0;
  private lastY = 0;
  private movingRemote = 0;

  constructor(private scene: MainScene, id: string, p: { name: string; color: number; topper: number }, self: boolean) {
    this.id = id;
    this.isSelf = self;
    this.x = this.tx = this.lastX = M.EMERGENCY.x as number;
    this.y = this.ty = this.lastY = (M.EMERGENCY.y as number) + 200;
    this.shadow = scene.add.ellipse(0, 0, 50, 16, 0x000000, 0.35);
    this.sprite = scene.add.image(0, 0, 'heroes', 0).setOrigin(0.5, HERO_FEET_Y / HERO_FRAME_H).setScale(HERO_SCALE);
    this.hat = scene.add.image(0, 0, 'hat0').setOrigin(0, 1).setVisible(false);
    this.body = scene.add.container(0, 0, [this.sprite, this.hat]);
    this.label = scene.add.text(0, PLAYER_LABEL_Y, '', {
      fontFamily: 'Rajdhani, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#05060f', strokeThickness: 6,
    }).setOrigin(0.5, 1);
    this.tag = scene.add.text(0, PLAYER_TAG_Y, '', {
      fontFamily: 'Orbitron, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#ff2e88',
      stroke: '#05060f', strokeThickness: 5,
    }).setOrigin(0.5, 1);
    this.container = scene.add.container(this.x, this.y, [this.shadow, this.body, this.label, this.tag]);
    this.setLook(p.name, p.color, p.topper);
  }

  setLook(name: string, color: number, topper: number) {
    this.colorIdx = Math.max(0, Math.min(9, color | 0));
    this.topper = Math.max(0, Math.min(5, topper | 0));
    this.name = name || 'Jugador';
    this.label.setText(this.isSelf ? `${this.name} (tú)` : this.name);
    this.label.setColor(colorHex(this.colorIdx));
    this.hat.setTexture(`hat${this.topper}`);
  }

  setTarget(x: number, y: number, facing: number, anim: string, snap = false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!this.init || snap) { this.x = this.tx = x; this.y = this.ty = y; this.init = true; }
    else { this.tx = x; this.ty = y; }
    if (!this.isSelf && Number.isInteger(facing) && facing >= 0 && facing <= 7) this.facing = facing;
    this.anim = anim;
  }

  setFlags(alive: boolean, connected: boolean, ghost: boolean) {
    this.alive = alive;
    this.connected = connected;
    this.ghost = ghost;
  }

  /** Coloca el accesorio sobre el casco según la dirección del sprite. */
  private placeHat(dir: number) {
    const conf = HATS[this.topper];
    const hatTex = this.scene.textures.get(`hat${this.topper}`).getSourceImage() as HTMLImageElement;
    if (!conf || !hatTex || !hatTex.width || dir === DIR.ACTION || (conf.front && (dir === DIR.UP || dir === DIR.UP_LEFT || dir === DIR.UP_RIGHT))) {
      this.hat.setVisible(false);
      return;
    }
    const hb = headBox(dir);
    const W = hb.w;
    const hatW = conf.w * W;
    let left = hb.cx - W / 2 + conf.dx * W;
    const flip = dir === DIR.LEFT || dir === DIR.UP_LEFT;
    if (flip) left = hb.cx + W / 2 - conf.dx * W - hatW;
    const bottom = hb.top + conf.k * W;
    this.hat.setVisible(true).setFlipX(flip);
    this.hat.setPosition((left - FEET_OX) * HERO_SCALE, (bottom - HERO_FEET_Y) * HERO_SCALE);
    this.hat.setScale((hatW * HERO_SCALE) / hatTex.width);
  }

  update(dt: number, time: number, _selfImpostor: boolean, teammate: boolean, viewerGhost = false) {
    if (!this.alive && !this.ghost) {
      this.container.setVisible(false);
      return;
    }
    // los fantasmas solo los ven otros fantasmas (y ellos mismos)
    if (this.ghost && !viewerGhost && !this.isSelf) {
      this.container.setVisible(false);
      return;
    }
    this.container.setVisible(true);
    if (!this.init) return;
    if (this.isSelf) { this.x = this.tx; this.y = this.ty; }
    else {
      // interpolación suave hacia la última posición del servidor (con un poco de extrapolación)
      const k = 1 - Math.exp(-dt * 12);
      this.x += (this.tx - this.x) * k;
      this.y += (this.ty - this.y) * k;
    }
    const mvx = this.x - this.lastX;
    const mvy = this.y - this.lastY;
    this.lastX = this.x;
    this.lastY = this.y;
    const speed = Math.hypot(mvx, mvy) / Math.max(dt, 0.001);
    let walking: boolean;
    if (this.isSelf) {
      walking = this.anim === 'walk';
      this.dir = this.facing;
    } else {
      this.movingRemote = speed > 40 ? 0.15 : Math.max(0, this.movingRemote - dt);
      walking = this.movingRemote > 0 || this.anim === 'walk';
      const d = speed > 40 ? dirFromVector(mvx, mvy) : null;
      this.dir = d ?? this.facing;
    }
    if (this.anim === 'task') this.dir = DIR.ACTION;
    let dir = this.dir;
    this.container.setPosition(this.x, this.y);
    this.container.setDepth(Math.floor(this.y));
    this.container.setAlpha(this.connected ? 1 : 0.45);
    this.sprite.setFrame(heroFrame(this.colorIdx, dir));
    this.placeHat(dir);
    // animación procedimental: rebote al andar, balanceo y respiración en reposo
    if (this.ghost) {
      this.walkT += dt;
      this.body.setY(-10 + Math.sin(time / 380) * 5);
      this.body.setRotation(Math.sin(time / 600) * 0.05);
      this.body.setAlpha(0.55);
      this.sprite.setTint(0xc8f4ff);
      this.shadow.setVisible(false);
    } else {
      this.body.setAlpha(1);
      this.sprite.clearTint();
      this.shadow.setVisible(true);
      const st = HERO_STYLES[this.colorIdx] || HERO_STYLES[0];
      this.sprite.setX(0);
      if (this.anim === 'task') {
        this.walkT = 0;
        this.animTask(dt, time, st);
      } else if (walking) {
        this.taskT = 0;
        this.animWalk(dt, time, st);
      } else {
        this.walkT = 0;
        this.taskT = 0;
        const br = Math.sin(time / 520 + this.colorIdx * 1.7) * 0.012;
        this.body.setY(0);
        this.body.setRotation(0);
        this.body.setScale(1 - br * 0.5, 1 + br);
        this.shadow.setScale(1, 1);
      }
    }
    this.tag.setText(teammate ? 'GLITCH' : '').setVisible(teammate);
    this.tag.setPosition(0, this.ghost ? PLAYER_TAG_Y - 10 : PLAYER_TAG_Y);
    this.label.setPosition(0, this.ghost ? PLAYER_LABEL_Y - 10 : PLAYER_LABEL_Y);
  }

  /** Paso propio de cada héroe. */
  private animWalk(dt: number, time: number, st: (typeof HERO_STYLES)[number]) {
    const w = st.walk;
    this.walkT += dt * w.f;
    const ph = this.walkT;
    const side = this.dir === DIR.LEFT || this.dir === DIR.UP_LEFT ? -1 : this.dir === DIR.RIGHT || this.dir === DIR.UP_RIGHT ? 1 : 0;
    let b = Math.abs(Math.sin(ph));
    let rot = Math.sin(ph) * w.sway;
    let y = -b * w.bob;
    let sx = 1 + b * w.sq * 0.6;
    let sy = 1 - b * w.sq;
    switch (w.gait) {
      case 'skip': y = -Math.pow(b, 0.6) * w.bob; break; // saltito largo arriba
      case 'stomp': { const c = Math.pow(1 - b, 6); sx = 1 + c * w.sq; sy = 1 - c * w.sq; y = -b * w.bob; break; } // aterriza aplastado
      case 'shuffle': y = -b * w.bob; rot += Math.sin(ph * 2) * 0.02; break;
      case 'float': y = -6 - Math.sin(time / 260) * w.bob - b * 2; rot = Math.sin(time / 420) * w.sway; sx = 1; sy = 1; break;
      case 'hop': { const hb = Math.max(0, Math.sin(ph)); y = -hb * w.bob; const land = hb < 0.15 ? (0.15 - hb) / 0.15 : 0; sx = 1 + land * w.sq; sy = 1 - land * w.sq; rot = 0; break; }
      case 'twirl': rot = Math.sin(ph * 0.5) * w.sway; break;
      case 'glide': y = -2 - Math.sin(ph * 0.5) * w.bob; sx = 1; sy = 1; break;
      case 'glitch':
        if (Math.sin(time / 70 + this.colorIdx) > 0.93) { this.sprite.setX((Math.random() - 0.5) * 8); this.sprite.setTint(0xff9aa8); }
        else this.sprite.clearTint();
        break;
      case 'spring': { const sp = Math.sin(ph); y = -Math.max(0, sp) * w.bob; sy = 1 + sp * w.sq * 0.6; sx = 1 - sp * w.sq * 0.4; break; }
      default: break;
    }
    rot += side * w.lean;
    this.body.setY(y);
    this.body.setRotation(rot);
    this.body.setScale(sx, sy);
    this.shadow.setScale(1 - Math.min(0.4, -y / 40), 1);
  }

  /** Animación propia al resolver una tarea (pose de acción + movimiento + símbolos que salen). */
  private animTask(dt: number, time: number, st: (typeof HERO_STYLES)[number]) {
    this.taskT += dt;
    const t = this.taskT;
    let y = -4, rot = 0, sx = 1, sy = 1;
    switch (st.task.fx) {
      case 'hammer': { const h = Math.pow(Math.max(0, Math.sin(t * 9)), 4); rot = -h * 0.12; sy = 1 - h * 0.04; break; }
      case 'paint': rot = Math.sin(t * 2.6) * 0.12; y = -4 - Math.abs(Math.sin(t * 2.6)) * 3; break;
      case 'tap': y = -4 - Math.abs(Math.sin(t * 22)) * 2; rot = Math.sin(t * 11) * 0.015; break;
      case 'float': y = -12 - Math.sin(t * 2) * 7; rot = Math.sin(t * 1.3) * 0.06; break;
      case 'scan': { const p = 1 + Math.sin(t * 4) * 0.03; sx = p; sy = p; rot = Math.sin(t * 1.5) * 0.05; break; }
      case 'hunt': { const hp = Math.max(0, Math.sin(t * 6)); y = -4 - hp * 9; sx = 1 + (1 - hp) * 0.03; break; }
      case 'pixel': rot = Math.sin(t * 7) * 0.06; y = -4 - Math.abs(Math.sin(t * 7)) * 4; break;
      case 'sketch': rot = Math.sin(t * 1.2) * 0.04; y = -4 - Math.sin(t * 1.2) * 2; this.sprite.setX(Math.sin(t * 2.4) * 3); break;
      case 'glitch':
        if (Math.sin(t * 13) > 0.7) { this.sprite.setX((Math.random() - 0.5) * 10); this.sprite.setTint(Math.random() < 0.5 ? 0xff7a8a : 0x9af7ff); }
        else this.sprite.clearTint();
        break;
      case 'plug': { const pl = Math.max(0, Math.sin(t * 3)); sy = 1 + pl * 0.05; sx = 1 - pl * 0.03; if (pl > 0.97) this.sprite.setTint(0xbff6ff); else this.sprite.clearTint(); break; }
      default: break;
    }
    this.body.setY(y);
    this.body.setRotation(rot);
    this.body.setScale(sx, sy);
    this.shadow.setScale(1, 1);
    this.glyphT += dt;
    if (this.glyphT >= st.task.every) {
      this.glyphT = 0;
      const g = st.task.glyphs[this.glyphN++ % st.task.glyphs.length];
      this.scene.emitGlyph(this.x + (Math.random() - 0.5) * 50, this.y - 105, g, colorHex(this.colorIdx), this.container.depth + 1);
    }
  }

  destroy() { this.container.destroy(); }
}

// ------------------------------------------------------------------ escena
class MainScene extends Phaser.Scene {
  mapImg!: Phaser.GameObjects.Image;
  players = new Map<string, PlayerView>();
  bodies = new Map<string, Phaser.GameObjects.Container>();
  bodyPings = new Map<string, Phaser.GameObjects.Graphics>();
  doorG = new Map<string, Phaser.GameObjects.Graphics>();
  markerG!: Phaser.GameObjects.Graphics;
  holdG!: Phaser.GameObjects.Graphics;
  visionCanvas!: HTMLCanvasElement;
  visionCtx!: CanvasRenderingContext2D;
  visionOverlay!: Phaser.GameObjects.Image;
  reactorG!: Phaser.GameObjects.Graphics;
  alarmG!: Phaser.GameObjects.Graphics;
  dust: Phaser.GameObjects.Image[] = [];
  fx!: Phaser.GameObjects.Particles.ParticleEmitter;
  fxSpark!: Phaser.GameObjects.Particles.ParticleEmitter;
  zoom = 1;
  self?: PlayerView;
  selfX = M.EMERGENCY.x as number;
  selfY = (M.EMERGENCY.y as number) + 200;
  velX = 0;
  velY = 0;
  selfDir: number = DIR.DOWN;
  ventG!: Phaser.GameObjects.Graphics;
  stars!: Phaser.GameObjects.TileSprite;
  holdStart = 0;
  holdKind: 'lights' | 'reactor' | null = null;
  lastSend = 0;
  lastMoving = false;
  lastTasking = false;
  actionsJson = '';
  lastActionsAt = 0;
  lastActions: ActionState = emptyActions();

  constructor(private world: World) { super('main'); }

  preload() {
    this.load.spritesheet('heroes', ASSET.heroes, { frameWidth: HERO_FRAME_W, frameHeight: HERO_FRAME_H });
    this.load.image('station', ASSET.map);
    for (let i = 0; i < 6; i++) this.load.image(`hat${i}`, ASSET.hat(i));
  }

  create() {
    this.world.thumbnail = ASSET.map;
    this.world.handlers.onThumbnail?.(this.world.thumbnail);
    this.makeStars();
    this.stars = this.add.tileSprite(0, 0, 2, 2, 'stars').setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(-10);
    this.mapImg = this.add.image(0, 0, 'station').setOrigin(0, 0).setScale(MAP_SCALE).setDepth(0);
    this.textures.get('station').setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.ventG = this.add.graphics().setDepth(2);
    this.drawVents();
    this.markerG = this.add.graphics().setDepth(5);
    this.holdG = this.add.graphics().setDepth(6);
    this.alarmG = this.add.graphics().setDepth(9000);
    this.reactorG = this.add.graphics().setDepth(9001);
    this.visionCanvas = document.createElement('canvas');
    this.visionCanvas.width = 2;
    this.visionCanvas.height = 2;
    this.visionCtx = this.visionCanvas.getContext('2d')!;
    this.textures.addCanvas('vision-overlay', this.visionCanvas);
    this.visionOverlay = this.add.image(0, 0, 'vision-overlay')
      .setOrigin(0.5, 0.5).setDepth(10001).setScrollFactor(0).setAlpha(0);
    this.makeTextures();
    this.fx = this.add.particles(0, 0, 'fx-dot', {
      speed: { min: 40, max: 260 }, angle: { min: 0, max: 360 }, lifespan: { min: 260, max: 760 },
      scale: { start: 1, end: 0 }, alpha: { start: 1, end: 0 }, gravityY: 120, emitting: false,
      tint: [0xff2e88, 0xff9f43, 0x19f0ff], blendMode: 'ADD',
    }).setDepth(9990);
    this.fxSpark = this.add.particles(0, 0, 'fx-dot', {
      speed: { min: 10, max: 70 }, angle: { min: 0, max: 360 }, lifespan: { min: 300, max: 900 },
      scale: { start: 0.6, end: 0 }, alpha: { start: 0.9, end: 0 }, emitting: false,
      tint: [0x38f5a0, 0x19f0ff], blendMode: 'ADD',
    }).setDepth(9989);
    this.makeDust();
    this.cameras.main.setBounds(0, 0, MAP_W, MAP_H);
    this.cameras.main.setBackgroundColor('#05060f');
    this.layout();
    this.scale.on('resize', () => this.layout());
    this.world.sceneReady = true;
    if (this.world.state) this.syncState(this.world.state);
  }

  // ---------------------------------------------------------- recursos
  private makeTextures() {
    const mk = (key: string, size: number, draw: (g: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) return;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      draw(c.getContext('2d')!);
      this.textures.addCanvas(key, c);
    };
    mk('fx-dot', 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
    });
    mk('fx-glow', 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    });
  }

  private makeStars() {
    if (this.textures.exists('stars')) return;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 512, 512);
    gr.addColorStop(0, '#060818');
    gr.addColorStop(1, '#0a0620');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 260; i++) {
      const r = rnd() < 0.92 ? 0.6 + rnd() * 0.8 : 1.4 + rnd() * 1.2;
      g.fillStyle = `rgba(${200 + rnd() * 55 | 0},${210 + rnd() * 45 | 0},255,${0.25 + rnd() * 0.6})`;
      g.beginPath();
      g.arc(rnd() * 512, rnd() * 512, r, 0, Math.PI * 2);
      g.fill();
    }
    this.textures.addCanvas('stars', c);
  }

  /** Respiraderos: rejilla metálica dibujada sobre el suelo. */
  private drawVents() {
    const g = this.ventG;
    g.clear();
    for (const v of VENTS) {
      const w = 64;
      const h = 40;
      const x = v.x - w / 2;
      const y = v.y - h / 2;
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(x - 3, y + 3, w + 6, h + 4, 8);
      g.fillStyle(0x3a4a5c, 1);
      g.fillRoundedRect(x, y, w, h, 7);
      g.lineStyle(3, 0x1b2430, 1);
      g.strokeRoundedRect(x, y, w, h, 7);
      g.fillStyle(0x10161e, 1);
      for (let i = 0; i < 5; i++) g.fillRect(x + 8, y + 7 + i * 6, w - 16, 3);
      g.fillStyle(0x8fa3b8, 1);
      g.fillCircle(x + 5, y + 5, 2);
      g.fillCircle(x + w - 5, y + 5, 2);
      g.fillCircle(x + 5, y + h - 5, 2);
      g.fillCircle(x + w - 5, y + h - 5, 2);
    }
  }

  private makeDust() {
    const rand = Phaser.Math.RND;
    for (let i = 0; i < 34; i++) {
      const img = this.add.image(rand.between(100, MAP_W - 100), rand.between(100, MAP_H - 100), 'fx-dot')
        .setScale(rand.realInRange(0.18, 0.5)).setAlpha(rand.realInRange(0.08, 0.3)).setDepth(4)
        .setTint(rand.pick([0x9fe8ff, 0xffffff, 0xffb020]));
      this.dust.push(img);
      this.tweens.add({
        targets: img,
        x: `+=${rand.between(-90, 90)}`, y: `+=${rand.between(-110, -30)}`,
        alpha: { from: 0.06, to: rand.realInRange(0.18, 0.34) },
        duration: rand.between(5000, 11000), yoyo: true, repeat: -1, delay: rand.between(0, 4000), ease: 'Sine.inOut',
      });
    }
  }

  layout() {
    const w = this.scale.width || 1;
    const h = this.scale.height || 1;
    // se ven unos 1000 px de mundo en vertical (y unos 700 en horizontal en un móvil en vertical)
    const z = Phaser.Math.Clamp(Math.min(h / 1000, w / 700), 0.32, 1.5);
    this.zoom = z;
    this.cameras.main.setZoom(z);
    // los objetos fijos a la pantalla (scrollFactor 0) también se ven afectados por el zoom:
    // se centran y se agrandan 1/zoom para cubrir siempre todo el viewport
    this.stars?.setPosition(w / 2, h / 2).setSize(w / z + 4, h / z + 4);
  }

  // ---------------------------------------------------------- sincronización de estado
  syncState(s: RoomState) {
    this.world.state = s;
    const selfId = this.world.selfId;
    // jugadores
    const seen = new Set<string>();
    for (const p of s.players) {
      if (p.left) continue;
      seen.add(p.id);
      let v = this.players.get(p.id);
      if (!v) {
        v = new PlayerView(this, p.id, p, p.id === selfId);
        this.players.set(p.id, v);
        if (p.id === selfId) {
          this.self = v;
          this.cameras.main.startFollow(v.container, true, 0.14, 0.14);
          this.cameras.main.centerOn(v.x, v.y);
        }
      }
      v.setLook(p.name, p.color, p.topper);
      v.setFlags(p.alive, p.connected, false);
    }
    for (const [id, v] of this.players) {
      if (!seen.has(id)) { v.destroy(); this.players.delete(id); if (v === this.self) this.self = undefined; }
    }
    if (this.self) {
      this.self.ghost = this.world.ghost;
      if (this.world.ghost) this.self.setFlags(true, true, true);
      else this.self.setFlags(this.self.alive, this.self.connected, false);
    }
    // cuerpos
    this.syncBodies(s);
    // puertas
    this.syncDoors(s.doorsClosed || []);
    // congelar
    this.world.frozen = s.phase === 'lobby' || s.phase === 'intro' || s.phase === 'meeting' || s.phase === 'ejected' || s.phase === 'end';
    if (s.phase === 'lobby') { this.holdKind = null; this.holdStart = 0; }
  }

  syncBodies(s: RoomState) {
    const want = new Map<string, BodyInfo>();
    for (const b of s.bodies || []) want.set(b.id, b);
    for (const [id, img] of this.bodies) {
      if (!want.has(id)) { img.destroy(); this.bodies.delete(id); this.bodyPings.get(id)?.destroy(); this.bodyPings.delete(id); }
    }
    for (const [id, b] of want) this.ensureBody(id, b.x, b.y, b.victimId, s);
  }

  ensureBody(id: string, x: number, y: number, victimId: string, s?: RoomState | null) {
    if (this.bodies.has(id)) return;
    const st = s || this.world.state;
    const victim = st?.players.find((p) => p.id === victimId);
    const ci = victim ? victim.color : 0;
    // charco de "datos corruptos" + el tripulante tumbado (fotograma de acción oscurecido)
    const splash = this.add.graphics();
    splash.fillStyle(0xff2e88, 0.55);
    splash.fillEllipse(0, 4, 96, 30);
    splash.fillStyle(0x19f0ff, 0.5);
    for (let i = 0; i < 7; i++) splash.fillRect(-44 + i * 13, -2 + ((i * 7) % 11) - 4, 9, 4);
    const spr = this.add.image(0, 0, 'heroes', heroFrame(ci, DIR.ACTION)).setOrigin(0.5, 0.78).setScale(HERO_SCALE).setTint(0x9a8fa8).setAngle(-8);
    const glitch = this.add.text(0, -66, '⚠ 500', {
      fontFamily: 'JetBrains Mono, monospace', fontSize: '15px', fontStyle: 'bold', color: '#ff2e88', stroke: '#05060f', strokeThickness: 4,
    }).setOrigin(0.5);
    const c = this.add.container(x, y, [splash, spr, glitch]).setDepth(Math.floor(y) - 2);
    this.bodies.set(id, c);
    const g = this.add.graphics().setDepth(3);
    this.bodyPings.set(id, g);
    this.tweens.add({ targets: c, scaleX: { from: 0.4, to: 1 }, scaleY: { from: 0.4, to: 1 }, duration: 280, ease: 'Back.out' });
    this.tweens.add({ targets: glitch, alpha: { from: 1, to: 0.3 }, duration: 380, yoyo: true, repeat: -1 });
  }

  syncDoors(closedRooms: string[]) {
    const want = new Set(DOORS.filter((d) => closedRooms.includes(d.room)).map((d) => d.id));
    this.world.closedDoorIds = [...want];
    for (const id of want) {
      if (this.doorG.has(id)) continue;
      const d = DOORS.find((x) => x.id === id)!;
      const g = this.add.graphics().setDepth(Math.floor(d.y + d.h) + 2);
      this.drawDoor(g, d);
      g.setAlpha(0);
      this.tweens.add({ targets: g, alpha: 1, duration: 220 });
      this.doorG.set(id, g);
    }
    for (const [id, g] of this.doorG) {
      if (!want.has(id)) {
        this.doorG.delete(id);
        this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
      }
    }
  }

  private drawDoor(g: Phaser.GameObjects.Graphics, d: { orient: 'h' | 'v'; x: number; y: number; w: number; h: number }) {
    const v = d.orient === 'v';
    const x = d.x - (v ? 2 : 0);
    const y = d.y - (v ? 0 : 2);
    const w = v ? d.w + 4 : d.w;
    const h = v ? d.h : d.h + 4;
    g.fillStyle(0x1c2450, 1);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, 0xffb020, 0.9);
    g.strokeRect(x, y, w, h);
    g.fillStyle(0x0a0e22, 0.6);
    const n = Math.floor((v ? h : w) / 16);
    for (let i = 0; i < n; i += 2) {
      if (v) g.fillRect(x, y + i * 16, w, 8);
      else g.fillRect(x + i * 16, y, 8, h);
    }
    g.fillStyle(0xff2e88, 0.8);
    if (v) g.fillRect(x + w - 4, y, 4, h);
    else g.fillRect(x, y + h - 4, w, 4);
  }

  // ---------------------------------------------------------- efectos
  killFx(x: number, y: number) {
    this.fx.explode(30, x, y);
    this.fxSpark.explode(18, x, y);
    this.cameras.main.shake(260, 0.014);
    this.cameras.main.flash(160, 255, 46, 136, false, undefined, 0.18);
    const ring = this.add.circle(x, y, 18, 0xff2e88, 0).setStrokeStyle(4, 0xff2e88, 0.9).setDepth(9988);
    this.tweens.add({ targets: ring, radius: 130, alpha: 0, duration: 420, ease: 'Cubic.out', onUpdate: () => ring.setStrokeStyle(4, 0xff2e88, ring.alpha), onComplete: () => ring.destroy() });
  }

  taskFx(x: number, y: number) {
    this.fxSpark.explode(22, x, y - 40);
    this.floatText(x, y - 90, '+ TAREA', '#38f5a0');
  }

  ventFx(x: number, y: number) {
    this.fx.explode(18, x, y);
    this.cameras.main.flash(140, 10, 30, 50, false, undefined, 0.5);
  }

  floatText(x: number, y: number, str: string, color: string) {
    const t = this.add.text(x, y, str, {
      fontFamily: 'Orbitron, sans-serif', fontSize: '22px', fontStyle: 'bold', color, stroke: '#05060f', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(9995);
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 1100, ease: 'Cubic.out', onComplete: () => t.destroy() });
  }

  /** Símbolo pequeño que sale de un héroe mientras hace su tarea. */
  emitGlyph(x: number, y: number, str: string, color: string, depth: number) {
    const t = this.add.text(x, y, str, {
      fontFamily: 'Orbitron, sans-serif', fontSize: '17px', fontStyle: 'bold', color, stroke: '#05060f', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(depth).setAlpha(0).setScale(0.6);
    this.tweens.add({ targets: t, y: y - 60, alpha: { from: 1, to: 0 }, scale: 1, angle: (Math.random() - 0.5) * 30, duration: 1300, ease: 'Sine.out', onComplete: () => t.destroy() });
  }

  meetingFx() {
    this.cameras.main.flash(260, 255, 255, 255, false, undefined, 0.3);
    this.cameras.main.shake(320, 0.01);
  }

  // ---------------------------------------------------------- bucle
  update(time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    const world = this.world;
    this.updateSelf(dt);
    this.updateViews(dt, time);
    this.drawBodies(time);
    this.drawMarkers(time);
    this.drawFx(time, dt);
    this.updateActions(time);
    this.updateVision(time);
    this.drawHold(time);
  }

  private updateSelf(dt: number) {
    const world = this.world;
    const v = this.self;
    if (!v || !world.state) return;
    const phase = world.state.phase;
    const canMove = (phase === 'playing') && !world.frozen;
    const m = canMove ? moveVector() : { x: 0, y: 0 };
    const speed = world.ghost ? GHOST_SPEED : SPEED;
    // velocidad con aceleración/frenada suave (movimiento con "peso", sin patinar)
    const tvx = m.x * speed;
    const tvy = m.y * speed;
    const kx = 1 - Math.exp(-dt * (tvx !== 0 ? ACCEL : DECEL));
    const ky = 1 - Math.exp(-dt * (tvy !== 0 ? ACCEL : DECEL));
    this.velX += (tvx - this.velX) * kx;
    this.velY += (tvy - this.velY) * ky;
    if (Math.abs(this.velX) < 4 && tvx === 0) this.velX = 0;
    if (Math.abs(this.velY) < 4 && tvy === 0) this.velY = 0;
    if (!canMove) { this.velX = 0; this.velY = 0; }
    const dx = this.velX * dt;
    const dy = this.velY * dt;
    const px = this.selfX;
    const py = this.selfY;
    if (dx !== 0 || dy !== 0) {
      if (world.ghost) {
        this.selfX = Phaser.Math.Clamp(this.selfX + dx, 40, MAP_W - 40);
        this.selfY = Phaser.Math.Clamp(this.selfY + dy, 40, MAP_H - 40);
      } else {
        const closed = world.closedDoorIds.length ? world.closedDoorIds : null;
        if (!(M.canStand as any)(this.selfX, this.selfY, PR, closed)) {
          // atrapado (p. ej. una compuerta se cerró encima): salir al punto libre más cercano
          const free = (M.nearestStandable as any)(this.selfX, this.selfY, PR, 300);
          if (!(M.canStand as any)(free.x, free.y, PR, closed)) { this.selfX += dx; this.selfY += dy; }
          else { this.selfX = free.x; this.selfY = free.y; }
        } else {
          const r = (M.moveWithCollision as any)(this.selfX, this.selfY, dx, dy, PR, closed) as { x: number; y: number; blockedX: boolean; blockedY: boolean };
          this.selfX = r.x;
          this.selfY = r.y;
          // al chocar se pierde la velocidad en ese eje (no se "acumula" contra la pared)
          if (r.blockedX && Math.abs(this.selfX - px) < Math.abs(dx) * 0.5) this.velX *= 0.5;
          if (r.blockedY && Math.abs(this.selfY - py) < Math.abs(dy) * 0.5) this.velY *= 0.5;
        }
      }
    }
    const moving = canMove && (m.x !== 0 || m.y !== 0) && Math.hypot(this.selfX - px, this.selfY - py) > 0.05;
    const wantDir = dirFromVector(m.x, m.y);
    if (wantDir !== null && canMove) this.selfDir = wantDir;
    v.facing = this.selfDir;
    v.setTarget(this.selfX, this.selfY, this.selfDir, moving ? 'walk' : 'idle', true);
    const tasking = world.tasking && !moving && !world.ghost && canMove;
    v.anim = world.ghost ? 'ghost' : moving ? 'walk' : tasking ? 'task' : 'idle';
    if (moving && world.hold) world.endHold();
    if (moving) {
      const now = performance.now();
      if (now - this.lastSend > 50 || !this.lastMoving) {
        this.lastSend = now;
        world.handlers.onMove(this.selfX, this.selfY, this.velX, this.velY, this.selfDir, world.ghost ? 'ghost' : 'walk');
      }
    } else if (this.lastMoving || tasking !== this.lastTasking) {
      world.handlers.onMove(this.selfX, this.selfY, 0, 0, this.selfDir, world.ghost ? 'ghost' : tasking ? 'task' : 'idle');
    }
    this.lastMoving = moving;
    this.lastTasking = tasking;
  }

  private updateViews(dt: number, time: number) {
    const selfId = this.world.selfId;
    const imp = this.world.role === 'impostor';
    for (const [id, v] of this.players) {
      const teammate = imp && id !== selfId && this.world.teammates.has(id);
      v.update(dt, time, imp && id === selfId, teammate, this.world.ghost);
    }
  }

  private drawBodies(time: number) {
    for (const [id, g] of this.bodyPings) {
      const img = this.bodies.get(id);
      if (!img) continue;
      g.clear();
      const p = 0.5 + 0.5 * Math.sin(time / 260 + id.length);
      g.fillStyle(0xffb020, 0.06 + 0.12 * p);
      g.fillCircle(img.x, img.y - 10, 60 + 6 * p);
      g.lineStyle(2, 0xffb020, 0.45 + 0.4 * p);
      g.strokeEllipse(img.x, img.y, 120 + 14 * p, 44 + 6 * p);
    }
  }

  private drawMarkers(time: number) {
    const s = this.world.state;
    const g = this.markerG;
    g.clear();
    if (!s) return;
    const tasks: MyTask[] = s.myTasks || [];
    const imp = this.world.role === 'impostor';
    for (const t of tasks) {
      const term = TERMINALS.find((x) => x.room === t.roomId);
      if (!term) continue;
      const x = term.x;
      const y = term.y - 70;
      const p = 0.5 + 0.5 * Math.sin(time / 300);
      if (!t.done) {
        const col = t.fake ? 0xff2e88 : 0xffb020;
        g.fillStyle(col, 0.22 + 0.16 * p);
        g.fillCircle(x, y, 10 + 4 * p);
        g.fillStyle(col, 1);
        g.fillCircle(x, y, 5);
        g.lineStyle(2, col, 0.6);
        g.strokeCircle(x, y, 16 + 4 * p);
      } else {
        g.lineStyle(4, 0x38f5a0, 0.95);
        g.beginPath();
        g.moveTo(x - 9, y);
        g.lineTo(x - 2, y + 7);
        g.lineTo(x + 10, y - 8);
        g.strokePath();
      }
    }
    if (imp && s.phase === 'playing' && !this.world.ghost) {
      const p = 0.5 + 0.5 * Math.sin(time / 240);
      for (const v of VENTS) {
        g.lineStyle(2, 0xff2e88, 0.35 + 0.3 * p);
        g.strokeRoundedRect(v.x - 38 - 3 * p, v.y - 26 - 3 * p, 76 + 6 * p, 52 + 6 * p, 10);
      }
    }
    if (s.emergencyReady && !this.world.ghost && s.phase === 'playing') {
      const p = 0.5 + 0.5 * Math.sin(time / 380);
      g.lineStyle(2, 0xffb020, 0.18 + 0.22 * p);
      g.strokeCircle(EMERGENCY.x, EMERGENCY.y, EMERGENCY.r + 10 + 5 * p);
      g.fillStyle(0xff2e88, 0.25 + 0.25 * p);
      g.fillCircle(EMERGENCY.x, EMERGENCY.y, EMERGENCY.r);
    }
  }

  private drawFx(time: number, dt: number) {
    // fondo de estrellas con un ligero paralaje
    if (this.stars) { const c = this.cameras.main; this.stars.setTilePosition(c.scrollX * 0.25, c.scrollY * 0.25); }
    const s = this.world.state;
    const sab = s?.sabotage || null;
    this.alarmG.clear();
    this.reactorG.clear();
    if (sab && sab.type === 'reactor' && s?.phase === 'playing') {
      const p = 0.5 + 0.5 * Math.sin(time / 150);
      this.reactorG.fillStyle(0xff2e88, 0.06 + 0.05 * p);
      this.reactorG.fillRect(0, 0, MAP_W, MAP_H);
      this.reactorG.lineStyle(14, 0xff2e88, 0.5 + 0.4 * p);
      this.reactorG.strokeRect(8, 8, MAP_W - 16, MAP_H - 16);
    }
    if (sab && sab.type === 'reactor') {
      for (const k of ['reactorA', 'reactorB'] as const) {
        const f = FIX[k];
        const p = 0.5 + 0.5 * Math.sin(time / 200);
        this.alarmG.lineStyle(3, 0xff2e88, 0.5 + 0.4 * p);
        this.alarmG.strokeCircle(f.x, f.y, 46 + 4 * p);
      }
    }
    if (sab && sab.type === 'lights' && s?.phase === 'playing') {
      const p = 0.5 + 0.5 * Math.sin(time / 210);
      const f = FIX.lights;
      this.alarmG.lineStyle(3, 0xffb020, 0.4 + 0.4 * p);
      this.alarmG.strokeCircle(f.x, f.y, 46 + 4 * p);
    }
    void dt;
  }

  // ---------------------------------------------------------- acciones y prompts
  private updateActions(time: number) {
    if (time - this.lastActionsAt < 70) return;
    this.lastActionsAt = time;
    const s = this.world.state;
    const a = emptyActions();
    const me = s ? s.players.find((p) => p.id === this.world.selfId) : null;
    const canAct = s && me && s.phase === 'playing' && !this.world.frozen && !me.left;
    if (canAct && s && me) {
      const alive = me.alive;
      const imp = this.world.role === 'impostor';
      const sx = this.selfX;
      const sy = this.selfY;
      const d = (x: number, y: number) => Math.hypot(x - sx, y - sy);
      const cands: UseAction[] = [];
      const tasks = s.myTasks || [];
      for (const t of tasks) {
        if (t.done) continue;
        const term = TERMINALS.find((x) => x.room === t.roomId);
        if (!term) continue;
        const dd = d(term.x, term.y);
        if (dd < R_USE) {
          const meta = ROOM_META.find((m) => m.id === t.roomId);
          cands.push({ kind: 'terminal', room: t.roomId, label: `Terminal ${meta ? meta.short : t.roomId}${t.fake ? ' (práctica)' : ''}`, d: dd - 6 });
        }
      }
      if (s.sabotage && alive) {
        if (s.sabotage.type === 'lights' && d(FIX.lights.x, FIX.lights.y) < R_FIX) cands.push({ kind: 'fix-lights', label: 'Reparar luces (mantén)', d: d(FIX.lights.x, FIX.lights.y) - 10 });
        if (s.sabotage.type === 'reactor') {
          const da = d(FIX.reactorA.x, FIX.reactorA.y);
          if (da < R_FIX) cands.push({ kind: 'fix-reactor', console: 'A', label: 'Reactor A (mantén)', d: da - 10 });
          const db = d(FIX.reactorB.x, FIX.reactorB.y);
          if (db < R_FIX) cands.push({ kind: 'fix-reactor', console: 'B', label: 'Reactor B (mantén)', d: db - 10 });
        }
      }
      if (alive && s.emergencyReady && d(EMERGENCY.x, EMERGENCY.y) < R_EMERGENCY && (M.roomAt as any)(sx, sy) === 'hub') {
        cands.push({ kind: 'emergency', label: 'Botón de emergencia', d: d(EMERGENCY.x, EMERGENCY.y) });
      }
      if (imp && alive) {
        for (const v of VENTS) {
          const dd = d(v.x, v.y);
          if (dd < R_VENT) cands.push({ kind: 'vent', ventId: v.id, label: 'Respiradero', d: dd + 4 });
        }
      }
      cands.sort((p, q) => p.d - q.d);
      const best = cands[0];
      if (best) {
        a.use.enabled = true;
        a.use.kind = best.kind;
        a.use.label = best.label;
        a.use.room = best.room;
        a.use.ventId = best.ventId;
        a.use.console = best.console;
      }
      // matar
      if (imp && alive) {
        let target: PlayerInfo | null = null;
        let td = R_KILL;
        for (const p of s.players) {
          if (p.id === me.id || !p.alive || p.left) continue;
          const dd = d((this.players.get(p.id)?.x ?? -9999), (this.players.get(p.id)?.y ?? -9999));
          if (dd < td) { td = dd; target = p; }
        }
        const cd = s.killCooldownEndsAt || 0;
        const pct = Phaser.Math.Clamp(1 - (cd - Date.now()) / Math.max(1, s.settings.killCooldown * 1000), 0, 1);
        a.kill.pct = pct;
        a.kill.ready = pct >= 1;
        if (target) { a.kill.targetId = target.id; a.kill.targetName = target.name; a.kill.enabled = a.kill.ready; }
        a.vent = false;
        a.sabotage = !s.sabotage;
      }
      // reportar
      if (alive) {
        let rb = false;
        for (const b of s.bodies) {
          if (d(b.x, b.y) < R_REPORT) { rb = true; break; }
        }
        a.report = rb;
      }
      if (imp && alive) {
        for (const v of VENTS) if (d(v.x, v.y) < R_VENT) { a.vent = true; break; }
      }
      // prompt
      if (a.kill.enabled) a.prompt = `[Q] Eliminar a ${a.kill.targetName}`;
      else if (a.use.enabled) a.prompt = `[E] ${a.use.label}`;
      if (a.report) a.prompt = a.prompt ? a.prompt : '[R] Reportar cuerpo';
    }
    const json = JSON.stringify(a);
    if (json !== this.actionsJson) {
      this.actionsJson = json;
      this.lastActions = a;
      this.world.handlers.onActions(a);
    }
  }

  private updateVision(time: number) {
    const world = this.world;
    const cam = this.cameras.main;
    const v = cam.worldView;
    const z = cam.zoom;
    const w = this.scale.width;
    const h = this.scale.height;
    const s = world.state;
    const showVision = !!s && s.phase === 'playing' && !world.ghost && !world.frozen;
    const lights = s?.sabotage?.type === 'lights';
    let alpha = 1;
    let radius = world.role === 'impostor' ? VISION * 1.2 : VISION;
    if (lights && world.role !== 'impostor') {
      const f = 0.5 + 0.5 * Math.sin(time / 90) * Math.sin(time / 330);
      radius = VISION_LIGHTS + f * 50;
      alpha = 1;
    }
    const self = this.self;
    if (!showVision || !self) {
      this.visionOverlay.setAlpha(0);
      return;
    }
    const R = radius * z;
    const sx = (self.x - v.x) * z;
    const sy = (self.y - v.y) * z;
    // Una sola textura cubre todo el viewport. El gradiente radial evita las
    // uniones de rectángulos y mantiene los bordes opacos, incluso al mover cámara.
    if (this.visionCanvas.width !== Math.ceil(w) || this.visionCanvas.height !== Math.ceil(h)) {
      this.visionCanvas.width = Math.max(1, Math.ceil(w));
      this.visionCanvas.height = Math.max(1, Math.ceil(h));
    }
    const g = this.visionCtx;
    g.clearRect(0, 0, this.visionCanvas.width, this.visionCanvas.height);
    const gradient = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(1, R));
    gradient.addColorStop(0, 'rgba(3,4,12,0)');
    gradient.addColorStop(0.52, `rgba(3,4,12,${0.12 * alpha})`);
    gradient.addColorStop(0.82, `rgba(3,4,12,${0.72 * alpha})`);
    gradient.addColorStop(1, `rgba(3,4,12,${0.99 * alpha})`);
    g.fillStyle = gradient;
    g.fillRect(0, 0, this.visionCanvas.width, this.visionCanvas.height);
    (this.textures.get('vision-overlay') as any).refresh();
    this.visionOverlay.setPosition(w / 2, h / 2).setDisplaySize(w / z + 2, h / z + 2).setAlpha(1);
  }

  private drawHold(time: number) {
    const g = this.holdG;
    g.clear();
    const h = this.world.hold;
    if (!h) return;
    const f = h.kind === 'lights' ? FIX.lights : h.console === 'B' ? FIX.reactorB : FIX.reactorA;
    const p = Phaser.Math.Clamp((time - h.start) / 3500, 0, 1);
    const x = f.x;
    const y = f.y - 60;
    g.lineStyle(8, 0x1a2040, 0.8);
    g.strokeCircle(x, y, 34);
    g.lineStyle(8, 0x38f5a0, 1);
    g.beginPath();
    g.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false);
    g.strokePath();
  }

  // ---------------------------------------------------------- API de efectos para el mundo
  dispose() { this.tweens.killAll(); }
}

// ------------------------------------------------------------------ mundo
export class World {
  game: Phaser.Game;
  scene: MainScene;
  state: RoomState | null = null;
  selfId = '';
  role: Role | null = null;
  teammates = new Set<string>();
  ghost = false;
  frozen = true;
  tasking = false;
  closedDoorIds: string[] = [];
  thumbnail = '';
  hold: { kind: 'lights' | 'reactor'; console?: 'A' | 'B'; start: number } | null = null;
  sceneReady = false;
  me: Profile;
  handlers: WorldHandlers;
  private destroyed = false;

  static async create(host: HTMLElement, me: Profile, handlers: WorldHandlers): Promise<World> {
    try {
      await Promise.all([
        (document as any).fonts?.load('700 24px Orbitron'),
        (document as any).fonts?.load('700 24px Rajdhani'),
        (document as any).fonts?.load('500 20px Rajdhani'),
        (document as any).fonts?.load('500 20px "JetBrains Mono"'),
      ]);
      await (document as any).fonts?.ready;
    } catch { /* ignorar */ }
    return new World(host, me, handlers);
  }

  private constructor(host: HTMLElement, me: Profile, handlers: WorldHandlers) {
    this.me = { ...me };
    this.handlers = handlers;
    this.scene = new MainScene(this);
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: host.clientWidth || window.innerWidth,
      height: host.clientHeight || window.innerHeight,
      backgroundColor: '#05060f',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.NO_CENTER, width: '100%', height: '100%' },
      render: { antialias: true, powerPreference: 'high-performance', roundPixels: false },
      fps: { target: 60 },
      scene: [this.scene],
    });
  }

  setSelfId(id: string) {
    this.selfId = id;
  }

  setState(s: RoomState) {
    this.state = s;
    if (this.sceneReady) this.scene.syncState(s);
  }

  setRole(role: Role | null, teammates: { id: string }[] = []) {
    this.role = role;
    this.teammates = new Set(teammates.map((t) => t.id));
  }

  setGhost(dead: boolean) {
    this.ghost = dead;
    const v = this.scene.self;
    if (v) { v.ghost = dead; v.setFlags(true, true, dead); }
  }

  setFrozen(f: boolean) { this.frozen = f; }
  /** El jugador tiene abierta la ventana de una tarea (se ve su animación de tarea). */
  setTasking(f: boolean) { this.tasking = f; }

  /** Pausa/reanuda el bucle de dibujo de Phaser (p. ej. mientras se está en el lobby). */
  setActive(on: boolean) {
    if (this.destroyed) return;
    try {
      if (on) this.game.loop.wake();
      else this.game.loop.sleep();
    } catch { /* ignorar */ }
  }

  /** El servidor confirma la posición de cada jugador. */
  applyPos(msg: { id: string; x: number; y: number; facing: number; anim: string }) {
    if (msg.id === this.selfId) {
      // el servidor es la autoridad: si nuestra posición difiere mucho (p. ej. al empezar la partida)
      // nos recolocamos en el punto de aparición que él asignó
      const self = this.scene.self;
      const d = Math.hypot(msg.x - this.scene.selfX, msg.y - this.scene.selfY);
      if ((self && !self.init) || d > 220) { this.scene.selfX = msg.x; this.scene.selfY = msg.y; self?.setTarget(msg.x, msg.y, msg.facing, msg.anim, true); }
      return;
    }
    const v = this.scene.players.get(msg.id);
    if (!v) return;
    const far = Math.hypot(v.tx - msg.x, v.ty - msg.y);
    v.setTarget(msg.x, msg.y, msg.facing, msg.anim, far > 400);
  }

  applyPosAll(list: { id: string; x: number; y: number; facing: number; anim: string }[]) {
    for (const e of list) this.applyPos(e);
  }

  addBody(body: BodyInfo) {
    this.scene.ensureBody(body.id, body.x, body.y, body.victimId, this.state);
  }

  killFx(x: number, y: number) { this.scene.killFx(x, y); }
  taskFx(x: number, y: number) { this.scene.taskFx(x, y); }
  ventFx(x: number, y: number) { this.scene.ventFx(x, y); }
  meetingFx() { this.scene.meetingFx(); }
  floatText(x: number, y: number, str: string, color: string) { this.scene.floatText(x, y, str, color); }

  terminalPos(roomId: string) {
    const t = TERMINALS.find((x) => x.room === roomId);
    return t ? { x: t.x, y: t.y } : { x: EMERGENCY.x, y: EMERGENCY.y };
  }

  actions(): ActionState { return this.scene.lastActions; }

  private startHold(kind: 'lights' | 'reactor', console?: 'A' | 'B') {
    this.hold = { kind, console, start: this.scene.time.now };
    this.handlers.onFixHold(kind, 'start', console);
  }

  endHold() {
    const h = this.hold;
    if (!h) return;
    this.hold = null;
    this.handlers.onFixHold(h.kind, 'stop', h.console);
  }

  /** Ejecuta una acción discreta ('use', 'report', 'kill', 'vent', 'sabotage'). Devuelve true si hizo algo. */
  doAction(name: 'use' | 'report' | 'kill' | 'vent' | 'sabotage'): boolean {
    if (!this.sceneReady) return false;
    const a = this.scene.lastActions;
    if (name === 'use') {
      if (!a.use.enabled || !a.use.kind) return false;
      const k = a.use.kind;
      if (k === 'fix-lights') { if (this.hold) return false; this.startHold('lights'); return true; }
      if (k === 'fix-reactor') { if (this.hold) return false; this.startHold('reactor', a.use.console); return true; }
      if (k === 'terminal') { this.handlers.onUse('terminal', { room: a.use.room }); return true; }
      if (k === 'emergency') { this.handlers.onUse('emergency', {}); return true; }
      if (k === 'vent') { this.handlers.onVentOpen(); return true; }
      return false;
    }
    if (name === 'report') {
      if (!a.report) return false;
      this.handlers.onReport();
      return true;
    }
    if (name === 'kill') {
      if (!a.kill.enabled || !a.kill.targetId) return false;
      this.handlers.onKill(a.kill.targetId);
      return true;
    }
    if (name === 'vent') {
      if (!a.vent) return false;
      this.handlers.onVentOpen();
      return true;
    }
    if (name === 'sabotage') {
      if (this.role !== 'impostor') return false;
      this.handlers.onSabotageOpen();
      return true;
    }
    return false;
  }

  ventTo(ventId: string) {
    this.handlers.onUse('vent', { ventId });
  }

  /** Teclado. Devuelve true si la tecla se ha consumido. */
  handleKey(code: string, repeat = false): boolean {
    if (this.destroyed) return false;
    if (code === 'KeyE') { if (repeat) return false; return this.doAction('use'); }
    if (code === 'KeyR') { if (repeat) return false; return this.doAction('report'); }
    if (code === 'KeyQ') { if (repeat) return false; return this.doAction('kill'); }
    if (code === 'KeyV') { if (repeat) return false; return this.doAction('vent'); }
    if (code === 'KeyF') { if (repeat) return false; return this.doAction('sabotage'); }
    return false;
  }

  handleKeyUp(code: string) {
    if (code === 'KeyE') this.endHold();
  }

  /** Cancela el anillo de reparación local sin avisar al servidor. */
  cancelHold() { this.hold = null; }

  teleportSelf(x: number, y: number) {
    this.scene.selfX = x;
    this.scene.selfY = y;
    this.scene.velX = 0;
    this.scene.velY = 0;
    const v = this.scene.self;
    if (v) { v.setTarget(x, y, v.facing, v.anim, true); this.scene.cameras.main.centerOn(x, y); }
  }

  /** Datos para el mapa: posiciones conocidas de jugadores, cuerpos, sabotajes y tareas. */
  snapshot(): { w: number; h: number; players: { id: string; self: boolean; x: number; y: number; color: string }[]; bodies: { x: number; y: number }[]; sabotage: { x: number; y: number; label: string }[]; tasks: { x: number; y: number; done: boolean; color: string }[] } | null {
    if (!this.sceneReady) return null;
    const players = [...this.scene.players.values()].filter((v) => (v.alive || v.ghost) && (!v.ghost || v.isSelf || this.ghost)).map((v) => ({ id: v.id, self: v.isSelf, x: v.x, y: v.y, color: colorHex(v.colorIdx) }));
    const bodies = [...this.scene.bodies.values()].map((i) => ({ x: i.x, y: i.y }));
    const sabotage: { x: number; y: number; label: string }[] = [];
    const s = this.state?.sabotage;
    if (s) {
      if (s.type === 'reactor') sabotage.push({ x: FIX.reactorA.x, y: FIX.reactorA.y, label: 'Reactor A' }, { x: FIX.reactorB.x, y: FIX.reactorB.y, label: 'Reactor B' });
      else if (s.type === 'lights') sabotage.push({ x: FIX.lights.x, y: FIX.lights.y, label: 'Luces' });
      else if (s.room) {
        const d = DOORS.find((x) => x.room === s.room);
        if (d) sabotage.push({ x: d.x + d.w / 2, y: d.y + d.h / 2, label: 'Compuertas' });
      }
    }
    const tasks: { x: number; y: number; done: boolean; color: string }[] = [];
    for (const t of this.state?.myTasks || []) {
      const term = TERMINALS.find((x) => x.room === t.roomId);
      if (term) tasks.push({ x: term.x, y: term.y - 70, done: t.done, color: t.fake ? '#ff2e88' : t.done ? '#38f5a0' : '#ffb020' });
    }
    return { w: MAP_W, h: MAP_H, players, bodies, sabotage, tasks };
  }

  /** Limpia la escena al salir de una sala. */
  reset() {
    if (!this.sceneReady) return;
    const sc = this.scene;
    for (const v of sc.players.values()) v.destroy();
    sc.players.clear();
    sc.self = undefined;
    for (const b of sc.bodies.values()) b.destroy();
    sc.bodies.clear();
    for (const g of sc.bodyPings.values()) g.destroy();
    sc.bodyPings.clear();
    for (const g of sc.doorG.values()) g.destroy();
    sc.doorG.clear();
    sc.holdKind = null;
    sc.holdStart = 0;
    sc.velX = 0;
    sc.velY = 0;
    sc.cameras.main.stopFollow();
    this.state = null;
    this.role = null;
    this.teammates.clear();
    this.ghost = false;
    this.frozen = true;
    this.closedDoorIds = [];
    this.hold = null;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    try { this.game.destroy(true, false); } catch { /* ignore */ }
  }
}

export { MAP_W as MAP_WIDTH, MAP_H as MAP_HEIGHT };
