# Ranking semanal — cómo está hecho y qué falta conectar

## Qué hay (R1–R4)
- `src/creature/fight/run.ts` (PURO, sin three.js): puntaje (`SCORE`, `levelScore`, `runTotal`), repetición (`InputRecorder`:
  sólo los cambios de entrada por cuadro), re-simulación (`simulateRun`, `simulateDuel`) y semana de Argentina (`weekKey`).
- Puntos por rival ganado: 100 × nivel + vida que quedó (máx. 100) + 50 si fue 2-0 + segundos que sobraron del reloj en el round
  que lo definió (máx. 90) + 100 por cada round ganado sin recibir daño. Los 3 rivales = ×1,25. Cuenta la MEJOR corrida de la semana.
- Corrida = arrancar contra EL BROCOLOCO y seguir con "Nivel N ▶". Revancha, `?nivel=` o volver a armar cortan la corrida.
- Al terminar cada rival el menú muestra el desglose; al terminar la corrida, el total, "¡SUPERASTE TU MEJOR MARCA!" (guardado en
  el navegador) y, si hay servidor, el puesto.
- `api/corrida.js` (POST): re-simula la repetición con el motor empaquetado (`api/_lib/sim.js`, se regenera con `npm run sim`;
  `npm run build` lo hace solo) y guarda el puntaje que da ESA simulación. `api/ranking.js` (GET): top 20, tu puesto, cuánto falta,
  desafíos de la semana. `api/desafio.js` (POST): lo mandan los dos amigos; cuenta cuando llegan las dos repeticiones y dan lo
  mismo (ganador +30, perdedor +5, máx. 5 por semana entre los mismos dos) y lleva el historial entre ellos.
- Anti-trampa: el servidor nunca cree el puntaje del navegador; topes de duración y de entradas; 6 envíos cada 10 min por
  dispositivo y 30 por IP; apodos de 3 a 16 letras sin malas palabras; un desafío sólo lo puede mandar uno de los dos jugadores.
  Límite conocido: el servidor arma el luchador desde el `CreatureSnapshot` que manda el navegador (resolverlo desde el archivo
  necesita three.js y las mallas); un snapshot inventado a mano podría dar un chizito imposible. Si hace falta, se re-resuelve
  en el servidor con three.js en Node.
- Pruebas: `node scripts/replay-test.mjs` (en vivo = re-simulado, 7 criaturas), `node scripts/api-test.mjs` (las 3 funciones con
  un Redis falso), `node scripts/run-browser-test.mjs` (con `npx vite --port 5173`: la corrida grabada en el juego real se
  re-simula igual en Node).

## Lo que tiene que hacer Franco en Vercel (una vez, ~3 minutos)
1. Entrar a vercel.com → proyecto **chizito** → pestaña **Storage** (o **Marketplace**).
2. **Create Database** → elegir **Upstash** → **Upstash for Redis** → plan **Free** → región **São Paulo (gru1)** si aparece
   (si no, la más cercana) → nombre `chizito-ranking`.
3. En "Connect to project" elegir **chizito** con los entornos **Production y Preview** (las ramas usan Preview).
   Eso crea solas las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN` (o `UPSTASH_REDIS_REST_URL` / `_TOKEN`: sirven las dos).
4. **Redeploy** del último deploy de la rama (Deployments → los tres puntitos → Redeploy) para que las funciones vean las variables.
5. Listo: el botón RANKING muestra la tabla. Mientras no esté, dice "El ranking en línea todavía no está conectado" y el juego
   sigue igual (puntaje y mejor marca en el navegador).

## Pendiente
- R5: cierre semanal con Vercel Cron (guardar `rk:podio:last` con el top 3; la pantalla ya lo muestra si existe).
- Retrato del chizito en la tabla (hoy sólo apodo y puntos).
