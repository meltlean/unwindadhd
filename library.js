/* The Library: one illustrated catalogue of everything there is to hear, and later to watch.
   Entries come from content/library.json. A card only offers what can really play:
   Listen for a full recording, Listen to preview for an excerpt, Watch or Watch preview only for a video that has a real file.
   Uses the small helpers in index.html (esc, wordsLen, sessionRoute and so on). */
const UnwindLibrary = (function () {
  'use strict';
  const NEEDS = { start: 'Help me get started', quiet: 'Quiet my busy mind', unwind: 'Help me unwind' };
  const LENGTHS = { short: 'Under 2 minutes', under5: 'Under 5 minutes', long: '5 minutes or more' };
  const KINDS = { guided: 'Guided sessions', sound: 'Nature & soundscapes' };
  /* Until an experience has its own approved cover, it borrows a view of the approved garden art for its need: picture, focus point, closeness. */
  const VIEWS = {
    start: [['find-your-flow.jpg', '50% 55%', 1], ['find-your-flow.jpg', '78% 62%', 1.9], ['find-your-flow.jpg', '12% 48%', 2], ['find-your-flow.jpg', '62% 30%', 1.7]],
    quiet: [['quiet-the-noise.jpg', '50% 50%', 1], ['quiet-the-noise.jpg', '92% 46%', 1.9], ['quiet-the-noise.jpg', '46% 52%', 1.8], ['quiet-the-noise.jpg', '4% 78%', 1.9]],
    unwind: [['drift-off.jpg', '50% 40%', 1], ['drift-off.jpg', '10% 90%', 1.9], ['drift-off.jpg', '74% 8%', 1.9], ['drift-off.jpg', '96% 62%', 1.8]]
  };
  const at = id => document.getElementById(id);
  const plain = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const VIDEO_FILE = /^(https:\/\/|\/(?!\/))[^\s?#]+\.(mp4|m4v|webm)$/i;
  const realVideo = v => typeof v === 'string' && VIDEO_FILE.test(v.trim()) ? v.trim() : '';
  let items = [], state = { format: 'all', need: '', length: '', kind: '', words: '' }, shown = 0, pinned = '', member = false;
  const step = () => matchMedia('(max-width:700px)').matches ? 6 : 12;

  /* What an entry really offers. A recording with a background is registered for private playback; the others only have a preview so far. */
  function describe(r, format, kind) {
    const need = kind === 'sound' ? (r.area === 'Focus' ? 'start' : 'unwind') : paidPath(r), seconds = secs(r.length);
    const it = { r, format, kind, need, seconds, route: format === 'video' ? 'video-' + (r.id || slug(r.title)) : kind === 'sound' ? 'sound-' + slug(r.title) : sessionRoute(r), full: '', preview: '', free: false, members: false };
    if (format === 'video') {
      const whole = realVideo(r.video);
      it.free = !!whole && isFree(r); it.full = it.free ? whole : ''; it.preview = realVideo(r.preview_video);
    } else {
      it.free = kind === 'guided' && isFree(r);
      it.members = kind === 'guided' && !!gardenName(r);
      it.full = it.free ? '#garden' : it.members ? '#listen-' + gardenName(r) : '';
      it.preview = it.free ? '' : r.preview || '';
    }
    it.status = it.free ? 'Free' : it.members ? 'Member' : it.preview ? 'Preview' : 'Coming soon';
    it.words = plain([r.title, r.description, r.topic, r.background, r.area, NEEDS[need], KINDS[kind], format].join(' '));
    return it;
  }
  /* The free recording first, then the three needs take turns, and topics take turns inside each need, so the first page is a real mix. */
  function mix(list) {
    const free = list.filter(i => i.free), rest = list.filter(i => !i.free);
    const turns = lists => { const out = []; for (let n = 0; lists.some(l => n < l.length); n++) lists.forEach(l => { if (n < l.length) out.push(l[n]); }); return out; };
    const byNeed = Object.keys(NEEDS).map(need => {
      const topics = new Map();
      rest.filter(i => i.need === need).forEach(i => { const t = i.kind + (i.r.topic || ''); if (!topics.has(t)) topics.set(t, []); topics.get(t).push(i); });
      return turns([...topics.values()].sort((a, b) => (b[0].members ? 1 : 0) - (a[0].members ? 1 : 0)));   // recordings that can play in full come before preview-only ones
    });
    return [...free, ...turns(byNeed)];
  }
  function dress(list) {
    const seen = { start: 0, quiet: 0, unwind: 0 };
    list.forEach(i => {
      if (i.free && !picSrc(i.r)) i.view = ['card-garden-steps.webp', '50% 50%', 1];   // it plays in this garden
      else if (!picSrc(i.r)) i.view = VIEWS[i.need][seen[i.need]++ % 4];
      i.art = i.view ? 'assets/garden/' + i.view[0] : picSrc(i.r);
    });
  }

  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>';
  const HEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 14v-1.500a8 8 0 0 1 16 0V14M4 14.500a1.500 1.500 0 0 1 3 0v3a1.500 1.500 0 0 1-3 0zM17 14.500a1.500 1.500 0 0 1 3 0v3a1.500 1.500 0 0 1-3 0z"/></svg>';
  const SEE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="12.500" height="12" rx="2.500"/><path d="M15.500 11l5-3v8l-5-3z"/></svg>';
  const verb = i => i.format === 'video' ? 'Watch' : 'Listen';
  const previewWords = i => i.format === 'video' ? 'Watch preview' : 'Listen to preview';
  const previewLength = i => i.kind === 'sound' ? 'first 30 seconds' : previewFirst(i.r);
  const button = (cls, words, i) => '<button type="button" class="btn ' + cls + '" data-play aria-label="' + esc(words + ': ' + i.r.title) + '">' + PLAY + '<span>' + words + '</span></button>';
  const player = (i, src, label) => i.format === 'video'
    ? '<video controls playsinline preload="none" hidden aria-label="' + esc(label) + '" src="' + esc(src) + '"></video>'
    : '<audio controls preload="none" hidden aria-label="' + esc(label) + '" src="' + esc(src) + '"></audio>';

  function card(i) {
    const r = i.r, named = !!coverSrc(r), length = i.seconds === null ? '' : wordsLen(r.length), video = i.format === 'video';
    const facts = [i.kind === 'sound' ? 'Soundscape' : 'Guided', i.preview && !i.members ? '' : length, i.members ? r.background : ''].filter(Boolean).map(t => '<span class="nw">' + esc(t) + '</span>').join(' · ');
    let act = '';
    if (i.free) act = video ? button('primary', 'Watch', i) : '<a class="btn primary" href="' + i.full + '" aria-label="' + esc('Listen: ' + r.title) + '">' + PLAY + '<span>Listen</span></a>';
    else {
      if (i.members) act += '<a class="btn primary l-full" href="' + i.full + '" aria-label="' + esc('Listen: ' + r.title) + '"' + (member ? '' : ' hidden') + '>' + PLAY + '<span>Listen</span></a>';
      if (i.preview) act += button('secondary l-try', previewWords(i), i).replace('data-play', 'data-play' + (i.members && member ? ' hidden' : ''));
      if (i.members) act += '<a class="l-link" href="' + i.full + '"' + (member ? ' hidden' : '') + '>Full recording<span class="sr-only"> of ' + esc(r.title) + '</span>, for members</a>';
    }
    /* What a preview is, said plainly. Nothing here promises a full recording that isn't ready. */
    const note = i.preview && !i.members ? '<p class="l-note">You’ll hear the ' + (video ? 'preview' : previewLength(i)) + (length && !video ? ' of ' + esc(length) : '') + '. The full ' + (video ? 'video' : 'recording') + ' isn’t ready yet.</p>' : !act ? '<p class="l-note">Not ready to play yet.</p>' : '';
    const src = video && i.free ? i.full : i.preview;
    const end = i.members ? 'That was the free preview. Members hear all <span class="nw">' + esc(length) + '</span>.' : 'That was the preview.';
    return '<li><article class="s-card l-card' + (i.free ? '' : ' paid') + '" id="' + esc(i.route) + '">' +
      '<div class="l-art' + (named ? ' named-cover' : '') + '"><img src="' + esc(i.art) + '" alt="" loading="lazy" decoding="async"' + (i.view ? ' style="object-position:' + i.view[1] + ';transform-origin:' + i.view[1] + ';transform:scale(' + i.view[2] + ')"' : '') + '><span class="l-format">' + (video ? SEE + 'Video' : HEAR + 'Audio') + '</span></div>' +
      '<div class="l-body"><h3 tabindex="-1">' + esc(r.title) + '</h3><p class="l-desc">' + esc(r.description) + '</p><p class="l-facts"><span class="l-status" data-status="' + i.status + '">' + i.status + '</span> ' + facts + '</p>' + note +
      '<div class="l-act">' + act + '</div>' +
      (src ? '<div class="preview-box">' + player(i, src, (i.free ? '' : 'Preview of ') + r.title) + '<p class="prev-end" role="status" hidden></p><template>' + end + '</template>' + (r.preview_transcript ? '<details><summary>Read the preview<span class="sr-only"> of ' + esc(r.title) + '</span></summary><p>' + esc(r.preview_transcript) + '</p></details>' : '') + '</div>' : '') +
      '</div></article></li>';
  }

  const lengthFits = i => !state.length || (i.seconds !== null && (state.length === 'short' ? i.seconds < 120 : state.length === 'under5' ? i.seconds < 300 : i.seconds >= 300));
  function matches() {
    const words = plain(state.words).split(' ').filter(Boolean);
    const list = items.filter(i => (state.format === 'all' || i.format === state.format) && (!state.need || i.need === state.need) && (!state.kind || i.kind === state.kind) && lengthFits(i) && words.every(w => i.words.includes(w)));
    const first = pinned && list.find(i => i.route === pinned);
    return first ? [first, ...list.filter(i => i !== first)] : list;
  }
  const hush = () => document.querySelectorAll('#library audio, #library video').forEach(m => m.pause());
  function draw() {
    hush();
    const list = matches(), noVideo = state.format === 'video' && !items.some(i => i.format === 'video');
    shown = Math.min(Math.max(step(), shown), list.length);
    at('l-grid').innerHTML = list.slice(0, shown).map(card).join('');
    at('l-grid').hidden = !list.length;
    at('l-video').hidden = !noVideo;
    at('l-none').hidden = noVideo || !!list.length;
    document.querySelectorAll('[data-format]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.format === state.format)));
    at('l-need').value = state.need; at('l-length').value = state.length; at('l-kind').value = state.kind;
    if (at('l-search').value !== state.words) at('l-search').value = state.words;
    const on = [NEEDS[state.need], LENGTHS[state.length], KINDS[state.kind]].filter(Boolean);
    at('l-on').textContent = on.length ? on.join(', ') : 'Any';
    at('l-clear').hidden = !on.length && !state.words;
    count(list, noVideo);
  }
  function count(list, noVideo) {
    const n = list.length, one = state.format === 'video' ? 'video' : 'recording';
    at('l-count').textContent = noVideo ? 'No videos yet.' : !n ? 'No matches.' : n + ' ' + one + (n === 1 ? '' : 's') + (shown < n ? '. Showing ' + shown + '.' : '.');
    at('l-more').hidden = shown >= n;
    at('l-more').textContent = 'Show ' + Math.min(step(), n - shown) + ' more';
  }
  const change = part => { Object.assign(state, part); shown = 0; pinned = ''; draw(); };
  const clear = () => change({ format: 'all', need: '', length: '', kind: '', words: '' });

  function more() {
    const list = matches(), from = shown;
    shown = Math.min(shown + step(), list.length);
    at('l-grid').insertAdjacentHTML('beforeend', list.slice(from, shown).map(card).join(''));   // adds to the page, so a playing preview carries on
    count(list, false);
    at('l-grid').children[from]?.querySelector('h3').focus();
  }

  /* The server decides who is a member, and checks again before it sends any audio. This only picks which button to show. */
  function paintMember() {
    document.querySelectorAll('#l-grid .l-card').forEach(c => {
      const full = c.querySelector('.l-full'); if (!full) return;
      full.hidden = !member; c.querySelector('.l-link').hidden = member;
      const media = c.querySelector('audio'), playing = media && !media.paused;
      if (!playing) { c.querySelector('.l-try').hidden = member; if (member) media.hidden = true; }
    });
    at('l-member').hidden = !member; at('l-join').hidden = member;
  }
  function askMember() {
    fetch('/api/member/session', { credentials: 'same-origin', cache: 'no-store' }).then(x => x.ok ? x.json() : null).then(me => { member = !!(me && me.member); paintMember(); }).catch(() => {});
  }

  function build() {
    const good = l => (Array.isArray(l) ? l : []).filter(r => r && r.title);
    const guided = good(paid.sessions).map(r => describe(r, 'audio', 'guided'));
    paidList = guided.map(i => i.r);
    items = mix([...guided, ...good(paid.soundscapes).map(r => describe(r, 'audio', 'sound')), ...good(paid.videos).map(r => describe(r, 'video', r.kind === 'sound' ? 'sound' : 'guided'))]);
    dress(items);
    at('l-tools').hidden = !items.length; at('l-failed').hidden = !!items.length;
    at('l-soon').hidden = items.some(i => i.format === 'video');
    if (!items.length) { at('l-grid').innerHTML = ''; at('l-count').textContent = ''; return; }
    draw();
    if (route.startsWith('session-')) open(true);
  }
  /* A link to one recording: its card comes first, with the rest of its need after it. */
  function open(move) {
    const i = items.find(x => x.route === route); if (!i) return;
    document.title = i.r.title + ' | Unwind ADHD';
    metaDescription.content = i.r.meta_description || i.r.description || SITE_DESCRIPTION;
    Object.assign(state, { format: 'all', need: i.need, length: '', kind: '', words: '' }); shown = 0; pinned = i.route; draw();
    if (move) requestAnimationFrame(() => { const c = at(i.route); if (!c) return; c.scrollIntoView({ block: 'start' }); c.querySelector('h3').focus({ preventScroll: true }); });
  }

  /* Playing: the button and the player always agree, and starting one thing pauses everything else (index.html does that part). */
  const grid = at('l-grid');
  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const m = b.closest('.l-card').querySelector('audio,video');
    m.hidden = false;
    if (m.paused) m.play().catch(() => {}); else m.pause();
  });
  const say = (m, playing) => {
    const c = m.closest('.l-card'), b = c && c.querySelector('[data-play]'); if (!b) return;
    const i = items.find(x => x.route === c.id), words = i.free ? verb(i) : previewWords(i), now = playing ? (i.free ? 'Pause' : 'Pause preview') : words;
    b.querySelector('span').textContent = now; b.setAttribute('aria-label', now + ': ' + i.r.title);
  };
  const line = (m, html) => { const p = m.closest('.preview-box')?.querySelector('.prev-end'); if (p) { p.innerHTML = html; p.hidden = !html; } };
  grid.addEventListener('play', e => { say(e.target, true); line(e.target, ''); }, true);
  grid.addEventListener('pause', e => say(e.target, false), true);
  grid.addEventListener('error', e => {
    if (e.target.tagName === 'IMG') { e.target.parentNode.classList.add('l-plain'); e.target.remove(); }   // the title and the need's colours stay
    else if (e.target.closest('.preview-box')) { say(e.target, false); line(e.target, 'That didn’t load. Check your connection and try again.'); }
  }, true);
  grid.addEventListener('ended', e => {
    say(e.target, false);
    const c = e.target.closest('.l-card'), i = items.find(x => x.route === c.id); if (i.free) return;
    line(e.target, c.querySelector('template').innerHTML);
    if (i.members && !member) setTimeout(() => openLibraryPop(i.r, e.target), 500);   // only where membership really opens the full recording
  }, true);
  document.querySelectorAll('[data-format]').forEach(b => b.addEventListener('click', () => change({ format: b.dataset.format })));
  at('l-search').addEventListener('input', e => change({ words: e.target.value }));
  at('l-find').addEventListener('submit', e => { e.preventDefault(); at('l-search').blur(); });
  [['l-need', 'need'], ['l-length', 'length'], ['l-kind', 'kind']].forEach(([id, key]) => at(id).addEventListener('change', e => change({ [key]: e.target.value })));
  document.querySelectorAll('[data-l-clear]').forEach(b => b.addEventListener('click', () => { clear(); document.querySelector('[data-format="all"]').focus(); }));
  document.querySelector('[data-l-audio]').addEventListener('click', () => { change({ format: 'audio' }); document.querySelector('[data-format="audio"]').focus(); });
  at('l-more').addEventListener('click', more);
  addEventListener('pageshow', e => { if (e.persisted && !document.getElementById('catalog-view').hidden) askMember(); });

  return { build, open, enter: askMember, need: n => change({ format: 'all', need: n, length: '', kind: '', words: '' }) };
})();
