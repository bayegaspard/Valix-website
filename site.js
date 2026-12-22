/* Valix AI homepage behavior. Vanilla JS, no dependencies.
   Animations explain the product, run only while visible, animate only
   transform and opacity, and show a still final frame when the visitor
   prefers reduced motion. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fmt = new Intl.NumberFormat('en-US');
  var money = function (n) { return '$' + fmt.format(n); };

  /* ---------- Analytics: any element with data-track ---------- */
  function track(name, label) {
    var params = { event_category: 'engagement', event_label: label || '' };
    if (typeof window.gtag === 'function') window.gtag('event', name, params);
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-track]');
    if (el) track(el.getAttribute('data-track'), el.getAttribute('data-track-label'));
  });

  /* ---------- Mobile menu ---------- */
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  if (header && toggle) {
    toggle.addEventListener('click', function () {
      var open = header.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    header.addEventListener('click', function (e) {
      if (e.target.closest('.nav a, .header-actions a') && header.classList.contains('open')) toggle.click();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('open')) { toggle.click(); toggle.focus(); }
    });
  }

  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* Run fn(true) when el enters the viewport and fn(false) when it leaves. */
  function whenVisible(el, fn, threshold) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { fn(en.isIntersecting); });
    }, { threshold: threshold || 0.25 }).observe(el);
  }

  /* ---------- 6.1 Hero: attack stopped, evidence logged ---------- */
  (function hero() {
    var fig = document.getElementById('hero-diagram');
    if (!fig) return;
    var NS = 'http://www.w3.org/2000/svg';
    var CENTER = { x: 210, y: 165 };
    var devices = [
      { x: 62, y: 58, kind: 'laptop', label: 'Engineering' },
      { x: 210, y: 36, kind: 'laptop', label: 'Front office' },
      { x: 358, y: 58, kind: 'server', label: 'File server' },
      { x: 386, y: 186, kind: 'pc', label: 'CNC cell' },
      { x: 320, y: 292, kind: 'laptop', label: 'Quality' },
      { x: 100, y: 292, kind: 'laptop', label: 'Purchasing' },
      { x: 34, y: 186, kind: 'pc', label: 'Shop floor' }
    ];
    var scenarios = [
      { dev: 4, from: { x: 430, y: 340 }, title: 'Suspicious process', action: 'Contained: process stopped, file quarantined', control: '3.14.2 Malicious code protection', conf: 96, sprs: 3 },
      { dev: 1, from: { x: 210, y: -20 }, title: 'Phishing payload', action: 'Contained: payload quarantined, forensics collected', control: '3.14.6 Monitor for attacks', conf: 93, sprs: 5 },
      { dev: 2, from: { x: 440, y: 0 }, title: 'Ransomware behavior', action: 'Contained: process stopped, forensics collected', control: '3.6.1 Incident handling', conf: 98, sprs: 5 },
      { dev: 6, from: { x: -20, y: 240 }, title: 'Unpatched software', action: 'Flagged: vulnerable version found', control: '3.11.2 Scan for vulnerabilities', conf: 99, sprs: 3 }
    ];

    var linksG = document.getElementById('net-links');
    var devG = document.getElementById('net-devices');
    var rings = [], links = [];

    function el(tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    }
    devices.forEach(function (d) {
      links.push(el('line', { x1: CENTER.x, y1: CENTER.y, x2: d.x, y2: d.y, 'class': 'net-link' }, linksG));
      var g = el('g', { transform: 'translate(' + d.x + ' ' + d.y + ')' }, devG);
      el('circle', { r: 22, fill: '#140b2e' }, g);
      rings.push(el('circle', { r: 22, 'class': 'dev-ring' }, g));
      if (d.kind === 'laptop') {
        el('rect', { x: -10, y: -8, width: 20, height: 13, rx: 2, 'class': 'dev-body' }, g);
        el('rect', { x: -13, y: 6, width: 26, height: 3, rx: 1, 'class': 'dev-body' }, g);
      } else if (d.kind === 'server') {
        el('rect', { x: -9, y: -11, width: 18, height: 8, rx: 1.5, 'class': 'dev-body' }, g);
        el('rect', { x: -9, y: -1, width: 18, height: 8, rx: 1.5, 'class': 'dev-body' }, g);
        el('rect', { x: -9, y: 9, width: 18, height: 3, rx: 1, 'class': 'dev-body' }, g);
      } else {
        el('rect', { x: -11, y: -10, width: 22, height: 15, rx: 2, 'class': 'dev-body' }, g);
        el('rect', { x: -4, y: 6, width: 8, height: 4, 'class': 'dev-body' }, g);
      }
      var t = el('text', { y: 36, 'text-anchor': 'middle', 'class': 'dev-label' }, g);
      t.textContent = d.label;
    });

    var attack = document.getElementById('attack');
    var halo = document.getElementById('attack-halo');
    var lock = document.getElementById('lock');
    var callout = document.getElementById('callout');
    var cTitle = document.getElementById('callout-title');
    var cStatus = document.getElementById('callout-status');
    var confFill = document.getElementById('conf-fill');
    var confLabel = document.getElementById('conf-label');
    var sprsEl = document.getElementById('sprs-val');
    var list = document.getElementById('controls-list');
    var countEl = document.getElementById('threat-count');

    var BASE_SPRS = 62, sprs = BASE_SPRS, threats = 10214;
    var step = 0, timers = [], running = false, rafId = 0;

    function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(rafId); }
    function place(node, x, y, s) {
      node.setAttribute('transform', 'translate(' + x + ' ' + y + ')' + (s != null ? ' scale(' + s + ')' : ''));
    }
    function calloutPos(d) {
      var x = d.x > 210 ? d.x - 262 : d.x + 26;
      x = Math.min(Math.max(x, 4), 176);
      var y = Math.min(Math.max(d.y - 70, 4), 262);
      place(callout, x, y);
    }
    function tween(ms, onFrame, done) {
      var start = performance.now();
      (function frame(now) {
        var t = Math.max(0, Math.min((now - start) / ms, 1));
        onFrame(1 - Math.pow(1 - t, 3));
        if (t < 1) rafId = requestAnimationFrame(frame); else if (done) done();
      })(start);
    }
    function addControl(text) {
      var li = document.createElement('li');
      li.className = 'new';
      li.innerHTML = '<svg class="tick" width="14" height="14"><use href="#i-check"/></svg>';
      li.appendChild(document.createTextNode(text));
      list.insertBefore(li, list.firstChild);
      while (list.children.length > 4) list.removeChild(list.lastChild);
    }
    function reset() {
      rings.forEach(function (r) { r.classList.remove('alert', 'safe'); });
      links.forEach(function (l) { l.classList.remove('live'); });
      attack.style.opacity = 0; halo.style.opacity = 0;
      lock.classList.remove('show'); callout.classList.remove('show');
      confFill.style.transform = 'scaleX(0)'; confLabel.textContent = '0%';
    }

    function finalFrame(sc) {
      var d = devices[sc.dev];
      rings[sc.dev].classList.add('safe');
      links[sc.dev].classList.add('live');
      place(lock, d.x + 17, d.y - 17); lock.classList.add('show');
      cTitle.textContent = sc.title; cStatus.textContent = sc.action;
      calloutPos(d); callout.classList.add('show');
      confFill.style.transform = 'scaleX(' + sc.conf / 100 + ')'; confLabel.textContent = sc.conf + '%';
      addControl(sc.control);
      sprsEl.textContent = String(BASE_SPRS + sc.sprs);
    }

    function run() {
      var sc = scenarios[step % scenarios.length];
      var d = devices[sc.dev];
      reset();
      if (step % scenarios.length === 0) { sprs = BASE_SPRS; sprsEl.textContent = String(sprs); }
      // 1.0s attack arrives
      later(1000, function () {
        cTitle.textContent = sc.title; cStatus.textContent = 'Investigating...';
        attack.style.opacity = 1;
        tween(1400, function (t) {
          place(attack, sc.from.x + (d.x - sc.from.x) * t, sc.from.y + (d.y - sc.from.y) * t);
        });
      });
      // 2.5s ring flashes, link to shield, investigation with confidence
      later(2500, function () {
        rings[sc.dev].classList.add('alert');
        links[sc.dev].classList.add('live');
        calloutPos(d); callout.classList.add('show');
        confFill.style.transform = 'scaleX(' + sc.conf / 100 + ')';
        var c0 = performance.now();
        (function count(now) {
          var t = Math.max(0, Math.min((now - c0) / 1200, 1));
          confLabel.textContent = Math.round(sc.conf * (1 - Math.pow(1 - t, 3))) + '%';
          if (t < 1) requestAnimationFrame(count);
        })(c0);
      });
      // 4.0s contained: pulse freezes and collapses, lock appears
      later(4000, function () {
        place(halo, d.x, d.y); halo.style.opacity = 1;
        tween(600, function (t) {
          place(attack, d.x, d.y, 1 - t);
          place(halo, d.x, d.y, 1 + t);
          halo.style.opacity = 1 - t;
        });
        rings[sc.dev].classList.remove('alert'); rings[sc.dev].classList.add('safe');
        place(lock, d.x + 17, d.y - 17); lock.classList.add('show');
        cStatus.textContent = sc.action;
      });
      // 5.5s evidence lands, SPRS ticks up
      later(5500, function () {
        addControl(sc.control);
        sprs += sc.sprs;
        sprsEl.textContent = String(sprs);
      });
      // 7.0s counter increments
      later(7000, function () { threats += 1; countEl.textContent = fmt.format(threats); });
      // 10s loop with the next device and attack type
      later(10000, function () { step += 1; if (running) run(); });
    }

    if (reduced) { finalFrame(scenarios[0]); return; }
    whenVisible(fig, function (visible) {
      if (visible && !running) { running = true; run(); }
      else if (!visible && running) { running = false; clearTimers(); }
    }, 0.2);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && running) { running = false; clearTimers(); }
    });
  })();

  /* ---------- 6.2 Detect, Respond, Prove ---------- */
  (function steps() {
    var wrap = document.getElementById('steps');
    if (!wrap) return;
    var items = wrap.querySelectorAll('.step');
    var dot = document.getElementById('flow-dot');
    var played = false;
    function activate(i) {
      items[i].classList.add('active');
      if (dot) {
        var track = dot.parentNode.getBoundingClientRect().width;
        var pos = [1 / 6, 3 / 6, 5 / 6][i] * track - 6;
        dot.style.transform = 'translateX(' + pos + 'px)';
        if (i >= 1) dot.classList.add('contained');
      }
    }
    if (reduced) { [0, 1, 2].forEach(activate); return; }
    if (window.matchMedia('(max-width: 900px)').matches) {
      // Stacked on small screens: each step plays as it scrolls into view.
      Array.prototype.forEach.call(items, function (item, i) {
        whenVisible(item, function (visible) { if (visible) activate(i); }, 0.6);
      });
      return;
    }
    whenVisible(wrap, function (visible) {
      if (!visible || played) return;
      played = true;
      activate(0);
      setTimeout(function () { activate(1); }, 1300);
      setTimeout(function () { activate(2); }, 2600);
    }, 0.35);
  })();

  /* ---------- 6.3 Proof numbers count up once ---------- */
  document.querySelectorAll('[data-count]').forEach(function (node) {
    var target = Number(node.getAttribute('data-count'));
    var suffix = node.getAttribute('data-suffix') || '';
    if (reduced) return; // final values are already in the HTML
    var done = false;
    node.textContent = '0' + suffix;
    whenVisible(node, function (visible) {
      if (!visible || done) return;
      done = true;
      var start = performance.now();
      (function frame(now) {
        var t = Math.max(0, Math.min((now - start) / 1200, 1));
        node.textContent = fmt.format(Math.round(target * (1 - Math.pow(1 - t, 3)))) + suffix;
        if (t < 1) requestAnimationFrame(frame);
      })(start);
    }, 0.5);
  });

  /* ---------- Product tour tabs (WAI-ARIA tabs pattern) ---------- */
  var dialPlayed = false;
  function playDial() {
    if (dialPlayed) return;
    dialPlayed = true;
    var fill = document.getElementById('dial-fill');
    var num = document.getElementById('dial-num');
    var items = document.querySelectorAll('#dial-checklist li');
    var C = 2 * Math.PI * 84, MIN = -203, MAX = 110, from = -42, to = 88;
    var frac = function (s) { return (s - MIN) / (MAX - MIN); };
    fill.style.strokeDasharray = C;
    fill.style.strokeDashoffset = C * (1 - frac(from));
    if (reduced) {
      fill.style.strokeDashoffset = C * (1 - frac(to)); num.textContent = to;
      items.forEach(function (li) { li.classList.add('done'); });
      return;
    }
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { fill.style.strokeDashoffset = C * (1 - frac(to)); });
    });
    var start = performance.now();
    (function frame(now) {
      var t = Math.max(0, Math.min((now - start) / 1600, 1));
      num.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(frame);
    })(start);
    items.forEach(function (li, i) { setTimeout(function () { li.classList.add('done'); }, 250 + i * 280); });
  }

  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function select(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
    if (tab.id === 'tab-sprs') playDial();
    track('product_tour_tab', tab.id);
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(tab, false); });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === 'Home') next = tabs[0];
      if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); select(next, true); }
    });
  });

  /* ---------- Pricing calculator (must match src/lib/compliance-bands.ts and protect-pricing.ts) ---------- */
  var BANDS = [
    { max: 50, price: 1000 }, { max: 100, price: 1500 }, { max: 150, price: 2000 },
    { max: 200, price: 2500 }, { max: 250, price: 3000 }
  ];
  var PROTECT_PER_DEVICE = 10;
  var pIn = document.getElementById('calc-people'), pRange = document.getElementById('calc-people-range');
  var dIn = document.getElementById('calc-devices'), dRange = document.getElementById('calc-devices-range');
  if (pIn && dIn) {
    var outC = document.getElementById('calc-compliance');
    var outP = document.getElementById('calc-protect');
    var outT = document.getElementById('calc-total');
    var used = false;
    var clampInt = function (v, min) { v = Math.floor(Number(v)); return isFinite(v) && v >= min ? v : min; };
    var update = function () {
      var people = clampInt(pIn.value, 1), devicesN = clampInt(dIn.value, 0);
      var band = null;
      for (var i = 0; i < BANDS.length; i++) if (people <= BANDS[i].max) { band = BANDS[i]; break; }
      var protect = devicesN * PROTECT_PER_DEVICE;
      outP.textContent = money(protect);
      if (band) {
        outC.textContent = money(band.price);
        outT.textContent = money(band.price + protect);
      } else {
        outC.textContent = 'Talk to sales';
        outT.textContent = money(protect) + ' + plan';
      }
      if (!reduced) { outT.classList.remove('bump'); void outT.offsetWidth; outT.classList.add('bump'); }
      if (!used) { used = true; track('pricing_calculator_use', ''); }
    };
    var link = function (num, range) {
      range.addEventListener('input', function () { num.value = range.value; update(); });
      num.addEventListener('input', function () {
        if (num.value !== '') range.value = Math.min(Number(num.value), Number(range.max));
        update();
      });
    };
    link(pIn, pRange); link(dIn, dRange);
  }
})();
