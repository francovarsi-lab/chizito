// GET /api/ranking[?device=…] → top 20 de la semana (apodo y mejor corrida), tu puesto y cuánto falta para que cierre.
import { msToWeekEnd, weekKey } from './_lib/sim.js';
import { cleanDevice, hasDb, json, redis } from './_lib/redis.js';

export async function GET(req) {
  if (!hasDb()) return json({ error: 'El ranking todavía no está conectado.' }, 503);
  const week = weekKey();
  const board = `rk:w:${week}`;
  const device = cleanDevice(new URL(req.url).searchParams.get('device'));
  const [flat, rank, mine, podio] = await redis(['ZREVRANGE', board, '0', '19', 'WITHSCORES'], ['ZREVRANK', board, device ?? '-'], ['ZSCORE', board, device ?? '-'], ['GET', 'rk:podio:last']);
  const ids = [];
  for (let i = 0; i < flat.length; i += 2) ids.push([flat[i], Number(flat[i + 1])]);
  const nicks = ids.length ? await redis(...ids.map(([d]) => ['HGET', `rk:p:${d}`, 'nick'])) : [];
  const top = ids.map(([d, total], i) => ({ pos: i + 1, nick: nicks[i] ?? '???', total, me: d === device }));
  return json({ week, endsInMs: msToWeekEnd(), top, me: rank == null ? null : { pos: rank + 1, total: Number(mine) }, podio: podio ? JSON.parse(podio) : null, challenges: await challengeTop(week, device) });
}

async function challengeTop(week, device) {
  const board = `rk:dw:${week}`;
  const [flat] = await redis(['ZREVRANGE', board, '0', '9', 'WITHSCORES']);
  const ids = [];
  for (let i = 0; i < flat.length; i += 2) ids.push([flat[i], Number(flat[i + 1])]);
  const nicks = ids.length ? await redis(...ids.map(([d]) => ['HGET', `rk:p:${d}`, 'nick'])) : [];
  return ids.map(([d, total], i) => ({ pos: i + 1, nick: nicks[i] ?? '???', total, me: d === device }));
}
