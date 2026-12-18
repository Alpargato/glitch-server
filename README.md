# Glitch a Bordo: Protocolo C2

Juego multijugador online de deducción social para el Certificado de Profesionalidad (nivel 2) **Confección y publicación de páginas web**. De 4 a 10 jugadores en la Estación Protocolo C2: la tripulación responde preguntas de HTML, CSS, JavaScript, accesibilidad y publicación web en las terminales; El Glitch intenta eliminarla sin ser descubierto.

**Jugar:** https://glitch-server-kkmo.onrender.com

## Cómo jugar

1. Escribe tu nombre y elige héroe y accesorio.
2. Crea una sala o únete con su código.
3. Cuando todos estén listos, el anfitrión empieza la partida.

La tripulación gana completando las tareas o expulsando a El Glitch. El Glitch gana si elimina a la tripulación o hace estallar el reactor.

| Tecla             | Acción                             |
| ----------------- | ---------------------------------- |
| W A S D / flechas | Moverse (joystick táctil en móvil) |
| E                 | Usar / reparar / emergencia        |
| R                 | Reportar un cuerpo                 |
| Q                 | Eliminar (El Glitch)               |
| V                 | Respiradero (El Glitch)            |
| F                 | Sabotaje (El Glitch)               |
| M                 | Mapa                               |

## Ejecutar en local

```bash
npm install
npm run build
npm start
```

Abre http://localhost:8080 (o `?server=ws://localhost:8080` si sirves el cliente desde otro puerto con `npm run dev`).
