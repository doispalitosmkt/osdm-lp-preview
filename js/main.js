(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Tracking: every event goes to dataLayer, ready for GTM.
     Primary conversions: audit_form_submit, click_phone. Secondary: click_email, form_start, cta_click. */
  window.dataLayer = window.dataLayer || [];
  function track(event, data) { window.dataLayer.push(Object.assign({ event: event }, data || {})); }

  $$('[data-track]').forEach(function (el) {
    el.addEventListener('click', function () { track(el.dataset.track, { where: el.dataset.where }); });
  });

  /* Hero list: what the visitor hands over is carried into the form */
  var form = $('#auditForm');
  var tasks = $$('.task');
  var goText = $('#listGo');

  function chip(service) {
    return $$('input[name=services]', form).filter(function (i) { return i.value === service; })[0];
  }
  function syncList() {
    var n = tasks.filter(function (t) { return t.getAttribute('aria-pressed') === 'true'; }).length;
    goText.textContent = !n ? 'Hand over the list'
      : n === tasks.length ? 'Hand over the lot'
      : 'Hand over ' + n + (n === 1 ? ' thing' : ' things');
  }
  tasks.forEach(function (t) {
    t.addEventListener('click', function () {
      var on = t.getAttribute('aria-pressed') !== 'true';
      t.setAttribute('aria-pressed', String(on));
      $('#list').classList.add('used');
      var c = chip(t.dataset.service);
      if (c) c.checked = on;
      syncList();
      if (on) track('task_handover', { service: t.dataset.service });
    });
  });
  /* and back: unticking a service in the form updates the list */
  $$('input[name=services]', form).forEach(function (i) {
    i.addEventListener('change', function () {
      tasks.forEach(function (t) { if (t.dataset.service === i.value) t.setAttribute('aria-pressed', String(i.checked)); });
      syncList();
    });
  });

  /* Seven suppliers to one account lead */
  var stage = $('#stage');
  var switches = $$('.switch button');
  var touched = false;
  /* merged state: the seven services sit in a ring inside the big dot */
  $$('.node', stage).forEach(function (n, i, all) {
    var a = (i / all.length) * Math.PI * 2 - Math.PI * 0.79;
    n.style.setProperty('--nx', 'calc(var(--cx) + var(--r) * ' + Math.cos(a).toFixed(3) + ')');
    n.style.setProperty('--ny', 'calc(var(--cy) + var(--r) * ' + Math.sin(a).toFixed(3) + ')');
  });
  function setStage(state) {
    stage.dataset.state = state;
    switches.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.state === state)); });
  }
  switches.forEach(function (b) {
    b.addEventListener('click', function () { touched = true; setStage(b.dataset.state); });
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      setTimeout(function () { if (!touched) setStage('osdm'); }, 2200);
    }, { threshold: 0.6 });
    io.observe(stage);
  }

  /* Prices by commitment */
  $$('input[name=term]').forEach(function (r) {
    r.addEventListener('change', function () {
      $$('.price b').forEach(function (b) {
        b.textContent = '€' + Math.round(b.dataset.base * (100 - r.value) / 100).toLocaleString('en-IE');
      });
      track('plan_term', { discount: r.value });
    });
  });
  $$('[data-plan]').forEach(function (a) {
    a.addEventListener('click', function () {
      $('#plan').value = a.dataset.plan;
      var note = $('#planNote');
      note.textContent = 'You’re asking about ' + a.dataset.plan + '.';
      note.hidden = false;
      track('plan_click', { plan: a.dataset.plan });
    });
  });

  /* Case studies: open over the page. The phone's Back button closes the case instead of leaving. */
  var openCase = null, caseTrigger = null;
  function hideCase() {
    if (!openCase) return;
    var d = openCase; openCase = null;
    d.close();
    document.documentElement.classList.remove('locked');
    if (caseTrigger) caseTrigger.focus({ preventScroll: true });
  }
  function closeCase() { if (history.state && history.state.osdmCase) history.back(); else hideCase(); }
  $$('[data-case]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = $('#case-' + b.dataset.case);
      if (!d.showModal) return;
      caseTrigger = b; openCase = d;
      document.documentElement.style.setProperty('--sbw', (innerWidth - document.documentElement.clientWidth) + 'px');
      document.documentElement.classList.add('locked');
      d.showModal();
      $('.cs-scroll', d).scrollTop = 0;
      history.pushState({ osdmCase: b.dataset.case }, '');
      track('case_open', { case: b.dataset.case });
    });
  });
  addEventListener('popstate', hideCase);
  $$('dialog.cs').forEach(function (d) {
    d.addEventListener('cancel', function (e) { e.preventDefault(); closeCase(); });
    d.addEventListener('click', function (e) { if (e.target === d) closeCase(); });
    $('[data-close]', d).addEventListener('click', closeCase);
    $('.cs-foot .btn', d).addEventListener('click', function () {
      history.replaceState(null, '');
      caseTrigger = null;
      hideCase();
    });
  });

  /* Form: without an endpoint it stays off */
  var btn = $('button[type=submit]', form);
  btn.disabled = !form.dataset.endpoint;
  var started = false;
  form.addEventListener('focusin', function () {
    if (!started) { started = true; track('form_start', { form: 'audit' }); }
  });
  var rules = {
    name: function (v) { return v ? '' : 'Tell us your name so we know who to ask for.'; },
    email: function (v) { return !v ? 'We need an email address to reply to.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'That email doesn’t look right. Check for a typo.'; },
    phone: function (v) { return !v || v.replace(/\D/g, '').length >= 7 ? '' : 'That number looks too short.'; }
  };
  function check(id) {
    var el = $('#' + id), msg = rules[id](el.value.trim());
    $('#e-' + id).textContent = msg;
    if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    return !msg;
  }
  Object.keys(rules).forEach(function (id) {
    $('#' + id).addEventListener('blur', function () { if (this.value.trim() || this.hasAttribute('aria-invalid')) check(id); });
  });

  function finish() {
    form.hidden = true;
    var d = $('#done');
    d.hidden = false;
    d.focus({ preventScroll: true });
    $('.card').scrollIntoView({ block: 'center' });
    $('#bar').classList.remove('on');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = Object.keys(rules).filter(function (id) { return !check(id); });
    if (bad.length) { $('#' + bad[0]).focus(); return; }
    var fd = new FormData(form);
    if (fd.get('company_fax')) return;
    var data = {};
    fd.forEach(function (v, k) { if (k !== 'services' && k !== 'company_fax') data[k] = v; });
    data.services = fd.getAll('services');
    /* keep campaign data so each lead can be traced back to its ad */
    new URLSearchParams(location.search).forEach(function (v, k) { if (/^(utm_|gclid|gbraid|wbraid|fbclid)/.test(k)) data[k] = v; });

    var url = form.dataset.endpoint;
    if (!url) return;

    btn.disabled = true; btn.textContent = 'Sending…'; $('#e-form').textContent = '';
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        track('audit_form_submit', { services: data.services.join(', '), plan: data.plan });
        finish();
      })
      .catch(function () {
        btn.disabled = false; btn.textContent = 'Get my free audit';
        $('#e-form').textContent = 'That didn’t send. Try again, or call us on 083 444 5553.';
      });
  });

  /* Phone bar: on after the hero, off while the form is on screen */
  var bar = $('#bar');
  if ('IntersectionObserver' in window) {
    var seen = { hero: true, audit: false };
    var bo = new IntersectionObserver(function (es) {
      es.forEach(function (en) { seen[en.target.classList.contains('hero') ? 'hero' : 'audit'] = en.isIntersecting; });
      bar.classList.toggle('on', !seen.hero && !seen.audit);
    });
    bo.observe($('.hero')); bo.observe($('.audit'));
  }

  $('#yr').textContent = new Date().getFullYear();
})();
