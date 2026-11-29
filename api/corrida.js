// POST /api/corrida { nick, device, replay } → re-simula la corrida con el MISMO motor del juego y guarda el puntaje que da ESA
// simulación (nunca el que dice el navegador). El puntaje de la semana es la MEJOR corrida, no la suma.
import { simulateRun, weekKey } from './_lib/sim.js';
import { cleanDevice, cleanNick, hasDb, ipOf, json, limited, redis } from './_lib/redis.js';

const MAX_BODY = 900_000;

export async function POST(req) {
  if (!hasDb()) return json({ error: 'El ranking todavía no está conectado.' }, 503);
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: 'Repetición demasiado larga.' }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'JSON inválido.' }, 400);
  }
  const nick = cleanNick(body.nick);
  const device = cleanDevice(body.device);
  if (!nick) return json({ error: 'Apodo inválido: de 3 a 16 letras, sin malas palabras.' }, 400);
  if (!device) return json({ error: 'Dispositivo inválido.' }, 400);
  if ((await limited(`rk:rl:d:${device}`, 6, 600)) || (await limited(`rk:rl:ip:${ipOf(req)}`, 30, 600))) return json({ error: 'Demasiados envíos: probá en un rato.' }, 429);
  let res;
  try {
    res = simulateRun(body.replay);
  } catch (e) {
    return json({ error: `Repetición rechazada: ${e.message}` }, 400);
  }
  const week = weekKey();
  const board = `rk:w:${week}`;
  const [prevRaw] = await redis(['ZSCORE', board, device]);
  const prev = Number(prevRaw) || 0;
  const best = res.total > prev;
  const cmds = [['HSET', `rk:p:${device}`, 'nick', nick], ['EXPIRE', board, String(60 * 86400)]];
  if (best) {
    cmds.push(['ZADD', board, String(res.total), device]);
    // La repetición de la mejor corrida queda guardada (para revisarla o mostrarla), 30 días.
    cmds.push(['SET', `rk:run:${week}:${device}`, JSON.stringify({ nick, total: res.total, scores: res.scores, replay: body.replay }), 'EX', String(30 * 86400)]);
  }
  await redis(...cmds);
  const [rank] = await redis(['ZREVRANK', board, device]);
  return json({ total: res.total, scores: res.scores, best, weekBest: Math.max(prev, res.total), rank: rank == null ? null : rank + 1, week });
}
