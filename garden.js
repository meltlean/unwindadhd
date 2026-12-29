/* Midnight garden: homepage scene, garden arrival, the free full recording, the optional short welcome and linger state.
   index.html's router calls UnwindGarden.show('home' | 'garden', moveFocus) and UnwindGarden.leave().
   Voice and water are separate recordings. Nothing plays until the visitor asks for it. */
window.UnwindGarden = (function () {
  'use strict';
  /* One player handles every recording, so they can never overlap. Each voice has its own matching background, at its approved level.
     Length and ending always come from the recording itself. */
  const TRACKS = {
    free: { title: 'Everything Feels Like Too Much', label: 'Water', voice: 'audio/free/everything-feels-like-too-much-voice-review.m4a', bed: 'audio/free/everything-feels-like-too-much-bamboo-water-fountain-ambience-review.m4a' },
    welcome: { title: 'Take a little break.', label: 'Water', voice: 'assets/garden/garden-welcome-voice-review.m4a', bed: 'assets/garden/garden-water-bed-review.m4a' }
  };
  /* Member recordings come from the Library list (content/library.json): any member recording with a background can play here. */
  const SHORT = { 'Bamboo Water Fountain': 'Water', 'Gentle River': 'River', 'River Rocks': 'River', 'Gentle Evening Rain': 'Rain', 'Distant Gentle Ocean': 'Ocean', 'Quiet Birds': 'Birds', 'Quiet Woodland': 'Woodland', 'Soft Brown Noise': 'Brown noise' };
  let listed = false, waitingFor = '';
  function addSessions(list) {
    list.forEach(r => { if (r.name && r.background) TRACKS[r.name] = { title: r.title, label: SHORT[r.background] || 'Background', background: r.background, member: true, line: r.description || '', length: r.length }; });
    listed = true;
    if (waitingFor && place === 'garden' && !view.hidden && state === 'welcome') { nameTab(waitingFor); offer(waitingFor); }
    waitingFor = '';
  }
  const GARDEN_WATER = TRACKS.welcome.bed;
  const STILL_KEY = 'unwind-still';
  const $ = id => document.getElementById(id);
  const view = $('garden-view'), body = document.body, root = document.documentElement;

  /* Kept out of the page on purpose, so the site-wide "one player at a time" rule doesn't mute the water. */
  const voice = new Audio(), water = new Audio();
  voice.preload = 'none'; water.preload = 'none';
  voice.src = TRACKS.free.voice; water.src = TRACKS.free.bed;

  let place = 'home', state = 'welcome', track = 'free';
  let pick = 'free';   // what the arrival screen offers
  let gardenSound = false;   // the visitor switched the garden's water on themselves
  let breakWater = true;     // the background layer during a break
  let bedSrc = TRACKS.free.bed, bedFailed = false, run = 0;
  let wantsVoice = false;    // the break should be playing, not paused

  /* ---------- Sound levels ----------
     iPhone and iPad ignore an audio element's own volume, so levels go through Web Audio, which they respect.
     Backgrounds are already mixed quietly: the middle of the slider is the approved level, the top is twice that. */
  const levels = { voice: 1, water: 1 }, gains = {};
  let voiceOn = true, sound = null;
  function applyLevels() {
    const v = voiceOn ? levels.voice : 0;
    if (sound) {
      gains.voice.gain.setTargetAtTime(v, sound.currentTime, .03);
      gains.water.gain.setTargetAtTime(levels.water, sound.currentTime, .03);
    } else { voice.muted = !voiceOn; voice.volume = levels.voice; water.volume = Math.min(1, levels.water); }
  }
  /* Must run inside a tap. */
  function wakeSound() {
    if (!sound) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return applyLevels();
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      const ctx = new Ctx();
      [['voice', voice], ['water', water]].forEach(([name, el]) => {
        gains[name] = ctx.createGain();
        ctx.createMediaElementSource(el).connect(gains[name]).connect(ctx.destination);
        gains[name].gain.value = name === 'voice' && !voiceOn ? 0 : levels[name];
      });
      sound = ctx;
    }
    if (sound.state !== 'running') sound.resume().catch(() => {});
    applyLevels();
  }

  /* ---------- Garden states ---------- */
  function setState(next, focus) {
    state = next;
    view.dataset.state = next;
    view.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== (place === 'home' ? 'home' : next); });
    if (!focus) return;
    const target = next === 'playing' ? $('g-pause') : next === 'linger' ? $('g-controls') : view.querySelector('[data-panel]:not([hidden]) h1');
    if (target) target.focus({ preventScroll: true });
  }

  /* The arrival screen offers the free recording, or the member recording someone chose.
     The server is asked before a member recording is offered, and again for every piece of audio. */
  const freeTitle = view.querySelector('[data-panel="welcome"] h1').textContent, freeLine = view.querySelector('[data-panel="welcome"] .g-line').textContent;
  function nameTab(name) { document.title = name && TRACKS[name] && TRACKS[name].member ? TRACKS[name].title + ' | Unwind ADHD' : 'Everything Feels Like Too Much, free full recording | Unwind ADHD'; }
  function offer(name) {
    if (name && !TRACKS[name] && !listed) {   // opened from a link before the Library list arrived
      waitingFor = name; pick = 'free';
      const panel = view.querySelector('[data-panel="welcome"]');
      panel.querySelector('h1').textContent = 'Opening your recording…'; panel.querySelector('.g-line').textContent = '';
      $('g-free-line').hidden = $('g-start').hidden = $('g-signin').hidden = $('g-member-line').hidden = true;
      return;
    }
    waitingFor = '';
    pick = TRACKS[name] && TRACKS[name].member ? name : 'free';
    const t = TRACKS[pick], member = pick !== 'free', panel = view.querySelector('[data-panel="welcome"]');
    panel.querySelector('h1').textContent = member ? t.title : freeTitle;
    panel.querySelector('.g-line').textContent = member ? t.line : freeLine;
    $('g-free-line').hidden = member;
    $('g-member-line').hidden = !member;
    $('g-start').hidden = member;
    $('g-signin').hidden = true;
    if (!member) return;
    $('g-member-line').textContent = 'Checking your membership…';
    const asked = pick, still = () => pick === asked && place === 'garden' && !view.hidden;
    fetch('/api/member/session', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).then(me => {
      if (!still()) return;
      if (!me.member) { $('g-member-line').textContent = 'This is a member recording.'; $('g-signin').hidden = false; return; }
      /* Both layers must be in private storage before the button appears. */
      const urls = memberAudio(asked);
      return Promise.all([urls.voice, urls.bed].map(u => fetch(u, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' }))).then(all => {
        if (!still()) return;
        const here = all.every(r => r.ok), adding = !here && all.every(r => r.ok || r.status === 404);
        if (!here && !adding) throw new Error('Not checked');
        $('g-member-line').textContent = here ? 'Member recording, ' + t.length + ', with ' + t.background : 'This recording is still being added. Please try again later.';
        $('g-start').hidden = !here;
      });
    }).catch(() => { if (still()) { $('g-member-line').textContent = 'Your membership couldn’t be checked right now. Refresh to try again.'; $('g-signin').hidden = false; } });
  }
  const memberAudio = name => ({ voice: '/api/member/audio/' + name + '/voice', bed: '/api/member/audio/' + name + '/background_sound' });

  /* The living picture is shared: other pages borrow it, and it always goes back to the garden.
     calm holds it still while someone is following a guided step. */
  const frame = view.querySelector('.g-frame'), stage = frame.parentNode;
  function visit(host, calm) {
    const home = host || stage;
    if (frame.parentNode !== home) home.prepend(frame);
    if (host) host.classList.toggle('n-calm', !!calm);
    ripple.rest(!!calm);
  }

  function show(where, moveFocus, wanted) {
    visit(null);
    const arriving = where === 'garden' && place !== 'garden' || view.hidden;
    if (state === 'playing') stopBreak();
    place = where;
    view.hidden = false;
    view.dataset.place = where;
    body.dataset.garden = where;
    body.classList.add('garden-on');
    $('g-wander').hidden = where !== 'home';
    document.querySelectorAll('[data-garden-nav]').forEach(n => { n.hidden = n.dataset.gardenNav !== where; });
    document.title = where === 'home' ? 'Unwind ADHD | Less overwhelm. More momentum.' : document.title;
    if (where === 'garden') { nameTab(wanted); offer(wanted); chooseTrack('free'); if (!gardenSound) useBed(TRACKS.free.bed); voice.preload = 'metadata'; water.preload = 'metadata'; }
    view.classList.remove('g-arrive');
    if (arriving && moveFocus) { void view.offsetWidth; view.classList.add('g-arrive'); }
    ripple.update();
    setState('welcome', false);
    if (moveFocus) requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      const h = view.querySelector('[data-panel]:not([hidden]) h1');
      if (h) h.focus({ preventScroll: true });
    });
  }

  function leave() {
    if (state === 'playing') stopBreak();
    setGardenSound(false);
    setState('welcome', false);
    view.hidden = true;
    ripple.update();
    body.classList.remove('garden-on');
    delete body.dataset.garden;
    document.querySelectorAll('[data-garden-nav]').forEach(n => { n.hidden = n.dataset.gardenNav !== 'home'; });
  }

  /* ---------- Garden sound (outside a break) ---------- */
  function setGardenSound(onNow) {
    gardenSound = onNow;
    if (onNow) {
      wakeSound();
      breakWater = true;
      useBed(GARDEN_WATER);
      water.loop = true; water.playbackRate = 1;   // the recording fades in and out, so it repeats gently
      if (water.ended) water.currentTime = 0;
      water.play().catch(err => { if (err.name !== 'AbortError') { gardenSound = false; paintSound(); } });
    } else water.pause();
    paintSound();
  }
  function paintSound() {
    $('g-sound').setAttribute('aria-checked', String(gardenSound));
    $('g-sound-state').textContent = gardenSound ? ' on' : ' off';
  }

  /* ---------- Little break ---------- */
  const say = text => { $('g-status').textContent = text; };
  const clock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function chooseTrack(name, urls) {
    const next = urls || TRACKS[name];
    if (track !== name || urls) {
      voice.pause();
      track = name;
      voice.crossOrigin = urls ? 'anonymous' : null;
      voice.src = next.voice;
      $('g-bed-name').textContent = TRACKS[name].label;
      $('g-water-level').setAttribute('aria-label', TRACKS[name].label + ' volume');
      paintTime();
    }
    return next;
  }
  /* One background element for everything, so two backgrounds can never play together. */
  function useBed(src, member) {
    if (bedSrc === src) return;
    water.pause();
    bedSrc = src; bedFailed = false;
    water.crossOrigin = member ? 'anonymous' : null;
    water.src = src;
  }
  function playVoice() {
    wantsVoice = true;
    const mine = ++run;
    voice.play().catch(err => {
      if (err.name === 'AbortError' || mine !== run) return;
      pauseBreak();
      say(TRACKS[track].member ? 'The recording didn’t load. Check your connection, or sign in again.' : 'The recording didn’t load. Check your connection, then choose Resume.');
    });
  }
  /* ---------- Keeping voice and background together ----------
     Each pair was made to the same length on the same timeline. The voice leads; the background follows it and never repeats. */
  const bedWanted = () => state === 'playing' && wantsVoice && breakWater && !bedFailed;
  let lastNudge = 0, stalled = false;
  function alignBed(tolerance) {
    if (water.readyState < 1 || water.seeking || voice.seeking) return;
    const t = voice.currentTime;
    if (Math.abs(water.currentTime - t) <= tolerance || t >= water.duration - .2) return;
    lastNudge = performance.now();
    water.currentTime = t;
  }
  function playBreakWater() {
    if (!breakWater) return;
    water.loop = false;
    bedFailed = false;
    if (water.error) water.load();
    alignBed(.08);
    const src = bedSrc;
    water.play().catch(err => { if (err.name !== 'AbortError' && src === bedSrc && state === 'playing') { bedFailed = true; paintLayers(); if (err.name !== 'NotAllowedError') say('The background sound didn’t load. The recording will keep playing.'); } });
  }
  water.addEventListener('playing', () => { if (bedWanted() && performance.now() - lastNudge > 1000) alignBed(.08); });
  voice.addEventListener('seeked', () => { if (state === 'playing') alignBed(.08); });
  voice.addEventListener('timeupdate', () => {
    if (!bedWanted() || voice.paused || voice.ended || water.ended) return;
    const settled = performance.now() - lastNudge > 2000;
    if (water.paused) { if (settled && voice.duration - voice.currentTime > 1) { lastNudge = performance.now(); playBreakWater(); } return; }   // a call or another app stopped it
    if (water.readyState < 3 || water.seeking) return;
    /* Small gaps close by easing the background's speed a little, which can't be heard; only a big gap needs a jump. */
    const gap = voice.currentTime - water.currentTime;
    if (Math.abs(gap) > 1) { water.playbackRate = 1; if (settled) alignBed(1); }
    else if (Math.abs(gap) > .1) water.playbackRate = gap > 0 ? 1.04 : .96;
    else if (water.playbackRate !== 1 && Math.abs(gap) < .04) water.playbackRate = 1;
  });

  function startBreak(name, urls) {
    const pair = chooseTrack(name, urls);
    useBed(pair.bed, !!urls);
    $('g-playing-title').textContent = TRACKS[name].title;
    /* Voice and background keep whatever on/off and volume the visitor chose last. */
    wakeSound();
    if (voice.error) voice.load();
    if (water.error) water.load();
    if (voice.currentTime) voice.currentTime = 0;
    water.loop = false; water.playbackRate = 1;
    if (water.currentTime) water.currentTime = 0;
    say('');
    state = 'playing';
    playVoice(); playBreakWater();   // both inside the visitor's tap, which phones require
    paintLayers(); paintTime(); paintTransport(); lockScreen(true);
    setState('playing', true);
  }
  /* Member recordings play only from addresses the server protects. Without them nothing plays. */
  function playMember(name, urls) {
    const t = TRACKS[name];
    if (!t || !t.member || !urls || !urls.voice || !urls.bed || view.hidden || place !== 'garden') return false;
    if (state === 'playing') stopBreak();
    startBreak(name, { voice: urls.voice, bed: urls.bed });
    return true;
  }
  function pauseBreak() { wantsVoice = false; voice.pause(); water.pause(); paintTransport(); }
  function resumeBreak() { wakeSound(); say(''); if (voice.error) voice.load(); playVoice(); playBreakWater(); paintLayers(); paintTransport(); }
  /* Stops both layers. The garden's own water returns only if the visitor had it on beforehand. */
  function stopBreak() {
    wantsVoice = false; run++;
    voice.pause(); water.pause();
    state = 'ending';
    lockScreen(false);
    if (gardenSound && breakWater) setGardenSound(true); else { gardenSound = false; paintSound(); }
  }
  function finishBreak() { stopBreak(); setState('done', true); }
  /* Lock screen and headphone buttons control the pair, not one layer. */
  function lockScreen(on) {
    const m = navigator.mediaSession; if (!m) return;
    try { m.metadata = on && window.MediaMetadata ? new MediaMetadata({ title: TRACKS[track].title, artist: 'Unwind ADHD' }) : null; } catch {}
    const acts = { play: () => { if (state === 'playing' && !wantsVoice) resumeBreak(); }, pause: () => { if (state === 'playing') pauseBreak(); }, seekto: e => { if (state === 'playing') voice.currentTime = e.seekTime; } };
    Object.keys(acts).forEach(k => { try { m.setActionHandler(k, on ? acts[k] : null); } catch {} });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sound && sound.state !== 'running' && (wantsVoice || gardenSound)) sound.resume().catch(() => {}); });

  function paintTransport() {
    $('g-pause-label').textContent = wantsVoice ? 'Pause' : 'Resume';
    $('g-icon-pause').toggleAttribute('hidden', !wantsVoice);
    $('g-icon-play').toggleAttribute('hidden', wantsVoice);
  }
  let seeking = false;   // a finger or key is choosing a new place
  function paintTime() {
    const d = voice.duration, t = voice.currentTime, known = Number.isFinite(d) && d > 0;
    $('g-elapsed').textContent = clock(t);
    $('g-length').textContent = known ? clock(d) : '';
    const seek = $('g-seek');
    seek.disabled = !known;
    if (!seeking) {
      seek.max = known ? Math.floor(d) : 1; seek.value = known ? Math.min(t, d) : 0;
      seek.style.setProperty('--level', (known ? Math.min(100, t / d * 100) : 0) + '%');
      seek.setAttribute('aria-valuetext', known ? clock(t) + ' of ' + clock(d) : 'Loading');
    }
    if (known && track === 'free') $('g-free-length').textContent = clock(d);
  }
  function paintLayers() {
    [['voice', voiceOn], ['water', breakWater && !bedFailed]].forEach(([name, isOn]) => {
      $('g-' + name).setAttribute('aria-checked', String(isOn));
      $('g-' + name + '-state').textContent = isOn ? ' on' : ' off';
      $('g-' + name + '-level').classList.toggle('g-off', !isOn);
    });
  }

  voice.addEventListener('timeupdate', paintTime);
  voice.addEventListener('loadedmetadata', paintTime);
  voice.addEventListener('ended', () => { if (state === 'playing') finishBreak(); });
  /* If the voice has to wait for the connection, the background waits with it. */
  voice.addEventListener('waiting', () => { if (state === 'playing' && wantsVoice) { say('Loading…'); if (voice.currentTime > .3) { stalled = true; water.pause(); } } });
  voice.addEventListener('playing', () => { if ($('g-status').textContent === 'Loading…') say(''); if (stalled) { stalled = false; if (bedWanted()) playBreakWater(); } });
  /* Headphone buttons, calls and lock screens can pause or resume the voice without our button. */
  voice.addEventListener('pause', () => { if (state === 'playing' && wantsVoice && !voice.ended) pauseBreak(); });
  voice.addEventListener('play', () => { if (state !== 'playing') return; if (!wantsVoice) { wantsVoice = true; playBreakWater(); } paintTransport(); });

  /* ---------- Still mode ---------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const saved = () => { try { return JSON.parse(localStorage.getItem(STILL_KEY)); } catch { return null; } };
  const motion = on => { ripple.move(on); UnwindPaths.move(on); };
  function paintStill() {
    const choice = saved(), still = typeof choice === 'boolean' ? choice : reduced.matches;
    root.classList.toggle('g-still', still);
    motion(!still);
    paintSwitches(still);
  }
  const switches = document.querySelectorAll('[data-still]');
  function paintSwitches(still) { switches.forEach(b => { b.setAttribute('aria-checked', String(still)); b.querySelector('[data-still-state]').textContent = still ? ' on' : ''; }); }
  switches.forEach(b => b.addEventListener('click', () => {
    const next = !root.classList.contains('g-still');
    try { localStorage.setItem(STILL_KEY, JSON.stringify(next)); paintStill(); }
    catch { root.classList.toggle('g-still', next); motion(!next); paintSwitches(next); }
  }));
  /* Asking the device for less motion is the newer choice, so it replaces an earlier "Still mode off" here. */
  reduced.addEventListener?.('change', () => { if (reduced.matches && saved() === false) try { localStorage.removeItem(STILL_KEY); } catch {} paintStill(); });

  /* ---------- Controls ---------- */
  $('g-sound').addEventListener('click', () => setGardenSound(!gardenSound));
  const play = name => TRACKS[name].member ? playMember(name, memberAudio(name)) : startBreak(name);
  $('g-start').addEventListener('click', () => play(pick));
  $('g-welcome').addEventListener('click', () => startBreak('welcome'));
  $('g-again').addEventListener('click', () => play(track));
  $('g-linger').addEventListener('click', () => setState('linger', true));
  $('g-stay').addEventListener('click', () => setState('linger', true));
  $('g-controls').addEventListener('click', () => setState('welcome', true));
  $('g-pause').addEventListener('click', () => wantsVoice ? pauseBreak() : resumeBreak());
  $('g-end').addEventListener('click', finishBreak);
  function setVoice(isOn) { voiceOn = isOn; wakeSound(); paintLayers(); }
  function setWater(isOn) {
    breakWater = isOn;
    if (!isOn) water.pause(); else if (wantsVoice) { wakeSound(); playBreakWater(); }
    paintLayers();
  }
  $('g-voice').addEventListener('click', () => setVoice(!voiceOn));
  $('g-water').addEventListener('click', () => setWater(!breakWater || bedFailed));
  [['voice', 100], ['water', 50]].forEach(([name, normal]) => {
    const slider = $('g-' + name + '-level');
    const move = () => { levels[name] = slider.value / normal; slider.style.setProperty('--level', slider.value + '%'); applyLevels(); };
    slider.addEventListener('input', move); move();
    /* Moving a slider always does something: it also switches its sound back on. */
    slider.addEventListener('input', () => { if (state !== 'playing') return; if (name === 'voice' ? !voiceOn : !breakWater || bedFailed) (name === 'voice' ? setVoice : setWater)(true); });
    /* iPhone allows sound to start when the finger lifts, not while it drags. */
    slider.addEventListener('change', () => { if (state === 'playing' && name === 'water' && wantsVoice && water.paused) setWater(true); });
  });
  /* Moving the bar moves the voice; the background follows to the same place. */
  const seekBar = $('g-seek');
  seekBar.addEventListener('input', () => { seeking = true; $('g-elapsed').textContent = clock(seekBar.value); seekBar.style.setProperty('--level', seekBar.value / seekBar.max * 100 + '%'); seekBar.setAttribute('aria-valuetext', clock(seekBar.value) + ' of ' + clock(seekBar.max)); });
  seekBar.addEventListener('change', () => {
    seeking = false;
    if (state !== 'playing' || !Number.isFinite(voice.duration)) return paintTime();
    voice.currentTime = Math.min(Number(seekBar.value), Math.max(0, voice.duration - .5));
    if (bedWanted()) playBreakWater();
    paintTime();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !view.hidden && state === 'linger') setState('welcome', true); });

  /* ---------- Moving water and leaves ----------
     Draws only the pond and chosen leaves, over the still picture. motion-map.webp says what may move:
     red is water, green is how far a leaf can sway: nothing at the stem, most at the tip.
     Flamingos, lily pads, orchids and stones are outside the map, so they can't move. */
  const VERTEX = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FRAGMENT = `
    precision highp float;
    varying vec2 uv; uniform sampler2D scene, map; uniform float t;
    const vec2 SIZE = vec2(1585., 992.);
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec3 m = texture2D(map, uv).rgb; vec2 px = uv * SIZE;
      float water = m.r, leaf = m.g;
      if (water + leaf < .012) { gl_FragColor = vec4(0.); return; }
      vec3 c; float a;
      if (water >= leaf) {
        float near = clamp((px.y - 600.) / 392., 0., 1.);          // 0 at the far bank, 1 closest to us
        float y = pow(near, .72) * 46.;                              // ripples widen as they come nearer
        float drift = noise(vec2(px.x * .010 + t * .38, y * .30 - t * .8)) * 6.28;
        float w = sin(y * 1.9 - t * 2.9 + drift) * .60 + sin(y * .85 - t * 1.8 + px.x * .012) * .70 + sin(y * 3.7 - t * 3.9 - px.x * .02) * .22;
        float reach = mix(5., 21., near) * water;
        c = texture2D(scene, uv + vec2(w * reach, cos(y * 1.3 - t * 2.2 + drift) * reach * .30) / SIZE).rgb;
        // broad swells roll toward us, thin crests race across them
        float swell = sin(y * .62 - t * 1.5 + noise(vec2(px.x * .006, t * .25)) * 5.);
        vec2 q = vec2((px.x - t * 62.) * mix(.018, .008, near), y * 1.15 - t * 1.35);
        float crest = smoothstep(.55, .80, noise(q) * .62 + noise(q * vec2(2.3, 2.1) + vec2(t * .35, 7.)) * .38);
        float light = max(c.r, max(c.g, c.b));
        // reflections brighten as a crest passes and dim between; dark water gets a moonlit line
        float bank = smoothstep(0., .06, near), lit = smoothstep(.10, .5, light);
        c *= 1. + lit * (crest * 1.25 + swell * .30 - .30);
        c += crest * bank * (1. + .35 * swell) * mix(vec3(.080, .165, .215), vec3(.140, .110, .225), noise(vec2(px.x * .004, 3.)));
        a = smoothstep(0., .5, water);
      } else {
        float ph = px.x * .0052 + px.y * .0034;                         // one breeze, crossing the garden
        float gust = .72 + .28 * sin(t * .43 + ph) * sin(t * .27 + ph * 1.7);  // the breeze comes and goes
        float s = sin(t * 1.45 + ph) * .70 + sin(t * 2.35 + ph * 2.6) * .34;
        float flutter = (noise(px * .013 + vec2(t * 1.25, t * .4)) - .5) * 1.2;      // each leaf slightly its own way
        vec2 d = vec2(s * gust + flutter * .40, s * .45 * gust + flutter * .45) * 19. * leaf;
        c = texture2D(scene, uv + d / SIZE).rgb;
        a = smoothstep(.012, .06, leaf);
      }
      gl_FragColor = vec4(min(c, 1.) * a, a);
    }`;
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'assets/garden/' + src; });

  function livelyPainter(canvas) {
    canvas.width = 1585; canvas.height = 992;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    let time = null;
    const files = ['midnight-garden.webp', 'motion-map.webp'];
    function ready(images) {
      const program = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Garden motion: ' + gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      images.forEach((image, n) => {
        gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
        gl.uniform1i(gl.getUniformLocation(program, n ? 'map' : 'scene'), n);
      });
      time = gl.getUniformLocation(program, 't');
      gl.enable(gl.SCISSOR_TEST);
    }
    function paint(t) {
      /* Only the part on screen is drawn: a phone shows about a third of the picture. */
      const box = canvas.getBoundingClientRect(), frame = canvas.parentNode.parentNode.getBoundingClientRect(), k = canvas.width / box.width;
      const x = Math.max(0, Math.floor((frame.left - box.left) * k)), y = Math.max(0, Math.floor((box.bottom - frame.bottom) * k));
      gl.scissor(x, y, Math.ceil(frame.width * k) + 1, Math.ceil(frame.height * k) + 1);
      gl.uniform1f(time, t % 3600); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return { files, ready, paint };
  }

  /* For the rare browser without WebGL: the pond still ripples, the leaves stay still. */
  function simplePainter(canvas) {
    const W = canvas.width = 1585, H = canvas.height = 396, TOP = 596, ROW = 2, out = canvas.getContext('2d');
    canvas.classList.add('g-pond-only');
    const work = document.createElement('canvas'); work.width = W; work.height = H;
    const pond = work.getContext('2d', { alpha: false });
    let scene, mask, glints;
    return {
      files: ['midnight-garden.webp', 'water-mask.webp', 'shimmer-1.webp', 'shimmer-2.webp', 'shimmer-3.webp'],
      ready(images) { [scene, mask, ...glints] = images; },
      paint(t) {
        pond.globalAlpha = 1; pond.drawImage(scene, 0, TOP, W, H, 0, 0, W, H);
        glints.forEach((g, i) => { pond.globalAlpha = Math.max(0, .42 + .48 * Math.sin(t * (1.05 + i * .23) + i * 2.1)); pond.drawImage(g, 0, 0); });
        out.globalCompositeOperation = 'source-over'; out.clearRect(0, 0, W, H);
        for (let y = 0; y < H; y += ROW) out.drawImage(work, 0, y, W, ROW, (4 + 12 * y / H) * (Math.sin(y * .17 - t * 2.4) * .65 + Math.sin(y * .061 + t * 1.05) * .55), y, W, ROW);
        out.globalCompositeOperation = 'destination-in'; out.drawImage(mask, 0, 0);
      }
    };
  }

  const ripple = (() => {
    const canvas = $('g-ripple');
    let painter = null, images = null, set = false, frame = 0, last = 0, onScreen = true, wanted = false, calm = false, broken = false;
    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return;   // about 30 pictures a second is plenty for slow water
      last = now; painter.paint(now / 1000);
    }
    function halt() { if (frame) { cancelAnimationFrame(frame); frame = 0; } }
    function update() {
      const go = wanted && !calm && onScreen && !canvas.closest('[hidden]') && !broken;
      if (!go) return halt();
      if (!painter) {
        painter = livelyPainter(canvas) || simplePainter(canvas);
        Promise.all(painter.files.map(load)).then(loaded => { images = loaded; painter.ready(images); set = true; canvas.classList.add('g-moving'); update(); })
          .catch(err => { broken = true; console.warn(err); });   // the picture simply stays still
      }
      if (set && !frame) frame = requestAnimationFrame(draw);
    }
    /* Phones can reclaim graphics memory while the page is in the background. */
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); set = false; canvas.classList.remove('g-moving'); halt(); });
    canvas.addEventListener('webglcontextrestored', () => { if (!images) return; painter.ready(images); set = true; canvas.classList.add('g-moving'); update(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(e => { onScreen = e[e.length - 1].isIntersecting; update(); }).observe(canvas.parentNode);
    return { move(on) { wanted = on; update(); }, rest(on) { calm = on; update(); }, update, get moving() { return !!frame; } };
  })();

  paintStill(); paintSound();
  return { show, leave, visit, addSessions, playMember, audio: { voice, water, gains, levels }, ripple };
})();
