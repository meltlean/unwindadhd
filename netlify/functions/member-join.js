/* Creates a sign-in. It gives no access by itself: listening needs the member role, which only the site owner
   (and later a verified Stripe payment) can add. */
import { reply, sameSite, signIn, whoIs, readJson, guarded, identity } from '../lib/members.js';

export default guarded(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  const b = await readJson(req);
  if (!b || typeof b.email !== 'string' || typeof b.password !== 'string' || !/^\S+@\S+\.\S+$/.test(b.email.trim())) return reply(400, { error: 'email' });
  if (b.password.length < 10) return reply(400, { error: 'short' });
  const email = b.email.trim();
  const res = await fetch(identity('/signup'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: b.password }), signal: AbortSignal.timeout(8000) });
  if (res.status >= 500 || res.status === 404) throw new Error('Identity unavailable: ' + res.status);
  if (res.status === 403) return reply(403, { error: 'closed' });
  if (!res.ok) return reply(400, { error: 'not-created' });
  const session = await signIn(email, b.password);
  if (!session) return reply(202, { signedIn: false, confirm: true });
  return reply(201, { signedIn: true, ...(await whoIs(req, session.access)) }, session.cookies);
});

export const config = { path: '/api/member/join', rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
