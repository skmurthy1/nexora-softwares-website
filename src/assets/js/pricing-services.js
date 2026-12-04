document.addEventListener('DOMContentLoaded', function () {
  var section = document.querySelector('.pricing-reference .service-pricing');
  if (!section) return;
  var tabs = Array.from(section.querySelectorAll('[role="tab"]'));
  var panels = section.querySelectorAll('[role="tabpanel"]');

  function selectTab(tab) {
    tabs.forEach(function (item) {
      var active = item === tab;
      item.classList.toggle('active', active);
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });
    panels.forEach(function (panel) {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
    });
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { selectTab(tab); });
    tab.addEventListener('keydown', function (event) {
      var next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectTab(tabs[next]);
      tabs[next].focus();
    });
  });

  var hashMap = {
    websites: 'websites', software: 'software', crm: 'software',
    marketing: 'marketing', branding: 'branding',
    complete: 'complete', 'complete-business-online-solutions': 'complete'
  };

  function applyHash() {
    var target = hashMap[window.location.hash.replace('#', '')];
    if (!target) return;
    var tab = document.getElementById('pricing-tab-' + target) ||
      section.querySelector('[data-pricing-category="' + target + '"]');
    if (tab) selectTab(tab);
  }

  applyHash();
  window.addEventListener('hashchange', applyHash);
});
