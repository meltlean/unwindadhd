/* Sends one layer of a member recording. Membership is checked on every request, so a copied address plays nothing. */
import { reply, whoIs, audioStore, guarded, NO_STORE } from '../lib/members.js';
import { RECORDINGS, LAYERS, keyFor } from '../lib/recordings.js';

const kept = new Map();   // the approved files never change, so a warm server can reuse them

export default guarded(async (req, context) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, { error: 'method' });
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.member) return reply(403, { error: 'not-a-member' });
  const { id, layer } = context.params;
  if (!Object.hasOwn(RECORDINGS, id) || !LAYERS.includes(layer)) return reply(404, { error: 'unknown' });
  const key = keyFor(id, layer);
  if (!kept.has(key)) {
    const data = await audioStore().get(key, { type: 'arrayBuffer' });
    if (!data) return reply(404, { error: 'not-stored' });
    kept.set(key, new Uint8Array(data));
  }
  const file = kept.get(key), size = file.length;
  const headers = { ...NO_STORE, 'content-type': 'audio/mp4', 'accept-ranges': 'bytes', 'cross-origin-resource-policy': 'same-origin' };
  /* iPhone asks for audio in pieces and won't play it without this. */
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'content-range': 'bytes */' + size } });
    return new Response(req.method === 'HEAD' ? null : file.subarray(start, end + 1), { status: 206, headers: { ...headers, 'content-range': 'bytes ' + start + '-' + end + '/' + size, 'content-length': String(end - start + 1) } });
  }
  return new Response(req.method === 'HEAD' ? null : file, { status: 200, headers: { ...headers, 'content-length': String(size) } });
});

export const config = { path: '/api/member/audio/:id/:layer' };
