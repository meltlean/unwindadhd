/* Invited testers (UW-004). Two invitations: ongoing free access, and 30 days that simply end.
   A tester gets no card form, no Stripe subscription and no invoice, so nothing can ever renew or be charged.
   Stripe is only asked whether the invitation is switched on and what its limit is. Each grant, and the exact moment
   a 30-day one ends, is written here in one step, and that moment is checked on every request. Nothing has to run on time for it to end. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { catalog, stripe, store } from './practice.js';

export const DAYS = 30, MOST = 10;
const LIST = 'testers', LENGTH = DAYS * 86400 * 1000;
const clean = code => String(code).trim().toUpperCase();
const same = (a, b) => timingSafeEqual(createHash('sha256').update(clean(a)).digest(), createHash('sha256').update(clean(b)).digest());

/* Ongoing access has no end. 30-day access is over at its end, not after it. */
export const open = (g, now = Date.now()) => Boolean(g) && (g.offer === 'ongoing' ? g.end === null : g.offer === 'month' && Number.isFinite(g.end) && now < g.end);
/* Someone can hold both, one after the other. Ongoing wins. */
const best = (grants, id) => { const mine = grants.filter(g => g.user === id); return mine.find(g => g.offer === 'ongoing') || mine.find(g => g.offer === 'month') || null; };
const view = (g, now) => g && { offer: g.offer, open: open(g, now), until: g.end ? Math.floor(g.end / 1000) : 0 };

export async function testerOf(id, now = Date.now()) {
  if (!catalog()) return null;
  return view(best((await store().get(LIST, { type: 'json' }))?.grants || [], id), now);
}

/* Only the two invitations named in the catalog count. Any other promotion code in Stripe is ignored, whatever it is worth. */
async function invitationFor(code) {
  const c = catalog(), found = await Promise.all(Object.entries(c.invites).map(async ([offer, id]) => ({ offer, id, promo: await stripe('GET', 'promotion_codes/' + id) })));
  const hit = found.find(f => f.promo.id === f.id && typeof f.promo.code === 'string' && same(f.promo.code, code));
  if (!hit) return null;
  const { promo } = hit, coupon = await stripe('GET', 'coupons/' + encodeURIComponent(promo.promotion?.coupon?.id || promo.promotion?.coupon || ''), { 'expand[]': 'applies_to' });
  const only = coupon.applies_to?.products || [], limits = [promo.max_redemptions, coupon.max_redemptions];
  const right = coupon.percent_off === 100 && coupon.duration === 'forever' && only.length === 1 && only[0] === c.product && limits.every(n => Number.isInteger(n) && n > 0) && !promo.customer;
  if (!right) console.error('Tester invitation: the ' + hit.offer + ' code is not set up as approved');
  const on = right && promo.active && coupon.valid && !(promo.expires_at && promo.expires_at * 1000 <= Date.now());
  return { offer: hit.offer, id: hit.id, on, cap: Math.min(MOST, ...limits) - Math.max(promo.times_redeemed || 0, coupon.times_redeemed || 0) };
}

/* Returns { error } or { tester }. Everything is decided against one list that can only be changed if nobody else just changed it,
   so the limit holds and one person can't use two places, even with many requests at once. */
export async function redeem(id, code) {
  const now = Date.now(), box = store();
  const invite = await invitationFor(code);
  if (!invite) return { error: 'bad-code' };
  for (let n = 0; n < 12; n++) {
    const got = await box.getWithMetadata(LIST, { type: 'json' }), grants = got?.data?.grants || [], mine = best(grants, id);
    /* Entering the same code again shows what you have. It never starts a second 30 days. */
    if (grants.some(g => g.user === id && g.offer === invite.offer)) return mine.offer === 'month' && !open(mine, now) ? { error: 'ended' } : { tester: view(mine, now) };
    if (mine?.offer === 'ongoing') return { tester: view(mine, now) };
    if (!invite.on) return { error: 'not-on' };
    if (grants.filter(g => g.invite === invite.id).length >= invite.cap) return { error: 'full' };
    const grant = { user: id, offer: invite.offer, invite: invite.id, start: now, end: invite.offer === 'month' ? now + LENGTH : null };
    const saved = await box.setJSON(LIST, { grants: [...grants, grant] }, got ? { onlyIfMatch: got.etag } : { onlyIfNew: true });
    if (saved.modified) return { tester: view(grant, now) };
    await new Promise(done => setTimeout(done, 20 + Math.random() * 80));
  }
  throw new Error('Tester list is busy');
}
