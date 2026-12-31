/* Messages from Stripe. Only this can give a membership, and only after asking Stripe again. */
import { reply, guarded } from '../lib/members.js';
import { catalog, connected, signedByStripe, stripe, store, sync, load, save, EVENTS, PRETEND } from '../lib/practice.js';

export default guarded(async req => {
  if (!connected()) return reply(404, { error: 'off' });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const raw = await req.text();
  if (raw.length > 1e6) return reply(413, { error: 'too-big' });
  if (!signedByStripe(raw, req.headers.get('stripe-signature'))) return reply(400, { error: 'signature' });
  let event; try { event = JSON.parse(raw); } catch { return reply(400, { error: 'body' }); }
  if (event.livemode !== catalog().live) return reply(400, { error: 'live' });
  if (!/^evt_\w+$/.test(event.id || '') || !EVENTS.includes(event.type)) return reply(200, { ignored: true });
  const seen = 'event/' + event.id, box = store();
  if (await box.getMetadata(seen)) return reply(200, { repeated: true });
  const thing = event.data?.object || {};
  const customerId = thing.customer || (event.type.startsWith('charge.dispute') && thing.charge ? (await stripe('GET', 'charges/' + encodeURIComponent(thing.charge))).customer : '');
  if (typeof customerId === 'string' && /^cus_\w+$/.test(customerId)) {
    const customer = await stripe('GET', 'customers/' + customerId), id = customer.metadata?.unwind_user;
    if (!catalog().live && PRETEND.test(id || '') && customer.test_clock && !(await load(id))) await save(id, { customer: customerId, session: '', status: 'none' });
    /* The person's own record must name this same customer. */
    if (id && (await load(id))?.data?.customer === customerId) await sync(id);
  }
  await box.set(seen, event.type);   // only once the work is done; if it failed, Stripe sends it again
  return reply(200, { ok: true });
});

export const config = { path: '/api/member/stripe' };
