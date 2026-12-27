/* GET: am I signed in?  POST: sign in.  DELETE: sign out. */
import { reply, sameSite, signIn, refresh, whoIs, expiresSoon, signOut, clearCookies, readJson, guarded } from '../lib/members.js';

const status = u => ({ signedIn: !!u, ...(u || {}) });

export default guarded(async req => {
  if (req.method === 'GET') {
    let user = await whoIs(req);
    if (user && !expiresSoon(req)) return reply(200, status(user));
    const fresh = await refresh(req);
    if (fresh) return reply(200, status(await whoIs(req, fresh.access)), fresh.cookies);
    return reply(200, status(user));
  }
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  if (req.method === 'DELETE') { await signOut(req); return reply(200, { signedIn: false }, clearCookies()); }
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const b = await readJson(req);
  if (!b || typeof b.email !== 'string' || typeof b.password !== 'string' || !b.email || !b.password) return reply(400, { error: 'missing' });
  const session = await signIn(b.email.trim(), b.password);
  if (!session) return reply(401, { error: 'no-match' });
  return reply(200, status(await whoIs(req, session.access)), session.cookies);
});

export const config = { path: '/api/member/session', rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
