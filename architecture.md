# Arquitectura — Glitch a Bordo: Protocolo C2

## Idea del producto

Juego multijugador online de deducción social (inspirado en Among Us, con personajes y ambientación 100 % originales) que funciona como material didáctico para el Certificado de Profesionalidad nivel 2 de **Confección de páginas web**. La tripulación debe completar 6 terminales (una pregunta por sala) mientras un impostor, **El Glitch**, los corrompe. El lobby permite crear salas con código, unirse, elegir nombre, color y accesorio, y chatear.

## Estilo visual — selección

Candidatos considerados (probabilidad aleatoria en colas, semilla fija 0.037 / 0.271 / 0.612):

1. Hologramas de neón sobre casco de nave espacial (p = 0.037). **Elegido.**
2. Cuaderno de bocetos de cartón y rotuladores cálidos (p = 0.271).
3. Estética de consola retro 8 bits en verde fósforo (p = 0.612).

### Dirección de diseño (elegida): *Terminal futurista holográfico*

- **Movimiento de diseño**: "Neo-retro terminal futurism" — interfaces diegéticas de nave espacial, paneles de vidrio, luces de estado, textura de CRT muy sutil.
- **Principios**: legibilidad primero (contenido didáctico); profundidad por luz y sombra, no por bordes duros; cada sala es una "materia" del curso; el color comunica el rol (cian = tripulación, magenta = Glitch).
- **Filosofía de color**: fondo espacio profundo azul noche `#05060f`; cian protocolo `#19f0ff` (confianza, tripulación); magenta glitch `#ff2e88` (impostor, peligro); ámbar `#ffb020` (tareas pendientes); verde `#38f5a0` (tarea completada). Todo sobre paneles de vidrio azul marino translúcido.
- **Paradigma de layout**: HUD anclado en esquinas (tarea arriba izquierda, progreso arriba derecha, acciones abajo derecha, joystick abajo izquierda), mundo a pantalla completa con cámara que sigue al jugador; menús en columnas desplazadas con asimetría y marcos inclinados (esquinas biseladas), nunca centrados en cuadrícula genérica.
- **Elementos de firma**: (1) bot "Minibot": cápsula con visor de cristal y antena; (2) líneas RGB desalineadas (glitch) al aparecer texto importante; (3) LEDs y cables como motivo de fondo.
- **Filosofía de interacción**: respuestas inmediatas (animación local antes de confirmar servidor), botones grandes aptos para móvil, todo con atajo de teclado equivalente.
- **Animación**: bot con respiración de 1.2 s, piernas al caminar, visor que parpadea, luz de antena latiendo; entradas con "scan" horizontal de 180 ms; el Glitch con jitter RGB; expulsión girando hacia el espacio con parallax de estrellas.
- **Tipografía**: Orbitron 600-800 (títulos y números), Rajdhani 500-700 (textos de interfaz), JetBrains Mono 400-600 (código y terminales), todo autohospedado con @fontsource.
- **Esencia de marca**: Un simulador de deducción social para estudiantes de desarrollo web que convierte el examen del curso en una partida de 8 minutos. Personalidad: misteriosa, pedagógica, electrizante.
- **Voz de marca**: breve, técnica y con humor de nave: "La tripulación necesita código limpio." / "El Glitch no descansa. Tú tampoco."
- **Wordmark y logo**: "GLITCH A BORDO" en Orbitron extendido con una barra diagonal rosa/cian atravesando la "O" y el visor de Minibot como icono (favicon + icon.png).
- **Color de firma**: **Cian Protocolo `#19f0ff`**, siempre acompañado de su "doble" Magenta Glitch `#ff2e88`.

## Arquitectura técnica

- **Cliente estático**: Vite + TypeScript + Phaser 3 (WebGL) para el mundo 2D; interfaz de usuario en DOM/HTML+CSS encima del lienzo. Sin backend de Manus (el servidor de juego es externo y gratuito). Salida `dist/` publicada como sitio estático.
- **Servidor de juego**: Node.js + `ws`, sin dependencias de base de datos (estado en memoria), carpeta `server/`. Autoridad del servidor para: roles, preguntas correctas, matar, sabotajes, votos y condiciones de victoria. Movimiento del cliente con validación del servidor (límites del mapa y velocidad). Protocolo JSON versionado `PROTOCOL_VERSION`.
- **Despliegue**: Render "Web Service" gratuito (repo de GitHub del usuario). Se suspende a los 15 min sin tráfico y se despierta al conectar; el cliente muestra "Despertando servidor" y reintenta. URL del servidor configurable en Ajustes (localStorage) o `?server=wss://...`.
- **Mapa y datos compartidos**: `shared/map.js` (geometría de salas, pasillos, propósitos, respiraderos, terminales) y `shared/protocol.js` (constantes) importados por cliente y servidor.
- **Banco de preguntas**: solo en el servidor (`server/questions.js`); el cliente nunca recibe la respuesta correcta antes de contestar. Explicación didáctica después de cada respuesta y "revisión de errores" al final de la partida.
- **Arte**: 100 % procedural en canvas (bots, mapa, partículas) para mantener coherencia y nitidez a cualquier escala; sonidos sintetizados con WebAudio (sin assets externos con licencia).

## Estructura de carpetas

```
shared/      map.js, protocol.js            (datos comunes)
server/      server.js, game.js, questions.js, test/, README.md  (servidor Render)
src/
  main.ts               arranque de la aplicación
  style.css             estilos de toda la interfaz
  net/client.ts         cliente WebSocket (reconexión, token de asiento, ping)
  app/state.ts          estado global del cliente
  content/labels.ts     textos, salas, colores, accesorios
  ui/                   dom.ts, screens.ts, lobby.ts, hud.ts, taskModal.ts, meeting.ts, overlays.ts, portraits.ts
  game/                 world.ts (escena Phaser), input.ts, audio.ts, art/{bots.ts,mapArt.ts,fx.ts}
  types.ts              tipos compartidos de mensajes
public/                 favicon.svg, manus-routes.json
assets/images/          icon.png (logo del proyecto)
```

## Flujo de red

1. `hello` (cliente) → `hello_ok` (asiento + token de reconexión).
2. Lobby: `list_rooms`, `create_room`, `join_room {code}`, `set_profile`, `set_ready`, `chat {ch:'lobby'}`, `start_game`.
3. `room_state` completo ante cambios; `pos` por movimiento (≈20 Hz por jugador).
4. Partida: `interact {kind}` (terminal, botón de emergencia, respiradero), `answer`, `kill`, `report`, `sabotage`, `fix`, `vote`.
5. Eventos `ev` con `kind` (kill, body, meeting, eject, task_done, sabotage, fix, win, alarm…) y `end` con revelación de roles y revisión didáctica.
