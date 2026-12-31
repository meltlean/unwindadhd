/* Practice checkout (UW-004). Stripe SANDBOX only, and only on review previews: never on the live site.
   Stripe is always asked for the current truth, so late, repeated or out-of-order messages can't give or remove access wrongly. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

/* These identify the practice catalog. They are not secrets. */
export const ACCOUNT = 'acct_1UnOLTBW21DuzsVB', PRODUCT = 'prod_Vp2p3uGrH4G3kH', PORTAL = 'bpc_1UnPMuBW21DuzsVBjiTcRmXe';
/* Stripe's tax category for this membership: streamed audio, for as long as someone subscribes. */
export const TAX_CODE = 'txcd_10401200';
export const PLANS = {
  annual: { price: 'price_1UqvyRBW21DuzsVBTM3Wx9XN', amount: 7900, interval: 'year' },
  monthly: { price: 'price_1UnOk6BW21DuzsVBOPXy9bHo', amount: 900, interval: 'month' }
};
export const EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed', 'subscription_schedule.created', 'subscription_schedule.updated', 'subscription_schedule.released', 'invoice.paid', 'invoice.payment_failed', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.closed'];
const VERSION = '2026-11-18.endive', DAY = 86400, LATE = 3 * DAY;

/* Any doubt about where this is running means no. */
export const onPreview = () => ['deploy-preview', 'branch-deploy'].includes(globalThis.Netlify?.context?.deploy?.context);
const secret = name => (globalThis.Netlify?.env?.get(name) || '').trim();
export const keyState = () => { const k = secret('STRIPE_SANDBOX_KEY'); return !k ? 'missing' : /^(sk|rk)_test_\w+$/.test(k) ? 'ok' : 'refused'; };
export const signingState = () => { const k = secret('STRIPE_SANDBOX_WEBHOOK_SECRET'); return !k ? 'missing' : /^whsec_\S+$/.test(k) ? 'ok' : 'refused'; };
export const practiceOn = () => onPreview() && keyState() === 'ok' && signingState() === 'ok';

export async function stripe(method, path, params = {}, idempotencyKey) {
  if (!onPreview() || keyState() !== 'ok') throw new Error('Practice checkout is off');
  const url = new URL('https://api.stripe.com/v1/' + path), body = new URLSearchParams(params);
  if (method === 'GET') url.search = body;
  const res = await fetch(url, {
    method, body: method === 'GET' ? undefined : body, signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Bearer ' + secret('STRIPE_SANDBOX_KEY'), 'stripe-version': VERSION, ...(idempotencyKey && { 'idempotency-key': idempotencyKey }) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('Stripe ' + res.status + ' ' + (data.error?.code || data.error?.type || '')), { status: res.status });
  if (data.livemode === true) throw new Error('Live Stripe data refused');
  return data;
}

/* The key must open the Unwind practice account, and the two prices must be exactly the approved ones. */
const rightPrice = (p, plan) => p.livemode === false && p.active && p.product === PRODUCT && p.currency === 'usd' && p.unit_amount === plan.amount && p.recurring?.interval === plan.interval && p.recurring.interval_count === 1;
let verified = false;
export async function verifyCatalog() {
  if (verified) return;
  const [account, ...prices] = await Promise.all([stripe('GET', 'account'), ...Object.values(PLANS).map(p => stripe('GET', 'prices/' + p.price))]);
  if (account.id !== ACCOUNT) throw new Error('Wrong Stripe account');
  Object.values(PLANS).forEach((plan, n) => { if (!rightPrice(prices[n], plan)) throw new Error('Practice price does not match'); });
  verified = true;
}

/* Is this message really from Stripe, and recent? */
export function signedByStripe(raw, header, now = Date.now()) {
  if (signingState() !== 'ok') return false;
  const parts = String(header || '').split(',').map(x => x.trim().split('='));
  const time = parts.find(p => p[0] === 't')?.[1];
  if (!/^\d+$/.test(time || '') || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const good = createHmac('sha256', secret('STRIPE_SANDBOX_WEBHOOK_SECRET')).update(time + '.' + raw).digest();
  return parts.some(([k, v]) => { if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v || '')) return false; return timingSafeEqual(Buffer.from(v, 'hex'), good); });
}

/* Practice memberships live in their own store, apart from the recordings and from any future real memberships. */
export const store = () => getStore({ name: 'practice-memberships', consistency: 'strong' });
const keyOf = id => 'user/' + encodeURIComponent(id);
export const load = id => store().getWithMetadata(keyOf(id), { type: 'json' });
export const save = (id, record, etag) => store().setJSON(keyOf(id), record, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });

