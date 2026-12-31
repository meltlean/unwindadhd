/* Forgotten passwords. With an email: asks Identity to send a link, and never says whether that email has a sign-in.
   With the link's one-time code and a new password: changes it and signs the person in. */
import { publicly, reply, sameSite, sessionFrom, whoIs, readJson, guarded, identity } from '../lib/members.js';

const send = (path, method, body, access) => fetch(identity(path), { method, headers: { 'content-type': 'application/json', ...(access && { authorization: 'Bearer ' + access }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });

export default guarded(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  const b = await readJson(req);
  if (typeof b?.token === 'string') {
    if (!/^[\w-]{8,200}$/.test(b.token)) return reply(400, { error: 'bad-link' });
    /* Checked first, because the code only works once. */
    if (typeof b.password !== 'string' || b.password.length < 10) return reply(400, { error: 'short' });
    const res = await send('/verify', 'POST', { type: 'recovery', token: b.token });
    if (res.status >= 500) throw new Error('Identity unavailable: ' + res.status);
    const session = res.ok ? sessionFrom(await res.json()) : null;
    if (!session) return reply(400, { error: 'used-reset' });
    const saved = await send('/user', 'PUT', { password: b.password }, session.access);
    if (!saved.ok) throw new Error('Password not changed: ' + saved.status);
    return reply(200, publicly(await whoIs(req, session.access)), session.cookies);
  }
  if (typeof b?.email !== 'string' || !/^\S+@\S+\.\S+$/.test(b.email.trim())) return reply(400, { error: 'email' });
  const res = await send('/recover', 'POST', { email: b.email.trim() });
  if (res.status >= 500) throw new Error('Identity unavailable: ' + res.status);
  return reply(200, { sent: true });
});

export const config = { path: '/api/member/reset', rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
