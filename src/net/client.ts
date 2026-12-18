import { PROTOCOL_VERSION } from '../../shared/protocol.js';
import type { Profile, ConnStatus } from '../types';
import { loadToken, saveToken } from '../app/settings';

export type EventHandler = (type: string, msg: any) => void;
export type StatusHandler = (s: ConnStatus, detail: string) => void;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Cliente WebSocket con reconexión automática, ping y reanudación de asiento.
 * Los mensajes se entregan a un handler genérico (type, msg).
 */
export class GameSocket {
  status: ConnStatus = 'idle';
  latency = 0;
  private ws: WebSocket | null = null;
  private want = false;
  private url = '';
  private profile: Profile = { name: '', color: -1, topper: 0 };
  private attempt = 0;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private lastPingSent = 0;
  private disposed = false;
  /** Última "firma" del estado de red para UI */
  private detail = '';
  private firstOpen = false;

  constructor(private onEvent: EventHandler, private onStatus: StatusHandler) {}

  get isOpen() { return this.status === 'open'; }

  connect(url: string, profile: Profile) {
    this.dispose();
    this.disposed = false;
    this.url = url;
    this.profile = { ...profile };
    this.want = true;
    this.attempt = 0;
    this.firstOpen = false;
    this.open();
  }

  updateProfile(p: Profile) {
    this.profile = { ...p };
  }

  private setStatus(s: ConnStatus, detail = '') {
    this.status = s;
    this.detail = detail;
    this.onStatus(s, detail);
  }

  private open() {
    if (!this.want || this.disposed) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect('URL no válida');
      return;
    }
    this.ws = ws;
    const attemptNo = this.attempt + 1;
    this.setStatus('connecting', attemptNo === 1 ? 'Conectando…' : `Despertando servidor… (intento ${attemptNo})`);
    const timer = setTimeout(() => {
      // El WebSocket no ha abierto en 12 s: cortar y reintentar (Render puede estar despertando)
      if (ws.readyState === WebSocket.CONNECTING) { try { ws.close(); } catch { /* ignore */ } }
    }, 12000);

    ws.onopen = () => {
      clearTimeout(timer);
      this.attempt = 0;
      this.setStatus('open', 'Conectado');
      ws.send(JSON.stringify({
        t: 'hello',
        v: PROTOCOL_VERSION,
        name: this.profile.name,
        color: this.profile.color,
        topper: this.profile.topper,
        token: loadToken() || undefined,
      }));
      this.startPing();
      if (!this.firstOpen) this.firstOpen = true;
    };
    ws.onmessage = (ev) => {
      let msg: any;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;
      if (msg.t === 'pong') {
        const rtt = Math.max(0, performance.now() - this.lastPingSent);
        this.latency = Math.round(rtt / 2);
        this.onEvent('pong', { ...msg, rtt: Math.round(rtt), latency: this.latency });
        return;
      }
      if (msg.t === 'hello_ok') {
        saveToken(msg.token || null);
      }
      this.onEvent(msg.t, msg);
    };
    ws.onerror = () => { /* onclose se encarga */ };
    ws.onclose = (ev) => {
      clearTimeout(timer);
      this.stopPing();
      this.ws = null;
      if (!this.want || this.disposed) { this.setStatus('idle'); return; }
      this.setStatus('closed', 'Desconectado');
      this.scheduleReconnect(ev.reason || 'Conexión perdida');
    };
  }

  private scheduleReconnect(_reason: string) {
    if (!this.want || this.disposed) return;
    this.attempt++;
    const delay = Math.min(5000, 800 + this.attempt * 600);
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => this.open(), delay);
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.lastPingSent = performance.now();
        this.ws.send(JSON.stringify({ t: 'ping', t0: Date.now() }));
      }
    }, 9000);
  }

  private stopPing() {
    if (this.pingTimer) { window.clearInterval(this.pingTimer); this.pingTimer = null; }
  }

  send(msg: any): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try { this.ws.send(JSON.stringify(msg)); return true; } catch { return false; }
    }
    return false;
  }

  disconnect() {
    this.want = false;
    this.stopPing();
    if (this.reconnectTimer) { window.clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.ws) { try { this.ws.close(); } catch { /* ignore */ } this.ws = null; }
    this.setStatus('idle');
  }

  dispose() {
    this.disposed = true;
    this.disconnect();
  }
}

export { sleep };
