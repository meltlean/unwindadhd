/* Finishes a new sign-in with the one-time code from the confirmation email. It gives no membership. */
import { reply, sameSite, sessionFrom, whoIs, readJson, guarded, identity } from '../lib/members.js';

export default guarded(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  const b = await readJson(req);
  if (!b || typeof b.token !== 'string' || !/^[\w-]{8,200}$/.test(b.token)) return reply(400, { error: 'bad-link' });
  const res = await fetch(identity('/verify'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'signup', token: b.token }), signal: AbortSignal.timeout(8000) });
  if (res.status >= 500) throw new Error('Identity unavailable: ' + res.status);
  if (!res.ok) return reply(400, { error: 'used-link' });
  const session = sessionFrom(await res.json());
  if (!session) return reply(200, { signedIn: false, confirmed: true });
  return reply(200, { signedIn: true, ...(await whoIs(req, session.access)) }, session.cookies);
});

export const config = { path: '/api/member/confirm', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
