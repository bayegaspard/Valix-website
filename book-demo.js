/* Demo, technical, pricing and partner request form.
   - Query parameters are allowlisted and only ever set values or textContent.
   - Success is shown only after Formspree confirms receipt (HTTP 2xx).
   - Typed values are kept on any error; double submission is blocked.
   - Analytics carry fixed values only, never what the visitor typed. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var form = $('lead-form');
  if (!form) return;
  form.noValidate = true; // the script validates; without it the browser's required checks apply
  var track = function (name, params) { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); };

  var VARIANTS = {
    demo: {
      title: 'See Valix in action for your organization.',
      lede: "Tell us a little about your environment. We'll discuss your endpoint-security priorities, review relevant product workflows and explore a practical next step.",
      subject: 'Demo request from valix.ai', submit: 'Request a demo', doneTitle: 'Request received.',
      doneText: 'Our team will contact you to arrange a call.', doc: 'Book a demo | Valix AI'
    },
    technical: {
      title: 'Request a technical demo.',
      lede: 'Walk through deployment, data flows and response policies with our team, using safe demo data.',
      subject: 'Technical demo request from valix.ai', submit: 'Request a technical demo', doneTitle: 'Request received.',
      doneText: 'Our team will contact you to arrange a technical call.', doc: 'Request a technical demo | Valix AI'
    },
    pricing: {
      title: 'Get a tailored quote.',
      lede: "Tell us about your environment and we'll confirm scope, onboarding and pricing with you.",
      subject: 'Quote request from valix.ai', submit: 'Request a quote', doneTitle: 'Request received.',
      doneText: 'Our team will contact you to confirm scope and pricing.', doc: 'Get a quote | Valix AI'
    },
    partner: {
      title: 'Become a partner.',
      lede: "Tell us about the organizations you support. We'll discuss the evaluation path and the partner capabilities available today.",
      subject: 'Partner inquiry from valix.ai', submit: 'Send partner inquiry', doneTitle: 'Inquiry received.',
      doneText: 'Our team will contact you about next steps.', doc: 'Become a partner | Valix AI'
    }
  };
  var INDUSTRIES = ['infrastructure', 'defense', 'manufacturing', 'healthcare', 'enterprise', 'msp', 'other'];
  var PRIORITIES = ['endpoint', 'readiness', 'both', 'explore'];

  var params = new URLSearchParams(window.location.search);
  var topic = params.get('topic');
  if (!Object.prototype.hasOwnProperty.call(VARIANTS, topic)) topic = 'demo';
  var v = VARIANTS[topic];
  var isPartner = topic === 'partner';

  $('page-title').textContent = v.title;
  $('page-lede').textContent = v.lede;
  $('f-subject').value = v.subject;
  $('f-topic').value = topic;
  $('f-submit').textContent = v.submit;
  $('f-done-title').textContent = v.doneTitle;
  $('f-done-text').textContent = v.doneText;
  document.title = v.doc;
  $('f-path').value = window.location.pathname;
  ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
    var val = params.get(k);
    if (val && /^[A-Za-z0-9_.-]{1,64}$/.test(val)) $('f-' + k.replace('_', '-')).value = val;
  });

  var buyer = $('v-buyer'), partner = $('v-partner');
  buyer.hidden = isPartner; buyer.disabled = isPartner;
  partner.hidden = !isPartner; partner.disabled = !isPartner;

  var industry = params.get('industry');
  if (!isPartner && industry && INDUSTRIES.indexOf(industry) !== -1) $('f-industry').value = industry;
  var priority = params.get('priority');
  if (!isPartner && priority && PRIORITIES.indexOf(priority) !== -1) {
    var radio = form.querySelector('input[name="priority"][value="' + priority + '"]');
    if (radio) radio.checked = true;
  }

  /* ---------- Validation ---------- */
  var RULES = isPartner
    ? [['f-name', 'Enter your full name.'], ['f-email', null], ['f-company', 'Enter your company name.'], ['f-ptype', 'Choose a partner type.']]
    : [['f-name', 'Enter your full name.'], ['f-email', null], ['f-company', 'Enter your company name.'], ['f-industry', 'Choose your industry.'], ['priority', 'Choose a priority.']];

  function setError(id, msg) {
    var errId = (id === 'priority' ? 'f-priority' : id) + '-err';
    $(errId).textContent = msg || '';
    if (id === 'priority') return;
    if (msg) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
  }
  function checkRule(r) {
    var id = r[0];
    if (id === 'priority') return form.querySelector('input[name="priority"]:checked') ? '' : r[1];
    var input = $(id), value = input.value.trim();
    if (id === 'f-email') {
      if (!value) return 'Enter your work email.';
      if (input.validity && input.validity.typeMismatch) return 'Enter an email address like name@company.com.';
      return '';
    }
    return value ? '' : r[1];
  }
  function validate() {
    var first = null;
    RULES.forEach(function (r) {
      var msg = checkRule(r);
      setError(r[0], msg);
      if (msg && !first) first = r[0] === 'priority' ? form.querySelector('input[name="priority"]') : $(r[0]);
    });
    return first;
  }
  /* Re-check a flagged field while the visitor fixes it, so its message clears
     before they reach for the submit button (clearing it on blur would move
     the button under the pointer and swallow the click). */
  function recheck(e) {
    var t = e.target;
    var id = t.name === 'priority' ? 'priority' : t.id;
    var rule = RULES.filter(function (r) { return r[0] === id; })[0];
    if (!rule) return;
    var flagged = id === 'priority' ? $('f-priority-err').textContent !== '' : t.getAttribute('aria-invalid') === 'true';
    if (flagged) setError(id, checkRule(rule));
  }
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  var started = false;
  form.addEventListener('input', function () {
    if (!started) { started = true; track('demo_form_start', { topic: topic }); }
  });

  /* ---------- Submission ---------- */
  var sending = false;
  var status = $('f-status'), submit = $('f-submit');
  function fail(type) {
    sending = false;
    submit.disabled = false;
    submit.textContent = v.submit;
    status.className = 'form-status is-error';
    status.textContent = type === 'timeout'
      ? 'This is taking too long, so we stopped. Your answers are still here: try again, or call +1 (774) 476-8407.'
      : 'We could not send your request. Your answers are still here: try again, or call +1 (774) 476-8407 or email infos@valix.ai.';
    track('demo_form_error', { error_type: type, topic: topic });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    var invalid = validate();
    if (invalid) {
      status.className = 'form-status is-error';
      status.textContent = 'Check the highlighted fields.';
      invalid.focus();
      track('demo_form_error', { error_type: 'validation', topic: topic });
      return;
    }
    sending = true;
    submit.disabled = true;
    submit.textContent = 'Sending...';
    status.className = 'form-status';
    status.textContent = '';

    var controller = 'AbortController' in window ? new AbortController() : null;
    var timedOut = false;
    var timeout = setTimeout(function () { timedOut = true; if (controller) controller.abort(); }, 15000);
    fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { Accept: 'application/json' },
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      clearTimeout(timeout);
      if (!res.ok) { fail('server'); return; }
      track('demo_request_submit', { topic: topic });
      form.hidden = true;
      var done = $('f-done');
      done.hidden = false;
      done.focus();
    }).catch(function () {
      clearTimeout(timeout);
      fail(timedOut ? 'timeout' : 'network');
    });
  });
})();
