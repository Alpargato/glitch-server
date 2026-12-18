# Requisitos — Glitch a Bordo: Protocolo C2

Fuente: petición del usuario (español) + HTML base `amongus-CP2.html` + decisiones tomadas en la conversación.

## Producto

1. Juego estilo Among Us con un **asesino aleatorio** (El Glitch) que elimina a los supervivientes (tripulación).
2. Los supervivientes resuelven, en cada sala, **una pregunta** sobre el **Certificado de Profesionalidad nivel 2 — Confección de páginas web** (HTML, CSS, JavaScript, accesibilidad/usabilidad, publicación web, fundamentos web).
3. Mapa con **6 salas** conectadas de forma sutil (pasillos, compuertas, respiraderos secretos para el impostor).
4. **Alta calidad gráfica**: personajes originales inspirados en Among Us pero reinventados (Minibots), mapa detallado, iluminación/visión, partículas, animaciones, sonido.
5. **Lobby multijugador real**: los jugadores eligen nombre y entran a salas mediante código, eligen color/accesorio, ven la lista de jugadores, chatean; el anfitrión inicia la partida (mínimo 4, máximo 10 jugadores).
6. Al entrar en partida aparece un **cartel de rol estilo Among Us**: "TRIPULACIÓN" (completar tareas) o "EL GLITCH" (eliminar tripulación).
7. **Muy didáctico**: explicación tras cada respuesta (correcta e incorrecta), reintento con penalización, progreso colectivo, revisión de errores al final de la partida y glosario de apoyo.
8. Idioma del juego: **español**. Interfaz para escritorio y móvil (joystick táctil).

## Mecánicas

- Fases: Lobby → Revelación de rol → Partida → Reunión (discusión + votación) → Expulsión → … → Fin.
- Matar con enfriamiento, cuerpos, reportar cuerpo, botón de emergencia (1 uso por jugador), votación y expulsión (mayoría; empate no expulsa).
- Fantasmas: los jugadores eliminados pueden seguir completando tareas (cuentan para la tripulación) y ver el chat de muertos.
- Sabotajes del impostor: Luces (visión reducida, reparación en cuadro eléctrico), Reactor (cuenta atrás, reparación de 2 jugadores), Compuertas (cierran salas temporalmente).
- Respiraderos: el impostor se teletransporta entre respiraderos; la tripulación no puede usarlos.
- El impostor tiene tareas falsas (preguntas para practicar, sin contar en el progreso).
- Victorias: tripulación (todas las tareas completadas o todos los impostores expulsados) / El Glitch (impostores vivos ≥ tripulantes vivos, o reactor sin reparar a tiempo).
- Número de impostores: 1 por defecto (automático: 2 a partir de 7 jugadores) configurable por el anfitrión.

## Infraestructura y restricciones

- **Sin Cloud Computer de pago** (50 €/mes rechazado por el usuario).
- Servidor gratuito externo tipo **Render / Deno Deploy** (elegido por el usuario). Deno Deploy se retira en abril de 2027 → **Render** con Node.js + `ws`.
- El usuario publica el servidor con su cuenta gratuita de Render/GitHub siguiendo una guía paso a paso; el juego se publica como sitio estático en Manus.
- Debe existir un estado claro de "servidor dormido/despertando" (Render gratis se suspende tras 15 min sin tráfico).
- Seguridad básica: tokens de asiento, validación de mensajes, límite de tasa, saneado de nombres/chat.

## Entregables

- Juego web publicado (URL de Manus) listo para compartir con compañeros.
- Carpeta `server/` lista para desplegar + `DESPLIEGUE-SERVIDOR.md` con pasos exactos.
- Banco de preguntas ampliado y verificado (≥ 10 por sala) con explicaciones.
