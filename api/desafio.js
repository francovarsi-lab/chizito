// POST /api/desafio { nick, device, replay } → desafío rankeado contra un amigo (R4). Lo mandan LOS DOS: cada envío se
// re-simula con el motor del juego; cuando llegan las dos repeticiones de la misma pelea y dan lo mismo, suma puntos de DESAFÍO
// (ganador +30, perdedor +5; máximo 5 desafíos entre los mismos dos por semana) y el historial entre ellos.
import { simulateDuel, weekKey } from './_lib/sim.js';
import { cleanDevice, cleanNick, hasDb, ipOf, json, limited, redis } from './_lib/redis.js';

const POINTS = { win: 30, lose: 5, maxPerPair: 5 };

export async function POST(req) {
  if (!hasDb()) return json({ error: 'El ranking todavía no está conectado.' }, 503);
  const text = await req.text();
  if (text.length > 900_000) return json({ error: 'Repetición demasiado larga.' }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'JSON inválido.' }, 400);
  }
  const nick = cleanNick(body.nick);
  const device = cleanDevice(body.device);
  const rep = body.replay;
  if (!nick || !device) return json({ error: 'Apodo o dispositivo inválido.' }, 400);
  const devs = (rep?.sides ?? []).map((s) => cleanDevice(s?.device));
  if (devs.length !== 2 || !devs[0] || !devs[1] || devs[0] === devs[1] || !devs.includes(device)) return json({ error: 'Los dos lados tienen que ser jugadores distintos.' }, 400);
  if (!/^[a-z0-9-]{4,40}$/.test(String(rep.room)) || !Number.isInteger(rep.gen)) return json({ error: 'Sala inválida.' }, 400);
  if ((await limited(`rk:rl:d:${device}`, 12, 600)) || (await limited(`rk:rl:ip:${ipOf(req)}`, 40, 600))) return json({ error: 'Demasiados envíos: probá en un rato.' }, 429);
  let res;
  try {
    res = simulateDuel(rep);
  } catch (e) {
    return json({ error: `Desafío rechazado: ${e.message}` }, 400);
  }
  const key = `rk:ch:${rep.room}:${rep.gen}`;
  const mine = JSON.stringify({ from: device, hash: res.hash, winner: res.winner });
  const [first] = await redis(['SET', key, mine, 'NX', 'EX', '3600'], ['HSET', `rk:p:${device}`, 'nick', nick]);
  if (first === 'OK') return json({ pending: true });
  const [raw] = await redis(['GET', key]);
  const other = raw ? JSON.parse(raw) : null;
  if (!other || other.from === device) return json({ pending: true });
  if (other.hash !== res.hash || other.winner !== res.winner) return json({ error: 'Las dos repeticiones no dan lo mismo: no cuenta.' }, 409);
  const [a, b] = [...devs].sort();
  const winDev = devs[res.winner];
  const loseDev = devs[1 - res.winner];
  const week = weekKey();
  const hist = `rk:h:${a}:${b}`;
  // Se acredita una sola vez por pelea aunque lleguen más envíos.
  const [once] = await redis(['SET', `${key}:ok`, '1', 'NX', 'EX', '86400']);
  let points = 0;
  let capped = false;
  if (once === 'OK') {
    const [n] = await redis(['INCR', `rk:pair:${week}:${a}:${b}`], ['EXPIRE', `rk:pair:${week}:${a}:${b}`, String(8 * 86400)]);
    capped = n > POINTS.maxPerPair;
    const cmds = [['HINCRBY', hist, winDev, '1']];
    if (!capped) cmds.push(['ZINCRBY', `rk:dw:${week}`, String(POINTS.win), winDev], ['ZINCRBY', `rk:dw:${week}`, String(POINTS.lose), loseDev], ['EXPIRE', `rk:dw:${week}`, String(60 * 86400)]);
    await redis(...cmds);
  }
  const won = winDev === device;
  if (!capped) points = won ? POINTS.win : POINTS.lose;
  const [mineW, theirW] = await redis(['HGET', hist, device], ['HGET', hist, devs.find((d) => d !== device)]);
  return json({ won, points, capped, record: [Number(mineW) || 0, Number(theirW) || 0] });
}
