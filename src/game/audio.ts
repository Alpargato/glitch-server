// Audio 100% procedural (WebAudio): no hay assets externos con licencia.
export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambience: { nodes: AudioNode[]; stop: () => void } | null = null;
  private unlocked = false;
  sfxVolume = 0.7;
  musicVolume = 0.35;
  muted = false;

  /** Debe llamarse tras un gesto del usuario. */
  unlock() {
    if (this.unlocked) return;
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.musicGain.connect(this.master);
      this.unlocked = true;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { /* ignore */ });
    } catch { /* sin audio */ }
  }

  setVolumes(sfx: number, music: number, muted = this.muted) {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    this.muted = muted;
    if (this.sfxGain && this.musicGain && this.master) {
      this.sfxGain.gain.value = muted ? 0 : sfx;
      this.musicGain.gain.value = muted ? 0 : music;
      this.master.gain.value = muted ? 0 : 1;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo: number | null = null, dest: AudioNode | null = null) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(dest || this.sfxGain!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, vol: number, when = 0, filterType: BiquadFilterType = 'lowpass', freq = 1200, q = 0.8) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfxGain!);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  /** Efectos de sonido con nombre. */
  play(name: string) {
    if (!this.unlocked || !this.ctx) return;
    switch (name) {
      case 'click':
        this.tone(620, 0.06, 'triangle', 0.12);
        this.tone(940, 0.05, 'sine', 0.07, 0.01);
        break;
      case 'beep':
        this.tone(880, 0.12, 'square', 0.05);
        break;
      case 'join':
        this.tone(520, 0.09, 'sine', 0.12);
        this.tone(780, 0.12, 'sine', 0.1, 0.09);
        break;
      case 'ready':
        this.tone(660, 0.08, 'triangle', 0.12);
        this.tone(990, 0.14, 'triangle', 0.12, 0.08);
        break;
      case 'correct':
        this.tone(523, 0.12, 'triangle', 0.14);
        this.tone(659, 0.12, 'triangle', 0.14, 0.1);
        this.tone(784, 0.16, 'triangle', 0.14, 0.2);
        this.tone(1046, 0.34, 'sine', 0.13, 0.32);
        break;
      case 'wrong':
        this.tone(220, 0.16, 'sawtooth', 0.1);
        this.tone(185, 0.28, 'sawtooth', 0.1, 0.12);
        break;
      case 'task_done':
        this.tone(784, 0.1, 'sine', 0.1);
        this.tone(1175, 0.22, 'sine', 0.1, 0.09);
        break;
      case 'kill':
        this.noise(0.22, 0.5, 0, 'bandpass', 900, 0.7);
        this.tone(160, 0.4, 'sawtooth', 0.2, 0, 50);
        this.noise(0.12, 0.3, 0.05, 'highpass', 3000);
        break;
      case 'meeting':
        this.tone(440, 0.35, 'square', 0.09);
        this.tone(554, 0.35, 'square', 0.09, 0.35);
        this.tone(440, 0.35, 'square', 0.09, 0.7);
        this.tone(554, 0.7, 'square', 0.09, 1.05);
        this.noise(1.6, 0.06, 0.1, 'lowpass', 800);
        break;
      case 'alarm':
        this.tone(880, 0.22, 'square', 0.08);
        this.tone(660, 0.22, 'square', 0.08, 0.24);
        this.tone(880, 0.22, 'square', 0.08, 0.48);
        break;
      case 'sabotage':
        this.tone(300, 0.2, 'sawtooth', 0.12, 0, 900);
        this.tone(900, 0.3, 'sawtooth', 0.12, 0.2, 200);
        break;
      case 'fix':
        this.tone(440, 0.1, 'triangle', 0.1);
        this.tone(880, 0.2, 'triangle', 0.1, 0.1);
        break;
      case 'eject':
        this.noise(1.1, 0.35, 0, 'lowpass', 600);
        this.tone(700, 1.2, 'sine', 0.1, 0, 120);
        break;
      case 'win':
        this.tone(523, 0.16, 'triangle', 0.15);
        this.tone(659, 0.16, 'triangle', 0.15, 0.14);
        this.tone(784, 0.16, 'triangle', 0.15, 0.28);
        this.tone(1046, 0.5, 'sine', 0.16, 0.42);
        break;
      case 'lose':
        this.tone(392, 0.22, 'sawtooth', 0.12);
        this.tone(330, 0.22, 'sawtooth', 0.12, 0.2);
        this.tone(262, 0.5, 'sawtooth', 0.12, 0.4);
        break;
      case 'vent':
        this.noise(0.35, 0.3, 0, 'lowpass', 500);
        this.tone(200, 0.25, 'sine', 0.12, 0, 520);
        break;
      case 'chat':
        this.tone(1320, 0.05, 'sine', 0.06);
        this.tone(1760, 0.05, 'sine', 0.05, 0.05);
        break;
      case 'error':
        this.tone(200, 0.1, 'square', 0.08);
        break;
      case 'ghost':
        this.tone(700, 0.6, 'sine', 0.07, 0, 1200);
        this.tone(350, 0.8, 'sine', 0.05, 0.1, 180);
        break;
      case 'reactor':
        this.tone(110, 2.2, 'sawtooth', 0.12, 0, 70);
        this.noise(2.2, 0.12, 0, 'lowpass', 300);
        break;
      default:
        break;
    }
  }

  /** Ambiente musical (pad) mientras se juega. */
  startAmbience() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.ambience) return;
    const nodes: AudioNode[] = [];
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.exponentialRampToValueAtTime(0.6, ctx.currentTime + 2);
    out.connect(this.musicGain);
    nodes.push(out);
    const oscs: OscillatorNode[] = [];
    for (const [f, type, g] of [[55, 'sine', 0.28], [82.4, 'triangle', 0.16], [110, 'sine', 0.2], [164.8, 'sine', 0.08]] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const gg = ctx.createGain();
      gg.gain.value = g;
      o.connect(gg).connect(out);
      o.start();
      oscs.push(o);
      nodes.push(o, gg);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfo.start();
    nodes.push(lfo, lfoGain);
    for (const o of oscs) lfoGain.connect(o.frequency);
    // arpegio suave ocasional
    let alive = true;
    const notes = [440, 523.25, 659.25, 783.99, 587.33, 493.88];
    const tick = () => {
      if (!alive || !ctx) return;
      const n = notes[Math.floor(Math.random() * notes.length)];
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = n;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
      o.connect(g).connect(out);
      o.start();
      o.stop(ctx.currentTime + 1.3);
      setTimeout(tick, 2600 + Math.random() * 4200);
    };
    setTimeout(tick, 3000);
    this.ambience = {
      nodes,
      stop: () => {
        alive = false;
        try { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3); } catch { /* ignore */ }
        setTimeout(() => { for (const o of oscs) { try { o.stop(); } catch { /* ignore */ } } lfo.stop(); }, 1200);
      },
    };
  }

  stopAmbience() {
    if (this.ambience) { this.ambience.stop(); this.ambience = null; }
  }
}

export const audio = new AudioBus();
