/* Member sign-in page. The server decides who may listen; this page only shows the answer. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const PATHS = { start: 'Help me get started', quiet: 'Quiet my busy mind', unwind: 'Help me unwind' };
  const SAY = {
    'no-match': 'That email and password don’t match. Check both and try again.',
    missing: 'Enter your email and password.',
    email: 'Enter a complete email address.',
    short: 'Use a password with at least 10 characters.',
    closed: 'New sign-ins aren’t open yet.',
    'not-created': 'That sign-in couldn’t be created. If you already have one, sign in instead.',
    'bad-link': 'That doesn’t look like the whole confirmation link. Copy the link from the email again and paste it here.',
    'used-link': 'That link didn’t work. It may be from an older email. Copy the link from the newest confirmation email and paste it here.',
    slow: 'Too many tries. Wait a minute, then try again.'
  };
  const OFFLINE = 'Sign-in isn’t available right now. Nothing was changed. Try again in a few minutes.';
  let creating = location.hash === '#create';

  async function ask(path, options) {
    const res = await fetch('/api/member/' + path, { credentials: 'same-origin', cache: 'no-store', ...options });
    let body = null;
    try { body = await res.json(); } catch {}
    if (res.status === 429) body = { error: 'slow' };
    if (!body) throw new Error('No answer');
    return body;
  }

  function paintForm() {
    $('title').textContent = creating ? 'Create a sign-in' : 'Member sign in';
    $('intro').textContent = creating ? 'Choose an email and password. This doesn’t start a membership or a payment.' : 'Sign in to listen to your member recordings.';
    $('go').textContent = creating ? 'Create sign-in' : 'Sign in';
    $('swap').textContent = creating ? 'I already have a sign-in' : 'Create a sign-in';
    $('rule').hidden = !creating;
    $('password').autocomplete = creating ? 'new-password' : 'current-password';
    creating ? $('password').minLength = 10 : $('password').removeAttribute('minlength');
  }
  function show(me, focus) {
    const inside = me && me.signedIn;
    $('form').hidden = $('swap').hidden = $('confirm').hidden = !!inside;
    $('inside').hidden = !inside;
    if (!inside) { paintForm(); if (focus) $('title').focus(); return; }
    $('title').textContent = me.member ? 'You’re in.' : 'You’re signed in.';
    $('intro').textContent = me.member ? 'Signed in as ' + me.email + '. Choose a recording to open it in the garden.' : 'Signed in as ' + me.email + '. This sign-in doesn’t have a membership yet, so the member recordings stay locked.';
    $('list').hidden = !me.member;
    if (me.member) showList();
    $('store').hidden = !me.owner;
    if (me.owner) showStore();
    if (focus) $('title').focus();
  }
  /* Every member recording that plays in the garden, grouped by path. The list comes from the Library. */
  async function showList() {
    let all = [];
    try { all = (await (await fetch('content/library.json', { cache: 'no-cache' })).json()).sessions.filter(r => r.background && r.access !== 'free'); } catch {}
    if (!all.length) { $('list').textContent = 'The list of recordings didn’t load. Refresh to try again.'; return; }
    const nameOf = r => r.id || r.title.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    $('list').replaceChildren(...Object.entries(PATHS).map(([path, label], n) => {
      const mine = all.filter(r => r.path === path), box = document.createElement('details'), top = document.createElement('summary'), ul = document.createElement('ul');
      box.open = n === 0; top.textContent = label + ', ' + mine.length + ' recordings';
      ul.append(...mine.map(r => {
        const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('span');
        a.href = 'index.html#listen-' + nameOf(r); a.textContent = r.title; s.textContent = r.background + ', ' + r.length; li.append(a, s); return li;
      }));
      box.append(top, ul); return box;
    }));
  }
  const wanted = new Map();   // approved files that aren't in private storage yet, by fingerprint
  async function showStore() {
    try {
      const all = (await ask('upload')).recordings || [], missing = [];
      wanted.clear();
      all.forEach(x => x.files.forEach(f => { if (!x[f.layer]) { wanted.set(f.hash, f.bytes); missing.push(x.title + (f.layer === 'voice' ? ', voice' : ', ' + x.background)); } }));
      const total = all.length * 2;
      $('saved').textContent = !total ? 'The list of saved recordings didn’t load. Refresh to try again.' : missing.length ? total - missing.length + ' of ' + total + ' files saved.' : 'All ' + total + ' files are saved.';
      $('missing').hidden = !missing.length;
      $('have').replaceChildren(...missing.map(name => { const li = document.createElement('li'); li.textContent = name; return li; }));
      return total > 0;
    } catch { $('saved').textContent = 'The list of saved recordings didn’t load. Refresh to try again.'; return false; }
  }

  $('swap').addEventListener('click', () => { creating = !creating; $('note').textContent = ''; paintForm(); $('email').focus(); });
  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    $('go').disabled = true; $('note').textContent = creating ? 'Creating your sign-in…' : 'Signing in…';
    try {
      const r = await ask(creating ? 'join' : 'session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: $('email').value, password: $('password').value }) });
      if (r.confirm) {
        /* Asking twice can send a second email and cancel the first link, so move on to the confirmation step. */
        $('form').hidden = $('swap').hidden = true; $('confirm').open = true; $('password').value = '';
        $('title').textContent = 'Check your email'; $('intro').textContent = 'Your sign-in isn’t finished yet. Copy the link from the newest confirmation email and paste it below.';
        $('note').textContent = ''; $('title').focus();
      }
      else if (r.signedIn) { $('note').textContent = ''; $('password').value = ''; show(r, true); }
      else $('note').textContent = SAY[r.error] || OFFLINE;
    } catch { $('note').textContent = OFFLINE; }
    $('go').disabled = false;
  });
  async function confirmEmail(token) {
    $('confirm-go').disabled = true; $('note').textContent = 'Confirming your email…';
    try {
      const r = await ask('confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
      if (r.signedIn) { $('note').textContent = 'Your email is confirmed.'; show(r, true); }
      else $('note').textContent = r.confirmed ? 'Your email is confirmed. Sign in now.' : SAY[r.error] || OFFLINE;
    } catch { $('note').textContent = OFFLINE; }
    $('confirm-go').disabled = false;
  }
  const tokenIn = text => (/confirmation_token=([\w-]+)/.exec(text) || [])[1] || '';
  $('confirm-form').addEventListener('submit', e => {
    e.preventDefault();
    let text = $('link').value.trim(); try { text = decodeURIComponent(text); } catch {}
    const token = tokenIn(text);
    if (token) confirmEmail(token); else $('note').textContent = SAY['bad-link'];
  });
  $('out').addEventListener('click', async () => {
    try { await ask('session', { method: 'DELETE' }); creating = false; $('note').textContent = 'You’re signed out.'; show(null, true); }
    catch { $('note').textContent = 'Signing out didn’t work. Check your connection and try again.'; }
  });
  const PART = 3 * 1024 * 1024;
  async function send(hash, file) {
    const parts = Math.ceil(file.size / PART);
    for (let n = 0; n < parts; n++) {
      const r = await ask('upload' + (parts > 1 ? '?hash=' + hash + '&part=' + n + '&parts=' + parts : ''), { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: parts > 1 ? file.slice(n * PART, (n + 1) * PART) : file });
      if (r.error) throw new Error(r.error);
    }
  }
  const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
  /* Looks through whatever was chosen, and sends only approved files that aren't saved yet. Everything else stays on the computer. */
  async function add(input) {
    const chosen = [...input.files];
    if (!chosen.length) return;
    $('files').disabled = $('folder').disabled = true;
    $('progress').textContent = 'Looking for approved recordings…';
    const ready = await showStore(), sizes = new Set(wanted.values()), start = wanted.size; let saved = 0, failed = '';
    for (const f of chosen) {
      if (!wanted.size) break;
      if (!sizes.has(f.size) || !/\.m4a$/i.test(f.name)) continue;
      try {
        const hash = hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
        if (!wanted.has(hash)) continue;
        $('progress').textContent = 'Saving ' + (saved + 1) + ' of ' + start + '. Keep this page open.';
        await send(hash, f); wanted.delete(hash); saved++;
      } catch (err) { failed = err.message; if (['sign-in', 'owner-only'].includes(failed)) break; }
    }
    if (ready) await showStore();
    $('progress').textContent = !ready ? 'Nothing was saved. Refresh the page, sign in, and try again.' :
      (!start ? 'Everything was already saved.' : saved ? saved + (saved === 1 ? ' file saved.' : ' files saved.') : 'No new approved recordings were found there.') +
      (failed ? ['sign-in', 'owner-only'].includes(failed) ? ' Your sign-in ended. Sign in again, then choose the same folder.' : ' Some files didn’t save. Choose the same folder again to finish; saved files are skipped.' : '');
    input.value = ''; $('files').disabled = $('folder').disabled = false;
  }
  $('files').addEventListener('change', () => add($('files')));
  $('folder').addEventListener('change', () => add($('folder')));

  paintForm();
  /* Opened straight from the email: take the code out of the address before using it. */
  if (location.hash === '#confirm') $('confirm').open = true;
  const arrived = tokenIn(location.hash);
  if (arrived) { history.replaceState(null, '', location.pathname); confirmEmail(arrived); return; }
  ask('session').then(me => { if (me.signedIn) show(me); else if (me.error) $('note').textContent = SAY[me.error] || OFFLINE; }).catch(() => { $('note').textContent = OFFLINE; });
})();
