import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/orbitron/700.css';
import '@fontsource/orbitron/800.css';
import '@fontsource/orbitron/900.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { App } from './app/app';
import { startDemoBots } from './demo-bots';
import { preloadPortraits } from './ui/portrait';

preloadPortraits();

const root = document.getElementById('ui-root');
if (!root) throw new Error('Falta #ui-root');
const app = new App(root);
if (new URLSearchParams(location.search).get('demo') === '1') startDemoBots(app);
// Gancho de depuración solo en desarrollo (no se incluye en el build de producción)
if ((import.meta as any).env?.DEV) (window as any).__glitch = { app };
