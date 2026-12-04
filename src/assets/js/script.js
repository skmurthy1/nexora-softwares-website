document.addEventListener('DOMContentLoaded', () => {
  if (window.matchMedia('(max-width: 767px)').matches) {
    const hideHerculesBadge = () => {
      document.querySelectorAll('body *').forEach(element => {
        const text = (element.innerText || element.textContent || '').trim();
        if (!/built with hercules/i.test(text) || text.length > 80) return;
        let target = element;
        while (target.parentElement && target.parentElement !== document.body && /built with hercules/i.test((target.parentElement.innerText || target.parentElement.textContent || '').trim()) && target.parentElement.children.length <= 4) target = target.parentElement;
        target.style.setProperty('display', 'none', 'important');
      });
      // Do not hide application iframes. The React shell, website editor, and
      // its live preview all rely on iframes on small screens. Only target an
      // iframe when its own metadata identifies it as the Hercules badge.
      document.querySelectorAll('iframe[id*="hercules" i],iframe[class*="hercules" i],iframe[aria-label*="hercules" i],iframe[title*="hercules" i],[id*="hercules" i],[class*="hercules" i],[aria-label*="hercules" i],[title*="hercules" i]').forEach(element => element.style.setProperty('display', 'none', 'important'));
      document.querySelectorAll('body *').forEach(element => {
        const style = getComputedStyle(element), rect = element.getBoundingClientRect();
        if ((style.position === 'fixed' || style.position === 'sticky') && rect.width > 100 && rect.width < 320 && rect.height > 25 && rect.height < 100 && rect.right > window.innerWidth - 330 && rect.bottom > window.innerHeight - 120 && /rgb\(0, 0, 0\)|rgb\(10, 10, 10\)|rgb\(17, 17, 17\)|rgb\(20, 20, 20\)/.test(style.backgroundColor)) element.style.setProperty('display', 'none', 'important');
      });
    };
    hideHerculesBadge();
    new MutationObserver(hideHerculesBadge).observe(document.body, { childList: true, subtree: true });
  }
  document.querySelectorAll('.feature-row').forEach(row => {
    const content = row.innerHTML;
    row.insertAdjacentHTML('beforeend', content + content);
  });
  document.querySelectorAll('.testimonial-row').forEach(row => {
    const isRightRow = row.classList.contains('testimonial-row-right');
    row.classList.add('has-real-filler');
    const extraCards = isRightRow ? [
      ['★★★★★', '“We finally have one simple place for leads, reports and follow-ups.”', 'K', 'Kiran', 'Northstar Retail', 'avatar-purple'],
      ['★★★★★', '“Our online presence now looks as professional as the service we provide.”', 'J', 'Jaya Rao', 'Rao Wellness', 'avatar-teal'],
      ['★★★★★', '“The team understood our business quickly and delivered exactly what we needed.”', 'M', 'Manoj S', 'Metro Furnishings', 'avatar-red'],
      ['★★★★★', '“Our staff can manage enquiries and updates without waiting on a developer.”', 'E', 'Esha Patel', 'Greenfield Academy', 'avatar-yellow']
    ] : [
      ['★★★★★', '“Our dashboard keeps the whole team moving in the same direction.”', 'A', 'Ananya', 'Brightline Studio', 'avatar-blue'],
      ['★★★★★', '“The website gives customers a clear way to find us, call us and place an enquiry.”', 'N', 'Nikhil Verma', 'Verma Motors', 'avatar-purple'],
      ['★★★★★', '“From the first call to launch, everything was simple, clear and on time.”', 'R', 'Ritu Sharma', 'Bloom Events', 'avatar-teal'],
      ['★★★★★', '“We replaced scattered spreadsheets with one clean system everyone can use.”', 'S', 'Sameer Khan', 'Khan Traders', 'avatar-red']
    ];
    row.insertAdjacentHTML('beforeend', extraCards.map(([stars, quote, initial, name, company, avatar]) =>
      `<article class="testimonial-card"><div class="quote-stars">${stars}</div><p>${quote}</p><div class="person"><span class="person-avatar ${avatar}">${initial}</span><div><b>${name}</b><small>${company}</small></div></div></article>`
    ).join(''));
  });
  const input = document.querySelector('#serviceSearch');
  const message = document.querySelector('#searchMessage');
  const cards = [...document.querySelectorAll('.service-item')];
  const projectForm = document.querySelector('.project-prompt');
  if (projectForm) {
    const serviceInput = projectForm.querySelector('input[name="service"]');
    const ideaInput = projectForm.querySelector('textarea[name="idea"], input[name="idea"]');
    const serviceDetail = projectForm.querySelector('.service-detail');
    const serviceInfo = {
      Website: 'Design a logo and website for my interior design startup...',
      CRM: 'Build a CRM for my sales team that tracks leads, follow-ups and invoices...',
      Branding: 'Design a logo, visiting cards and a company profile for my business...',
      Marketing: 'Set up Google Business, Instagram and promo videos for my shop...'
    };
    projectForm.querySelectorAll('[data-service]').forEach(button => {
      if (button.dataset.serviceText) serviceInfo[button.dataset.service] = button.dataset.serviceText;
    });
    const resizeIdeaField = () => {
      if (ideaInput.tagName === 'TEXTAREA' && window.matchMedia('(max-width: 767px)').matches) {
        ideaInput.style.height = 'auto';
        ideaInput.style.height = `${ideaInput.scrollHeight}px`;
      }
    };
    projectForm.querySelectorAll('[data-service]').forEach(button => {
      button.addEventListener('click', () => {
        const service = button.dataset.service;
        projectForm.querySelectorAll('[data-service]').forEach(item => item.classList.remove('selected'));
        button.classList.add('selected');
        serviceInput.value = service;
        ideaInput.value = serviceInfo[service] || ideaInput.placeholder;
        resizeIdeaField();
        serviceDetail.textContent = serviceInfo[service];
        if (window.matchMedia('(max-width: 767px)').matches) {
          serviceDetail.classList.add('visible');
        } else {
          serviceDetail.classList.remove('visible');
        }
      });
    });
    ideaInput.addEventListener('input', resizeIdeaField);
  }
  const aboutStory = document.querySelector('.about-story');
  if (aboutStory && 'IntersectionObserver' in window) {
    aboutStory.classList.add('about-animate-ready');
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { aboutStory.classList.add('is-visible'); observer.disconnect(); }
    }, { threshold: 0.2 });
    observer.observe(aboutStory);
  }
  const aboutValues = document.querySelector('.about-values');
  if (aboutValues && 'IntersectionObserver' in window) {
    aboutValues.classList.add('about-animate-ready');
    const valuesObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { aboutValues.classList.add('is-visible'); valuesObserver.disconnect(); }
    }, { threshold: 0.2 });
    valuesObserver.observe(aboutValues);
  }
  const referenceBottom = document.querySelector('.reference-bottom');
  if (referenceBottom && 'IntersectionObserver' in window) {
    referenceBottom.classList.add('about-animate-ready');
    const bottomObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { referenceBottom.classList.add('is-visible'); bottomObserver.disconnect(); }
    }, { threshold: 0.2 });
    bottomObserver.observe(referenceBottom);
  }
  document.querySelectorAll('.published-section').forEach(section => {
    if (!('IntersectionObserver' in window)) return;
    section.classList.add('scroll-animate-ready');
    const publishedObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { section.classList.add('is-visible'); publishedObserver.disconnect(); }
    }, { threshold: 0.2 });
    publishedObserver.observe(section);
  });
  document.querySelectorAll('.how-section,.included-features,.studio-section,.work-section,.testimonial-section,.work-reference-projects,.work-reference-testimonials,.work-reference-cta').forEach(section => {
    if (!('IntersectionObserver' in window)) return;
    section.classList.add('home-scroll-ready');
    const homeObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { section.classList.add('home-scroll-visible'); homeObserver.disconnect(); }
    }, { threshold: 0.15 });
    homeObserver.observe(section);
  });
  const dashboardShowcase = document.querySelector('.dashboard-showcase');
  if (dashboardShowcase) dashboardShowcase.classList.add('graph-ready');
  if (dashboardShowcase && 'IntersectionObserver' in window) {
    const graphObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { dashboardShowcase.classList.add('graph-active'); graphObserver.disconnect(); }
    }, { threshold: 0.2 });
    graphObserver.observe(dashboardShowcase);
  } else if (dashboardShowcase) {
    dashboardShowcase.classList.add('graph-active');
  }
  const servicesCatalog = document.querySelector('.services-catalog');
  if (servicesCatalog && 'IntersectionObserver' in window) {
    servicesCatalog.classList.add('service-cards-ready');
    const servicesObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { servicesCatalog.classList.add('service-cards-visible'); servicesObserver.disconnect(); }
    }, { threshold: 0.15 });
    servicesObserver.observe(servicesCatalog);
  }
  const categoriesTestimonials = document.querySelector('.categories-testimonials');
  document.querySelectorAll('.categories-testimonial-row').forEach(row => {
    const testimonialCards = row.innerHTML;
    row.insertAdjacentHTML('beforeend', testimonialCards + testimonialCards);
  });
  document.querySelectorAll('.page-work .work-reference-testimonial-row.reverse').forEach(row => {
    row.insertAdjacentHTML('beforeend', '<article><b>★★★★★</b><p>Our online presence now looks as professional as the service we provide. Customers trust us before they even call.</p><strong>Jaya Rao</strong><small>Founder, Rao Wellness</small></article><article><b>★★★★★</b><p>The team understood our business quickly and delivered exactly what we needed. Everything was clear, fast and on time.</p><strong>Manoj S</strong><small>Owner, Metro Furnishings</small></article>');
  });
  if (categoriesTestimonials && 'IntersectionObserver' in window) {
    categoriesTestimonials.classList.add('categories-testimonials-ready');
    const categoriesTestimonialsObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { categoriesTestimonials.classList.add('categories-testimonials-visible'); categoriesTestimonialsObserver.disconnect(); }
    }, { threshold: 0.15 });
    categoriesTestimonialsObserver.observe(categoriesTestimonials);
  }
  const servicesCta = document.querySelector('.services-cta');
  if (servicesCta && 'IntersectionObserver' in window) {
    servicesCta.classList.add('services-cta-ready');
    const servicesCtaObserver = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { servicesCta.classList.add('services-cta-visible'); servicesCtaObserver.disconnect(); }
    }, { threshold: 0.15 });
    servicesCtaObserver.observe(servicesCta);
  }
  if (!input) return;
  input.addEventListener('input', () => {
    const term = input.value.trim().toLowerCase();
    let visible = 0;
    cards.forEach(card => {
      const match = !term || card.dataset.search.includes(term);
      card.classList.toggle('d-none', !match);
      if (match) visible++;
    });
    message.textContent = term && !visible ? 'No service found — try “website”, “CRM”, “branding”, or “marketing”.' : '';
  });
  const nav = document.querySelector('.site-nav');
  window.addEventListener('scroll', () => nav?.classList.toggle('scrolled', window.scrollY > 20));

  if (!window.bootstrap) {
    const menu = document.getElementById('mainNav');
    const menuToggle = document.querySelector('.navbar-toggler');
    const menuClose = document.querySelector('.mobile-nav-close');
    const setMenuState = open => {
      menu?.classList.toggle('show', open);
      menuToggle?.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    menuToggle?.addEventListener('click', () => setMenuState(!menu?.classList.contains('show')));
    menuClose?.addEventListener('click', () => setMenuState(false));
  }

});
