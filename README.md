# Glitch a Bordo: Protocolo C2

Juego web **multijugador online** de deducción social al estilo *Among Us* para el **Certificado de Profesionalidad nivel 2 — Confección de páginas web**. De 4 a 10 jugadores: uno es **El Glitch** (impostor aleatorio) y el resto, la **Tripulación**. La tripulación gana si completa las 6 terminales temáticas o expulsa al Glitch; el Glitch gana si elimina a la tripulación o hace estallar el reactor.

- **Tripulación:** recorre la estación, resuelve **una pregunta CP2 por sala** (fundamentos web, HTML5, CSS, JavaScript, accesibilidad, publicación) y desconfía de todos.
- **El Glitch:** elimina, se mete por respiraderos y sabotea (luces, reactor, compuertas) mientras finge hacer tareas.
- **Didáctico:** cada respuesta trae explicación; los errores se repasan al final de la partida; glosario integrado.

## Cómo jugar

1. **Crea o únete** a una sala con el código de 6 caracteres (o con el enlace del anfitrión).
2. Elige tu Minibot (nombre, color y accesorio) y pulsa **¡Estoy listo!**.
3. Al empezar, aparece tu **carta de rol** estilo Among Us: **TRIPULACIÓN** o **EL GLITCH**.
4. Reporta cuerpos, usa el **botón de emergencia** (una vez por jugador), discute y vota en reunión.

| Tecla               | Acción                                 |
| ------------------- | -------------------------------------- |
| W A S D / Flechas   | Moverse (o joystick táctil en móvil)   |
| E                   | Usar terminal / reparar / emergencia   |
| R                   | Reportar un cuerpo                     |
| Q                   | Matar (solo Glitch)                    |
| V                   | Respiradero (solo Glitch)              |
| F                   | Sabotaje (solo Glitch)                 |
| M / Enter / Esc     | Mapa / chat / cerrar ventana           |

## Jugar online

**https://glitch-server-kkmo.onrender.com** — el mismo servicio de Render sirve el juego y las partidas por **wss://glitch-server-kkmo.onrender.com**. No hay que configurar nada: abre el enlace, elige héroe y accesorio, crea una sala y comparte el código. Detalles en **[DESPLIEGUE-SERVIDOR.md](DESPLIEGUE-SERVIDOR.md)**.

## Desarrollo local

```bash
npm install                 # dependencias del cliente
npm run dev                 # cliente en http://localhost:3000

cd server && npm install    # servidor
PORT=8080 node server.js    # partidas en ws://localhost:8080
```

Abre `http://localhost:3000/?server=ws://localhost:8080` para conectar sin tocar Ajustes.

| Comando            | Qué hace                                                       |
| ------------------ | -------------------------------------------------------------- |
| `npm run dev`      | Vite con recarga en caliente (puerto 3000)                     |
| `npm run build`    | Typecheck (`tsc`) + build estático en `dist/`                  |
| `npm run test:server` | 23 pruebas de reglas de partida (`node --test`)             |
| `npm start`        | Servidor de partidas que además sirve `dist/` (puerto 8080)    |
| `npm run test:smoke`  | Prueba end-to-end con Playwright (5 jugadores, 4 escritorio + 1 móvil) |

## Estructura

```
index.html              entrada del cliente
src/                    cliente Vite + TypeScript + Phaser 3
  main.ts               arranque y fuentes
  app/                  controlador (App), ajustes y servidor
  game/                 escena Phaser, arte procedural, audio WebAudio, entrada
  ui/                   DOM: menú, ajustes, ayuda, navegador de salas, lobby, HUD
  content/              textos de salas, reglas y glosario
server/                 servidor autoritativo Node.js + ws (sin base de datos)
  server.js             HTTP /health + WebSocket
  game.js               reglas: fases, roles, matar, votos, sabotajes, victoria
  questions.js          banco de 75 preguntas CP2 (11–14 por sala), solo servidor
  test/game.test.js     pruebas de reglas
shared/                 mapa/collisión y constantes de protocolo (cliente y servidor)
render.yaml             Blueprint de Render (plan Free)
tools/smoke.py          prueba E2E Playwright
DESPLIEGUE-SERVIDOR.md  guía del servidor gratis en Render
```

## Mapa: la Estación Protocolo C2

El mapa es la ilustración `public/assets/map/station.png` (x3 en el mundo). Las zonas caminables, muebles, terminales, respiraderos y compuertas están trazados sobre ella en `shared/mapdata.js`; `shared/map.js` genera con ellos una **rejilla de colisión** idéntica en cliente y servidor. 15 zonas (6 salas con tarea, 9 salas y pasillos de exploración: Puente de Mando, Comunicaciones, Sala de Maquetación, Laboratorio de Pruebas, Almacén de Assets, Sala de Redes (reactor), Sala Eléctrica (luces), Cámaras y Navegación) y 9 respiraderos. Botón de emergencia en la mesa redonda del Muelle.

| Sala                  | Tema                                           | Terminal |
| --------------------- | ---------------------------------------------- | -------- |
| Muelle de Tripulación | Fundamentos de la web (cliente-servidor, HTTP, DNS, W3C) | `t-hub`  |
| Laboratorio HTML      | Estructura y etiquetas HTML5                   | `t-html` |
| Estudio CSS           | Estilos, maquetación y responsive              | `t-css`  |
| Núcleo JavaScript     | Programación, DOM y eventos                    | `t-js`   |
| Módulo Accesibilidad  | WCAG, ARIA, usabilidad                         | `t-a11y` |
| Torre de Publicación  | Hosting, DNS, HTTPS, SEO, validación           | `t-pub`  |

## Protocolo y seguridad

- **Servidor autoritativo:** roles, preguntas correctas, matar, votos y victorias se deciden en el servidor; el cliente nunca recibe la respuesta correcta antes de contestar.
- El movimiento se valida contra los límites del mapa y los respiraderos; los fantasmas solo los ven otros fantasmas.
- WebSocket JSON versionado (`shared/protocol.js`), límites de mensajes (60/s, 4 KB), salas de 4–10 jugadores y `ALLOWED_ORIGINS` opcional.
- Sin datos personales ni base de datos: el estado vive en memoria y se pierde al reiniciar el servidor.

## Arte, animación y física

- **Héroes:** `public/assets/heroes/heroes-atlas.png`, 10 personajes x 8 posiciones (frente, abajo, arriba, izquierda, derecha, arriba-izquierda, arriba-derecha, acción). El sprite elige la dirección según el movimiento y se anima con rebote, balanceo y respiración.
- **Accesorios:** 6 (diadema de código, boina de estilos, cascos cursor, mini bug bot, gorra firewall, post-it 404), recortados y colocados sobre el casco en cada dirección; se eligen en el menú y se ven en lobby, partida, reuniones y final.
- **Física:** aceleración y frenada suaves, diagonales normalizadas, sub-pasos (no se atraviesan paredes), deslizamiento por las paredes y asistencia en esquinas de puertas. El servidor valida cada posición con la misma rejilla.
- Sonido y efectos sintetizados (WebAudio). Tipografías Orbitron, Rajdhani y JetBrains Mono (OFL, vía Fontsource).

## Documentación

- [DESPLIEGUE-SERVIDOR.md](DESPLIEGUE-SERVIDOR.md) — servidor gratis en Render.
- [server/README.md](server/README.md) — servidor y protocolo.
- [docs/NOTAS-DESARROLLO.md](docs/NOTAS-DESARROLLO.md) — notas de desarrollo.
- [architecture.md](architecture.md) y [requirements.md](requirements.md) — diseño y requisitos.
