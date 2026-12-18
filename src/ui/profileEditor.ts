// Editor del astronauta: nombre, color y topper. Se usa en el menú y en ajustes.
import { h, clear, COLORS, TOPPERS } from './dom';
import type { Profile } from '../types';
import { ASSET } from '../game/art/heroes';
import { heroPortrait } from './portrait';

function characterImg(id: number, size: number) {
  return h('img', {
    class: 'profile-sprite', src: ASSET.lobbyHero(id),
    alt: `Personaje ${id + 1}`, height: size, draggable: false,
  });
}

function accessoryImg(id: number, size: number) {
  return h('img', {
    class: 'profile-accessory', src: ASSET.lobbyAccessory(id),
    alt: `Accesorio ${id + 1}`, width: size, height: size, draggable: false,
  });
}

export function sanitizeNameClient(raw: string): string {
  return (raw || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

export class ProfileEditor {
  root: HTMLElement;
  nameInput: HTMLInputElement;
  private previewHost: HTMLElement;
  private colorRow: HTMLElement;
  private topperRow: HTMLElement;
  profile: Profile;
  onChange?: (p: Profile) => void;
  private disabled = false;

  constructor(profile: Profile, opts: { onChange?: (p: Profile) => void; compact?: boolean } = {}) {
    this.profile = { ...profile };
    if (this.profile.color < 0 || this.profile.color > 9) this.profile.color = Math.floor(Math.random() * 10);
    if (this.profile.topper < 0 || this.profile.topper > 5) this.profile.topper = 0;
    this.onChange = opts.onChange;
    this.previewHost = h('div', { class: 'pe-preview' });
    this.nameInput = h('input', {
      class: 'pe-name', type: 'text', maxlength: 14, autocomplete: 'off', spellcheck: false,
      placeholder: 'Tu nombre de tripulante', value: this.profile.name, 'aria-label': 'Nombre',
    }) as HTMLInputElement;
    this.nameInput.addEventListener('input', () => {
      const v = this.nameInput.value;
      this.profile.name = sanitizeNameClient(v);
      this.emit(false);
    });
    this.nameInput.addEventListener('blur', () => { this.nameInput.value = this.profile.name; });
    this.colorRow = h('div', { class: 'pe-colors', role: 'radiogroup', 'aria-label': 'Color' });
    this.topperRow = h('div', { class: 'pe-toppers', role: 'radiogroup', 'aria-label': 'Accesorio' });
    this.renderColors();
    this.renderToppers();
    this.renderPreview();
    this.root = h('div', { class: `pe${opts.compact ? ' compact' : ''}` },
      h('div', { class: 'pe-top' }, this.previewHost, h('div', { class: 'pe-field' },
        h('label', { class: 'field-label', for: 'pe-name-in' }, 'Nombre'), this.nameInput,
        h('div', { class: 'pe-hint', text: 'Así te verán los demás. Máximo 14 caracteres.' }))),
      h('div', { class: 'pe-field' }, h('div', { class: 'field-label' }, 'Color del traje'), this.colorRow),
      h('div', { class: 'pe-field' }, h('div', { class: 'field-label' }, 'Accesorio'), this.topperRow),
    );
    this.nameInput.id = 'pe-name-in';
  }

  private renderColors() {
    clear(this.colorRow);
    for (const c of COLORS) {
      const b = h('button', {
        class: `swatch${c.id === this.profile.color ? ' sel' : ''}`, type: 'button', title: c.name, 'aria-label': c.name,
        style: { background: c.hex }, onClick: () => { this.profile.color = c.id; this.renderColors(); this.renderPreview(); this.emit(true); },
      }, characterImg(c.id, 44));
      if (c.id === this.profile.color) b.setAttribute('aria-checked', 'true');
      this.colorRow.appendChild(b);
    }
  }

  private renderToppers() {
    clear(this.topperRow);
    for (const t of TOPPERS) {
      const b = h('button', {
        class: `topper-chip${t.id === this.profile.topper ? ' sel' : ''}`, type: 'button', 'aria-label': t.name,
        onClick: () => { this.profile.topper = t.id; this.renderToppers(); this.renderPreview(); this.emit(true); },
      }, accessoryImg(t.id, 48), h('span', { text: t.name }));
      this.topperRow.appendChild(b);
    }
  }

  private renderPreview() {
    clear(this.previewHost);
    this.previewHost.appendChild(heroPortrait(this.profile.color, this.profile.topper, 122));
  }

  private emit(changed: boolean) {
    this.previewHost.firstChild && this.renderPreview();
    this.onChange?.(this.get());
    if (changed) this.root.dispatchEvent(new CustomEvent('profilechange', { detail: this.get() }));
  }

  get(): Profile {
    return { name: this.profile.name, color: this.profile.color, topper: this.profile.topper };
  }

  setName(n: string) {
    this.profile.name = sanitizeNameClient(n);
    this.nameInput.value = this.profile.name;
  }

  setProfile(p: Profile) {
    this.profile = { ...p };
    if (this.profile.color < 0) this.profile.color = 0;
    this.nameInput.value = this.profile.name;
    this.renderColors();
    this.renderToppers();
    this.renderPreview();
  }

  setDisabled(on: boolean) {
    this.disabled = on;
    for (const el of this.root.querySelectorAll('input,button')) (el as HTMLInputElement | HTMLButtonElement).disabled = on;
    this.root.classList.toggle('disabled', on);
  }
}
