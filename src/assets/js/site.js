(function () {
  'use strict';

  var WA_NUMBER = '918880522522';
  var INQUIRY_ENDPOINT = '/functions/v1/app/api/inquiries';
  var SUBSCRIBE_ENDPOINT = '/functions/v1/app/api/subscribe';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  document.addEventListener('error', function (event) {
    var img = event.target;
    if (img && img.tagName === 'IMG' && img.dataset && img.dataset.fallback &&
      img.getAttribute('src') !== img.dataset.fallback) {
      img.src = img.dataset.fallback;
    }
  }, true);

  /* ---------------- Pricing tabs + deep links ---------------- */
  function activatePricingTab(category) {
    if (!category) return;
    var tab = document.querySelector('#pricing-tab-' + category) ||
      document.querySelector('[data-pricing-category="' + category + '"]');
    if (tab) {
      tab.click();
      var section = document.querySelector('.service-pricing') || tab;
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function applyPricingHash() {
    if (!/pricing/.test(window.location.pathname)) return;
    var hash = window.location.hash.replace('#', '');
    if (!hash) return;
    if (hash === 'pricing-faq') {
      var faq = document.getElementById('pricing-faq');
      if (faq) faq.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    activatePricingTab(hash);
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyPricingHash();
    window.addEventListener('hashchange', applyPricingHash);

    $all('.pricing-website-card[data-detail-url]').forEach(function (card) {
      function go() { window.location.href = card.getAttribute('data-detail-url'); }
      card.addEventListener('click', go);
      card.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); }
      });
    });

    /* ---------------- Category search ---------------- */
    var search = document.getElementById('categorySearch');
    if (search) {
      var cards = $all('.all-category-card');
      var status = $('.all-categories-search-status');
      var clear = $('.all-categories-search-clear');
      function applySearch() {
        var q = search.value.trim().toLowerCase();
        var shown = 0;
        cards.forEach(function (card) {
          var name = (card.getAttribute('data-category-name') || '').toLowerCase();
          var match = !q || name.indexOf(q) !== -1;
          card.hidden = !match;
          if (match) shown++;
        });
        if (status) status.textContent = q ? shown + ' categories match “' + search.value.trim() + '”' : '';
        if (clear) clear.hidden = !q;
      }
      search.addEventListener('input', applySearch);
      if (clear) clear.addEventListener('click', function () { search.value = ''; applySearch(); search.focus(); });
      applySearch();
    }

    /* ---------------- Formats filter ---------------- */
    var formatSelect = document.getElementById('formatCategorySelect');
    if (formatSelect) {
      var headings = $all('[data-format-heading]');
      var formatCards = $all('[data-format-category]');
      function applyFormatFilter(scroll) {
        var value = formatSelect.value;
        headings.forEach(function (el) { el.hidden = !!value && el.getAttribute('data-format-heading') !== value; });
        formatCards.forEach(function (el) { el.hidden = !!value && el.getAttribute('data-format-category') !== value; });
        if (value && scroll) {
          var target = document.querySelector('[data-format-heading="' + value + '"]');
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      var fromHash = (location.hash || '').match(/^#format-(.+)$/);
      if (fromHash && formatSelect.querySelector('option[value="' + fromHash[1] + '"]')) {
        formatSelect.value = fromHash[1];
      }
      applyFormatFilter(!!fromHash);
      formatSelect.addEventListener('change', function () { applyFormatFilter(true); });
    }

    /* ---------------- Inquiry form ---------------- */
    var form = document.querySelector('[data-inquiry-form]');
    if (form) {
      var startedField = form.querySelector('[name="started"]');
      if (startedField) startedField.value = String(Date.now());
      var errorBox = form.querySelector('.nexora-form-error');
      var submitBtn = form.querySelector('[type="submit"]');
      var successBox = document.querySelector('[data-form-success]');

      function setError(message) {
        if (!errorBox) return;
        errorBox.textContent = message;
        errorBox.hidden = !message;
      }

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        setError('');
        var data = new FormData(form);
        var name = String(data.get('name') || '').trim();
        var phone = String(data.get('phone') || '').replace(/[^\d]/g, '');
        var email = String(data.get('email') || '').trim();
        var service = String(data.get('service') || '').trim();
        var message = String(data.get('message') || '').trim();
        var honeypot = String(data.get('company_website') || '');
        var started = Number(data.get('started') || 0);
        var consent = Boolean(data.get('consent'));

        if (name.length < 2) { setError('Please enter your name.'); return; }
        if (!/^\d{8,15}$/.test(phone)) { setError('Please enter a valid phone number with country code, e.g. +91 98805 22522.'); return; }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Please enter a valid email address or leave it blank.'); return; }
        if (!consent) { setError('Please accept the Privacy Policy so we can reply to your enquiry.'); return; }
        if (honeypot) { return; }
        if (started && Date.now() - started < 3000) { setError('Please take a moment and submit again.'); return; }

        var payload = {
          name: name,
          phone: phone,
          email: email,
          service: service,
          message: message,
          source: window.location.pathname,
          page: document.title,
          referrer: document.referrer || '',
          utm: new URLSearchParams(window.location.search).get('utm_source') || '',
          consent: true,
          started: started || Date.now()
        };

        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }

        fetch(INQUIRY_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (!res.ok || body.ok !== true) throw new Error(body.error || 'request_failed');
            return body;
          });
        }).then(function () {
          var waText = 'Hi Nexora Softwares, I would like a quote. My name is ' + name +
            (service ? '. Service: ' + service : '') +
            (message ? '. Details: ' + message : '') + '.';
          var waLink = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(waText);
          if (successBox) {
            var waAnchor = successBox.querySelector('[data-whatsapp-fallback]');
            if (waAnchor) waAnchor.href = waLink;
            form.hidden = true;
            successBox.hidden = false;
          }
          if (window.gtag) window.gtag('event', 'generate_lead', { service: service });
        }).catch(function () {
          setError('We could not send your enquiry right now. Please call or WhatsApp us instead.');
        }).then(function () {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Send enquiry'; }
        });
      });

      /* Prefill from ?service= / ?plan= / ?category= / ?message= */
      var params = new URLSearchParams(window.location.search);
      var serviceParam = params.get('service');
      var planParam = params.get('plan');
      var categoryParam = params.get('category');
      var messageParam = params.get('message') || params.get('idea');
      var serviceField = form.querySelector('[name="service"]');
      if (serviceParam && serviceField) {
        var wanted = serviceParam.toLowerCase().replace(/[-_]+/g, ' ').trim();
        var synonyms = {
          websites: 'website', website: 'website',
          software: 'software', crm: 'crm', erp: 'erp',
          branding: 'identity', brand: 'identity',
          marketing: 'marketing', 'digital marketing': 'marketing',
          complete: 'complete'
        };
        var wantedKey = synonyms[wanted] || wanted;
        var matched = false;
        $all('option', serviceField).forEach(function (opt) {
          if (matched) return;
          var value = opt.value.toLowerCase().replace(/[-_]+/g, ' ').trim();
          var text = opt.textContent.toLowerCase().replace(/[-_]+/g, ' ').trim();
          if (value && (value === wanted || value.indexOf(wanted) !== -1 || wanted.indexOf(value) !== -1 ||
            (wantedKey && (value.indexOf(wantedKey) !== -1 || text.indexOf(wantedKey) !== -1)))) {
            serviceField.value = opt.value;
            matched = true;
          }
        });
        if (!matched) {
          $all('optgroup', serviceField).forEach(function (group) {
            if (matched) return;
            var label = group.label.toLowerCase().replace(/[-_]+/g, ' ').trim();
            if (label && (label.indexOf(wanted) !== -1 || wanted.indexOf(label) !== -1 ||
              (wantedKey && label.indexOf(wantedKey) !== -1))) {
              var first = group.querySelector('option');
              if (first) { serviceField.value = first.value; matched = true; }
            }
          });
        }
      }
      var messageField = form.querySelector('[name="message"]');
      if (messageField && (planParam || categoryParam || messageParam)) {
        var bits = [];
        if (planParam) bits.push('I am interested in the ' + planParam + ' format.');
        if (categoryParam) bits.push('My business is in ' + categoryParam.replace(/-/g, ' ') + '.');
        if (messageParam) bits.push(messageParam);
        if (!messageField.value) messageField.value = bits.join(' ');
      }
    }

    /* ---------------- Newsletter ---------------- */
    var newsletter = document.querySelector('.newsletter form');
    if (newsletter) {
      newsletter.addEventListener('submit', function (event) {
        event.preventDefault();
        var input = newsletter.querySelector('input[type="email"]');
        var button = newsletter.querySelector('button');
        if (!input || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) {
          if (input) { input.focus(); input.reportValidity && input.reportValidity(); }
          return;
        }
        if (button) { button.disabled = true; button.textContent = 'Sending…'; }
        fetch(SUBSCRIBE_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: input.value.trim(), source: window.location.pathname })
        }).then(function (res) {
          if (!res.ok) throw new Error('failed');
          return res.json();
        }).then(function () {
          if (button) { button.textContent = 'Subscribed'; }
          input.value = '';
          setTimeout(function () { if (button) { button.disabled = false; button.textContent = 'Subscribe'; } }, 4000);
        }).catch(function () {
          if (button) { button.disabled = false; button.textContent = 'Subscribe'; }
          input.focus();
        });
      });
    }
  });
})();
