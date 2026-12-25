/* Midnight garden: homepage scene, garden welcome, guided little break and linger state.
   index.html's router calls UnwindGarden.show('home' | 'garden', moveFocus) and UnwindGarden.leave().
   Voice and water are separate recordings. Nothing plays until the visitor asks for it. */
window.UnwindGarden = (function () {
  'use strict';
  const VOICE_SRC = 'assets/garden/garden-welcome-voice-review.m4a';
  const WATER_SRC = 'assets/garden/garden-water-bed-review.m4a';
  const STILL_KEY = 'unwind-still';
  const $ = id => document.getElementById(id);
  const view = $('garden-view'), body = document.body, root = document.documentElement;

  /* Kept out of the page on purpose, so the site-wide "one player at a time" rule doesn't mute the water. */
  const voice = new Audio(), water = new Audio();
  voice.preload = 'none'; water.preload = 'none';
  voice.src = VOICE_SRC; water.src = WATER_SRC;

  let place = 'home', state = 'welcome';
  let gardenSound = false;   // the visitor switched the garden's water on themselves
  let breakWater = true;     // the water layer during a break
  let wantsVoice = false;    // the break should be playing, not paused

  /* ---------- Garden states ---------- */
  function setState(next, focus) {
    state = next;
    view.dataset.state = next;
    view.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== (place === 'home' ? 'home' : next); });
    if (!focus) return;
    const target = next === 'playing' ? $('g-pause') : next === 'linger' ? $('g-controls') : view.querySelector('[data-panel]:not([hidden]) h1');
    if (target) target.focus({ preventScroll: true });
  }

  function show(where, moveFocus) {
    const arriving = where === 'garden' && place !== 'garden' || view.hidden;
    if (state === 'playing') stopBreak();
    place = where;
    view.hidden = false;
    view.dataset.place = where;
    body.dataset.garden = where;
    body.classList.add('garden-on');
    $('g-wander').hidden = where !== 'home';
    document.querySelectorAll('[data-garden-nav]').forEach(n => { n.hidden = n.dataset.gardenNav !== where; });
    document.title = where === 'home' ? 'Unwind ADHD | Less overwhelm. More momentum.' : 'Take a little break | Unwind ADHD';
    if (where === 'garden') { voice.preload = 'metadata'; water.preload = 'metadata'; }
    view.classList.remove('g-arrive');
    if (arriving && moveFocus) { void view.offsetWidth; view.classList.add('g-arrive'); }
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
    body.classList.remove('garden-on');
    delete body.dataset.garden;
  }

  /* ---------- Garden sound (outside a break) ---------- */
  function setGardenSound(onNow) {
    gardenSound = onNow;
    if (onNow) {
      water.loop = true;   // the recording fades in and out, so it repeats gently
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

  function playVoice() {
    wantsVoice = true;
    voice.play().catch(err => {
      if (err.name === 'AbortError') return;
      pauseBreak();
      say('The recording didn’t load. Check your connection, then choose Resume.');
    });
  }
  function playBreakWater() {
    if (!breakWater) return;
    if (!gardenSound) { water.loop = false; if (Math.abs(water.currentTime - voice.currentTime) > .5) water.currentTime = voice.currentTime; }
    water.play().catch(err => { if (err.name !== 'AbortError') { breakWater = false; paintLayers(); } });
  }
  function startBreak() {
    breakWater = true;
    voice.muted = false;
    if (voice.error) voice.load();
    if (water.error) water.load();
    if (voice.currentTime) voice.currentTime = 0;
    if (!gardenSound && water.currentTime) water.currentTime = 0;
    say('');
    playVoice(); playBreakWater();   // both inside the visitor's tap, which phones require
    paintLayers(); paintTime(); paintTransport();
    setState('playing', true);
  }
  function pauseBreak() { wantsVoice = false; voice.pause(); water.pause(); paintTransport(); }
  function resumeBreak() { say(''); if (voice.error) voice.load(); playVoice(); playBreakWater(); paintTransport(); }
  /* Stops the voice. The water carries on only if the visitor had the garden sound on beforehand. */
  function stopBreak() {
    wantsVoice = false;
    voice.pause();
    state = 'ending';
    if (gardenSound && breakWater) { water.loop = true; if (water.paused) water.play().catch(() => {}); }
    else { water.pause(); gardenSound = false; }
    paintSound();
  }
  function finishBreak() { stopBreak(); setState('done', true); }

  function paintTransport() {
    $('g-pause-label').textContent = wantsVoice ? 'Pause' : 'Resume';
    $('g-icon-pause').toggleAttribute('hidden', !wantsVoice);
    $('g-icon-play').toggleAttribute('hidden', wantsVoice);
  }
  function paintTime() {
    const d = voice.duration, t = voice.currentTime, known = Number.isFinite(d) && d > 0;
    $('g-elapsed').textContent = clock(t);
    $('g-length').textContent = known ? clock(d) : '';
    $('g-progress').style.transform = 'scaleX(' + (known ? Math.min(1, t / d) : 0) + ')';
  }
  function paintLayers() {
    [['voice', !voice.muted], ['water', breakWater]].forEach(([name, isOn]) => {
      $('g-' + name).setAttribute('aria-checked', String(isOn));
      $('g-' + name + '-state').textContent = isOn ? ' on' : ' off';
      $('g-' + name + '-level').disabled = !isOn;
    });
  }

  voice.addEventListener('timeupdate', paintTime);
  voice.addEventListener('loadedmetadata', paintTime);
  voice.addEventListener('ended', () => { if (state === 'playing') finishBreak(); });
  voice.addEventListener('waiting', () => { if (state === 'playing' && wantsVoice) say('Loading…'); });
  voice.addEventListener('playing', () => { say(''); });
  /* Headphone buttons, calls and lock screens can pause or resume the voice without our button. */
  voice.addEventListener('pause', () => { if (state === 'playing' && wantsVoice && !voice.ended) pauseBreak(); });
  voice.addEventListener('play', () => { if (state !== 'playing') return; if (!wantsVoice) { wantsVoice = true; playBreakWater(); } paintTransport(); });

  /* ---------- Still mode ---------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const saved = () => { try { return JSON.parse(localStorage.getItem(STILL_KEY)); } catch { return null; } };
  function paintStill() {
    const choice = saved(), still = typeof choice === 'boolean' ? choice : reduced.matches;
    root.classList.toggle('g-still', still);
    $('g-still').setAttribute('aria-checked', String(still));
    $('g-still-state').textContent = still ? ' on' : '';
  }
  $('g-still').addEventListener('click', () => {
    const next = !root.classList.contains('g-still');
    try { localStorage.setItem(STILL_KEY, JSON.stringify(next)); paintStill(); }
    catch { root.classList.toggle('g-still', next); $('g-still').setAttribute('aria-checked', String(next)); $('g-still-state').textContent = next ? ' on' : ''; }
  });
  reduced.addEventListener?.('change', paintStill);

  /* ---------- Controls ---------- */
  $('g-sound').addEventListener('click', () => setGardenSound(!gardenSound));
  $('g-start').addEventListener('click', startBreak);
  $('g-linger').addEventListener('click', () => setState('linger', true));
  $('g-stay').addEventListener('click', () => setState('linger', true));
  $('g-controls').addEventListener('click', () => setState('welcome', true));
  $('g-pause').addEventListener('click', () => wantsVoice ? pauseBreak() : resumeBreak());
  $('g-end').addEventListener('click', finishBreak);
  $('g-voice').addEventListener('click', () => { voice.muted = !voice.muted; paintLayers(); });
  $('g-water').addEventListener('click', () => {
    breakWater = !breakWater;
    if (!breakWater) water.pause(); else if (wantsVoice) playBreakWater();
    paintLayers();
  });
  $('g-voice-level').addEventListener('input', e => { voice.volume = e.target.value / 100; });
  $('g-water-level').addEventListener('input', e => { water.volume = e.target.value / 100; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !view.hidden && state === 'linger') setState('welcome', true); });

  /* iPhone and iPad fix media volume to the side buttons, so the sliders are hidden there. The on/off switches still work. */
  const probe = new Audio(); probe.volume = .5;
  if (probe.volume !== .5) view.querySelectorAll('.g-layer input').forEach(i => { i.hidden = true; });

  paintStill(); paintSound();
  return { show, leave, audio: { voice, water } };
})();
