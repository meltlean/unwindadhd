/* Sends one layer of a member recording. Membership is checked on every request, so a copied address plays nothing. */
import { reply, whoIs, audioStore, guarded, NO_STORE } from '../lib/members.js';
import { RECORDINGS, LAYERS, keyFor } from '../lib/recordings.js';

const kept = new Map();   // the approved files never change, so a warm server can reuse the last few
const KEEP = 12;
/* Longer recordings are sent as a stream, because Netlify limits ordinary answers to about 4.5 MB of audio. */
const STREAM_OVER = 3 * 1024 * 1024, PIECE = 256 * 1024;
function bodyOf(bytes) {
  if (bytes.length <= STREAM_OVER) return bytes;
  let at = 0;
  return new ReadableStream({ pull(c) { if (at >= bytes.length) return c.close(); c.enqueue(bytes.slice(at, at += PIECE)); } });
}

export default guarded(async (req, context) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, { error: 'method' });
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.member) return reply(403, { error: 'not-a-member' });
  const { id, layer } = context.params;
  if (!Object.hasOwn(RECORDINGS, id) || !LAYERS.includes(layer)) return reply(404, { error: 'unknown' });
  const key = keyFor(id, layer);
  /* A quick question before playing: is this recording here yet? */
  if (req.method === 'HEAD' && !kept.has(key)) {
    const found = await audioStore().getMetadata(key);
    return found ? new Response(null, { status: 200, headers: { ...NO_STORE, 'content-type': 'audio/mp4' } }) : reply(404, { error: 'not-stored' });
  }
  if (!kept.has(key)) {
    const data = await audioStore().get(key, { type: 'arrayBuffer' });
    if (!data) return reply(404, { error: 'not-stored' });
    kept.set(key, new Uint8Array(data));
    if (kept.size > KEEP) kept.delete(kept.keys().next().value);
  }
  const file = kept.get(key), size = file.length;
  const headers = { ...NO_STORE, 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'cross-origin-resource-policy': 'same-origin' };
  /* iPhone asks for audio in pieces and won't play it without this. */
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'content-range': 'bytes */' + size } });
    return new Response(req.method === 'HEAD' ? null : bodyOf(file.subarray(start, end + 1)), { status: 206, headers: { ...headers, 'content-range': 'bytes ' + start + '-' + end + '/' + size, 'content-length': String(end - start + 1) } });
  }
  return new Response(req.method === 'HEAD' ? null : bodyOf(file), { status: 200, headers: { ...headers, 'content-length': String(size) } });
});

export const config = { path: '/api/member/audio/:id/:layer' };
