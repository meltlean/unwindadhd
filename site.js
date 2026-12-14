/* Unwind ADHD: loads Google Analytics and any extra scripts on every page.
   You don't need to edit this file. Change the settings in your editor at
   unwindadhd.com/admin → Site content → Site settings.
   Any new page you add only needs this line before </body>:
   <script src='site.js' defer></script>                                   */
(function () {
  var CONSENT_KEY = 'unwind.analytics.consent';
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var settingsUrl = new URL('content/settings.json', here).href;

  function remembered() { try { return localStorage.getItem(CONSENT_KEY); } catch (e) { return null; } }
  function remember(v) { try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} }

  /* Adds pasted code (script tags, meta tags, noscript…) to the page so that scripts actually run. */
  function addSnippet(html, where) {
    if (!html || !String(html).trim()) return;
    var t = document.createElement('template');
    t.innerHTML = html;
    Array.prototype.slice.call(t.content.childNodes).forEach(function (n) {
      if (n.nodeName === 'SCRIPT') {
        var s = document.createElement('script');
        Array.prototype.slice.call(n.attributes).forEach(function (a) { s.setAttribute(a.name, a.value); });
        s.text = n.textContent;
        where.appendChild(s);
      } else {
        where.appendChild(n);
      }
    });
  }

  function loadGoogleAnalytics(id) {
    id = String(id || '').trim();
    if (!/^G-[A-Z0-9]{4,}$/i.test(id)) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }

  /* Sends helpful events to Google Analytics once it's running: which homepage choice people tap and which sessions they play. */
  function track(name, params) { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); }
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.choice');
    if (c) track('homepage_choice', { choice: (c.querySelector('strong') || c).textContent.trim() });
  });
  window.addEventListener('hashchange', function () {
    var space = location.hash.slice(1);
    if (space) track('open_space', { space: space });
  });
  document.addEventListener('play', function (e) {
    var t = e.target;
    if (!t || t.id === 'background-audio') { track('background_sound_play', {}); return; }
    var card = t.closest && t.closest('.s-card, .media-panel, .track-list li, .card, .track');
    var h = card && card.querySelector('h2, h3, strong');
    var title = h ? h.textContent.trim() : (t.getAttribute('aria-label') || 'audio');
    track(card && card.classList.contains('paid') ? 'library_preview_play' : 'session_play', { session_title: title });
  }, true);
  document.addEventListener('unwind:event', function (e) { if (e.detail && e.detail.name) track(e.detail.name, e.detail.params); });
  document.addEventListener('ended', function (e) {
    var card = e.target && e.target.closest && e.target.closest('.s-card.paid');
    if (!card) return;
    var h = card.querySelector('h3');
    track('library_preview_complete', { session_title: h ? h.textContent.trim() : 'audio' });
  }, true);
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-unlock]');
    if (!a) return;
    var card = a.closest('.s-card'); var h = card && card.querySelector('h3');
    track(/^https:/i.test(a.getAttribute('href') || '') ? 'begin_checkout' : 'library_updates_click', { session_title: h ? h.textContent.trim() : 'all' });
  }, true);
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.name === 'reset-kit') track('generate_lead', { form: 'reset-kit' });
  }, true);

  function askFirst(onYes) {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Analytics choice');
    bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:50;max-width:620px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:16px 18px;border-radius:18px;background:#221c58;color:#f3f1ff;border:1px solid rgba(255,255,255,.18);box-shadow:0 10px 40px rgba(0,0,0,.45);font:15px/1.5 Inter,system-ui,sans-serif';
    var msg = document.createElement('p');
    msg.style.cssText = 'margin:0;flex:1 1 260px';
    msg.appendChild(document.createTextNode('Can we use analytics cookies to see which sessions help most? '));
    var more = document.createElement('a');
    more.href = new URL('privacy.html#cookies', here).href;
    more.textContent = 'Privacy';
    more.style.color = '#dcd5ff';
    msg.appendChild(more);
    var btns = document.createElement('div');
    btns.style.cssText = 'display:flex;gap:8px';
    function button(label, primary, value) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'min-height:44px;padding:0 18px;border-radius:999px;cursor:pointer;font:600 15px Inter,system-ui,sans-serif;border:1px solid rgba(255,255,255,.25);' + (primary ? 'background:#dcd5ff;color:#1d1650' : 'background:transparent;color:#f3f1ff');
      b.onclick = function () { remember(value); bar.remove(); if (value === 'yes') onYes(); };
      return b;
    }
    btns.appendChild(button('No thanks', false, 'no'));
    btns.appendChild(button('Yes, that’s fine', true, 'yes'));
    bar.appendChild(msg);
    bar.appendChild(btns);
    document.body.appendChild(bar);
  }

  fetch(settingsUrl, { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (cfg) {
      cfg = cfg || {};
      var hasAnything = cfg.ga_id || cfg.head_scripts || cfg.body_scripts;
      if (!hasAnything) return;
      function run() {
        loadGoogleAnalytics(cfg.ga_id);
        addSnippet(cfg.head_scripts, document.head);
        addSnippet(cfg.body_scripts, document.body);
      }
      if (!cfg.consent_banner) return run();
      var choice = remembered();
      if (choice === 'yes') run();
      else if (choice !== 'no') askFirst(run);
    })
    .catch(function () { /* No settings file yet: nothing to load. */ });
})();
