/* Member sign-in page. The server decides who may listen; this page only shows the answer. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const RECORDINGS = [
    ['i-cant-make-myself-start', 'I Can’t Make Myself Start', 'With Gentle River, 1:58'],
    ['i-dont-have-anything-left-today', 'I Don’t Have Anything Left Today', 'With Gentle Evening Rain, 2:20']
  ];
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
    $('list').replaceChildren(...RECORDINGS.map(([id, title, detail]) => {
      const li = document.createElement('li'), b = document.createElement('strong'), s = document.createElement('span'), br = document.createElement('br'), a = document.createElement('a');
      b.textContent = title; s.textContent = detail; a.className = 'btn'; a.href = 'index.html#listen-' + id; a.textContent = 'Listen in the garden'; a.setAttribute('aria-label', 'Listen to ' + title + ' in the garden');
      li.append(b, s, br, a); return li;
    }));
    $('store').hidden = !me.owner;
    if (me.owner) showStore();
    if (focus) $('title').focus();
  }
  async function showStore() {
    try {
      const r = await ask('upload');
      $('have').replaceChildren(...(r.recordings || []).flatMap(x => [[x.title + ', voice', x.voice], [x.title + ', ' + x.background, x.background_sound]]).map(([name, ok]) => { const li = document.createElement('li'); li.textContent = name + ': ' + (ok ? 'saved' : 'not added yet'); return li; }));
    } catch { $('progress').textContent = 'The list of saved recordings didn’t load. Refresh to try again.'; }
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
  $('files').addEventListener('change', async () => {
    const files = [...$('files').files], results = [];
    $('files').disabled = true;
    for (const [i, f] of files.entries()) {
      $('progress').textContent = 'Saving ' + (i + 1) + ' of ' + files.length + '…';
      try {
        const r = await ask('upload', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f });
        results.push(r.title ? f.name + ': saved.' : f.name + (r.error === 'not-approved' ? ': not saved. It isn’t one of the approved files.' : r.error === 'too-big' ? ': not saved. It’s too large.' : ': not saved. Sign in again, then retry.'));
      } catch { results.push(f.name + ': not saved. Check your connection and retry.'); }
    }
    $('progress').textContent = results.join(' ');
    $('files').value = ''; $('files').disabled = false;
    showStore();
  });

  paintForm();
  /* Opened straight from the email: take the code out of the address before using it. */
  if (location.hash === '#confirm') $('confirm').open = true;
  const arrived = tokenIn(location.hash);
  if (arrived) { history.replaceState(null, '', location.pathname); confirmEmail(arrived); return; }
  ask('session').then(me => { if (me.signedIn) show(me); else if (me.error) $('note').textContent = SAY[me.error] || OFFLINE; }).catch(() => { $('note').textContent = OFFLINE; });
})();
