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
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { fn(e.isIntersecting); });
    }, { threshold: threshold || 0.3 }).observe(el);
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
    var replay = $('hero-replay');
    var STATES = [
      { at: 0, current: -1, status: ['Monitoring', 'status-review'] },
      { at: 450, current: 0, status: ['Alert', 'status-alert'] },
      { at: 1400, current: 1, status: ['Under review', 'status-review'] },
      { at: 2400, current: 2, status: ['Response recorded', 'status-done'] },
      { at: 3400, current: 3, status: ['Evidence ready for review', 'status-done'] },
      { at: 4300, current: 4, status: ['Evidence ready for review', 'status-done'] }
    ];
    var LAST = STATES.length - 1;
    var timers = [], played = false;

    function render(s, i) {
      card.setAttribute('data-stage', String(Math.min(i, 4)));
      var done = s.current >= steps.length;
      Array.prototype.forEach.call(steps, function (li, n) {
        li.classList.toggle('is-done', n < s.current || done);
        li.classList.toggle('is-current', n === s.current && !done);
        li.classList.toggle('is-pending', n > s.current && !done);
      });
      statusEl.textContent = s.status[0];
      statusEl.className = 'status ' + s.status[1];
    }
    function cancel() { timers.forEach(clearTimeout); timers = []; }
    function finish() { cancel(); card.classList.remove('pre'); render(STATES[LAST], LAST); replay.hidden = false; }
    function play(intro) {
      cancel();
      replay.hidden = true;
      if (reduced()) { finish(); return; }
      render(STATES[0], 0);
      if (intro) {
        card.classList.add('pre');
        void card.offsetWidth;
        requestAnimationFrame(function () { card.classList.remove('pre'); });
      }
      STATES.forEach(function (s, i) {
        if (i === 0) return;
        timers.push(setTimeout(function () { if (i === LAST) finish(); else render(s, i); }, s.at));
      });
    }

    replay.addEventListener('click', function () { play(false); track('hero_replay', {}); });
    observe(card, function (v) {
      if (v && !played) { played = true; play(true); }
      else if (!v && timers.length) finish();
    }, 0.4);
    onPageVisibility.push(function (visible) { if (!visible && timers.length) finish(); });
    onMotionChange.push(function (r) { if (r) finish(); });
    if (reduced()) { played = true; finish(); }
  })();

  /* ---------- Interactive walkthrough: deterministic state machine ---------- */
  (function walkthrough() {
    var board = $('walk');
    if (!board) return;
    var STAGES = ['Detect', 'Investigate', 'Respond', 'Document'];
    var RECORD_STATUS = ['Event recorded', 'Investigation context available', 'Response recorded', 'Relevant evidence available for review'];
    var SCENARIOS = {
      process: {
        device: 'ENG-WORKSTATION-07', type: 'Windows workstation, engineering', time: '10:42 (example)',
        summary: 'Unusual file activity by an unsigned process',
        action: 'Illustrative containment, approved by an analyst',
        context: [['Process', 'invoice_viewer.exe, started from a downloaded file'], ['File activity', '312 files renamed in a shared folder within 2 minutes'], ['Reputation', 'Unsigned, first seen on this device']],
        stages: [
          ['Unusual file activity', 'A process began renaming many files in a shared folder.', 'Alert', 'status-alert'],
          ['Process and file context gathered', 'Valix gathers the related process, file and reputation details so an analyst can review the evidence behind the alert.', 'Under investigation', 'status-review'],
          ['Policy: supervised', 'An analyst reviews the recommended action and approves it. Illustrative action: containment, with the process stopped and the file quarantined.', 'Contained (illustrative)', 'status-done'],
          ['Evidence record prepared', 'The event, investigation summary and action taken are collected into one record for your team to review.', 'Response recorded', 'status-done']
        ]
      },
      script: {
        device: 'QA-LAPTOP-03', type: 'macOS laptop, quality', time: '14:05 (example)',
        summary: 'Shell script launched by a document viewer',
        action: 'Illustrative: script stopped pending review',
        context: [['Script', 'Shell script launched by a document viewer'], ['Network', 'Outbound connection to an unfamiliar domain'], ['Change record', 'No matching IT change ticket']],
        stages: [
          ['Unexpected script', 'A document viewer launched a shell script, which then tried to reach an unfamiliar domain.', 'Alert', 'status-alert'],
          ['Script and network context gathered', 'Valix links the script to the application that launched it and to its network activity, so an analyst can judge it.', 'Under investigation', 'status-review'],
          ['Policy: supervised', 'An analyst reviews the evidence and approves the recommended action. Illustrative action: the script is stopped while the team reviews it.', 'Stopped (illustrative)', 'status-done'],
          ['Evidence record prepared', 'The event, investigation summary and action taken are collected into one record for your team to review.', 'Response recorded', 'status-done']
        ]
      },
      vuln: {
        device: 'FILESERVER-01', type: 'Linux server, shared files', time: '09:15 (example)',
        summary: 'Outdated archive utility with a published vulnerability',
        action: 'Flagged for remediation',
        context: [['Package', 'Archive utility, outdated version (example)'], ['Exposure', 'Installed on a shared file server'], ['Fix', 'Vendor update available']],
        stages: [
          ['Vulnerable software version', 'The software inventory shows an archive utility version with a published vulnerability.', 'Finding', 'status-alert'],
          ['Exposure context gathered', 'Valix shows where the software is installed and whether a vendor update is available.', 'Under review', 'status-review'],
          ['Flagged for remediation', 'This is a finding, not an attack, so nothing is contained. It is flagged for your team to patch.', 'Flagged for remediation', 'status-review'],
          ['Finding recorded', 'The finding and its remediation status are recorded so your team can track it to closure.', 'Remediation tracked', 'status-review']
        ]
      }
    };
    var STEP_MS = 2000;

    var el = {
      rail: $('stage-rail').querySelectorAll('li'),
      device: $('w-device'), type: $('w-device-type'), devStatus: $('w-device-status'),
      headline: $('w-headline'), detail: $('w-detail'), context: $('w-context'), story: board.querySelector('.story-text'), invState: $('w-inv-state'),
      record: $('w-record'), recStatus: $('w-record-status'), live: $('w-live'),
      controls: $('walk-controls'), play: $('w-play'), replay: $('w-replay'), prev: $('w-prev'), next: $('w-next'),
      chips: board.querySelectorAll('.chip[data-scenario]'), stageButtons: $('stage-rail').querySelectorAll('button[data-stage]')
    };
    var state = { scenario: 'process', stage: 3, wantsPlay: false, inView: false, pageVisible: !doc.hidden, completed: true, autoStarted: false, userDriven: false };
    var timer = null;

    function cancel() { clearTimeout(timer); timer = null; }
    function setText(node, text) { node.textContent = text; }
    function li(label, value) {
      var item = doc.createElement('li');
      item.appendChild(doc.createTextNode(label));
      var s = doc.createElement('small'); s.textContent = value; item.appendChild(s);
      return item;
    }

    var INV_STATE = ['Waiting for investigation', 'Context gathered for analyst review', 'Context informs the response', 'Context attached to the record'];
    var TONES = { 'status-alert': 'alert', 'status-review': 'review', 'status-done': 'done' };
    var lastKey = '';
    function swap(node) {
      if (!node || reduced()) return;
      node.classList.remove('swap'); void node.offsetWidth; node.classList.add('swap');
    }

    function render() {
      var sc = SCENARIOS[state.scenario], st = state.stage, data = sc.stages[st];
      var key = state.scenario + st;
      board.setAttribute('data-stage', String(st));
      board.setAttribute('data-scenario', state.scenario);
      board.setAttribute('data-tone', TONES[data[3]] || 'review');
      board.classList.toggle('playing', isPlaying());
      Array.prototype.forEach.call(el.rail, function (item, i) {
        item.classList.toggle('is-done', i < st);
        if (i === st) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
      });
      setText(el.device, sc.device); setText(el.type, sc.type);
      setText(el.devStatus, data[2]); el.devStatus.className = 'status ' + data[3];
      setText(el.headline, data[0]); setText(el.detail, data[1]);

      while (el.context.firstChild) el.context.removeChild(el.context.firstChild);
      sc.context.forEach(function (c) {
        var item = li(c[0], st === 0 ? 'Pending investigation' : c[1]);
        if (st === 0) item.className = 'pending';
        el.context.appendChild(item);
      });
      if (el.invState) el.invState.textContent = INV_STATE[st];

      var values = [sc.device, sc.time, st >= 1 ? sc.summary : 'Pending investigation', st >= 2 ? sc.action : 'Pending', st >= 3 ? 'Ready for review' : 'Not started'];
      var dds = el.record.querySelectorAll('dd');
      Array.prototype.forEach.call(dds, function (dd, i) {
        dd.textContent = values[i];
        dd.classList.toggle('pending', /^(Pending|Not started)/.test(values[i]));
      });
      if (key !== lastKey) { swap(el.story); swap(el.context); lastKey = key; }
      setText(el.recStatus, RECORD_STATUS[st]);
      el.recStatus.className = 'status status-review';

      el.prev.disabled = st === 0;
      el.next.disabled = st === 3;
      el.play.disabled = state.completed;
      el.play.textContent = isPlaying() ? 'Pause' : 'Play';
    }
    function announce() {
      var sc = SCENARIOS[state.scenario];
      el.live.textContent = 'Step ' + (state.stage + 1) + ' of 4, ' + STAGES[state.stage] + ': ' + sc.stages[state.stage][0] + '.';
    }
    function isPlaying() { return state.wantsPlay && state.inView && state.pageVisible && !state.completed; }

    function reconcile() {
      cancel();
      if (isPlaying()) timer = setTimeout(advance, STEP_MS);
      el.play.textContent = isPlaying() ? 'Pause' : 'Play';
      board.classList.toggle('playing', isPlaying());
    }
    function advance() {
      timer = null;
      if (state.stage < 3) state.stage += 1;
      if (state.stage === 3) {
        state.completed = true; state.wantsPlay = false;
        if (state.userDriven) track('walkthrough_complete', { scenario: state.scenario });
      }
      render();
      reconcile();
    }
    function goTo(stage, userAction) {
      state.stage = stage;
      state.completed = stage === 3;
      if (state.completed && state.userDriven && userAction) track('walkthrough_complete', { scenario: state.scenario });
      render();
      if (userAction) announce();
      reconcile();
    }

    el.controls.hidden = false;
    el.play.addEventListener('click', function () {
      state.userDriven = true;
      if (isPlaying()) { state.wantsPlay = false; }
      else { state.wantsPlay = true; track('walkthrough_start', { scenario: state.scenario }); }
      reconcile();
    });
    el.replay.addEventListener('click', function () {
      state.userDriven = true;
      state.wantsPlay = !reduced();
      track('walkthrough_start', { scenario: state.scenario });
      goTo(0, true);
    });
    el.prev.addEventListener('click', function () { state.userDriven = true; state.wantsPlay = false; goTo(Math.max(0, state.stage - 1), true); });
    el.next.addEventListener('click', function () { state.userDriven = true; state.wantsPlay = false; goTo(Math.min(3, state.stage + 1), true); });
    Array.prototype.forEach.call(el.stageButtons, function (btn) {
      btn.addEventListener('click', function () {
        state.userDriven = true; state.wantsPlay = false;
        goTo(Number(btn.getAttribute('data-stage')), true);
      });
    });
    Array.prototype.forEach.call(el.chips, function (chip) {
      chip.addEventListener('click', function () {
        var key = chip.getAttribute('data-scenario');
        if (!SCENARIOS[key]) return;
        Array.prototype.forEach.call(el.chips, function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
        state.scenario = key;
        state.userDriven = true;
        state.wantsPlay = !reduced();
        track('walkthrough_start', { scenario: key });
        el.live.textContent = SCENARIOS[key].device + ': ' + SCENARIOS[key].stages[0][0] + '.';
        goTo(0, false);
      });
    });

    observe(board, function (v) {
      state.inView = v;
      if (v && !state.autoStarted) {
        state.autoStarted = true;
        if (!reduced()) { state.stage = 0; state.completed = false; state.wantsPlay = true; render(); }
      }
      reconcile();
    }, 0.35);
    onPageVisibility.push(function (visible) { state.pageVisible = visible; reconcile(); });
    onMotionChange.push(function (r) {
      if (r) { state.wantsPlay = false; state.stage = 3; state.completed = true; render(); reconcile(); }
    });

    if (reduced()) { state.autoStarted = true; }
    render();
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
