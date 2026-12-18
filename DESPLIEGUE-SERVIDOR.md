# Despliegue en Render (juego + servidor en una sola dirección)

Desde la versión 2 el **mismo servicio de Render** sirve la web del juego y las partidas:

- Juego: **https://glitch-server-kkmo.onrender.com**
- Partidas (WebSocket): **wss://glitch-server-kkmo.onrender.com** (el juego lo usa solo, no hay que configurar nada)

Los compañeros solo tienen que abrir el enlace https, poner su nombre, elegir héroe y accesorio y unirse con el código de sala.

## Cómo se actualiza

El servicio está conectado al repositorio de GitHub `Alpargato/glitch-server`. Cada vez que se sube un cambio a la rama `main`, Render vuelve a desplegar (si en *Settings → Build & Deploy* está activado **Auto-Deploy**; si no, pulsa **Manual Deploy → Deploy latest commit**).

La carpeta `dist/` (el juego ya compilado) va incluida en el repositorio, así que Render no necesita compilar nada.

## Ajustes del servicio en Render (Settings → Build & Deploy)

Cualquiera de estas combinaciones funciona:

| Root Directory | Build Command                | Start Command           |
| -------------- | ---------------------------- | ----------------------- |
| *(vacío)*      | `cd server && npm install`   | `node server/server.js` |
| *(vacío)*      | `npm install`                | `npm start`             |
| `server`       | `npm install`                | `node server.js`        |

- Runtime: **Node** (versión 20 o superior).
- Health Check Path: `/health` (devuelve JSON con la versión `glitch-c2-v2`).
- Variable opcional `ALLOWED_ORIGINS`: déjala vacía.

## Comprobar que está bien

1. Abre https://glitch-server-kkmo.onrender.com/health → debe decir `"version":"glitch-c2-v2"`.
2. Abre https://glitch-server-kkmo.onrender.com → aparece el menú del juego y abajo "Conectado".

El plan gratuito se duerme tras 15 minutos sin jugadores: la primera visita tarda 30–60 s en despertar (el juego muestra "Despertando servidor…"). Truco: abre el enlace 1 minuto antes de la clase.

## Probar en local

```bash
npm install            # cliente + servidor
npm run build          # genera dist/
npm start              # http://localhost:8080 (juego + partidas)
```

Para desarrollar con recarga en caliente: `npm run dev` (puerto 3000) y en otra terminal `PORT=8080 node server/server.js`, y abre `http://localhost:3000/?server=ws://localhost:8080`.
