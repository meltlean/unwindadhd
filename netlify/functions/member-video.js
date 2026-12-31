/* Plays a member video. Membership is checked on every request, so a copied address plays nothing.
   A movie is far bigger than one answer may be, so each answer holds a short stretch of it and the browser asks for the next one.
   GET /api/member/video says which videos are ready; that list holds no addresses and is safe for anyone. */
import { reply, whoIs, guarded, NO_STORE } from '../lib/members.js';
import { VIDEOS, PIECE, known, pieceKey, pieceSize, readyKey, readyIds, videoStore } from '../lib/videos.js';

const MOST_PIECES = 2;   // at most 4 MiB in one answer, inside Netlify's limit for ordinary answers

/* One range only. Returns null for no range, or false for one that can't be met. */
function rangeOf(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return false;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return Number.isSafeInteger(start) && start < size && start <= end ? [start, end] : false;
}

export default guarded(async (req, context) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, { error: 'method' });
  const id = context.params?.id;
  if (!id) return reply(200, { ready: await readyIds(videoStore()) });
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.member) return reply(403, { error: 'not-a-member' });
  if (!known(id)) return reply(404, { error: 'unknown' });
  const store = videoStore(), v = VIDEOS[id];
  if (!await store.getMetadata(readyKey(id))) return reply(404, { error: 'not-stored' });
  const headers = { ...NO_STORE, 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cross-origin-resource-policy': 'same-origin', 'content-disposition': 'inline' };
  const range = rangeOf(req.headers.get('range'), v.bytes);
  if (range === false || (range === null && req.method === 'GET')) return new Response(null, { status: 416, headers: { ...headers, 'content-range': 'bytes */' + v.bytes } });   // the whole movie can't be sent at once
  if (range === null) return new Response(null, { status: 200, headers: { ...headers, 'content-length': String(v.bytes) } });
  const start = range[0], first = Math.floor(start / PIECE), end = Math.min(range[1], (first + MOST_PIECES) * PIECE - 1), last = Math.floor(end / PIECE);
  const answer = { ...headers, 'content-range': 'bytes ' + start + '-' + end + '/' + v.bytes, 'content-length': String(end - start + 1) };
  if (req.method === 'HEAD') return new Response(null, { status: 206, headers: answer });
  const pieces = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => store.get(pieceKey(id, first + i), { type: 'arrayBuffer' })));
  if (pieces.some((p, i) => !p || p.byteLength !== pieceSize(v, first + i))) { console.error('Member video: a piece of ' + id + ' is missing'); return reply(503, { error: 'unavailable' }); }
  const body = new Uint8Array(end - start + 1);
  pieces.forEach((p, i) => {
    const at = (first + i) * PIECE, from = Math.max(start, at), to = Math.min(end + 1, at + p.byteLength);
    body.set(new Uint8Array(p, from - at, to - from), from - start);
  });
  return new Response(body, { status: 206, headers: answer });
});

export const config = { path: ['/api/member/video', '/api/member/video/:id'] };
