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
    'bad-link': 'That doesn’t look like the whole link. Copy the link from the email again and paste it here.',
    'used-link': 'That link didn’t work. It may be from an older email. Copy the link from the newest confirmation email and paste it here.',
    'already-member': 'You already have a membership, so nothing new was started.',
    'fix-payment': 'Your membership needs a working payment first. Choose Manage membership to fix it.',
    paused: 'Your membership is paused. Choose Manage membership to start it again sooner.',
    'has-access': 'This sign-in already hears everything. There’s nothing to buy.',
    'not-open': 'Membership isn’t open yet. Nothing was charged.',
    'used-reset': 'That reset link didn’t work. Links work once and don’t last long. Choose Forgot your password? to get a new one.',
    'try-again': 'That didn’t start. Nothing was charged. Try again.',
    'sign-in': 'Your sign-in ended. Refresh the page and sign in again.',
    slow: 'Too many tries. Wait a minute, then try again.',
    'bad-code': 'That code doesn’t match an invitation. Check each letter and number, then try again.',
    'not-on': 'That invitation isn’t switched on right now. Write to support@unwindadhd.com.',
    full: 'All the places for that invitation are taken. Write to support@unwindadhd.com.',
    ended: 'You’ve already used this invitation, and its 30 days are over. You weren’t charged.',
    'confirm-first': 'Confirm your email first. Open the link we sent you, then try the code again.'
  };
  const OFFLINE = 'Sign-in isn’t available right now. Nothing was changed. Try again in a few minutes.';
  let creating = location.hash === '#create', mode = '', resetCode = '';   // mode: '' sign in or create, 'forgot' ask for a link, 'renew' choose a new password

  async function ask(path, options) {
    const res = await fetch('/api/member/' + path, { credentials: 'same-origin', cache: 'no-store', ...options });
    let body = null;
    try { body = await res.json(); } catch {}
    if (res.status === 429) body = { error: 'slow' };
    if (!body) throw new Error('No answer');
    return body;
  }

  function paintForm() {
    const forgot = mode === 'forgot', renew = mode === 'renew';
    $('email').hidden = $('email-label').hidden = renew; $('email').required = !renew;
    $('password').hidden = $('password-label').hidden = forgot; $('password').required = !forgot;
    $('password-label').textContent = renew ? 'New password' : 'Password';
    $('forgot').hidden = creating || Boolean(mode);
    if (mode) {
      $('title').textContent = renew ? 'Choose a new password' : 'Reset your password';
      $('intro').textContent = renew ? 'Pick something you’ll remember. You’ll be signed in right after.' : 'Enter the email you sign in with. We’ll send you a link to choose a new password.';
      $('go').textContent = renew ? 'Save new password' : 'Email me a link';
      $('swap').textContent = 'Back to sign in'; $('rule').hidden = !renew; $('password').autocomplete = 'new-password';
      renew ? $('password').minLength = 10 : $('password').removeAttribute('minlength');
      return;
    }
    $('title').textContent = creating ? 'Create a sign-in' : 'Member sign in';
    $('intro').textContent = creating ? 'Choose an email and password. This doesn’t start a membership or a payment.' : 'Sign in to listen to your member recordings.';
    $('go').textContent = creating ? 'Create sign-in' : 'Sign in';
    $('swap').textContent = creating ? 'I already have a sign-in' : 'Create a sign-in';
    $('rule').hidden = !creating;
    $('password').autocomplete = creating ? 'new-password' : 'current-password';
    creating ? $('password').minLength = 10 : $('password').removeAttribute('minlength');
  }
  /* Membership. The server decides what someone has bought; this page never does. */
  const PLAN = { annual: 'Yearly membership, $79 a year', monthly: 'Monthly membership, $9 a month' };
  let practice = null;
  const day = t => new Date(t * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  function planWords(m, member) {
    const until = m.until ? day(m.until) : '';
    if (m.hold) return PLAN[m.plan] + '. The last payment was refunded or is being disputed, so the member recordings are locked.';
    if (m.status === 'past_due' || m.status === 'unpaid') return PLAN[m.plan] + '. The last payment didn’t go through. ' + (member ? 'You can listen until ' + until + '.' : 'Update your card to listen again.');
    if (m.status === 'canceled') return PLAN[m.plan] + (member ? '. It’s canceled. You can listen until ' + until + '.' : '. It has ended.');
    if (m.paused) return PLAN[m.plan] + '. It’s paused.' + (m.resumeAt * 1000 > Date.now() ? ' It starts again on ' + day(m.resumeAt) + ', when your next payment goes through.' : ' It starts again when your next payment goes through.') + ' You can start sooner from Manage membership.';
    if (m.pauseAt && m.status === 'active') return PLAN[m.plan] + '. It pauses on ' + day(m.pauseAt) + (m.resumeAt ? ' and starts again on ' + day(m.resumeAt) : '') + '. You can listen until it pauses, and you won’t be charged while it’s paused.';
    if (m.status !== 'active') return PLAN[m.plan] + '. The payment isn’t finished yet.';
    return PLAN[m.plan] + (m.ending ? '. It’s set to end, and won’t renew. You can listen until ' + until + '.' : '. It renews on ' + until + ' unless you cancel.');
  }
  function showPlan(me) {
    const m = me.membership, on = Boolean(practice && practice.available);
    $('plan').hidden = !(on && m);
    if (on && m) $('plan-now').textContent = planWords(m, me.member);
    /* A 30-day tester may choose to join early. That is always their own choice, never automatic. */
    const t = me.tester, trying = Boolean(t && t.open && t.offer === 'month');
    const canJoin = on && (!me.member || trying) && practice.open && (!m || m.status === 'canceled' || m.status === 'incomplete_expired');
    /* During free days the Library comes first, and the payment choices only show if someone asks for them. */
    $('join').hidden = !canJoin || trying;
    $('join-early').hidden = !(canJoin && trying);
    $('join-tester').hidden = !trying;
    $('tester').hidden = !t;
    if (t) $('tester-now').textContent = testerWords(t);
    $('invite').hidden = !(on && !me.member);
    /* Someone who came from an invitation sees the code box before the prices, even after confirming their email. */
    if (invited()) { $('join').before($('invite')); $('invite').open = !t; }
    else $('plan-note').after($('invite'));
  }
  const INVITED = 'unwind-invited';
  function invited(yes) {
    try { if (yes) localStorage.setItem(INVITED, '1'); else if (yes === false) localStorage.removeItem(INVITED); return localStorage.getItem(INVITED) === '1'; } catch { return Boolean(yes); }
  }
  $('join-early').addEventListener('click', () => { $('join-early').hidden = true; $('join').hidden = false; $('join').scrollIntoView({ block: 'start' }); $('join').querySelector('input:checked').focus({ preventScroll: true }); });
  const moment = t => new Date(t * 1000).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  function testerWords(t) {
    if (t.offer === 'ongoing') return 'You have ongoing free access to every member recording and video. It has no end date, and you won’t be charged.';
    return t.open ? 'You have 30 days of free access to every member recording and video. It ends on ' + moment(t.until) + '. You won’t be charged when it ends.'
      : 'Your 30 days of free access ended on ' + moment(t.until) + '. You weren’t charged.';
  }
  const CHECKS = { key: 'Stripe key', signing: 'Message signing secret', catalog: 'Stripe account and both prices', messages: 'Messages from Stripe', portal: 'Manage membership page', tax: 'Tax settings' };
  function showSetup() {
    $('practice').hidden = !(practice && practice.setup);
    if (!$('practice').hidden) $('checks').replaceChildren(...Object.entries(CHECKS).filter(([k]) => k in practice.setup).map(([k, label]) => {
      const li = document.createElement('li'), v = practice.setup[k];
      li.textContent = label + ': ' + (v === 'ok' || (v && v.active) ? 'ready' : v === 'refused' ? 'the wrong kind of value, so it was refused' : typeof v === 'string' ? v : 'needs a look'); return li;
    }));
  }
  async function askPractice() {
    if (!practice) try { practice = await ask('billing/status'); } catch { practice = { available: false }; }
    $('practice-note').hidden = !practice.practice;
    return practice;
  }
  async function go(button, action, body) {
    button.disabled = true; $('plan-note').textContent = 'Opening Stripe…';
    try {
      const r = await ask('billing/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
      if (/^https:\/\/(checkout|billing)\.stripe\.com\//.test(r.url || '')) { location.href = r.url; return; }
      $('plan-note').textContent = SAY[r.error] || 'Stripe didn’t open. Nothing was charged. Try again in a few minutes.';
    } catch { $('plan-note').textContent = 'Stripe didn’t open. Nothing was charged. Try again in a few minutes.'; }
    button.disabled = false;
  }
  $('join').addEventListener('submit', e => { e.preventDefault(); go($('join-go'), 'checkout', { plan: new FormData($('join')).get('plan') }); });
  $('manage').addEventListener('click', () => go($('manage'), 'portal'));
  $('invite-form').addEventListener('submit', async e => {
    e.preventDefault(); $('invite-go').disabled = true; $('invite-note').textContent = 'Checking your code…';
    try {
      const me = await ask('invite', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: $('code').value }) });
      if (me.signedIn) { invited(false); $('code').value = ''; $('invite-note').textContent = ''; $('invite').open = false; show(me, true); }
      else $('invite-note').textContent = SAY[me.error] || 'That didn’t work. Nothing was changed. Try again in a few minutes.';
    } catch { $('invite-note').textContent = 'That didn’t work. Nothing was changed. Try again in a few minutes.'; }
    $('invite-go').disabled = false;
  });
  addEventListener('pageshow', e => { if (e.persisted) { $('join-go').disabled = $('manage').disabled = false; $('plan-note').textContent = ''; } });
  /* Back from Stripe. Being sent here proves nothing, so wait for the server to say the payment is confirmed. */
  async function afterCheckout() {
    $('join').hidden = true;
    $('plan-note').textContent = 'Checking your payment with Stripe…';
    for (let n = 0; n < 30; n++) {
      try {
        const me = await ask('session');
        if (!me.signedIn && !me.error) { $('plan-note').textContent = ''; show(me, true); return; }
        if (me.member) { show(me, true); $('plan-note').textContent = 'Your membership is open. Welcome in.'; return; }
      } catch {}
      await new Promise(done => setTimeout(done, 3000));
    }
    $('plan-note').textContent = 'Your payment isn’t confirmed yet. Don’t pay again. Refresh this page in a few minutes, or write to support@unwindadhd.com.';
  }

  function show(me, focus) {
    const inside = me && me.signedIn;
    $('form').hidden = $('swap').hidden = $('confirm').hidden = $('forgot').hidden = !!inside;
    $('inside').hidden = !inside;
    if (!inside) { paintForm(); if (focus) $('title').focus(); return; }
    $('title').textContent = me.member ? 'You’re in.' : 'You’re signed in.';
    $('intro').textContent = me.member ? 'Signed in as ' + me.email + '.' : 'Signed in as ' + me.email + '. This sign-in doesn’t have a membership yet, so the member recordings stay locked.';
    $('open-library').hidden = $('by-need').hidden = !me.member;
    if (me.member) showList();
    $('plan-note').textContent = '';
    askPractice().then(() => { showPlan(me); if (me.owner) showSetup(); });
    $('store').hidden = !me.owner;
    if (me.owner) { showStore(); showFilms(); }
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

  $('forgot').addEventListener('click', () => { mode = 'forgot'; $('note').textContent = ''; paintForm(); $('email').focus(); });
  $('swap').addEventListener('click', () => { if (mode) { mode = ''; creating = false; } else creating = !creating; $('note').textContent = ''; paintForm(); $('email').focus(); });
  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    if (mode) { resetPassword(); return; }
    $('go').disabled = true; $('note').textContent = creating ? 'Creating your sign-in…' : 'Signing in…';
    try {
      const r = await ask(creating ? 'join' : 'session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: $('email').value, password: $('password').value }) });
      if (r.confirm) {
        /* Asking twice can send a second email and cancel the first link, so move on to the confirmation step. */
        $('form').hidden = $('swap').hidden = $('forgot').hidden = true; $('password').value = '';
        $('title').textContent = 'Check your email'; $('intro').textContent = 'Your sign-in is almost ready. Open the newest email from us and press the link to finish. If it isn’t there, check spam.';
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
  async function resetPassword() {
    const renew = mode === 'renew';
    $('go').disabled = true; $('note').textContent = renew ? 'Saving your new password…' : 'Sending…';
    try {
      const r = await ask('reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(renew ? { token: resetCode, password: $('password').value } : { email: $('email').value }) });
      if (r.signedIn) { mode = resetCode = ''; $('password').value = ''; $('note').textContent = 'Your new password is saved.'; show(r, true); }
      else if (r.sent) $('note').textContent = 'If that email has a sign-in, a link is on its way. Press it to choose a new password. Check spam if you don’t see it.';
      else { if (r.error === 'used-reset') { mode = ''; paintForm(); } $('note').textContent = SAY[r.error] || OFFLINE; }
    } catch { $('note').textContent = OFFLINE; }
    $('go').disabled = false;
  }
  function startReset(code) { resetCode = code; mode = 'renew'; creating = false; $('confirm').open = false; $('note').textContent = ''; paintForm(); $('title').focus(); }
  const codeIn = (text, kind) => (new RegExp(kind + '_token=([\\w-]+)').exec(text) || [])[1] || '';
  const tokenIn = text => codeIn(text, 'confirmation');
  $('confirm-form').addEventListener('submit', e => {
    e.preventDefault();
    let text = $('link').value.trim(); try { text = decodeURIComponent(text); } catch {}
    const token = tokenIn(text), reset = codeIn(text, 'recovery');
    if (reset) startReset(reset); else if (token) confirmEmail(token); else $('note').textContent = SAY['bad-link'];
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
  /* Private videos. Each one goes up in small pieces, and the server checks every piece against the prepared file.
     Pieces that are already saved are skipped, so a stopped upload carries on. */
  let films = [], piece = 0, sending = false;
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const filmWords = v => v.ready ? 'Ready to watch' : v.saved.length ? Math.floor(v.saved.length / v.pieces * 100) + '% saved' : 'Not saved yet';
  function paintFilms() {
    const done = films.filter(v => v.ready).length;
    $('films-saved').textContent = done === films.length ? 'All ' + films.length + ' videos are ready.' : done + ' of ' + films.length + ' videos ready.';
    $('film-list').replaceChildren(...films.map(v => {
      const li = document.createElement('li'), name = document.createElement('strong'), now = document.createElement('span');
      name.textContent = v.title; now.textContent = filmWords(v); now.id = 'film-' + v.id; li.append(name, now); return li;
    }));
  }
  async function showFilms() {
    try {
      const r = await ask('video-upload');
      if (!Array.isArray(r.videos)) throw new Error(r.error);
      films = r.videos; piece = r.piece; paintFilms(); return true;
    } catch { $('films-saved').textContent = 'The list of videos didn’t load. Refresh to try again.'; return false; }
  }
  /* Tries again after a dropped connection or a busy server. A refusal is final. */
  async function sendFilm(query, body) {
    for (let n = 0; ; n++) {
      let error = 'offline';
      try {
        const r = await ask('video-upload?' + query, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body });
        if (!r.error) return;
        error = r.error;
      } catch {}
      if (['owner-only', 'not-approved', 'pieces-missing', 'refused', 'piece', 'too-big'].includes(error) || n === 3) throw new Error(error);
      if (error === 'sign-in') await ask('session').catch(() => {});   // a long upload can outlast the sign-in; this renews it
      await pause([500, 2000, 6000][n]);
    }
  }
  async function saveFilm(v, file) {
    const have = new Set(v.saved), todo = Array.from({ length: v.pieces }, (_, n) => n).filter(n => !have.has(n));
    let stop = null;
    const one = async n => {
      const bytes = await file.slice(n * piece, (n + 1) * piece).arrayBuffer().catch(() => { throw new Error('unreadable'); });
      await sendFilm('id=' + v.id + '&piece=' + n, bytes);
      v.saved.push(n); $('film-' + v.id).textContent = 'Saving, ' + Math.floor(v.saved.length / v.pieces * 100) + '%';
    };
    if (todo.length) await one(todo.shift());   // a wrong file is refused here, before anything else is sent
    await Promise.all([1, 2, 3].map(async () => { while (todo.length && !stop) try { await one(todo.shift()); } catch (err) { stop = stop || err; } }));
    if (stop) throw stop;
    await sendFilm('id=' + v.id + '&finish');
    v.ready = true;
  }
  const FILM_SAY = { 'not-approved': ' isn’t the exact prepared file, so it wasn’t saved.', unreadable: ' couldn’t be read. Check that its drive is connected.' };
  async function addFilms() {
    const chosen = [...$('film-files').files];
    if (!chosen.length || sending) return;
    sending = true; $('film-files').disabled = true; $('film-note').textContent = 'Checking what’s already saved…';
    let saved = 0, already = 0, unknown = 0, ended = false; const wrong = [];
    if (await showFilms()) {
      for (const file of chosen) {
        const v = films.find(x => x.bytes === file.size);
        if (!v) { unknown++; continue; }
        if (v.ready) { already++; continue; }
        $('film-note').textContent = 'Saving ' + v.title + '. Keep this page open.';
        try { await saveFilm(v, file); saved++; }
        catch (err) { ended = ['sign-in', 'owner-only'].includes(err.message); if (!ended) wrong.push(v.title + (FILM_SAY[err.message] || ' didn’t finish. Choose it again to carry on.')); }
        if (ended) break;
        $('film-' + v.id).textContent = filmWords(v);
      }
      if (!ended) await showFilms();
      const s = (n, one, many) => n ? n + (n === 1 ? one : many) : '';
      $('film-note').textContent = [s(saved, ' video saved.', ' videos saved.'), s(already, ' was already saved.', ' were already saved.'), s(unknown, ' file isn’t one of the prepared videos, so it was skipped.', ' files aren’t prepared videos, so they were skipped.'), ...wrong, ended ? 'Your sign-in ended. Sign in again, then choose the same videos to carry on.' : ''].filter(Boolean).join(' ');
    } else $('film-note').textContent = 'Nothing was saved. Refresh the page, sign in, and try again.';
    $('film-files').value = ''; $('film-files').disabled = false; sending = false;
  }
  $('film-files').addEventListener('change', addFilms);
  addEventListener('beforeunload', e => { if (sending) e.preventDefault(); });
  $('files').addEventListener('change', () => add($('files')));
  $('folder').addEventListener('change', () => add($('folder')));

  paintForm();
  /* Opened straight from the email: take the code out of the address before using it. */
  if (location.hash === '#confirm') $('confirm').open = true;
  const arrived = tokenIn(location.hash);
  if (arrived) { history.replaceState(null, '', location.pathname); confirmEmail(arrived); return; }
  const reset = codeIn(location.hash, 'recovery');
  if (reset) { history.replaceState(null, '', location.pathname); startReset(reset); return; }
  const back = new URLSearchParams(location.search).get('checkout');
  if (back) history.replaceState(null, '', location.pathname);
  const wantedPlan = new URLSearchParams(location.search).get('plan');
  if (wantedPlan === 'monthly') document.querySelector('[name=plan][value=monthly]').checked = true;
  if (location.hash === '#invite') { $('intro').textContent = 'Sign in first, or create a sign-in, to use your invitation code.'; invited(true); }
  if (location.hash === '#join') $('intro').textContent = 'Sign in first, or create a sign-in, to become a member.';
  ask('session').then(async me => {
    if (me.signedIn) { show(me); await askPractice(); if (back === 'done' && !me.member) afterCheckout(); else if (back === 'stopped') $('plan-note').textContent = 'You left checkout. Nothing was charged.'; } 
    else if (me.error) $('note').textContent = SAY[me.error] || OFFLINE;
  }).catch(() => { $('note').textContent = OFFLINE; });
})();
