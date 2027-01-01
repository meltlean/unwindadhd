/* Who is signed in, and may they listen? Netlify Identity is asked every time, and any doubt means no.
   Session cookies are HttpOnly, so scripts on the page can't read them. Passwords are passed to Identity and never stored or logged. */
import { getStore } from '@netlify/blobs';
import { membershipOf } from './practice.js';
import { testerOf } from './testers.js';

const ACCESS = '__Host-unwind_access', REFRESH = '__Host-unwind_refresh';
/* Netlify sets URL to this site's own main address. It is never taken from the visitor's request. */
export function identity(path) {
  if (!process.env.URL) throw new Error('Site address missing');
  return new URL('/.netlify/identity' + path, process.env.URL);
}
const NO_STORE = { 'cache-control': 'private, no-store', 'netlify-cdn-cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' };

export const audioStore = () => getStore({ name: 'member-audio', consistency: 'strong' });

export function reply(status, body, cookies = []) {
  const headers = new Headers({ ...NO_STORE, 'content-type': 'application/json; charset=utf-8' });
  cookies.forEach(c => headers.append('set-cookie', c));
  return new Response(JSON.stringify(body), { status, headers });
}
export { NO_STORE };

/* Changes are accepted only from this site's own pages. */
export const sameSite = req => req.headers.get('origin') === new URL(req.url).origin;

function cookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(/;\s*/)) if (part.startsWith(name + '=')) return part.slice(name.length + 1);
  return '';
}
const setCookie = (name, value, age) => name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
export const clearCookies = () => [setCookie(ACCESS, '', 0), setCookie(REFRESH, '', 0)];
const isToken = v => typeof v === 'string' && /^[\w.\-]+$/.test(v);

export function sessionFrom(t) {
  if (!isToken(t?.access_token) || !isToken(t?.refresh_token)) return null;
  return { access: t.access_token, cookies: [setCookie(ACCESS, t.access_token, Math.min(Number(t.expires_in) || 3600, 86400)), setCookie(REFRESH, t.refresh_token, 60 * 60 * 24 * 30)] };
}
async function requestToken(fields) {
  const res = await fetch(identity('/token'), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields), signal: AbortSignal.timeout(8000) });
  if (res.status >= 500 || res.status === 404) throw new Error('Identity unavailable: ' + res.status);
  if (!res.ok) return null;
  return sessionFrom(await res.json());
}
export const signIn = (email, password) => requestToken({ grant_type: 'password', username: email, password });
export const refresh = req => { const token = cookie(req, REFRESH); return isToken(token) ? requestToken({ grant_type: 'refresh_token', refresh_token: token }) : null; };

/* Identity checks the signature, the expiry and the current roles. */
export async function whoIs(req, access = cookie(req, ACCESS)) {
  if (!isToken(access)) return null;
  const res = await fetch(identity('/user'), { headers: { authorization: 'Bearer ' + access }, signal: AbortSignal.timeout(8000) });
  if (res.status >= 500 || res.status === 404) throw new Error('Identity unavailable: ' + res.status);
  if (!res.ok) return null;
  const u = await res.json();
  if (!u || !u.id || !u.email) return null;
  /* Only app_metadata counts: members can edit their own user_metadata. */
  const roles = Array.isArray(u.app_metadata?.roles) ? u.app_metadata.roles.filter(r => typeof r === 'string') : [];
  const byHand = roles.includes('member') || roles.includes('owner');
  /* Without a role from Lisa, only a paid membership opens the recordings. */
  const bought = byHand ? null : await membershipOf(u.id);
  const paid = Boolean(bought?.allowed);
  /* A tester invitation is separate from both, and is only looked at when neither already opens the recordings. */
  const tester = byHand || paid ? null : await testerOf(u.id);
  return { id: u.id, email: u.email, confirmed: Boolean(u.confirmed_at), owner: roles.includes('owner'), byHand, paid, member: byHand || paid || Boolean(tester?.open), membership: bought?.about || null, tester };
}
export function expiresSoon(req) {
  try { return JSON.parse(Buffer.from(cookie(req, ACCESS).split('.')[1], 'base64url')).exp * 1000 - Date.now() < 15 * 60 * 1000; } catch { return true; }
}
export async function signOut(req) {
  const access = cookie(req, ACCESS);
  if (isToken(access)) await fetch(identity('/logout'), { method: 'POST', headers: { authorization: 'Bearer ' + access }, signal: AbortSignal.timeout(8000) }).catch(() => {});
}
export async function readJson(req) {
  const text = await req.text();
  if (text.length > 4000) return null;
  try { return JSON.parse(text); } catch { return null; }
}
export const guarded = handler => async (req, context) => {
  try { return await handler(req, context); }
  catch (err) { console.error('Member access:', err.name, err.message); return reply(503, { error: 'unavailable' }); }
};
/* What the page may know about the person signed in. */
export const publicly = u => ({ signedIn: !!u, ...(u && { email: u.email, owner: u.owner, member: u.member, membership: u.membership, ...(u.tester && { tester: u.tester }) }) });
