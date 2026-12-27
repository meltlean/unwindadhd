/* Owner only. Puts an approved recording in private storage. The file's fingerprint decides what it is;
   anything that isn't an approved recording is refused. */
import { createHash } from 'node:crypto';
import { reply, sameSite, whoIs, audioStore, guarded } from '../lib/members.js';
import { RECORDINGS, LAYERS, keyFor, findByHash } from '../lib/recordings.js';

const LIMIT = 4.4 * 1024 * 1024;

export default guarded(async req => {
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.owner) return reply(403, { error: 'owner-only' });
  const store = audioStore();
  if (req.method === 'GET') {
    const have = new Set((await store.list()).blobs.map(b => b.key));
    return reply(200, { recordings: Object.entries(RECORDINGS).map(([id, r]) => ({ id, title: r.title, background: r.background, voice: have.has(keyFor(id, 'voice')), background_sound: have.has(keyFor(id, 'background_sound')) })) });
  }
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  if (Number(req.headers.get('content-length')) > LIMIT) return reply(413, { error: 'too-big' });
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > LIMIT) return reply(413, { error: 'too-big' });
  const match = findByHash(createHash('sha256').update(data).digest('hex'));
  if (!match) return reply(422, { error: 'not-approved' });
  await store.set(keyFor(match.id, match.layer), data, { metadata: { savedAt: new Date().toISOString() } });
  return reply(201, { title: RECORDINGS[match.id].title, layer: match.layer });
});

export const config = { path: '/api/member/upload' };
