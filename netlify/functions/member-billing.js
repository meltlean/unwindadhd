/* Practice checkout and the "manage membership" page. Prices are chosen here, never by the browser. */
import { reply, sameSite, whoIs, readJson, guarded } from '../lib/members.js';
import { PLANS, EVENTS, PORTAL, onPreview, practiceOn, keyState, signingState, stripe, verifyCatalog, load, save, sync, allows, pretendMembers } from '../lib/practice.js';

const FINE_PRINT = {
  annual: 'Practice checkout: use a Stripe test card only. $79 is charged today and every year until you cancel.',
  monthly: 'Practice checkout: use a Stripe test card only. $9 is charged today and every month until you cancel.'
};
const REFUNDS = ' Cancel any time and keep listening until the end of the time you paid for. Ask for a full refund within 14 days of your first payment, or 7 days of a renewal.';

let checked = { at: 0, origin: '', list: null };
/* A plain yes/no list for setting up. It never shows a key or anyone's details. */
async function setup(origin) {
  const list = { key: keyState(), signing: signingState() };
  if (list.key !== 'ok') return list;
  if (checked.list && checked.origin === origin && Date.now() - checked.at < 30000) return { ...checked.list, ...list };
  const ask = async (name, work) => { try { list[name] = await work(); } catch (err) { list[name] = 'problem: ' + (/^(Stripe \d+|Wrong|Practice|Live)/.test(err.message) ? err.message : 'no answer'); } };
  await Promise.all([
    ask('catalog', async () => { await verifyCatalog(); return 'ok'; }),
    ask('messages', async () => {
      const all = (await stripe('GET', 'webhook_endpoints', { limit: 100 })).data, hook = all.find(w => w.url === origin + '/api/member/stripe');
      /* Says what is there instead: a near miss on this site is shown, anything else is only counted. */
      if (!hook) { const near = all.find(w => w.url.includes('unwindadhd')); return near ? 'different address: ' + near.url.split('?')[0] + ' (this site answered as ' + origin + ')' : all.length ? 'missing, but ' + all.length + ' other found' : 'missing'; } if (hook.status !== 'enabled') return 'disabled';
      const without = hook.enabled_events.includes('*') ? [] : EVENTS.filter(e => !hook.enabled_events.includes(e));
      return without.length ? 'missing events: ' + without.join(', ') : 'ok';
    }),
    ask('portal', async () => {
      const p = await stripe('GET', 'billing_portal/configurations/' + PORTAL), f = p.features;
      return { active: p.active, cancel: f.subscription_cancel.enabled ? f.subscription_cancel.mode : 'off', update: f.subscription_update.enabled, pause: f.subscription_pause?.enabled ? (f.subscription_pause.duration?.interval_options || []).map(o => o.interval_count + ' ' + o.interval).join(', ') || 'on, no lengths set' : 'off', card: f.payment_method_update.enabled, invoices: f.invoice_history.enabled };
    }),
    ask('tax', async () => (await stripe('GET', 'tax/settings')).status)
  ]);
  checked = { at: Date.now(), origin, list: { ...list } };
  return list;
}

/* One Stripe customer per sign-in. */
async function customerFor(user) {
  let got = await load(user.id);
  if (got?.data?.customer) return got;
  const c = await stripe('POST', 'customers', { email: user.email, 'metadata[unwind_user]': user.id }, 'customer-' + user.id);
  await save(user.id, { customer: c.id, session: '', status: 'none' });
  got = await load(user.id);
  if (!got?.data?.customer) throw new Error('Membership record not saved');
  return got;
}

async function checkout(user, plan, origin) {
  if (!Object.hasOwn(PLANS, plan || '')) return reply(400, { error: 'plan' });
  /* A sign-in that Lisa opened by hand already hears everything, so a purchase would prove nothing. */
  if (user.byHand) return reply(409, { error: 'has-access' });
  await verifyCatalog();
  await customerFor(user);
  const now = await sync(user.id);
  if (now.status === 'paused') return reply(409, { error: 'paused' });
  if (['past_due', 'unpaid', 'incomplete'].includes(now.status) || (now.status === 'active' && now.paused)) return reply(409, { error: 'fix-payment' });
  if (now.status === 'active' || now.status === 'trialing' || allows(now)) return reply(409, { error: 'already-member' });
  /* One open checkout at a time: the same choice is reused, and another choice replaces it. */
  let ready = null;
  for (const s of (await stripe('GET', 'checkout/sessions', { customer: now.customer, status: 'open', limit: 100 })).data) {
    if (!ready && s.metadata?.plan === plan && s.url && s.expires_at > Date.now() / 1000 + 300) ready = s;
    else await stripe('POST', 'checkout/sessions/' + s.id + '/expire');
  }
  if (ready) return reply(200, { url: ready.url });
  const made = await stripe('POST', 'checkout/sessions', {
    mode: 'subscription', customer: now.customer, client_reference_id: user.id, 'allowed_payment_method_types[0]': 'card',
    'line_items[0][price]': PLANS[plan].price, 'line_items[0][quantity]': 1,
    'metadata[plan]': plan, 'metadata[unwind_user]': user.id, 'subscription_data[metadata][unwind_user]': user.id,
    'custom_text[submit][message]': FINE_PRINT[plan] + REFUNDS,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    success_url: origin + '/members.html?practice=done', cancel_url: origin + '/members.html?practice=stopped'
  });
  /* If two clicks arrive together, the first one saved wins and the other checkout is closed. */
  for (let n = 0; n < 5; n++) {
    const got = await load(user.id);
    if ((got.data.session || '') !== (now.session || '')) {
      await stripe('POST', 'checkout/sessions/' + made.id + '/expire');
      const first = await stripe('GET', 'checkout/sessions/' + got.data.session);
      return first.status === 'open' && first.metadata?.plan === plan ? reply(200, { url: first.url }) : reply(409, { error: 'try-again' });
    }
    if ((await save(user.id, { ...got.data, session: made.id }, got.etag)).modified) return reply(201, { url: made.url });
  }
  await stripe('POST', 'checkout/sessions/' + made.id + '/expire');
  return reply(409, { error: 'try-again' });
}

export default guarded(async (req, context) => {
  if (!onPreview()) return reply(404, { available: false });
  const origin = new URL(req.url).origin, { action } = context.params;
  if (req.method === 'GET' && action === 'status') return reply(200, { available: practiceOn(), setup: await setup(origin), pretend: practiceOn() ? await pretendMembers() : {} });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (!sameSite(req)) return reply(403, { error: 'refused' });
  if (!practiceOn()) return reply(404, { error: 'off' });
  const user = await whoIs(req);
  if (!user) return reply(401, { error: 'sign-in' });
  if (action === 'checkout') return checkout(user, (await readJson(req))?.plan, origin);
  if (action === 'portal') {
    await verifyCatalog();
    const got = await load(user.id);
    if (!got?.data?.customer) return reply(409, { error: 'no-membership' });
    /* Practice memberships made before Dec 30 used Stripe's older style, which can't be paused. Bring them up to date. */
    const now = await sync(user.id);
    if (now.older && now.status === 'active') await stripe('POST', 'subscriptions/' + now.older + '/migrate', { 'billing_mode[type]': 'flexible' });
    const p = await stripe('POST', 'billing_portal/sessions', { customer: got.data.customer, configuration: PORTAL, return_url: origin + '/members.html' });
    return reply(200, { url: p.url });
  }
  return reply(404, { error: 'unknown' });
});

export const config = { path: '/api/member/billing/:action', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
