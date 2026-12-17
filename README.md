# Servidor de partidas — Glitch a Bordo: Protocolo C2

Servidor Node.js + `ws` para el juego web *Glitch a Bordo: Protocolo C2* (multijugador online, de 4 a 10 jugadores). Sin base de datos: el estado de las salas vive en memoria.

## Despliegue gratuito en Render

1. En [dashboard.render.com](https://dashboard.render.com) pulsa **New +** → **Blueprint** (lee `render.yaml`), elige este repositorio y pulsa **Apply**. Alternativa manual: **New +** → **Web Service**, Runtime **Node**, Build `cd server && npm install`, Start `node server/server.js`, Health Check `/health`, plan **Free**, región **Frankfurt**.
2. Cuando el estado sea **Live**, la URL será `https://<nombre>.onrender.com`. Abre `https://<nombre>.onrender.com/health`: debe devolver `{"ok":true,...}`.
3. Pega esa URL en el juego: **Ajustes → Servidor de partidas → Probar conexión → Guardar y conectar**.

El plan gratuito se suspende tras 15 minutos sin actividad y tarda unos 30–60 segundos en despertar. No hace falta tarjeta de crédito.

## Ejecutar en local

```bash
cd server
npm install
PORT=8080 node server.js
```

Pruebas de reglas: `cd server && npm test`.

Variables de entorno: `PORT` (la asigna Render) y `ALLOWED_ORIGINS` (opcional, lista separada por comas de webs permitidas; vacío = cualquiera).

## Estructura

- `server/` — servidor: `server.js` (HTTP `/health` + WebSocket), `game.js` (reglas de partida), `questions.js` (banco de 75 preguntas del Certificado de Profesionalidad nivel 2 "Confección de páginas web"; vive solo aquí, el cliente nunca recibe la respuesta correcta antes de contestar).
- `shared/` — mapa, colisiones y constantes de protocolo que comparte con el cliente del juego.
- `render.yaml` — Blueprint del plan gratuito de Render.
