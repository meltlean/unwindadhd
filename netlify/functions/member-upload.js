/* Owner only. Puts an approved recording in private storage. The file's fingerprint decides what it is;
   anything that isn't an approved recording is refused. Longer files arrive in parts, because Netlify limits each request. */
import { createHash } from 'node:crypto';
import { reply, sameSite, whoIs, audioStore, guarded } from '../lib/members.js';
import { RECORDINGS, LAYERS, keyFor, findByHash } from '../lib/recordings.js';

const LIMIT = 4.4 * 1024 * 1024, MOST_PARTS = 4;

export default guarded(async req => {
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.owner) return reply(403, { error: 'owner-only' });
  const store = audioStore();
  if (req.method === 'GET') {
    const have = new Set((await store.list()).blobs.map(b => b.key));
    return reply(200, { recordings: Object.entries(RECORDINGS).map(([id, r]) => ({ id, title: r.title, background: r.background, voice: have.has(keyFor(id, 'voice')), background_sound: have.has(keyFor(id, 'background_sound')),
      files: LAYERS.map(layer => ({ layer, hash: r[layer], bytes: r.bytes[layer] })) })) });
  }
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  if (Number(req.headers.get('content-length')) > LIMIT) return reply(413, { error: 'too-big' });
  let data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > LIMIT) return reply(413, { error: 'too-big' });
  const q = new URL(req.url).searchParams;
  if (q.has('parts')) {
    const hash = q.get('hash'), part = Number(q.get('part')), parts = Number(q.get('parts'));
    if (!findByHash(hash)) return reply(422, { error: 'not-approved' });
    if (!Number.isInteger(part) || !Number.isInteger(parts) || parts < 2 || parts > MOST_PARTS || part < 0 || part >= parts) return reply(400, { error: 'parts' });
    const at = n => 'incoming/' + hash + '/' + n;
    if (part < parts - 1) { await store.set(at(part), data); return reply(202, { part }); }
    const before = [];
    for (let n = 0; n < part; n++) {
      const piece = await store.get(at(n), { type: 'arrayBuffer' });
      if (!piece) return reply(409, { error: 'parts-missing' });
      before.push(Buffer.from(piece));
    }
    data = Buffer.concat([...before, data]);
    await Promise.all(before.map((_, n) => store.delete(at(n))));
  }
  const match = findByHash(createHash('sha256').update(data).digest('hex'));
  if (!match) return reply(422, { error: 'not-approved' });
  await store.set(keyFor(match.id, match.layer), data, { metadata: { savedAt: new Date().toISOString() } });
  return reply(201, { title: RECORDINGS[match.id].title, layer: match.layer });
});

export const config = { path: '/api/member/upload' };
