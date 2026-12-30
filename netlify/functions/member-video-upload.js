/* Owner only. Stores a prepared video one piece at a time. Every piece must match its own fingerprint, so nothing else can get in,
   a piece sent twice does no harm, and an upload that stops can carry on later from what is already saved. */
import { createHash } from 'node:crypto';
import { reply, sameSite, whoIs, guarded } from '../lib/members.js';
import { VIDEOS, PIECE, known, pieceKey, pieceSize, readyKey, readyIds, piecesStored, videoStore } from '../lib/videos.js';

/* Reads no further than the piece should be long. */
async function readUpTo(req, size) {
  const parts = []; let got = 0;
  if (req.body) for await (const bit of req.body) { got += bit.byteLength; if (got > size) return null; parts.push(bit); }
  return got === size ? Buffer.concat(parts) : null;
}

export default guarded(async req => {
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.owner) return reply(403, { error: 'owner-only' });
  const store = videoStore();
  if (req.method === 'GET') {
    const ready = new Set(await readyIds(store));
    const videos = await Promise.all(Object.entries(VIDEOS).map(async ([id, v]) => {
      const saved = ready.has(id) ? null : await piecesStored(store, id);
      return { id, title: v.title, bytes: v.bytes, pieces: v.parts.length, ready: ready.has(id), saved: saved ? [...saved].sort((a, b) => a - b) : [] };
    }));
    return reply(200, { piece: PIECE, videos });
  }
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  const q = new URL(req.url).searchParams, id = q.get('id');
  if (!known(id)) return reply(422, { error: 'not-approved' });
  const v = VIDEOS[id];
  /* Last step: only when every piece is here does the video become watchable. */
  if (q.has('finish')) {
    const saved = await piecesStored(store, id);
    if (saved.size !== v.parts.length) return reply(409, { error: 'pieces-missing', saved: saved.size, pieces: v.parts.length });
    await store.set(readyKey(id), v.sha256, { metadata: { savedAt: new Date().toISOString() } });
    return reply(201, { id, ready: true });
  }
  const n = /^\d{1,4}$/.test(q.get('piece') || '') ? Number(q.get('piece')) : -1;
  if (n < 0 || n >= v.parts.length) return reply(400, { error: 'piece' });
  if (Number(req.headers.get('content-length')) > PIECE) return reply(413, { error: 'too-big' });
  const data = await readUpTo(req, pieceSize(v, n));
  if (!data || createHash('sha256').update(data).digest('hex') !== v.parts[n]) return reply(422, { error: 'not-approved' });
  await store.set(pieceKey(id, n), data);
  return reply(201, { id, piece: n });
});

export const config = { path: '/api/member/video-upload' };
