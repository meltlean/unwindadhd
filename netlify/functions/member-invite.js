/* Uses a tester invitation. Needs a confirmed sign-in, and never touches cards, subscriptions or anyone's paid membership. */
import { publicly, reply, sameSite, whoIs, readJson, guarded } from '../lib/members.js';
import { connected } from '../lib/practice.js';
import { redeem } from '../lib/testers.js';

export default guarded(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  if (!connected()) return reply(404, { error: 'off' });
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (!user.confirmed) return reply(403, { error: 'confirm-first' });
  const code = (await readJson(req))?.code;
  if (typeof code !== 'string' || !/^[A-Za-z0-9-]{4,60}$/.test(code.trim())) return reply(400, { error: 'bad-code' });
  /* A place isn't used up by someone who already hears everything another way. */
  if (user.byHand) return reply(409, { error: 'has-access' });
  if (user.paid) return reply(409, { error: 'already-member' });
  const got = await redeem(user.id, code);
  if (got.error) return reply(got.error === 'bad-code' ? 400 : 409, got);
  return reply(200, publicly({ ...user, tester: got.tester, member: got.tester.open }));
});

export const config = { path: '/api/member/invite', rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
