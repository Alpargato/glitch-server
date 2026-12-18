# Servidor de partidas — Glitch a Bordo: Protocolo C2

Servidor autoritativo en **Node.js + `ws`** (sin base de datos: todo el estado vive en memoria). Lo usan las salas del juego: asigna roles, valida preguntas (el banco está solo aquí), matar, sabotajes, votos y victorias.

## Ejecutar en local

```bash
cd server
npm install
PORT=8080 node server.js
# o: npm start
```

Variables de entorno:

| Variable          | Uso                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `PORT`            | Puerto HTTP (Render lo asigna solo; por defecto 8080).                                    |
| `ALLOWED_ORIGINS` | Lista separada por comas de webs permitidas para conectarse (`https://mi-juego.com`). Vacío = cualquiera. |

Endpoints:

- `GET /health` → `{"ok":true,"rooms":N,"players":M,...}` (Render lo usa como health check).
- `GET /` → texto de estado del servidor.
- `WebSocket` en `/` o `/ws` → protocolo JSON del juego (`shared/protocol.js`).

## Pruebas

```bash
npm test            # desde server/   (22 pruebas de reglas de partida)
npm run test:server # desde la raíz del repo
```

## Protocolo (resumen)

Cliente → servidor: `hello`, `create_room`, `join_room`, `list_rooms`, `set_profile`, `set_ready`, `update_settings`, `start_game`, `restart_game`, `kick`, `chat`, `move`, `interact` (`terminal` | `emergency` | `vent`), `answer`, `kill`, `report`, `vote`, `sabotage`, `fix`, `vent`, `leave_room`.

Servidor → cliente: `hello_ok`, `rooms`, `room_state`, `role`, `chat`, `chat_log`, `task_question`, `answer_result`, `dead`, `end`, `ev` (eventos: `start_playing`, `task_done`, `kill`, `body_new`, `meeting`, `vote_stage`, `ejected`, `sabotage`, `fix`, `vented`, `reactor_boom`, `win`), `pos`, `pos_all`, `pong`, `error`, `kicked`, `left_room`.

El servidor importa `../shared/protocol.js` y `../shared/map.js`, por eso **hay que desplegar el repositorio completo** (carpetas `server/` y `shared/`).

## Despliegue

Ver `DESPLIEGUE-SERVIDOR.md` en la raíz del repositorio (Render gratuito, paso a paso).
