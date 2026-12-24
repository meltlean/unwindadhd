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
    window.gtag('config', id, {send_page_view:false, page_location: location.origin + location.pathname, page_referrer: '', allow_google_signals:false, allow_ad_personalization_signals:false});
    window.gtag('event','page_view',{page_location:location.origin + location.pathname,page_referrer:'',page_title:'Unwind ADHD'});
  }

  /* Aggregate activity only. Never report selected feelings, route hashes, session titles or input. */
  function track(name) { if (typeof window.gtag === 'function') window.gtag('event', name, {page_location:location.origin + location.pathname,page_referrer:'',page_title:'Unwind ADHD'}); }
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.choice')) track('guide_open');
    var a = e.target.closest && e.target.closest('[data-unlock]');
    if (a && /^https:/i.test(a.getAttribute('href') || '')) track('begin_checkout');
  });
  document.addEventListener('play', function (e) {
    var t = e.target;
    if (!t || t.id === 'background-audio') return;
    track(t.closest && t.closest('.s-card.paid') ? 'library_preview_play' : 'session_play');
  }, true);
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.name === 'reset-kit' && !e.defaultPrevented) track('generate_lead');
  });

  function askFirst(onYes) {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Analytics choice');
    bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:50;max-width:620px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:16px 18px;border-radius:18px;background:#221c58;color:#f3f1ff;border:1px solid rgba(255,255,255,.18);box-shadow:0 10px 40px rgba(0,0,0,.45);font:15px/1.5 Inter,system-ui,sans-serif';
    var msg = document.createElement('p');
    msg.style.cssText = 'margin:0;flex:1 1 260px';
    msg.appendChild(document.createTextNode('Can we use analytics cookies to understand how the site is used? '));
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
      // Analytics and any optional scripts require an affirmative consent choice.
      var choice = remembered();
      if (choice === 'yes') run();
      else if (choice !== 'no') askFirst(run);
    })
    .catch(function () { /* No settings file yet: nothing to load. */ });
})();