const LIVE = ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'];
async function readStripe(customer) {
  const prices = Object.fromEntries(Object.entries(PLANS).map(([name, p]) => [p.price, name]));
  const all = (await stripe('GET', 'subscriptions', { customer, status: 'all', limit: 100 })).data;
  const mine = all.filter(s => s.items?.data?.length === 1 && prices[s.items.data[0].price.id]);
  const rank = s => (s.status === 'active' ? 0 : LIVE.includes(s.status) ? 1 : 2);
  const sub = mine.sort((a, b) => rank(a) - rank(b) || b.created - a.created)[0];
  if (!sub) return { status: 'none' };
  const paid = (await stripe('GET', 'invoices', { subscription: sub.id, status: 'paid', limit: 12, 'expand[]': 'data.payments' })).data.map(i => ({ end: Math.max(0, ...i.lines.data.map(l => l.period?.end || 0)), payments: i.payments?.data || [] })).sort((a, b) => b.end - a.end);
  /* Money given back, or a payment being disputed, ends the access that payment bought. */
  const undone = async payments => { for (const p of payments) if (p.status === 'paid' && await lost(await chargeOf(p.payment))) return true; return false; };
  const chargeOf = async p => p?.type === 'payment_intent' ? (await stripe('GET', 'payment_intents/' + p.payment_intent, { 'expand[]': 'latest_charge' })).latest_charge : p?.type === 'charge' ? stripe('GET', 'charges/' + p.charge) : null;
  const lost = async c => { if (!c) return false; if (c.refunded) return true; if (!c.disputed) return false; const d = await stripe('GET', 'disputes', { charge: c.id, limit: 10 }); return d.data.some(x => !['won', 'warning_closed'].includes(x.status)); };
  const good = [];
  /* A pretend member lives on Stripe's test clock, so "today" is whatever that clock says. */
  const clock = sub.test_clock ? (await stripe('GET', 'test_helpers/test_clocks/' + (sub.test_clock.id || sub.test_clock))).frozen_time : 0, now = clock || Date.now() / 1000;
  let hold = false;
  /* Only the newest payment and any that still cover today can matter. */
  for (const [n, i] of paid.entries()) { if ((n === 0 || i.end > now) && await undone(i.payments)) { if (n === 0) hold = true; } else good.push(i.end); }
  /* A pause chosen on Stripe's page: it starts when the paid time ends, and has a date to start again. */
  const plan = sub.schedule ? (await stripe('GET', 'subscription_schedules/' + (sub.schedule.id || sub.schedule))).pause_schedules?.[0] : null;
  const item = sub.items.data[0];
  return {
    ...(clock && { clock }), pauseAt: plan?.pause?.status?.type === 'scheduled' ? plan.pause.pause_at : 0, resumeAt: ['scheduled', 'pending'].includes(plan?.resume?.status?.type) ? plan.resume.resume_at : 0,
    status: sub.status, plan: prices[item.price.id], hold,
    paused: sub.status === 'paused' || Boolean(sub.pause_collection), older: sub.billing_mode?.type === 'classic' ? sub.id : '', ending: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    periodEnd: sub.cancel_at ? Math.min(sub.cancel_at, item.current_period_end) : item.current_period_end, paidThrough: Math.max(0, ...good),
    ...(mine.filter(s => LIVE.includes(s.status)).length > 1 && { duplicate: true })
  };
}
/* Copies Stripe's current answer into our record. If two run at once, the later one starts again. */
export async function sync(id) {
  for (let n = 0; n < 5; n++) {
    const got = await load(id);
    if (!got?.data?.customer) return null;
    const next = { customer: got.data.customer, session: got.data.session || '', ...(await readStripe(got.data.customer)), checked: Math.floor(Date.now() / 1000) };
    if ((await save(id, next, got.etag)).modified) { if (next.duplicate) console.error('Practice membership: more than one subscription for a customer'); return next; }
  }
  throw new Error('Membership record is busy');
}

/* Paid-up time always counts. An active subscription also gets a short allowance, in case a renewal message is late. */
export function allows(r, now = r?.clock || Date.now() / 1000) {
  if (!r || r.hold) return false;
  return now < (r.paidThrough || 0) || (r.status === 'active' && !r.paused && !r.ending && now < r.periodEnd + LATE);
}
export const describe = r => r && r.status && r.status !== 'none' ? { plan: r.plan, status: r.status, ending: r.ending, paused: r.paused, pauseAt: r.pauseAt || 0, resumeAt: r.resumeAt || 0, hold: r.hold, until: r.paidThrough || 0 } : null;
/* What this signed-in person has bought in practice. Nothing outside a review preview. */
export async function practiceMembership(id) {
  if (!practiceOn()) return null;
  const got = await load(id);
  return got?.data ? { allowed: allows(got.data), about: describe(got.data) } : null;
}

/* Pretend members, for testing renewals and pauses. Their names can never match a real sign-in, so they open nothing. */
export const PRETEND = /^pretend-[a-z0-9-]{1,30}$/;
export async function pretendMembers() {
  const { blobs } = await store().list({ prefix: 'user/pretend-' }), all = {};
  for (const b of blobs.slice(0, 20)) { const r = await store().get(b.key, { type: 'json' }); if (r) all[b.key.slice(13)] = { hears: allows(r), ...describe(r), clock: r.clock || 0, checked: r.checked }; }
  return all;
}
