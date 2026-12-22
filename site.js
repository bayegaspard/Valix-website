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
      node.textContent = String(Math.round(end * eased));
      if (k < 1) requestAnimationFrame(frame); else node.textContent = String(end);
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
    var ctrl = $('hero-ctrl'), toggle = $('hero-toggle'), replayBtn = $('hero-replay');
    // One 18-second cycle drives the orbit, the card and the status together.
    // Timings are presentation defaults, not product speed measurements.
    var CYCLE = 18000;
    var STATES = [
      { at: 0, stage: 0, current: -1, status: ['Monitoring', 'status-review'] },
      { at: 2000, stage: 1, current: 0, status: ['Event detected', 'status-alert'] },
      { at: 5000, stage: 2, current: 1, status: ['Under investigation', 'status-review'] },
      { at: 9000, stage: 3, current: 2, status: ['Response recorded', 'status-done'] },
      { at: 13000, stage: 4, current: 4, status: ['Evidence ready for review', 'status-done'] },
      { at: 17000, stage: 0, current: -1, status: ['Monitoring', 'status-review'] }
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
      var use = toggle.querySelector('use'), label = toggle.querySelector('span');
      use.setAttribute('href', playing ? '#i-pause' : '#i-play');
      var word = playing ? 'Pause' : (t.userPaused ? 'Resume' : 'Play');
      label.textContent = word;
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
    replayBtn.addEventListener('click', function () {
      clearTimeout(t.timer); t.timer = null;
      t.running = false; t.elapsed = 0; t.userPaused = false;
      card.classList.remove('paused');
      render(STATES[0]);
      run(); syncButton();
      track('hero_replay', {});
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
    var STEP_MS = 3500;
    var buttons = root.querySelectorAll('.story-steps button');
    var items = root.querySelectorAll('.story-steps li');
    var scenes = root.querySelectorAll('.scene');
    var play = $('story-play'), replay = $('story-replay'), live = $('story-live');
    var st = { step: 0, playing: false, timer: null, inView: false, finished: false };
    root.style.setProperty('--story-step', STEP_MS + 'ms');

    function show(n) {
      st.step = n;
      root.setAttribute('data-step', String(n));
      Array.prototype.forEach.call(buttons, function (b, k) {
        if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        items[k].classList.toggle('is-done', k < n);
      });
      Array.prototype.forEach.call(scenes, function (sc, k) { sc.classList.toggle('is-active', k === n); });
    }
    function clear() { clearTimeout(st.timer); st.timer = null; }
    function syncButton() {
      var use = play.querySelector('use'), label = play.querySelector('span');
      use.setAttribute('href', st.playing ? '#i-pause' : '#i-play');
      label.textContent = st.playing ? 'Pause' : 'Play';
      root.classList.toggle('playing', st.playing);
      root.classList.toggle('paused', st.playing && !st.inView);
    }
    function schedule() {
      clear();
      if (!st.playing || !st.inView || doc.hidden) return;
      st.timer = setTimeout(function () {
        if (st.step < scenes.length - 1) { show(st.step + 1); schedule(); }
        else { st.playing = false; st.finished = true; syncButton(); track('walkthrough_complete', { scenario: 'process' }); }
      }, STEP_MS);
    }
    function start(fromTop) {
      if (fromTop || st.finished) { st.finished = false; show(0); }
      st.playing = true;
      // restart the progress bar for the current step
      var cur = buttons[st.step]; cur.removeAttribute('aria-current'); void cur.offsetWidth; cur.setAttribute('aria-current', 'step');
      syncButton(); schedule();
    }

    root.querySelector('.story-ctrl').hidden = false;
    play.addEventListener('click', function () {
      if (st.playing) { st.playing = false; clear(); syncButton(); }
      else { start(false); track('walkthrough_start', { scenario: 'process' }); }
    });
    replay.addEventListener('click', function () { start(true); track('walkthrough_start', { scenario: 'process' }); });
    Array.prototype.forEach.call(buttons, function (b, k) {
      b.addEventListener('click', function () {
        st.playing = false; st.finished = k === scenes.length - 1; clear(); show(k); syncButton();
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
    observe(root, function (v) { st.inView = v; syncButton(); if (st.playing) schedule(); else clear(); }, 0.3);
    onPageVisibility.push(function () { if (st.playing) schedule(); });
    window.addEventListener('pagehide', clear);
    show(0); syncButton();
  })();

  /* ---------- Product animations: play once when seen, end on the full frame ---------- */
  (function demos() {
    // [ms, action]: 's<n>' adds a step class, '@selector' moves the pointer, '!' taps.
    var TIMELINES = {
      protect: [[500, 's1'], [1500, '@.d-row'], [2300, '!'], [2350, 's2'], [2700, 's3'], [3100, 's4'], [4500, 's5'],
        [5800, 's6'], [6300, 's7'], [6900, '@.d-act'], [7800, '!'], [7850, 's8'], [8300, 's9']],
      compliance: [[600, 's1'], [1900, 's2'], [3000, 's3'], [3700, '@.d-mark'], [4600, '!'], [4650, 's4']]
    };
    Array.prototype.forEach.call(doc.querySelectorAll('[data-demo]'), function (app) {
      var tl = TIMELINES[app.getAttribute('data-demo')];
      if (!tl) return;
      var steps = tl.filter(function (e) { return /^s\d+$/.test(e[1]); }).map(function (e) { return e[1]; });
      var cursor = app.querySelector('.cursor');
      var replay = doc.querySelector('.demo-replay[data-for="' + app.id + '"]');
      var timer = null, i = 0, t0 = 0;

      function finish() {
        clearTimeout(timer); timer = null;
        steps.forEach(function (c) { app.classList.add(c); });
        app.classList.remove('running');
        cursor.classList.remove('on', 'tap');
      }
      function moveTo(sel) {
        var target = app.querySelector(sel);
        if (!target) return;
        var a = app.getBoundingClientRect(), r = target.getBoundingClientRect();
        var x = r.left - a.left + Math.min(r.width * 0.5, 80), y = r.top - a.top + r.height * 0.55;
        if (!cursor.classList.contains('on')) {
          cursor.style.transition = 'none';
          cursor.style.transform = 'translate(' + (a.width * 0.92) + 'px,' + (a.height * 0.95) + 'px)';
          void cursor.offsetWidth;
          cursor.style.transition = '';
          cursor.classList.add('on');
        }
        cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      }
      function next() {
        if (i >= tl.length) { timer = setTimeout(finish, 900); return; }
        var ev = tl[i];
        timer = setTimeout(function () {
          var act = ev[1];
          if (act.charAt(0) === 's') app.classList.add(act);
          else if (act.charAt(0) === '@') moveTo(act.slice(1));
          else if (act === '!') { cursor.classList.remove('tap'); void cursor.offsetWidth; cursor.classList.add('tap'); }
          i += 1; next();
        }, Math.max(0, ev[0] - (performance.now() - t0)));
      }
      function play() {
        clearTimeout(timer);
        steps.forEach(function (c) { app.classList.remove(c); });
        cursor.classList.remove('on', 'tap');
        app.classList.add('running');
        i = 0; t0 = performance.now(); next();
      }

      if (replay) {
        replay.hidden = false;
        replay.addEventListener('click', function () { play(); track('product_demo_replay', { placement: app.getAttribute('data-demo') }); });
      }
      if (!reduced()) once(app, play, 0.6);
      onPageVisibility.push(function () { if (doc.hidden && timer) finish(); });
      onMotionChange.push(function (r) { if (r) finish(); });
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

  /* ---------- Pricing: table and estimator from pricing-config.js ---------- */
  (function pricing() {
    var P = window.VALIX_PRICING;
    var form = $('estimator');
    if (!P || !form) return;
    var money = function (n) { return '$' + n.toLocaleString('en-US'); };
    var topBand = P.complianceBands[P.complianceBands.length - 1];

    var tbody = $('band-rows');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      var row = function (a, b) {
        var tr = doc.createElement('tr');
        [a, b].forEach(function (t) { var td = doc.createElement('td'); td.textContent = t; tr.appendChild(td); });
        tbody.appendChild(tr);
      };
      P.complianceBands.forEach(function (b) { row(b.min + ' to ' + b.max, money(b.price)); });
      row('Over ' + topBand.max, 'Contact sales');
    }
    /* Visual step chart of the same bands (the table stays for assistive tech). */
    var chart = $('band-chart'), bars = [];
    if (chart) {
      var maxPrice = topBand.price;
      var addBar = function (range, price, h, open) {
        var bar = doc.createElement('div'); bar.className = 'bar' + (open ? ' is-open' : '');
        var pr = doc.createElement('span'); pr.className = 'price'; pr.textContent = price;
        var col = doc.createElement('span'); col.className = 'col'; col.style.setProperty('--h', h + '%');
        var rg = doc.createElement('span'); rg.className = 'range'; rg.textContent = range;
        bar.appendChild(pr); bar.appendChild(col); bar.appendChild(rg);
        chart.appendChild(bar); bars.push(bar);
      };
      P.complianceBands.forEach(function (b) { addBar(b.min + '–' + b.max, money(b.price), Math.round(100 * b.price / maxPrice), false); });
      addBar('Over ' + topBand.max, 'Contact sales', 100, true);
      chart.setAttribute('data-anim', '');
      chart.parentNode.hidden = false;
      chart.closest('.price-card').classList.add('has-chart');
      once(chart, function () { chart.classList.add('is-on'); }, 0.4);
    }
    function highlight(n) {
      bars.forEach(function (bar, i) {
        var b = P.complianceBands[i];
        var on = n !== null && (b ? (n >= b.min && n <= b.max) : n > topBand.max);
        bar.classList.toggle('is-active', !!on);
      });
    }
    var rate = $('protect-rate');
    if (rate) rate.textContent = money(P.protectPerDevice);

    var useC = $('est-use-compliance'), useP = $('est-use-protect');
    var people = $('est-people'), devices = $('est-devices');
    var outC = $('est-compliance'), outP = $('est-protect'), total = $('est-total'), totalLabel = $('est-total-label');
    var used = false, MAX = 100000;

    function check(input, min, noun, showEmpty) {
      var err = $(input.id + '-err');
      var raw = input.value.trim().replace(/,/g, '');
      var msg = '', value = null;
      if (raw === '') msg = showEmpty ? 'Enter the number of ' + noun + '.' : '';
      else if (!/^\d+$/.test(raw)) msg = 'Use a whole number, like 40.';
      else {
        value = Number(raw);
        if (value < min) msg = min === 1 ? 'Enter at least 1.' : 'Enter 0 or more.';
        else if (value > MAX) msg = 'For more than 100,000, talk to our team for a quote.';
      }
      err.textContent = msg;
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      return msg === '' && raw !== '' ? value : null;
    }
    function bandFor(n) {
      for (var i = 0; i < P.complianceBands.length; i++) {
        var b = P.complianceBands[i];
        if (n >= b.min && n <= b.max) return b;
      }
      return null;
    }
    function update(showEmpty, fromUser) {
      var wantC = useC.checked, wantP = useP.checked;
      people.disabled = !wantC; devices.disabled = !wantP;
      if (!wantC) { $('est-people-err').textContent = ''; people.removeAttribute('aria-invalid'); }
      if (!wantP) { $('est-devices-err').textContent = ''; devices.removeAttribute('aria-invalid'); }
      var nP = wantC ? check(people, 1, 'people', showEmpty) : null;
      var nD = wantP ? check(devices, 0, 'devices', showEmpty) : null;
      var cText = '-', pText = '-', cAmount = null, pAmount = null, custom = false, valid = true;

      if (wantC) {
        if (nP === null) { valid = false; cText = 'Enter a valid number'; }
        else {
          var band = bandFor(nP);
          if (band) { cAmount = band.price; cText = money(band.price) + ' per month'; }
          else { custom = true; cText = 'Contact sales'; }
        }
      } else cText = 'Not included';
      if (wantP) {
        if (nD === null) { valid = false; pText = 'Enter a valid number'; }
        else { pAmount = nD * P.protectPerDevice; pText = money(pAmount) + ' per month'; }
      } else pText = 'Not included';
      outC.textContent = cText; outP.textContent = pText;
      highlight(wantC ? nP : null);

      var label = 'Estimated total', text;
      if (!wantC && !wantP) text = 'Choose at least one product';
      else if (!valid) text = 'Fix the highlighted field';
      else if (custom) {
        label = wantP ? 'Known subtotal' : 'Estimated total';
        text = wantP ? money(pAmount) + ' / month for Valix Protect. Compliance: contact sales' : 'Compliance: contact sales';
      } else text = money((cAmount || 0) + (pAmount || 0)) + ' / month';
      totalLabel.textContent = label;
      var isText = !valid || custom || (!wantC && !wantP);
      total.classList.toggle('is-text', isText);
      if (total.textContent !== text) {
        total.textContent = text;
        if (fromUser && !isText) { total.classList.remove('flash'); void total.offsetWidth; total.classList.add('flash'); }
      }
      if (fromUser && valid && !used && (wantC || wantP)) { used = true; track('pricing_calculator_use', {}); }
    }
    [people, devices].forEach(function (inp) {
      inp.addEventListener('input', function () { update(false, true); });
      inp.addEventListener('blur', function () { update(true, false); });
    });
    [useC, useP].forEach(function (c) { c.addEventListener('change', function () { update(false, true); }); });
    form.addEventListener('submit', function (e) { e.preventDefault(); update(true, true); });
    update(false, false);
  })();
})();
