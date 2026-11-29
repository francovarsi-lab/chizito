// Upstash Redis por su API REST (sin dependencias). Vercel → Marketplace → Upstash (Redis) conectado al proyecto pone estas
// variables solas: KV_REST_API_URL / KV_REST_API_TOKEN (o UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const hasDb = () => !!(URL_ && TOKEN);

/** Varios comandos en un solo viaje: [['ZADD', k, ...], ...] → resultados en orden. */
export async function redis(...cmds) {
  if (!hasDb()) throw new Error('sin base de datos');
  const r = await fetch(`${URL_}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  for (const o of out) if (o.error) throw new Error(`redis: ${o.error}`);
  return out.map((o) => o.result);
}

export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** IP del que llama (detrás del proxy de Vercel). */
export const ipOf = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';

/** Límite de envíos: `max` por `secs` para esa clave. true = pasó el límite. */
export async function limited(key, max, secs) {
  const [n] = await redis(['INCR', key], ['EXPIRE', key, String(secs), 'NX']);
  return n > max;
}

// Apodos: 3 a 16 letras, números, espacio, punto, guion; sin malas palabras (lista corta, se compara sin acentos ni símbolos).
const BAD = ['puto', 'puta', 'pija', 'concha', 'culo', 'mierda', 'forro', 'trolo', 'pete', 'verga', 'chota', 'garcha', 'orto', 'nazi', 'hitler', 'mogolico', 'sexo', 'porno', 'fuck', 'shit', 'bitch', 'nigg', 'cum'];
export function cleanNick(raw) {
  const nick = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N} ._-]{3,16}$/u.test(nick)) return null;
  const flat = nick.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[013457]/g, (c) => 'oieast'['013457'.indexOf(c)]).replace(/[^a-z]/g, '');
  return BAD.some((b) => flat.includes(b)) ? null : nick;
}
export const cleanDevice = (raw) => (/^[a-z0-9]{16,40}$/.test(String(raw ?? '')) ? String(raw) : null);
