/* Valix AI site behavior. Vanilla JS, no dependencies, no build step.
   Rules (redesign spec section 6):
   - Content is complete in the HTML; scripts only enhance it.
   - Each demonstration is one deterministic state machine with one timer,
     cancelled whenever the section leaves view or the tab is hidden.
   - prefers-reduced-motion shows final frames and is honored when it changes.
   - Dynamic text uses textContent, never innerHTML. */
(function () {
  'use strict';

  var doc = document;
  var $ = function (id) { return doc.getElementById(id); };
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = function () { return !!(motionQuery && motionQuery.matches); };
  var onMotionChange = [];
  if (motionQuery) {
    var fire = function () { onMotionChange.forEach(function (fn) { fn(reduced()); }); };
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', fire);
    else if (motionQuery.addListener) motionQuery.addListener(fire);
  }
  var onPageVisibility = [];
  doc.addEventListener('visibilitychange', function () {
    onPageVisibility.forEach(function (fn) { fn(!doc.hidden); });
  });

  var root = doc.documentElement;
  onMotionChange.push(function (r) { root.classList.toggle('motion', !r); });

  /* Observe an element; fn(isVisible) runs on every change. */
  function observe(el, fn, threshold) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    var min = threshold || 0.3;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { fn(e.isIntersecting && e.intersectionRatio >= min - 0.01); });
    }, { threshold: [0, min, 1] }).observe(el);
  }

  /* ---------- Analytics: fixed, non-personal parameters only ---------- */
  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }
  window.valixTrack = track;
  doc.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-track]') : null;
    if (!el) return;
    var params = {};
    if (el.dataset.placement) params.placement = el.dataset.placement;
    if (el.dataset.intent) params.intent = el.dataset.intent;
    track(el.dataset.track, params);
  });

  var yearEl = $('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* Run fn once, the first time el is meaningfully on screen. */
  function once(el, fn, threshold) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } });
    }, { threshold: threshold || 0.3 });
    io.observe(el);
  }

  /* Count a number up from zero, for illustrative dashboard tiles. */
  function countUp(node) {
    var end = Number(node.getAttribute('data-count'));
    if (!isFinite(end) || reduced()) return;
    var t0 = null, DUR = 1100;
    function frame(t) {
      if (t0 === null) t0 = t;
      var k = Math.max(0, Math.min(1, (t - t0) / DUR));
      var eased = 1 - Math.pow(1 - k, 3);
      node.textContent = Math.round(end * eased).toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(frame); else node.textContent = end.toLocaleString('en-US');
    }
    node.textContent = '0';
    requestAnimationFrame(frame);
  }

  /* ---------- One-time reveals: [data-anim] gets .is-on when first seen ---------- */
  Array.prototype.forEach.call(doc.querySelectorAll('[data-anim]'), function (el) {
    once(el, function () {
      el.classList.add('is-on');
      Array.prototype.forEach.call(el.querySelectorAll('[data-count]'), countUp);
    }, 0.35);
  });

  /* ---------- Mobile menu ---------- */
  (function menu() {
    var header = doc.querySelector('.site-header');
    var toggle = doc.querySelector('.menu-toggle');
    var panel = $('mobile-menu');
    if (!header || !toggle || !panel) return;
    function set(open, returnFocus) {
      header.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (!open && returnFocus) toggle.focus();
    }
    toggle.addEventListener('click', function () { set(!header.classList.contains('open'), false); });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) set(false, false); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('open')) set(false, true);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1060 && header.classList.contains('open')) set(false, false);
    });
  })();

  /* ---------- Hero: finite illustrative sequence (about 4 s) ----------
     data-stage on the figure drives the illustration in CSS:
     0 monitoring, 1 detect, 2 investigate, 3 respond, 4 evidence (also the final frame). */
  (function hero() {
    var card = $('hero-flow');
    if (!card) return;
    var steps = card.querySelectorAll('.flow-steps li');
    var statusEl = $('hero-status');
    var ctrl = $('hero-ctrl'), toggle = $('hero-toggle'), actionEl = $('hero-action');
    // One 18-second cycle drives the orbit, the card and the status together.
    // Timings are presentation defaults, not product speed measurements.
    var CYCLE = 18000;
    var STATES = [
      { at: 0, stage: 0, current: -1, status: ['Protected', 'status-safe'], action: 'Watching 5 endpoints' },
      { at: 2000, stage: 1, current: 0, status: ['Detected', 'status-alert'], action: 'Unusual file changes in a shared folder' },
      { at: 5000, stage: 2, current: 1, status: ['Investigating', 'status-review'], action: 'Checking process and file activity' },
      { at: 9000, stage: 3, current: 2, status: ['Contained', 'status-done'], action: 'Process stopped and file quarantined' },
      { at: 13000, stage: 4, current: 4, status: ['Protected', 'status-safe'], action: 'Evidence recorded for your team' },
      { at: 17000, stage: 0, current: -1, status: ['Protected', 'status-safe'], action: 'Watching 5 endpoints' }
    ];
    var FINAL = STATES[4];
    var t = { elapsed: 0, since: 0, timer: null, running: false, userPaused: false, inView: false, started: false, cycles: 0 };

    function stateAt(ms) {
      var s = STATES[0];
      for (var k = 0; k < STATES.length; k++) if (ms >= STATES[k].at) s = STATES[k];
      return s;
    }
    function render(s) {
      if (card.getAttribute('data-stage') !== String(s.stage)) card.setAttribute('data-stage', String(s.stage));
      var done = s.current >= steps.length;
      Array.prototype.forEach.call(steps, function (li, n) {
        li.classList.toggle('is-done', n < s.current || done);
        li.classList.toggle('is-current', n === s.current && !done);
        li.classList.toggle('is-pending', n > s.current && !done);
      });
      if (statusEl.textContent !== s.status[0]) statusEl.textContent = s.status[0];
      statusEl.className = 'status ' + s.status[1];
      if (actionEl.textContent !== s.action) {
        actionEl.textContent = s.action;
        actionEl.classList.remove('swap'); void actionEl.offsetWidth; actionEl.classList.add('swap');
      }
    }
    function now() { return performance.now(); }
    function position() { return t.running ? t.elapsed + (now() - t.since) : t.elapsed; }
    // Timers can fire a fraction of a millisecond before their target, so one
    // position reading (with a small tolerance) drives both render and schedule.
    var EPS = 8;
    function schedule(pos) {
      clearTimeout(t.timer); t.timer = null;
      if (!t.running) return;
      var next = CYCLE;
      for (var k = 0; k < STATES.length; k++) if (STATES[k].at > pos) { next = STATES[k].at; break; }
      t.timer = setTimeout(tick, Math.max(0, next - pos));
    }
    function tick() {
      var pos = position() + EPS;
      if (pos >= CYCLE) { t.cycles += 1; t.elapsed = Math.max(0, pos - CYCLE - EPS); t.since = now(); pos = t.elapsed + EPS; card.setAttribute('data-cycle', String(t.cycles)); }
      render(stateAt(pos));
      schedule(pos);
    }
    function run() {
      if (t.running) return;
      t.running = true; t.since = now();
      card.classList.remove('paused');
      if (!t.started) {
        t.started = true;
        card.classList.add('pre'); void card.offsetWidth;
        requestAnimationFrame(function () { card.classList.remove('pre'); });
      }
      tick();
    }
    function halt() {
      if (!t.running) return;
      t.elapsed = position(); t.running = false;
      clearTimeout(t.timer); t.timer = null;
      card.classList.add('paused');
    }
    function canAuto() { return t.inView && !doc.hidden && !t.userPaused && !reduced(); }
    function reconcile() { if (canAuto()) run(); else halt(); syncButton(); }
    function syncButton() {
      var playing = t.running || (canAuto());
      toggle.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
      var word = playing ? 'Pause' : (t.userPaused ? 'Resume' : 'Play');
      toggle.setAttribute('aria-label', word + ' the example animation');
    }

    ctrl.hidden = false;
    toggle.addEventListener('click', function () {
      if (t.running) { t.userPaused = true; halt(); track('hero_pause', {}); }
      else {
        t.userPaused = false;
        if (reduced() || !t.inView || doc.hidden) { run(); } else reconcile();
        track('hero_resume', {});
      }
      syncButton();
    });
    observe(card, function (v) { t.inView = v; if (t.started || !reduced()) reconcile(); }, 0.25);
    onPageVisibility.push(function () { reconcile(); });
    onMotionChange.push(function (r) { if (r) { halt(); t.elapsed = FINAL.at; render(FINAL); syncButton(); } else reconcile(); });
    window.addEventListener('pagehide', function () { clearTimeout(t.timer); });
    if (reduced()) { t.elapsed = FINAL.at; render(FINAL); }
    syncButton();
  })();

  /* ---------- Incident story: user-started, one scene at a time ---------- */
  (function story() {
    var root = $('story');
    if (!root) return;
    var STEP_MS = 3400, HOLD_MS = 2600;
    var buttons = root.querySelectorAll('.story-steps button');
    var items = root.querySelectorAll('.story-steps li');
    var scenes = root.querySelectorAll('.scene');
    var lines = root.querySelectorAll('.agent-log li');
    var btn = $('story-toggle'), live = $('story-live');
    var st = { step: 0, timer: null, inView: false, userPaused: false, running: false, due: 0, left: 0 };
    root.style.setProperty('--story-step', STEP_MS + 'ms');

    function show(n, animate) {
      st.step = n;
      root.setAttribute('data-step', String(n));
      Array.prototype.forEach.call(buttons, function (b, k) {
        if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        items[k].classList.toggle('is-done', k < n);
      });
      Array.prototype.forEach.call(scenes, function (sc, k) { sc.classList.toggle('is-active', k === n); });
      var shown = 0, KEEP = 6;
      Array.prototype.forEach.call(lines, function (li) { if (+li.getAttribute('data-s') <= n) shown += 1; });
      var k = 0;
      root.querySelector('.agent-log').classList.toggle('is-full', shown > KEEP);
      Array.prototype.forEach.call(lines, function (li) {
        var s = +li.getAttribute('data-s');
        if (s <= n) k += 1;
        li.classList.toggle('gone', s <= n && k <= shown - KEEP);
        li.classList.toggle('on', s <= n);
        li.classList.remove('new');
        if (animate && s === n) { void li.offsetWidth; li.classList.add('new'); }
      });
    }
    function clear() { clearTimeout(st.timer); st.timer = null; }
    function arm(ms) {
      clear();
      st.due = performance.now() + ms;
      st.timer = setTimeout(function () {
        var n = st.step + 1;
        if (n >= scenes.length) n = 0;
        show(n, true);
        arm(n === scenes.length - 1 ? STEP_MS + HOLD_MS : STEP_MS);
      }, ms);
    }
    function sync() {
      root.classList.toggle('playing', st.running);
      root.classList.toggle('paused', !st.running);
      if (!btn) return;
      var paused = !st.running && st.userPaused;
      btn.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' walkthrough');
      btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      btn.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
    }
    function update() {
      if (reduced()) { clear(); st.running = false; show(scenes.length - 1, false); btn.hidden = true; sync(); return; }
      btn.hidden = false;
      var want = st.inView && !doc.hidden && !st.userPaused;
      if (want && !st.running) {
        st.running = true;
        arm(st.left || (st.step === scenes.length - 1 ? STEP_MS + HOLD_MS : STEP_MS));
        st.left = 0;
      } else if (!want && st.running) {
        st.running = false;
        st.left = Math.max(0, st.due - performance.now());
        clear();
      }
      sync();
    }
    btn.addEventListener('click', function () {
      st.userPaused = st.running;
      if (!st.userPaused && st.left === 0 && st.step === scenes.length - 1) { show(0, true); }
      update();
      track('walkthrough_toggle', { state: st.userPaused ? 'pause' : 'play' });
    });
    Array.prototype.forEach.call(buttons, function (b, k) {
      b.addEventListener('click', function () {
        st.userPaused = true; st.left = 0;
        clear(); st.running = false;
        show(k, false); sync();
        live.textContent = 'Step ' + (k + 1) + ' of 4: ' + scenes[k].querySelector('h3').textContent + '.';
      });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        var n = Math.max(0, Math.min(buttons.length - 1, k + d));
        buttons[n].focus(); buttons[n].click();
      });
    });
    observe(root, function (v) { st.inView = v; update(); }, 0.3);
    onPageVisibility.push(update);
    onMotionChange.push(update);
    window.addEventListener('pagehide', clear);
    show(0, false); update();
  })();

  /* ---------- Product animations: play once when seen, end on the full frame ---------- */
  (function demos() {
    // [ms, action]: 's<n>' adds a step class, '@selector' moves the pointer, '!' taps.
    var TIMELINES = {
      protect: [[500, 's1'], [1600, 's2'], [2000, 's3'], [2400, 's4'], [3900, 's5'], [5200, 's6'], [6000, 's7'], [6900, 's8'], [7900, 's9']],
      compliance: [[600, 's1'], [2000, 's2'], [3800, 's3'], [5000, 's4']]
    };
    var HOLD = 3200; /* final frame stays up before the loop restarts */
    Array.prototype.forEach.call(doc.querySelectorAll('[data-demo]'), function (app) {
      var tl = TIMELINES[app.getAttribute('data-demo')];
      if (!tl) return;
      var steps = tl.map(function (e) { return e[1]; });
      var end = tl[tl.length - 1][0] + HOLD;
      var btn = doc.querySelector('.demo-toggle[data-for="' + app.id + '"]');
      var timer = null, i = 0, elapsed = 0, t0 = 0;
      var running = false, userPaused = false, inView = false;

      function finalFrame() {
        steps.forEach(function (c) { app.classList.add(c); });
        app.classList.remove('running');
      }
      function reset() {
        steps.forEach(function (c) { app.classList.remove(c); });
        app.classList.add('running');
        i = 0; elapsed = 0;
      }
      function step() {
        var due = i < tl.length ? tl[i][0] : end;
        timer = setTimeout(function () {
          if (i >= tl.length) { reset(); t0 = performance.now(); step(); return; }
          app.classList.add(tl[i][1]);
          i += 1; step();
        }, Math.max(0, due - (performance.now() - t0)));
      }
      function start() {
        if (running) return;
        running = true;
        if (!app.classList.contains('running')) reset();
        t0 = performance.now() - elapsed; step();
        app.classList.remove('paused');
        sync();
      }
      function stop() {
        if (!running) return;
        running = false;
        clearTimeout(timer); timer = null;
        elapsed = performance.now() - t0;
        app.classList.add('paused');
        sync();
      }
      function update() {
        if (reduced()) { stop(); elapsed = 0; finalFrame(); app.classList.remove('paused'); if (btn) btn.hidden = true; return; }
        if (btn) btn.hidden = false;
        if (inView && !doc.hidden && !userPaused) start(); else stop();
      }
      function sync() {
        if (!btn) return;
        var paused = !running && userPaused;
        btn.setAttribute('aria-label', (paused ? 'Play ' : 'Pause ') + btn.getAttribute('data-name') + ' animation');
        btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        btn.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
      }
      if (btn) btn.addEventListener('click', function () {
        userPaused = running;
        update(); sync();
        track('product_demo_toggle', { placement: app.getAttribute('data-demo'), state: userPaused ? 'pause' : 'play' });
      });
      observe(app, function (v) { inView = v; update(); }, 0.35);
      onPageVisibility.push(update);
      onMotionChange.push(update);
      update();
    });
  })();

  /* ---------- Industry selector: WAI-ARIA tabs, user-driven only ---------- */
  (function sectors() {
    var list = doc.querySelector('.sector-tabs');
    if (!list) return;
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    var panels = tabs.map(function (t) { return $(t.getAttribute('aria-controls')); });
    list.hidden = false;
    function select(tab, opts) {
      opts = opts || {};
      tabs.forEach(function (t, i) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
        panels[i].classList.toggle('is-entering', on && !!opts.user);
      });
      if (opts.focus) tab.focus();
      if (opts.user) track('product_tour_tab', { area: 'solutions', segment: tab.getAttribute('aria-controls').replace('sector-', '') });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, { user: true }); });
      tab.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') n = tabs[0];
        else if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, { focus: true, user: true }); }
      });
    });
    function fromHash() {
      var id = (location.hash || '').slice(1);
      var idx = panels.findIndex(function (p) { return p && p.id === id; });
      if (idx === -1) return false;
      select(tabs[idx], {});
      $('solutions').scrollIntoView({ block: 'start' });
      return true;
    }
    if (!fromHash()) select(tabs[0], {});
    window.addEventListener('hashchange', fromHash);
    /* Draw the selected illustration the first time the section is seen. */
    once(doc.querySelector('.sectors'), function () {
      panels.forEach(function (p) { if (p && !p.hidden) p.classList.add('is-entering'); });
    }, 0.3);
  })();

  /* ---------- Pricing: live plan prices from pricing-config.js ---------- */
  (function pricing() {
    var P = window.VALIX_PRICING;
    if (!P) return;
    var money = function (n) { return '$' + n.toLocaleString('en-US'); };
    var bands = P.complianceBands, first = bands[0], top = bands[bands.length - 1];
    var rate = P.protectPerDevice;
    var pr = $('protect-rate'), cf = $('comp-from');
    if (pr) pr.textContent = money(rate);
    if (cf) cf.textContent = money(first.price);

    var devN = $('calc-devices-n'), pplN = $('calc-people-n');
    if (!devN || !pplN) return;
    var used = false;
    function clamp(v, lo, hi) { v = Math.round(Number(String(v).replace(/,/g, ''))); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo; }
    function pop(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    function bandFor(n) { for (var i = 0; i < bands.length; i++) if (n >= bands[i].min && n <= bands[i].max) return bands[i]; return null; }
    var state = { dev: 50, ppl: 40 };
    function render(changed) {
      var d = state.dev, n = state.ppl, pTotal = d * rate;
      if (pr.textContent !== money(pTotal)) { pr.textContent = money(pTotal); if (changed === 'dev') pop(pr); }
      $('protect-unit').textContent = 'per month';
      $('protect-label').textContent = money(rate) + ' per device, AI investigation included';
      var band = bandFor(n), cText = band ? money(band.price) : 'Custom';
      $('comp-label').textContent = band ? 'Price band for ' + band.min + ' to ' + band.max + ' people' : 'More than ' + top.max + ' people: we quote your team';
      $('comp-unit').textContent = band ? 'per month' : '';
      cf.classList.toggle('is-custom', !band);
      if (cf.textContent !== cText) { cf.textContent = cText; if (changed === 'ppl') pop(cf); }
      var out = $('both-out'), line = $('both-total');
      if (band) { line.firstChild.textContent = 'Both products: '; out.textContent = money(pTotal + band.price); line.lastChild.textContent = ' per month'; }
      else { line.firstChild.textContent = 'Valix Protect: '; out.textContent = money(pTotal); line.lastChild.textContent = ' per month, plus a Valix Compliance quote'; }
      if (changed) pop(out);
      if (changed && !used) { used = true; track('pricing_calculator_use', {}); }
    }
    function wire(num, key) {
      num.addEventListener('input', function () { if (num.value === '') return; state[key] = clamp(num.value, 1, 100000); render(key); });
      num.addEventListener('blur', function () { num.value = state[key]; });
    }
    wire(devN, 'dev'); wire(pplN, 'ppl');
    Array.prototype.forEach.call(doc.querySelectorAll('.step-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var num = $(btn.getAttribute('data-for')), key = num === devN ? 'dev' : 'ppl', st = +btn.getAttribute('data-step');
        var v = state[key];
        // Steps land on round numbers: 40 + 10 = 50, 1 + 10 = 10.
        v = st > 0 ? Math.floor(v / st) * st + st : Math.ceil(v / -st) * -st + st;
        state[key] = clamp(v, 1, 100000); num.value = state[key]; render(key);
      });
    });
    $('calc-devices').hidden = false; $('calc-people').hidden = false; $('both-total').hidden = false;
    render(null);
  })();
})();
