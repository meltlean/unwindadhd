/* The Library: one illustrated catalogue of everything there is to hear, and later to watch.
   Entries come from content/library.json. A card only offers what can really play:
   Listen for a full recording, Listen to preview for an excerpt, Watch or Watch preview only for a video that has a real file.
   A member video shares its session's words and picture, and offers Watch only once the server says it is stored.
   Audio plays inside its card. Every video plays in one window over the page, opened by the card's cover or its Watch button.
  On a phone or tablet that same tap asks for the device's own full screen; the window, edge to edge, is what's left if it can't.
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
  let ready = null, unchecked = false;   // member videos the server says are stored; null until it answers
  const step = () => matchMedia('(max-width:700px)').matches ? 6 : 12;

  /* What an entry really offers. A recording with a background is registered for private playback; the others only have a preview so far. */
  function describe(r, format, kind) {
    const need = kind === 'sound' ? (r.area === 'Focus' ? 'start' : 'unwind') : paidPath(r), seconds = secs(r.length);
    const it = { r, format, kind, need, seconds, route: format === 'video' ? 'video-' + (r.id || slug(r.title)) : kind === 'sound' ? 'sound-' + slug(r.title) : sessionRoute(r), full: '', preview: '', free: false, members: false, waiting: false };
    if (format === 'video' && r.session) {
      it.members = !!ready && ready.has(r.session); it.waiting = !it.members;
      it.full = it.members ? '/api/member/video/' + r.session : '';
    } else if (format === 'video') {
      const whole = realVideo(r.video);
      it.free = !!whole && isFree(r); it.full = it.free ? whole : ''; it.preview = realVideo(r.preview_video);
    } else {
      it.free = kind === 'guided' && isFree(r);
      it.members = kind === 'guided' && !!gardenName(r);
      it.full = it.free ? '#garden' : it.members ? '#listen-' + gardenName(r) : '';
      it.preview = it.free ? '' : r.preview || '';
    }
    it.status = it.free ? 'Free' : it.members || (it.waiting && !ready) ? 'Member' : it.preview ? 'Preview' : 'Coming soon';
    it.words = plain([r.title, r.description, r.topic, r.background, r.area, NEEDS[need], KINDS[kind], format].join(' '));
    return it;
  }
  /* The free recording first, then the three needs take turns, and topics take turns inside each need, so the first page is a real mix. */
  function mix(list) {
    const free = list.filter(i => i.free), rest = list.filter(i => !i.free);
    const turns = lists => { const out = []; for (let n = 0; lists.some(l => n < l.length); n++) lists.forEach(l => { if (n < l.length) out.push(l[n]); }); return out; };
    const byNeed = Object.keys(NEEDS).map(need => {
      const topics = new Map();
      rest.filter(i => i.need === need).forEach(i => { const t = i.format + i.kind + (i.r.topic || ''); if (!topics.has(t)) topics.set(t, []); topics.get(t).push(i); });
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
  const whole = i => i.free || (i.format === 'video' && i.members);   // this card's button plays all of it
  const button = (cls, words, i) => '<button type="button" class="btn ' + cls + '" ' + (i.format === 'video' ? 'data-watch aria-haspopup="dialog"' : 'data-play') + ' aria-label="' + esc(words + ': ' + i.r.title) + '">' + PLAY + '<span>' + words + '</span></button>';
  const player = (src, label) => '<audio controls preload="none" hidden aria-label="' + esc(label) + '" src="' + esc(src) + '"></audio>';
  /* The cover does what the card's own button or link does. Only one that really plays wears the play mark. */
  function cover(i) {
    if (i.format !== 'video' || !(i.full || i.preview)) return '';
    const name = (whole(i) ? 'Watch' : 'Watch preview') + ': ' + i.r.title;
    return '<button type="button" class="l-cover' + (i.members ? ' l-full' : '') + '" data-watch aria-haspopup="dialog" aria-label="' + esc(name) + '"' + (i.members && !member ? ' hidden' : '') + '><span class="l-cue">' + PLAY + '</span></button>' +
      (i.members ? '<a class="l-cover" href="members.html" aria-label="' + esc('Full video of ' + i.r.title + ', for members') + '"' + (member ? ' hidden' : '') + '></a>' : '');
  }

  function card(i) {
    const r = i.r, named = !!coverSrc(r), length = i.seconds === null ? '' : wordsLen(r.length), video = i.format === 'video';
    const facts = [i.kind === 'sound' ? 'Soundscape' : 'Guided', i.preview && !i.members ? '' : length, i.members ? r.background : ''].filter(Boolean).map(t => '<span class="nw">' + esc(t) + '</span>').join(' · ');
    let act = '';
    if (i.free) act = video ? button('primary', 'Watch', i) : '<a class="btn primary" href="' + i.full + '" aria-label="' + esc('Listen: ' + r.title) + '">' + PLAY + '<span>Listen</span></a>';
    else {
      if (i.members && video) act += button('primary l-full', 'Watch', i).replace('data-watch', 'data-watch' + (member ? '' : ' hidden')) + '<a class="l-link" href="members.html"' + (member ? ' hidden' : '') + '>Full video<span class="sr-only"> of ' + esc(r.title) + '</span>, for members</a>';
      else if (i.members) act += '<a class="btn primary l-full" href="' + i.full + '" aria-label="' + esc('Listen: ' + r.title) + '"' + (member ? '' : ' hidden') + '>' + PLAY + '<span>Listen</span></a>';
      if (i.preview) act += button('secondary l-try', previewWords(i), i).replace('data-play', 'data-play' + (i.members && member ? ' hidden' : ''));
      if (i.members && !video) act += '<a class="l-link" href="' + i.full + '"' + (member ? ' hidden' : '') + '>Full recording<span class="sr-only"> of ' + esc(r.title) + '</span>, for members</a>';
    }
    /* What a preview is, said plainly. Nothing here promises a full recording that isn't ready. */
    const note = i.preview && !i.members ? '<p class="l-note">You’ll hear the ' + (video ? 'preview' : previewLength(i)) + (length && !video ? ' of ' + esc(length) : '') + '. The full ' + (video ? 'video' : 'recording') + ' isn’t ready yet.</p>' : !act ? '<p class="l-note">' + (!i.waiting || ready ? 'Not ready to play yet.' : unchecked ? 'We couldn’t check if this video is ready. Refresh to try again.' : 'Checking if this video is ready…') + '</p>' : '';
    const src = video ? '' : i.preview;
    const end = i.members ? 'That was the free preview. Members hear all <span class="nw">' + esc(length) + '</span>.' : 'That was the preview.';
    return '<li><article class="s-card l-card' + (i.free ? '' : ' paid') + '" id="' + esc(i.route) + '">' +
      '<div class="l-art' + (named ? ' named-cover' : '') + '"><img src="' + esc(i.art) + '" alt="" loading="lazy" decoding="async"' + (i.view ? ' style="object-position:' + i.view[1] + ';transform-origin:' + i.view[1] + ';transform:scale(' + i.view[2] + ')"' : '') + '><span class="l-format">' + (video ? SEE + 'Video' : HEAR + 'Audio') + '</span>' + cover(i) + '</div>' +
      '<div class="l-body"><h3 tabindex="-1">' + esc(r.title) + '</h3><p class="l-desc">' + esc(r.description) + '</p><p class="l-facts"><span class="l-status" data-status="' + i.status + '">' + i.status + '</span> ' + facts + '</p>' + note +
      '<div class="l-act">' + act + '</div>' +
      (src || (video && r.preview_transcript) ? '<div class="preview-box">' + (src ? player(src, 'Preview of ' + r.title) : '') + '<p class="prev-end" role="status" hidden></p><template>' + end + '</template>' + (r.preview_transcript ? '<details><summary>Read the preview<span class="sr-only"> of ' + esc(r.title) + '</span></summary><p>' + esc(r.preview_transcript) + '</p></details>' : '') + '</div>' : '') +
      '</div></article></li>';
  }

  const lengthFits = i => !state.length || (i.seconds !== null && (state.length === 'short' ? i.seconds < 120 : state.length === 'under5' ? i.seconds < 300 : i.seconds >= 300));
  function matches() {
    const words = plain(state.words).split(' ').filter(Boolean);
    const list = items.filter(i => (state.format === 'all' ? !i.waiting : i.format === state.format) && (!state.need || i.need === state.need) && (!state.kind || i.kind === state.kind) && lengthFits(i) && words.every(w => i.words.includes(w)));
    const first = pinned && list.find(i => i.route === pinned);
    return first ? [first, ...list.filter(i => i !== first)] : list;
  }
  const hush = () => document.querySelectorAll('#library audio').forEach(m => m.pause());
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
    const n = list.length, films = list.filter(i => i.format === 'video').length, sounds = n - films, some = (k, one) => k ? k + ' ' + one + (k === 1 ? '' : 's') : '';
    const waiting = list.filter(i => i.waiting).length, words = [some(sounds, 'recording'), some(films, 'video')].filter(Boolean).join(' and ') + (!waiting || !ready ? '' : waiting === films ? ', none ready to watch yet' : ', ' + (films - waiting) + ' ready to watch');
    at('l-count').textContent = noVideo ? 'No videos yet.' : !n ? 'No matches.' : words + (shown < n ? '. Showing ' + shown + '.' : '.');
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
      if (!c.querySelector('.l-full')) return;
      c.querySelectorAll('.l-full').forEach(b => { b.hidden = !member; }); c.querySelectorAll('.l-link, a.l-cover').forEach(a => { a.hidden = member; });
      const media = c.querySelector('audio'); if (!media) return;
      if (media.paused) { c.querySelector('.l-try').hidden = member; if (member) media.hidden = true; }
    });
    at('l-member').hidden = !member; at('l-join').hidden = member;
  }
  function askMember() {
    fetch('/api/member/session', { credentials: 'same-origin', cache: 'no-store' }).then(x => x.ok ? x.json() : null).then(me => { member = !!(me && me.member); paintMember(); }).catch(() => {});
  }

  /* Which member videos are stored. The list changes the page only when nobody is in the middle of something. */
  function askVideos() {
    fetch('/api/member/video', { credentials: 'same-origin', cache: 'no-store' }).then(x => x.ok ? x.json() : null).then(a => {
      if (!a || !Array.isArray(a.ready)) throw new Error('No answer');
      const same = ready && ready.size === a.ready.length && a.ready.every(id => ready.has(id));
      ready = new Set(a.ready); unchecked = false;
      if (!same) refresh();
    }).catch(() => { if (!ready && !unchecked) { unchecked = true; refresh(); } });
  }
  function refresh() {
    if (!items.length) return;
    arrange();
    const busy = at('l-grid').contains(document.activeElement) || pop.open || [...document.querySelectorAll('#library audio')].some(m => !m.paused);
    if (!busy) draw();
  }

  function arrange() {
    const good = l => (Array.isArray(l) ? l : []).filter(r => r && r.title);
    const guided = good(paid.sessions).map(r => describe(r, 'audio', 'guided'));
    paidList = guided.map(i => i.r);
    /* A video of a session borrows that session's title, words, need and picture. Only its length is its own.
       `asset` names the stored video when it isn't the session's own. The only video of its session is simply that session's video.
       Listed as well as the session's own, it is a second version: it sits right after the first one. */
    const listed = (Array.isArray(paid.videos) ? paid.videos : []).filter(Boolean);
    const second = v => !!v.asset && (!v.session || listed.some(x => x.session === v.session && !x.asset));
    /* Second versions still under review are for Lisa's draft only; the public Library never lists them. */
    const reviewing = /--unwindadhd\.netlify\.app$|^localhost$/.test(location.hostname);
    const filmed = listed.filter(v => reviewing || !second(v) || !/-review$/.test(v.asset)).map(v => {
      const s = v.session && guided.find(i => i.route === 'session-' + v.session);
      return v.session ? s && { id: v.asset || v.session, session: v.asset || v.session, length: v.length, title: v.title || s.r.title, description: s.r.description, path: s.need, image: s.r.image, cover: s.r.cover, beside: second(v) ? 'video-' + v.session : '' } : v;
    });
    const all = [...guided, ...good(paid.soundscapes).map(r => describe(r, 'audio', 'sound')), ...good(filmed).map(r => describe(r, 'video', r.kind === 'sound' ? 'sound' : 'guided'))];
    const own = all.filter(i => !i.r.beside);   // a second version takes no turn of its own, so it never moves the others
    items = [...mix(own.filter(i => !i.waiting)), ...own.filter(i => i.waiting)]   // videos that aren't stored never move the others
      .flatMap(i => [i, ...all.filter(x => x.r.beside === i.route)]);
    dress(items);
    const films = items.some(i => i.format === 'video' && !i.waiting);
    at('l-soon').hidden = films;
    at('l-member').textContent = films ? 'You’re signed in. Choose Listen or Watch to play a member recording or video in full.' : 'You’re signed in. Choose Listen to hear a member recording in full.';
  }
  function build() {
    arrange();
    at('l-tools').hidden = !items.length; at('l-failed').hidden = !!items.length;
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
    const m = b.closest('.l-card').querySelector('audio');
    m.hidden = false;
    if (m.paused) m.play().catch(() => {}); else m.pause();
  });
  const say = (m, playing) => {
    const c = m.closest('.l-card'), b = c && c.querySelector('[data-play]'); if (!b) return;
    const i = items.find(x => x.route === c.id), words = whole(i) ? verb(i) : previewWords(i), now = playing ? (whole(i) ? 'Pause' : 'Pause preview') : words;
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
    const c = e.target.closest('.l-card'), i = items.find(x => x.route === c.id); if (whole(i)) return;
    line(e.target, c.querySelector('template').innerHTML);
    if (i.members && !member) setTimeout(() => openLibraryPop(i.r, e.target), 500);   // only where membership really opens the full recording
  }, true);

  /* The video window. Its movie is made when it opens and thrown away when it closes, so nothing plays or loads behind the page. */
  const pop = document.createElement('dialog');
  pop.id = 'l-watch'; pop.className = 'l-watch'; pop.setAttribute('aria-labelledby', 'l-watch-title');
  pop.innerHTML = '<div class="l-watch-in"><div class="l-watch-top"><h2 id="l-watch-title"></h2><button type="button" class="l-watch-big" hidden>Full screen</button><button type="button" class="l-watch-x" autofocus><span aria-hidden="true">×</span> Close</button></div><div class="l-screen"></div><div class="l-watch-foot"><p role="status"></p><button type="button" class="btn secondary" hidden></button></div></div>';
  document.body.append(pop);
  const screen = pop.querySelector('.l-screen'), news = pop.querySelector('[role=status]'), again = pop.querySelector('.btn'), expand = pop.querySelector('.l-watch-big');
  const left = new Map();   // where each video was closed, so Watch carries on from there
  let film = null;          /* the open video: { i, m, from, spot, tried, top,
       touch: opened on a phone or tablet, big: it is in the device's full screen, stay: leaving full screen keeps the window, there is something to read or mend in it } */
  const tell = (html, offer) => { news.innerHTML = html; again.textContent = offer || ''; again.hidden = !offer; };
  const who = () => fetch('/api/member/session', { credentials: 'same-origin', cache: 'no-store' }).then(x => x.ok ? x.json() : null).catch(() => null);
  const empty = m => { m.pause(); m.removeAttribute('src'); m.load(); };   // also stops a half-loaded movie downloading

  /* The device's own full screen. An iPhone enters it by itself when a video without playsinline starts. Everything else on touch is asked, inside the tap. */
  const touch = matchMedia('(pointer: coarse)'), iPhone = /iPhone|iPod/.test(navigator.userAgent);
  const canAsk = m => !!(document.fullscreenEnabled && m.requestFullscreen);
  const isBig = m => document.fullscreenElement === m || !!m.webkitDisplayingFullscreen;
  const floating = m => document.pictureInPictureElement === m || m.webkitPresentationMode === 'picture-in-picture';
  const offerBig = f => { expand.hidden = !(f.touch && !f.m.hidden && f.m.readyState && !isBig(f.m) && (canAsk(f.m) || f.m.webkitSupportsFullscreen)); };
  function shrink(m) {
    try { if (document.fullscreenElement === m) document.exitFullscreen().catch(() => {}); else if (m.webkitDisplayingFullscreen) m.webkitExitFullscreen(); } catch {}
  }
  function grown(f) { if (film === f) { f.big = true; offerBig(f); } }
  /* Leaving full screen is leaving the video, so nobody has to close it twice. It stays open if it moved to a floating window or has something to say. */
  function shrunk(f) {
    if (film !== f || !f.big) return;
    f.big = false;
    setTimeout(() => {   // a floating window reports itself just after
      if (film !== f || isBig(f.m)) return;
      if (!f.stay && !f.m.error && !floating(f.m)) return shut();
      f.m.playsInline = true;   // carrying on must not jump back to full screen
      offerBig(f);
    }, 250);
  }
  /* Something to read: come out of full screen, where the page's words can't be seen. */
  function stop(f, html, offer) { f.stay = true; tell(html, offer); shrink(f.m); }

  function watch(i, from) {
    if (film) return;
    document.querySelectorAll('audio,video').forEach(m => m.pause());
    const m = document.createElement('video'), f = film = { i, m, from, spot: left.get(i.route) || 0, tried: null, top: scrollY, touch: touch.matches, big: false, stay: false };
    Object.assign(m, { controls: true, playsInline: !f.touch, preload: 'none', poster: i.art });
    m.setAttribute('aria-label', (whole(i) ? '' : 'Preview of ') + i.r.title);
    pop.querySelector('h2').textContent = i.r.title; pop.style.removeProperty('--shape'); tell('');
    pop.classList.toggle('l-wide', f.touch); expand.hidden = true;
    m.addEventListener('loadedmetadata', () => { if (m.videoWidth && m.videoHeight) pop.style.setProperty('--shape', m.videoWidth / m.videoHeight); offerBig(f); });
    m.addEventListener('webkitbeginfullscreen', () => grown(f));
    m.addEventListener('webkitendfullscreen', () => shrunk(f));
    m.addEventListener('playing', () => { clearTimeout(f.slow); if (f.stay) { f.stay = false; tell(''); } });
    m.addEventListener('waiting', () => patience(f));
    ['seeking', 'timeupdate'].forEach(kind => m.addEventListener(kind, () => {   // seeking counts too, so a skip that fails resumes where it was heading
      if (m.error || !m.currentTime) return;
      f.spot = m.currentTime;
      if (f.tried !== null && Math.abs(f.spot - f.tried) > 3) f.tried = null;
    }));
    m.addEventListener('play', () => tell(''));
    m.addEventListener('ended', () => { f.spot = 0; tell(whole(i) ? 'The video has finished.' : 'That was the preview.', 'Watch again'); });
    m.addEventListener('error', () => mend(f));
    screen.replaceChildren(m);
    document.body.style.paddingRight = innerWidth - document.documentElement.clientWidth + 'px';   // the page doesn't shift when its scrollbar goes
    document.body.classList.add('l-watching');
    pop.showModal();
    start(f, true);
  }
  /* `tapped`: called straight from the visitor's tap, the only time full screen can be asked for. */
  function start(f, tapped) {
    const { m, spot } = f;
    tell('');
    m.src = whole(f.i) ? f.i.full : f.i.preview; m.load();
    if (spot) m.addEventListener('loadedmetadata', () => { m.currentTime = spot; }, { once: true });
    play(f, tapped);
  }
  /* No endless spinner: a movie still not moving after 20 seconds comes out of full screen and says so. */
  function patience(f) {
    clearTimeout(f.slow);
    f.slow = setTimeout(() => { if (film === f && !f.m.error && !f.m.paused && !f.m.ended && f.m.readyState < 3) stop(f, 'This is taking longer than usual.', 'Try again'); }, 20000);
  }
  function play(f, tapped) {
    const { m } = f;
    patience(f);
    m.play().catch(e => { if (film === f && !m.error && e.name === 'NotAllowedError') { clearTimeout(f.slow); stop(f, 'Your browser didn’t start the video.', 'Play video'); } });   // other refusals arrive as errors, or are ours
    if (tapped && f.touch && !iPhone && canAsk(m)) m.requestFullscreen().catch(() => {});   // refused: it plays in the window
  }
  /* If a video stops, ask who is signed in (that also renews a sign-in that ran out), then carry on once from the same place. */
  async function mend(f) {
    if (film !== f || !f.m.error) return;
    const retried = f.tried !== null;
    f.stay = true; clearTimeout(f.slow);
    tell('The video stopped. Checking…');
    const me = f.i.members ? await who() : null;
    if (film !== f || !f.m.error) return;
    if (me && !me.member) refuse(f, me);
    else if (!me || retried) stop(f, 'The video didn’t load. Check your connection, then try again.', 'Try again');
    else { f.tried = f.spot; start(f); }
  }
  function refuse(f, me) {
    clearTimeout(f.slow); f.m.pause();
    stop(f, me.signedIn ? 'This sign-in can’t play member videos right now. <a href="members.html">See your membership</a>' : 'Your sign-in ended. <a href="members.html">Sign in again</a> to keep watching.');
    empty(f.m); f.m.hidden = true; offerBig(f);
    member = false; paintMember();
  }
  function shut() {
    const f = film; if (!f) return;
    film = null; clearTimeout(f.slow);
    if (f.spot) left.set(f.i.route, f.spot); else left.delete(f.i.route);
    shrink(f.m); empty(f.m); screen.replaceChildren(); tell(''); expand.hidden = true;
    if (pop.open) pop.close();
    document.body.classList.remove('l-watching'); document.body.style.paddingRight = '';
    const back = f.from.isConnected && f.from.getClientRects().length ? f.from : at(f.i.route)?.querySelector('h3');
    back?.focus({ preventScroll: true });
    if (scrollY !== f.top) scrollTo({ top: f.top, behavior: 'instant' });
    const r = back?.getBoundingClientRect();   // turning the phone during the video moves the page
    if (r?.height && (r.bottom < 0 || r.top > innerHeight)) back.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-watch]'), i = b && items.find(x => x.route === b.closest('.l-card').id);
    if (i && (i.full || i.preview)) watch(i, b);
  });
  again.addEventListener('click', () => {
    const f = film; if (!f) return;
    pop.querySelector('.l-watch-x').focus();   // this button is about to go
    if (f.m.ended) play(f, true); else { f.tried = null; start(f, true); }
  });
  expand.addEventListener('click', () => {
    const f = film; if (!f) return;
    const no = () => { if (film === f) tell('Full screen didn’t open. You can keep watching here.'); };
    if (!iPhone && canAsk(f.m)) f.m.requestFullscreen().catch(no);
    else try { f.m.webkitEnterFullscreen(); } catch { no(); }
  });
  document.addEventListener('fullscreenchange', () => { if (film) (document.fullscreenElement === film.m ? grown : shrunk)(film); });
  pop.querySelector('.l-watch-x').addEventListener('click', shut);
  pop.addEventListener('cancel', e => { if (e.target === pop) { e.preventDefault(); shut(); } });
  pop.addEventListener('close', shut);
  let outside = false;   // a drag that starts on the video and ends outside it must not close it
  pop.addEventListener('pointerdown', e => { outside = e.target === pop; });
  pop.addEventListener('click', e => { if (outside && e.target === pop) shut(); });
  addEventListener('hashchange', shut);
  addEventListener('pagehide', shut);
  /* Coming back to this page: if the visitor signed out somewhere else, the video stops. */
  document.addEventListener('visibilitychange', async () => {
    const f = film; if (document.hidden || !f || !f.i.members) return;
    const me = await who();
    if (film === f && me && !me.member) refuse(f, me);
  });

  document.querySelectorAll('[data-format]').forEach(b => b.addEventListener('click', () => change({ format: b.dataset.format })));
  at('l-search').addEventListener('input', e => change({ words: e.target.value }));
  at('l-find').addEventListener('submit', e => { e.preventDefault(); at('l-search').blur(); });
  [['l-need', 'need'], ['l-length', 'length'], ['l-kind', 'kind']].forEach(([id, key]) => at(id).addEventListener('change', e => change({ [key]: e.target.value })));
  document.querySelectorAll('[data-l-clear]').forEach(b => b.addEventListener('click', () => { clear(); document.querySelector('[data-format="all"]').focus(); }));
  document.querySelector('[data-l-audio]').addEventListener('click', () => { change({ format: 'audio' }); document.querySelector('[data-format="audio"]').focus(); });
  at('l-more').addEventListener('click', more);
  addEventListener('pageshow', e => { if (e.persisted && !document.getElementById('catalog-view').hidden) enter(); });

  function enter() { askMember(); askVideos(); }
  return { build, open, enter, need: n => change({ format: 'all', need: n, length: '', kind: '', words: '' }) };
})();
