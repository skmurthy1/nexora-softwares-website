import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');
const readRaw = (name) => read('raw/' + name);
const write = (p, data) => {
  const file = path.join(DIST, p);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};

const site = JSON.parse(read('data/site.json'));
if (process.env.SITE_DOMAIN) site.domain = process.env.SITE_DOMAIN;
if (process.env.ANALYTICS === 'off' && site.analytics) site.analytics.enabled = false;
const catalog = JSON.parse(read('data/services.json'));
const groups = catalog.groups;
const services = catalog.services;
const categoriesData = JSON.parse(read('data/categories.json')).categories;
const formats = JSON.parse(read('data/formats.json')).templates;

const esc = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
const groupOf = (key) => groups.find((g) => g.key === key);
const serviceOf = (slug) => services.find((s) => s.slug === slug);
const categoryOf = (slug) => categoriesData.find((c) => c.slug === slug);
const catBySlug = new Map(categoriesData.map((c) => [c.slug, c]));
const originalCategorySlugs = {
  fabricaters: 'fabricators',
  'furniture-sales-ansd-service': 'furniture-sales-and-service',
  'realestate-agent': 'real-estate-agent',
  'stationary-shops': 'stationery-shops',
  'vehical-shop': 'vehicle-shop',
  'painting-constructors': 'painting-contractors'
};

const TINTS = [
  ['#17245f', '#3343a1'],
  ['#3b2a63', '#7459e8'],
  ['#123f3a', '#2f9e7a'],
  ['#4a2433', '#d94f6d'],
  ['#4d3b12', '#b98a2e'],
  ['#1f3346', '#3f6fd8']
];
const tintFor = (index) => TINTS[index % TINTS.length];

/* ------------------------------------------------------------------ */
/* Shared shell: head, nav, footer, analytics                          */
/* ------------------------------------------------------------------ */

const CSS_FILES = [
  'style.css',
  'frontend-background.css?v=4',
  'logo-theme.css?v=12',
  'nav-active.css?v=1',
  'reference-home.css?v=7',
  'home-overrides.css?v=43',
  'hero-palette.css?v=4',
  'site-typography.css?v=16',
  'responsive.css?v=4',
  'cta-button-colors.css?v=3',
  'home-metrics-text.css?v=1',
  'react-home-widget.css?v=1',
  'pricing-reference.css?v=10',
  'pricing-services.css?v=4',
  'services.css?v=13',
  'all-categories.css',
  'categories-reference.css',
  'category-detail.css?v=2',
  'category-detail-horizontal.css?v=8',
  'category-services-enhanced.css?v=11',
  'category-premium.css?v=3',
  'website-formats.css',
  'website-formats-actions.css',
  'contact-reference.css',
  'policy.css?v=1',
  'work-reference.css',
  'work-cta-match.css',
  'additions.css?v=2'
];

/* Bundles are written once per build; pages reference the hashed names. */
let CSS_BUNDLE = '/assets/css/site.css';
let JS_BUNDLE = '/assets/js/app.js';

function bundleAssets() {
  const stripQuery = (f) => f.split('?')[0];
  const readAsset = (p) => fs.readFileSync(path.join(SRC, 'assets', p), 'utf8');
  const cssParts = [
    readAsset('fonts/fonts.css'),
    readAsset('vendor/bootstrap.min.css'),
    readAsset('vendor/bootstrap-icons.min.css'),
    ...CSS_FILES.map((f) => readAsset('css/' + stripQuery(f)))
  ];
  let css = cssParts.join('\n');
  css = css.replace(/url\((["']?)(?:\.\/)?fonts\//g, 'url($1/assets/vendor/fonts/');
  const cssHash = crypto.createHash('sha1').update(css).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(DIST, 'assets/css/site.' + cssHash + '.css'), css);
  CSS_BUNDLE = '/assets/css/site.' + cssHash + '.css';

  const jsParts = [
    readAsset('js/script.js'),
    readAsset('js/site.js'),
    readAsset('js/pricing-services.js')
  ];
  const js = jsParts.join('\n;\n');
  const jsHash = crypto.createHash('sha1').update(js).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(DIST, 'assets/js/app.' + jsHash + '.js'), js);
  JS_BUNDLE = '/assets/js/app.' + jsHash + '.js';
}

function analyticsSnippet() {
  if (!site.analytics || site.analytics.enabled !== true) return '';
  const tag = site.analytics.googleTag;
  const ads = site.analytics.adsTag;
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${tag}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${tag}');${ads ? `gtag('config','${ads}');` : ''}</script>`;
}

function pageTitle(base) {
  return base.length + site.name.length + 3 <= 65 ? `${base} — ${site.name}` : `${base} — Nexora`;
}

function clipDesc(text, max = 158) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return (at > 80 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '') + '…';
}

function leadSentences(text, budget) {
  const parts = text.match(/[^.!?]+[.!?]+/g) || [text];
  let out = '';
  for (const p of parts) {
    if ((out + p).trim().length > budget) break;
    out += p;
  }
  return out.trim();
}

function head({ title, description, canonical, extraHead = '', noindex = false }) {
  const canonicalUrl = canonical ? site.domain + canonical : '';
  const socialImage = site.domain + '/assets/images/og-image.jpg';
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">'}
<meta name="author" content="${esc(site.name)}">
<link rel="icon" href="/assets/images/tlogo1.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/images/apple-touch-icon.png">
<link rel="preconnect" href="https://www.googletagmanager.com">
<link rel="preload" href="/assets/fonts/dm-sans-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/space-grotesk-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS_BUNDLE}">
${canonicalUrl ? `<link rel="canonical" href="${esc(canonicalUrl)}">` : ''}
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_IN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonicalUrl ? `<meta property="og:url" content="${esc(canonicalUrl)}">` : ''}
<meta property="og:image" content="${esc(socialImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(site.name)} — websites, software and marketing for growing businesses">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(socialImage)}">
<meta name="theme-color" content="#f7f6f2">
${analyticsSnippet()}
${extraHead}`;
}

function nav(active) {
  const link = (key, href, label) =>
    `<li class="nav-item"><a class="nav-link${active === key ? ' active' : ''}" href="${href}" target="_top">${label}</a></li>`;
  const featured = categoriesData.filter((c) => c.featured && c.thumb).slice(0, 5);
  const dropdownItems = featured.map((c) => `<li><a class="dropdown-item category-image-card" href="/categories/${c.slug}.html"><img class="category-thumb" src="/assets/images/category-thumbs/${c.thumb.replace(/\.png$/, '')}-nav.jpg" alt="" width="56" height="56" loading="lazy" decoding="async"><span class="category-card-label"><i class="${c.icon}" aria-hidden="true"></i>${esc(c.name)}</span></a></li>`).join('');
  return `<nav class="navbar navbar-expand-lg fixed-top site-nav"><div class="container"><a class="navbar-brand logo-wrap" href="/" aria-label="${esc(site.name)}"><span class="footer-brand-mark"><img src="/assets/images/tlogo1.png" alt="${esc(site.name)}"></span><span class="footer-brand-name">${esc(site.name)}</span></a><button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button><div class="collapse navbar-collapse" id="mainNav"><button class="mobile-nav-close" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-label="Close navigation">×</button><ul class="navbar-nav ms-auto align-items-lg-center gap-lg-3">${link('home', '/', 'Home')}${link('about', '/about.html', 'About')}${link('services', '/services.html', 'Services')}<li class="nav-item dropdown"><a class="nav-link dropdown-toggle${active === 'categories' ? ' active' : ''}" href="/categories.html" role="button" aria-expanded="false">Categories</a><ul class="dropdown-menu category-dropdown-menu"><li class="category-dropdown-title">INDUSTRIES WE BUILD FOR</li>${dropdownItems}<li><a class="dropdown-item category-menu-more" href="/categories.html"><span class="category-more-icon"><i class="bi bi-arrow-up-right" aria-hidden="true"></i></span><span class="category-more-copy"><small>EXPLORE MORE</small><strong>Click here to see more categories</strong><em>50 total categories <i class="bi bi-arrow-right" aria-hidden="true"></i></em></span></a></li></ul></li>${link('formats', '/formats.html', 'Formats')}${link('pricing', '/pricing.html', 'Pricing')}${link('work', '/work.html', 'Work')}${link('contact', '/contact.html', 'Contact')}<li class="nav-item"><a class="btn btn-dark rounded-pill nav-cta" href="/contact.html">Start Your Project <i class="bi bi-arrow-right"></i></a></li></ul></div></div></nav>`;
}

function footer() {
  const policyLinks = [
    ['terms-and-conditions', 'Terms &amp; Conditions'],
    ['privacy-policy', 'Privacy Policy'],
    ['shipping-policy', 'Delivery Policy'],
    ['return-policy', 'Return Policy'],
    ['refund-policy', 'Refund Policy'],
    ['cancellation-policy', 'Cancellation Policy']
  ].map(([slug, label]) => `<a class="footer-policy-link" href="/policies/${slug}.html">${label}</a>`).join('');
  return `<div class="footer-rainbow-rule" aria-hidden="true"><i></i><i></i><i></i><i></i></div><footer class="site-footer"><div class="container footer-main"><div class="footer-brand"><a class="footer-logo" href="/"><span class="footer-brand-mark"><img src="/assets/images/tlogo1.png" alt="${esc(site.name)}"></span><span class="footer-brand-name">${esc(site.name)}</span></a><p>Modern websites, business software and digital marketing for growing businesses, delivered fast, priced honestly.</p><div class="footer-contact">☎ &nbsp; <a href="tel:${site.phoneHref}" style="color:inherit;text-decoration:none">${site.phone}</a></div><div class="footer-contact">✉ &nbsp; <a href="mailto:${site.email}" style="color:inherit;text-decoration:none">${site.email}</a></div><div class="footer-contact">⚲ &nbsp; ${esc(site.address)}</div>${site.gstin ? `<div class="footer-contact">GSTIN &nbsp; <span>${esc(site.gstin)}</span></div>` : ''}<a class="whatsapp-button" href="https://wa.me/${site.whatsapp}" target="_blank" rel="noopener"><i class="bi bi-whatsapp" aria-hidden="true"></i> Chat on WhatsApp</a><div class="footer-social-links"></div></div><div class="footer-links"><div><h6>Terms &amp; Policies</h6>${policyLinks}</div></div><div class="footer-links"><h6>Services</h6><a href="/services.html">Website Design</a><a href="/services.html">Software &amp; CRM</a><a href="/services.html">Digital Marketing</a><a href="/services.html">Brand Identity</a></div><div class="footer-links"><h6>Popular</h6><a href="/services/business-website-design.html">Business Website</a><a href="/services/ecommerce-website-design.html">e-Commerce Website</a><a href="/services/workflow-management-and-crm-software.html">Workflow &amp; CRM Software</a><a href="/services/company-profile-creation.html">Company Profile</a></div><div class="footer-links"><h6>Company</h6><a href="/about.html">About us</a><a href="/work.html">Our work</a><a href="/pricing.html#pricing-faq">FAQ</a><a href="/contact.html">Contact</a></div><div class="newsletter"><div><strong>Tips to grow your business online</strong><span>One short email a month. No spam, unsubscribe anytime.</span></div><form action="/functions/v1/app/api/subscribe" method="post"><input type="email" name="email" placeholder="you@company.com" aria-label="Email address" required><button type="submit">Subscribe</button></form></div><div class="footer-bottom"><span>© 2026 ${esc(site.name)}. All rights reserved.</span><span>You GET What You EXPECT.</span></div></div></footer>`;
}

function labelTestimonials(html) {
  return html.replace(/<article(\s+class="testimonial-card")?\s*>([\s\S]*?)<\/article>/g, (m, cls, body) => {
    const isBareTestimonial = !cls && /^\s*<b>★/.test(body);
    if (!cls && !isBareTestimonial) return m;
    const name = (body.match(/<strong>([^<]+)<\/strong>/) || [])[1];
    const label = name ? `Testimonial from ${name.replace(/"/g, '&quot;')}` : 'Client testimonial';
    return `<article${cls || ''} aria-label="${label}">${body}</article>`;
  });
}

function shell({ page, title, description, canonical, bodyClass = '', mainClass = '', extraHead = '', content, extraScripts = '', noindex = false }) {
  content = labelTestimonials(content);
  return `<!DOCTYPE html><html lang="en-IN"><head>${head({ title, description, canonical, extraHead, noindex })}</head><body class="${esc(bodyClass)}"><a class="skip-link" href="#main">Skip to main content</a>${nav(page)}<main id="main"${mainClass ? ` class="${esc(mainClass)}"` : ''}>${content}</main>${footer()}<script defer src="/assets/vendor/bootstrap.bundle.min.js"></script><script defer src="${JS_BUNDLE}"></script>${extraScripts}</body></html>`;
}

function extractMain(html) {
  const start = html.indexOf('<main');
  if (start === -1) throw new Error('main not found');
  const openEnd = html.indexOf('>', start) + 1;
  const footer = html.indexOf('<div class="footer-rainbow-rule"');
  let out = html.slice(openEnd, footer === -1 ? html.length : footer);
  out = out.replace(/<link[^>]+href="assets\/css\/[^"]*"[^>]*>/g, '');
  out = out.replace(/<\/?main(?:\s[^>]*)?>/g, '');
  return out;
}

function removeScriptsContaining(html, needles) {
  let out = html;
  for (const needle of needles) {
    let idx;
    while ((idx = out.indexOf(needle)) !== -1) {
      const start = out.lastIndexOf('<script', idx);
      const end = out.indexOf('</script>', idx);
      if (start === -1 || end === -1) break;
      out = out.slice(0, start) + out.slice(end + '</script>'.length);
    }
  }
  return out;
}

function fixLinks(html) {
  let out = html;
  out = out.replace(/href="https:\/\/wa\.me\/910000000000"/g, `href="https://wa.me/${site.whatsapp}"`);
  out = out.replace(/href="(?:https:\/\/nexorasoftwares\.com)?\/legacy\/policy\?type=([a-z-]+)"/g, 'href="/policies/$1.html"');
  out = out.replace(/href="policy\?type=([a-z-]+)"/g, 'href="/policies/$1.html"');
  out = out.replace(/href="category\?category=([a-z0-9-]+)"/g, (m, slug) => `href="/categories/${originalCategorySlugs[slug] || slug}.html"`);
  out = out.replace(/href="categories\.php#([a-z-]+)"/g, 'href="/pricing.html#$1"');
  out = out.replace(/href="contactus\.php\?service=([^"&]+)"/g, 'href="/contact.html?service=$1"');
  out = out.replace(/href="website-detail\.php\?template=[^"]*"/g, 'href="/formats.html"');
  out = out.replace(/action="login-options[^"]*"/g, 'action="/contact.html"');
  out = out.replace(/href="login-options[^"]*"/g, 'href="/contact.html"');
  out = out.replace(/href="project-login"/g, 'href="/contact.html"');
  out = out.replace(/href="package-selection\.php\?service=complete"/g, 'href="/contact.html?service=complete-business-online-solutions"');
  out = out.replace(/href="service\/website-design"/g, 'href="/pricing.html#websites"');
  const staticMap = {
    'index.php': '/',
    'about.php': '/about.html',
    'services': '/services.html',
    'services.php': '/services.html',
    'categories.php': '/categories.html',
    'all-categories': '/categories.html',
    'website-formats.php': '/formats.html',
    'pricing.php': '/pricing.html',
    'work.php': '/work.html',
    'contact': '/contact.html',
    'contactus.php': '/contact.html'
  };
  for (const [from, to] of Object.entries(staticMap)) {
    out = out.replace(new RegExp(`href="${from.replace(/[.?]/g, '\\$&')}"`, 'g'), `href="${to}"`);
  }
  out = out.replace(/(href|src)="assets\//g, '$1="/assets/');
  out = out.replace(/srcset="assets\//g, 'srcset="/assets/');
  out = out.replace(/(['"(])assets\/images\//g, '$1/assets/images/');
  out = out.replace(/(\/assets\/images\/category-thumbs\/[^"?\s]+)\.png/g, '$1.jpg');
  out = out.replace(/(\/assets\/images\/dashboard-(?:preview|proof))\.png/g, '$1.jpg');
  out = out.replace(/(\/assets\/uploads\/page-content\/[^"?\s]+)\.png/g, '$1.jpg');
  out = out.replace(/(\/assets\/uploads\/website-designs\/[^"?\s]+)\.png/g, '$1.jpg');
  out = out.replace(/<img class="(dashboard-[^"]*|category-thumb)" /g, '<img class="$1" loading="lazy" decoding="async" ');
  out = out.replace(/\sdata-no-clean-url="true"/g, '');
  out = out.replace(/contactus\.php\?service=/g, '/contact.html?service=');
  return out;
}

/* ------------------------------------------------------------------ */
/* Structured data                                                     */
/* ------------------------------------------------------------------ */

const localBusinessLd = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: site.name,
  url: site.domain,
  telephone: site.phoneHref,
  email: site.email,
  description: site.description,
  address: {
    '@type': 'PostalAddress',
    streetAddress: site.address,
    addressLocality: 'Bengaluru',
    addressRegion: 'Karnataka',
    postalCode: '560113',
    addressCountry: 'IN'
  },
  geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng },
  taxID: site.gstin || undefined,
  openingHours: 'Mo-Sa 09:30-19:00',
  priceRange: '₹₹',
  currenciesAccepted: 'INR',
  paymentAccepted: 'UPI, Bank transfer, Cash',
  logo: site.domain + '/assets/images/tlogo1.png',
  image: site.domain + '/assets/images/og-image.jpg',
  areaServed: { '@type': 'City', name: 'Bengaluru' }
};
const ldScript = (obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;
const crumbsLd = (items) => ldScript({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.name,
    item: site.domain + item.url
  }))
});
const organizationLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: site.name,
  url: site.domain,
  logo: site.domain + '/assets/images/tlogo1.png',
  image: site.domain + '/assets/images/og-image.jpg',
  email: site.email,
  telephone: site.phoneHref,
  taxID: site.gstin || undefined,
  address: localBusinessLd.address
};
const websiteLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: site.name,
  url: site.domain,
  inLanguage: 'en-IN',
  publisher: { '@type': 'Organization', name: site.name, url: site.domain, logo: site.domain + '/assets/images/tlogo1.png' }
};

/* ------------------------------------------------------------------ */
/* 1. Home                                                             */
/* ------------------------------------------------------------------ */

function buildHome() {
  let content = fixLinks(extractMain(readRaw('home.html')));
  content = removeScriptsContaining(content, ['clean-urls', 'unpkg.com/react', 'home-react-widget', 'bootstrap.bundle.min.js', 'assets/js/script.js']);
  content = content.replace('delivered in 24 hours', 'with a fixed-price quote in 24 hours');
  write('index.html', shell({
    page: 'home',
    title: `${site.name} — Websites, software & marketing`,
    description: site.description,
    canonical: '/',
    bodyClass: 'page-home',
    extraHead: ldScript(localBusinessLd) + ldScript(organizationLd) + ldScript(websiteLd),
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 2. About                                                            */
/* ------------------------------------------------------------------ */

function buildAbout() {
  let content = fixLinks(extractMain(readRaw('about.html')));
  content = content.replace('publishedproduct', 'published product');
  write('about.html', shell({
    page: 'about',
    title: `About ${site.name} — a digital studio for growing businesses`,
    description: 'We build websites, software, brands and marketing for growing businesses with clear prices, fast delivery and a team that picks up the phone.',
    canonical: '/about.html',
    bodyClass: 'page-about',
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 3. Services                                                         */
/* ------------------------------------------------------------------ */

const GROUP_VISUALS = {
  websites: { icon: 'bi bi-globe2', color: 'icon-teal', title: 'Website Designing', desc: 'Business · e-Commerce · Portfolio · Directory · LMS', href: '/pricing.html#websites' },
  software: { icon: 'bi bi-diagram-3', color: 'icon-purple', title: 'Software', desc: 'CRM · ERP · Billing · GST · Portals · Apps', href: '/pricing.html#software' },
  branding: { icon: 'bi bi-palette', color: 'icon-red', title: 'Branding', desc: 'Logo · Profile · Cards · Brochures', href: '/pricing.html#branding' },
  marketing: { icon: 'bi bi-megaphone', color: 'icon-orange', title: 'Digital Marketing', desc: 'GMB · YouTube · Social · Promo videos', href: '/pricing.html#marketing' },
  complete: { icon: 'bi bi-grid-1x2', color: 'icon-blue', title: 'Complete Business Online Solutions', desc: 'Website · CRM · Marketing · Branding', href: '/pricing.html#complete' }
};

function offerCard(group) {
  const visual = GROUP_VISUALS[group.key];
  const features = group.features.map((f) => `<div><i class="bi bi-check2"></i>${esc(f)}</div>`).join('');
  return `<div class="col-md-6"><article class="service-offer-card"><div class="service-offer-top"><i class="${visual.icon} ${visual.color}"></i><strong>from ${inr(group.priceFrom)}</strong></div><h3>${esc(visual.title)}</h3><p class="service-offer-description">${esc(visual.desc)}</p><div class="service-features">${features}</div><a class="service-details-link" href="${visual.href}">See plans &amp; prices <i class="bi bi-arrow-right"></i></a></article></div>`;
}

function buildServices() {
  let content = fixLinks(extractMain(readRaw('services.html')));
  const start = content.indexOf('<section class="services-catalog');
  const end = content.indexOf('</section>', start) + '</section>'.length;
  const catalogSection = `<section class="services-catalog section-padding"><div class="container"><div class="row g-4">${groups.map(offerCard).join('')}</div></div></section>`;
  content = content.slice(0, start) + catalogSection + content.slice(end);
  write('services.html', shell({
    page: 'services',
    title: `Services & prices — ${site.name}`,
    description: 'Websites from ₹5,000, CRM software from ₹2,000, branding from ₹500 and digital marketing from ₹800. See every service and price in one place.',
    canonical: '/services.html',
    bodyClass: 'page-categories',
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 4. Categories                                                       */
/* ------------------------------------------------------------------ */

function categoryCard(c, index) {
  const [a, b] = tintFor(index);
  const art = c.thumb
    ? `<img src="/assets/images/category-thumbs/${c.thumb.replace(/\.png$/, '.jpg')}" alt="${esc(c.name)}" loading="lazy" decoding="async">`
    : `<span class="category-tile-art" style="--tile-a:${a};--tile-b:${b}"><i class="${c.icon}"></i><b>${esc(c.name)}</b></span>`;
  return `<a class="all-category-card" data-category-name="${esc(c.name.toLowerCase())}" href="/categories/${c.slug}.html">${art}<span class="all-category-card-overlay"></span><span class="all-category-card-content"><strong>${esc(c.name)}</strong><small>View category <i class="bi bi-arrow-up-right" aria-hidden="true"></i></small></span></a>`;
}

function buildCategories() {
  let content = fixLinks(extractMain(readRaw('categories.html')));
  const gridStart = content.indexOf('<div class="all-categories-grid">') + '<div class="all-categories-grid">'.length;
  const gridEnd = content.indexOf('</div>', gridStart);
  const cards = categoriesData.map(categoryCard).join('');
  content = content.slice(0, gridStart) + cards + content.slice(gridEnd);
  write('categories.html', shell({
    page: 'categories',
    title: `Industries we build for — ${site.name}`,
    description: 'Websites, software, branding and marketing tailored to 50 industries — healthcare, fitness, real estate, travel, e-commerce and more.',
    canonical: '/categories.html',
    bodyClass: 'page-all_categories',
    mainClass: 'all-categories-page',
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 5. Formats                                                          */
/* ------------------------------------------------------------------ */

const SYNTH_STANDARD = [
  { suffix: 'Basic Website', price: 5000, desc: '5-page mobile-ready website with enquiry forms and WhatsApp chat.' },
  { suffix: 'Premium Website', price: 10000, desc: '10-page website with richer sections, SEO setup and enquiry flows.' }
];

function formatCard({ name, price, desc, image, category, tintIndex, kind, hidden }) {
  const [a, b] = tintFor(tintIndex);
  const cat = categoryOf(category);
  const art = image
    ? `<img class="website-format-thumb" src="/assets/uploads/${image}" alt="${esc(name)} preview" loading="lazy" decoding="async">`
    : `<span class="format-art" style="position:absolute;inset:0;background:linear-gradient(135deg,${a},${b})"><i class="${cat ? cat.icon : 'bi bi-window'}"></i><span>${esc(cat ? cat.name : 'Website')}</span></span>`;
  const priceLabel = price ? inr(price) : 'Custom quote';
  return `<article class="website-format-card" data-format-category="${category}" data-format-kind="${kind || 'template'}"${hidden ? ' hidden' : ''}><div class="website-format-preview">${art}</div><div class="website-format-body"><div class="website-format-category">${esc(cat ? cat.name : '')}</div><h2>${esc(name)}</h2><p><span class="format-description-primary">${esc(desc)}</span></p><div class="website-format-actions"><span class="format-price">${priceLabel}</span></div></div></article>`;
}

function buildFormats() {
  let content = fixLinks(extractMain(readRaw('formats.html')));
  content = removeScriptsContaining(content, ['nexoraBuiltinFormatsMarkup', 'website-theme-editor', 'var rows=[', 'Object.keys(groups).sort']);
  content = content.replace(/<div class="website-formats-breadcrumb">[\s\S]*?<\/div>/, '<div class="website-formats-breadcrumb"><a href="/categories.html">&larr; All industries</a></div>');
  content = content.replace(/<div class="website-formats-eyebrow"><i class="[^"]*"[^>]*><\/i>/, '<div class="website-formats-eyebrow"><i class="bi bi-grid-1x2"></i>');
  content = content.replace(/<h1>[\s\S]*?<\/h1>/, '<h1>Choose a premium website format for your <em>business</em>.</h1>');
  content = content.replace('Explore two polished layouts designed around the way your customers discover and trust your business.', 'Pick a ready-made layout for your industry, then get a fixed-price quote in one working day.');

  const templatesByCategory = new Map();
  formats.forEach((t) => {
    if (!templatesByCategory.has(t.categorySlug)) templatesByCategory.set(t.categorySlug, []);
    templatesByCategory.get(t.categorySlug).push(t);
  });

  const blocks = [];
  const firstSlug = categoriesData.some((c) => c.slug === 'e-commerce') ? 'e-commerce' : categoriesData[0].slug;
  categoriesData.forEach((cat, index) => {
    const real = templatesByCategory.get(cat.slug) || [];
    const cards = [];
    real.forEach((t) => {
      cards.push(formatCard({
        name: t.name,
        price: t.price,
        desc: t.description || `Ready-made ${cat.name.toLowerCase()} design with a premium layout and mobile-first sections.`,
        image: t.image,
        category: cat.slug,
        tintIndex: index,
        hidden: cat.slug !== firstSlug
      }));
    });
    if (real.length < 2) {
      SYNTH_STANDARD.slice(0, 2 - real.length).forEach((s) => {
        cards.push(formatCard({
          name: `${cat.name} ${s.suffix}`,
          price: s.price,
          desc: s.desc,
          image: '',
          category: cat.slug,
          tintIndex: index,
          kind: 'standard',
          hidden: cat.slug !== firstSlug
        }));
      });
    }
    if (!cards.length) return;
    blocks.push(`<h2 class="website-format-category-heading" id="format-${cat.slug}" data-format-heading="${cat.slug}"${cat.slug !== firstSlug ? ' hidden' : ''}>${esc(cat.name)}</h2>${cards.join('')}`);
  });

  const filter = `<div class="format-filter"><label for="formatCategorySelect">Browse by industry</label><select id="formatCategorySelect">${categoriesData.map((c) => `<option value="${c.slug}"${c.slug === firstSlug ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="">All industries</option></select></div>`;

  const grid = `<div class="website-formats-grid">${blocks.join('')}</div>`;
  const marker = '<div class="website-formats-grid"></div>';
  const idx = content.indexOf(marker);
  if (idx === -1) throw new Error('formats grid not found');
  content = content.slice(0, idx) + filter + grid + content.slice(idx + marker.length);

  write('formats.html', shell({
    page: 'formats',
    title: `Website formats & ready-made designs — ${site.name}`,
    description: 'Browse ready-made website formats for 50 industries, with prices from ₹5,000. Pick a format and get a quote in one working day.',
    canonical: '/formats.html',
    bodyClass: 'page-formats',
    mainClass: 'website-formats-page',
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 6. Pricing                                                          */
/* ------------------------------------------------------------------ */

function pricingWebsiteCard(s) {
  const image = s.image ? `/assets/uploads/${s.image}` : '/assets/images/dashboard-preview.jpg';
  return `<article class="pricing-website-card" data-detail-url="/services/${s.slug}.html" tabindex="0" role="link" aria-label="View ${esc(s.name)} details"><img src="${image}" alt="${esc(s.name)} preview" loading="lazy" decoding="async" data-fallback="/assets/images/dashboard-preview.jpg"><div class="pricing-website-card-body"><h3>${esc(s.name)}</h3><div><strong>${esc(s.priceLabel)}</strong><a href="/services/${s.slug}.html">View plans</a></div></div></article>`;
}

function pillRows(features) {
  const rows = [];
  for (let i = 0; i < features.length; i += 2) {
    const pair = features.slice(i, i + 2).map((f) => `<span><i class="bi bi-check" aria-hidden="true"></i>${esc(f)}</span>`).join('');
    rows.push(`<div class="price-pill-row">${pair}</div>`);
  }
  return rows.join('');
}

function servicePriceCard(s) {
  const priceText = s.priceTo ? `from ${inr(s.priceFrom)}` : s.priceLabel;
  const strike = s.struckPrice ? ` <s style="color:#9a9da6;font-size:15px;font-weight:500">${esc(s.struckPrice)}</s>` : '';
  return `<article class="service-price-card"><h3 title="${esc(s.blurb)}">${esc(s.name)}</h3><strong>${priceText}${strike}</strong><div class="price-pills">${pillRows(s.features.filter((f) => f.length <= 26).slice(0, 6))}</div><a href="/services/${s.slug}.html">View details</a></article>`;
}

function softwarePanelCards() {
  const crm = serviceOf('workflow-management-and-crm-software');
  const modules = `<article class="service-price-card"><h3 title="Custom software built around your workflow">Custom Software Modules</h3><strong>from ₹3,000</strong><div class="price-pills">${pillRows(['ERP', 'Billing & GST', 'Customer portals', 'Business apps'])}</div><a href="/contact.html?service=Software">Get a quote</a></article>`;
  return servicePriceCard(crm) + modules;
}

function panel({ key, intro, inner, hidden }) {
  return `<div class="pricing-category-panel" role="tabpanel" id="pricing-panel-${key}" aria-labelledby="pricing-tab-${key}" data-pricing-panel="${key}"${hidden ? ' hidden' : ''}><p class="service-intro">${esc(intro)}</p>${inner}</div>`;
}

function tabs() {
  const tabDefs = [
    ['websites', 'Websites', 'bi-code-slash'],
    ['software', 'Software', 'bi-diagram-3'],
    ['marketing', 'Digital Marketing', 'bi-megaphone'],
    ['branding', 'Brand Identity', 'bi-palette'],
    ['complete', 'Complete Business Online Solutions', 'bi-layers']
  ];
  return `<div class="pricing-tabs" role="tablist" aria-label="Services">${tabDefs.map(([key, label, icon], i) => `<button type="button" role="tab" id="pricing-tab-${key}" class="${i === 0 ? 'active' : ''}" data-pricing-category="${key}" aria-controls="pricing-panel-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><i class="${icon}" aria-hidden="true"></i>${label}</button>`).join('')}</div>`;
}

function completePanelInner() {
  return `<div class="complete-plan-card"><div class="complete-plan-copy"><span class="best-value"><i class="bi bi-stars best-value-icon" aria-hidden="true"></i> Best value</span><h2>Complete Business Online Solution</h2><p>Everything your business needs online in one subscription. Choose Quarterly (3 months) or Annual (12 months).</p><div class="plan-features">${groupOf('complete').features.map((f) => `<span><i class="bi bi-check-lg" aria-hidden="true"></i>${esc(f)}</span>`).join('')}</div></div><div class="plan-price"><small>STARTING FROM</small><strong>Rs. 3,999</strong><span>Quarterly ₹3,999 · Annual ₹9,999</span><a href="/contact.html?service=complete-business-online-solutions">Get started</a></div></div>`;
}

function paymentBlock() {
  const p = site.payment || {};
  if (!p.upiId && !p.accountNumber) return '';
  const qr = p.upiId && fs.existsSync(path.join(SRC, 'assets/images/upi-qr.png'))
    ? `<img class="payment-qr" src="/assets/images/upi-qr.png" alt="UPI QR code to pay ${esc(site.name)}" width="220" height="220" loading="lazy">`
    : '';
  const upi = p.upiId ? `<div class="payment-row"><span>UPI ID</span><strong>${esc(p.upiId)}</strong></div>` : '';
  const bank = p.accountNumber ? `<div class="payment-row"><span>Account name</span><strong>${esc(p.accountName)}</strong></div><div class="payment-row"><span>Account number</span><strong>${esc(p.accountNumber)}</strong></div><div class="payment-row"><span>IFSC</span><strong>${esc(p.ifsc)}</strong></div><div class="payment-row"><span>Bank</span><strong>${esc(p.bank)}</strong></div>` : '';
  return `<section class="payment-section"><div class="container"><div class="payment-card"><div class="payment-copy"><div class="eyebrow">HOW TO PAY</div><h2>Pay by UPI or bank transfer</h2><p>Pay only after your fixed-price quote is approved. Scan the UPI QR or use the bank details below, then send the payment screenshot on WhatsApp with your invoice number.</p>${upi}${bank}<div class="payment-note">GSTIN ${esc(site.gstin)} · Invoices are issued for every payment.</div></div>${qr ? `<div class="payment-qr-wrap"><span>Scan to pay via UPI</span>${qr}</div>` : ''}</div></div></section>`;
}

function buildPricing() {
  let content = fixLinks(extractMain(readRaw('pricing.html')));
  content = content.replace(/Branding starts at Rs\. 1,000/g, 'Branding starts at Rs. 500');

  const websites = services.filter((s) => s.group === 'websites').map(pricingWebsiteCard).join('');
  const branding = services.filter((s) => s.group === 'branding').map(servicePriceCard).join('');
  const marketing = services.filter((s) => s.group === 'marketing').map(servicePriceCard).join('');

  const section = `<section class="service-pricing"><span id="websites" class="pricing-anchor" aria-hidden="true"></span><span id="software" class="pricing-anchor" aria-hidden="true"></span><span id="marketing" class="pricing-anchor" aria-hidden="true"></span><span id="branding" class="pricing-anchor" aria-hidden="true"></span><span id="complete" class="pricing-anchor" aria-hidden="true"></span><div class="container">${tabs()}${panel({ key: 'websites', intro: groupOf('websites').intro, inner: `<div class="pricing-website-grid">${websites}</div>`, hidden: false })}${panel({ key: 'software', intro: groupOf('software').intro, inner: `<div class="service-price-grid">${softwarePanelCards()}</div>`, hidden: true })}${panel({ key: 'marketing', intro: groupOf('marketing').intro, inner: `<div class="service-price-grid">${marketing}</div>`, hidden: true })}${panel({ key: 'branding', intro: groupOf('branding').intro, inner: `<div class="service-price-grid">${branding}</div>`, hidden: true })}${panel({ key: 'complete', intro: groupOf('complete').intro, inner: completePanelInner(), hidden: true })}</div></section>`;

  const spStart = content.indexOf('<section class="service-pricing">');
  const spEnd = content.indexOf('</section>', spStart) + '</section>'.length;
  content = content.slice(0, spStart) + section + paymentBlock() + content.slice(spEnd);

  const cpStart = content.indexOf('<section class="complete-plan">');
  if (cpStart !== -1) {
    const cpEnd = content.indexOf('</section>', cpStart) + '</section>'.length;
    content = content.slice(0, cpStart) + content.slice(cpEnd);
  }

  write('pricing.html', shell({
    page: 'pricing',
    title: pageTitle('Pricing — websites, software, branding & marketing'),
    description: 'Transparent prices: business websites ₹5,000–₹10,000, e-commerce ₹20,000–₹30,000, CRM from ₹2,000, branding from ₹500, marketing from ₹800.',
    canonical: '/pricing.html',
    bodyClass: 'page-pricing',
    mainClass: 'pricing-reference',
    extraHead: ldScript({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: 'How much does a website or software cost?', acceptedAnswer: { '@type': 'Answer', text: 'Business websites start at ₹5,000, e-commerce stores from ₹20,000, and custom software or CRM from ₹2,000. Branding starts at ₹500.' } },
        { '@type': 'Question', name: 'Do I own the code, domain and data?', acceptedAnswer: { '@type': 'Answer', text: 'Yes. Your code, domain and data remain yours.' } }
      ]
    }),
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 7. Work                                                             */
/* ------------------------------------------------------------------ */

function buildWork() {
  const content = fixLinks(extractMain(readRaw('work.html')));
  write('work.html', shell({
    page: 'work',
    title: `Our work — websites, software and brands — ${site.name}`,
    description: 'Real projects, real results: websites, software and brands we have built for businesses like yours.',
    canonical: '/work.html',
    bodyClass: 'page-work',
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 8. Contact                                                          */
/* ------------------------------------------------------------------ */

const SERVICE_OPTIONS = groups.map((g) => `<optgroup label="${esc(g.label)}">${services.filter((s) => s.group === g.key).map((s) => `<option value="${esc(s.name)}">${esc(s.name)} — ${esc(s.priceLabel)}</option>`).join('')}</optgroup>`).join('');

const CONTACT_FORM = `<div class="contact-form-card"><form data-inquiry-form novalidate><div class="contact-form-grid"><div class="form-field"><label for="name">Name</label><input id="name" name="name" placeholder="Your name" autocomplete="name" required></div><div class="form-field"><label for="phone">Phone number</label><input id="phone" name="phone" type="tel" inputmode="tel" placeholder="Phone with country code, e.g. +91 98805 22522" autocomplete="tel" required></div><div class="form-field"><label for="email">Email (optional)</label><input id="email" name="email" type="email" placeholder="you@company.com" autocomplete="email"></div><div class="form-field"><label for="service">Service</label><select id="service" name="service"><option value="">Choose a service</option>${SERVICE_OPTIONS}</select></div><div class="form-field full-field"><label for="message">Tell us about your project</label><textarea id="message" name="message" rows="3" placeholder="Tell us a little about your project..."></textarea></div><div class="form-field full-field form-consent"><label for="consent"><input id="consent" type="checkbox" name="consent" required> I agree to the <a href="/policies/privacy-policy.html">Privacy Policy</a> and consent to being contacted about my enquiry.</label></div><input type="text" name="company_website" class="nexora-hp-field" tabindex="-1" autocomplete="off" aria-hidden="true"><input type="hidden" name="started" value=""><button type="submit">Send enquiry</button></div><p class="nexora-form-note">We reply within one working day. Prefer to talk? Call <a href="tel:${site.phoneHref}">${site.phone}</a> or <a href="https://wa.me/${site.whatsapp}" target="_blank" rel="noopener">WhatsApp us</a>.</p><p class="nexora-form-error" hidden></p></form><div class="nexora-form-success" data-form-success hidden><h3>Thank you! Your enquiry is in.</h3><p>We will call you back within one working day. Want a faster reply? Send the same details on WhatsApp.</p><div class="nexora-btn-row"><a class="nexora-btn nexora-btn-wa" data-whatsapp-fallback href="https://wa.me/${site.whatsapp}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> Send on WhatsApp</a><a class="nexora-btn nexora-btn-outline" href="/work.html">See our work</a></div></div></div>`;

function buildContact() {
  let content = fixLinks(extractMain(readRaw('contact.html')));
  const start = content.indexOf('<div class="contact-form-card">');
  const end = content.indexOf('</form></div>', start);
  if (start === -1 || end === -1) throw new Error('contact form not found');
  content = content.slice(0, start) + CONTACT_FORM + content.slice(end + '</form></div>'.length);
    content = content.replace(/<strong>0000000000<\/strong>/g, `<strong><a href="https://wa.me/${site.whatsapp}" target="_blank" rel="noopener" style="color:inherit">${site.phone}</a></strong>`);
  content = content.replace(/<strong>8880522522<\/strong>/g, `<strong><a href="tel:${site.phoneHref}" style="color:inherit">${site.phone}</a></strong>`);
  content = content.replace(/<strong>cs@nexorasoftwares\.com<\/strong>/g, `<strong><a href="mailto:${site.email}" style="color:inherit">${site.email}</a></strong>`);
  content = removeScriptsContaining(content, ['params.get("quote")']);

  write('contact.html', shell({
    page: 'contact',
    title: `Contact ${site.name} — get a free quote in one working day`,
    description: `Call ${site.phone}, WhatsApp us, or send an enquiry. We reply within one working day with a fixed-price quote.`,
    canonical: '/contact.html',
    bodyClass: 'page-contact',
    mainClass: 'contact-reference',
    extraHead: ldScript(localBusinessLd),
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 9. Service detail pages                                             */
/* ------------------------------------------------------------------ */

const GROUP_FAQ = {
  websites: [
    ['What is included in the price?', 'Design, development, mobile-responsive build, enquiry forms, WhatsApp chat and SEO-ready structure. Hosting and domain setup guidance is included.'],
    ['How long does a website take?', 'Basic websites are typically delivered in 5–10 working days after your content is ready. Larger builds get a clear timeline before we start.'],
    ['Do I own the website?', 'Yes. Your domain, content and code remain yours.']
  ],
  software: [
    ['How does the ₹2,000 launch offer work?', 'It is a limited-time launch price for the Workflow Management & CRM starter setup, against a list price of ₹25,000. Custom modules are quoted separately from ₹3,000.'],
    ['Can you build around our process?', 'Yes. We map your workflow first, then build dashboards, roles and automation around how your team actually works.'],
    ['What about billing and GST?', 'Billing, GST invoicing, portals and apps are available as custom modules. Share your requirement for an exact quote.']
  ],
  branding: [
    ['How many revisions are included?', 'Every package includes revision rounds so the final design matches your brand. Source files are handed over at the end.'],
    ['Will the files be print-ready?', 'Yes. Print items such as cards, brochures and profiles are delivered in print-ready formats.'],
    ['Can you match our existing brand?', 'Yes. Share your logo and colours and we will keep everything consistent.']
  ],
  marketing: [
    ['How soon will I see results?', 'Google Business and social profiles are typically live within a few working days. Videos and content are delivered on the agreed schedule.'],
    ['Do you manage ads too?', 'We set up the profiles, content and creative foundations. Ongoing ad management is available as a custom plan.'],
    ['Can I use the videos on all platforms?', 'Yes. Promo videos are delivered in ad-ready and social-ready formats.']
  ],
  complete: [
    ['What is included in the subscription?', 'A business website with hosting, Workflow & CRM software, Google Business and social media setup, brand kit, digital visiting card, monthly promo content and priority support.'],
    ['How is it billed?', 'Choose Quarterly (3 months, ₹3,999) or Annual (12 months, ₹9,999).'],
    ['Can I upgrade later?', 'Yes. You can move up to a larger website, add modules or extend marketing at any time.']
  ]
};

function serviceDetailPage(s) {
  const group = groupOf(s.group);
  const visual = GROUP_VISUALS[s.group];
  const related = services.filter((x) => x.group === s.group && x.slug !== s.slug).slice(0, 3);
  const features = `<ul class="service-detail-features">${s.features.map((f) => `<li><i class="bi bi-check2" aria-hidden="true"></i>${esc(f)}</li>`).join('')}</ul>`;
  const faq = GROUP_FAQ[s.group] || [];
  const relatedCards = related.map((r) => `<div class="col-md-4"><a class="service-offer-card" href="/services/${r.slug}.html" style="display:block;text-decoration:none;color:inherit"><div class="service-offer-top"><i class="${visual.icon} ${visual.color}"></i><strong>${esc(r.priceLabel)}</strong></div><h3>${esc(r.name)}</h3><p class="service-offer-description">${esc(r.blurb)}</p></a></div>`).join('');

  const content = `
<section class="service-detail-hero"><div class="container service-detail-hero-grid"><div class="service-detail-hero-copy"><div class="nexora-breadcrumb"><a href="/">Home</a><i class="bi bi-chevron-right"></i><a href="/services.html">Services</a><i class="bi bi-chevron-right"></i><span>${esc(s.name)}</span></div><span class="service-detail-badge"><i class="${group.icon}" aria-hidden="true"></i> ${esc(group.label)}</span><h1>${esc(s.name)}</h1><p>${esc(s.blurb)}</p><div class="service-detail-meta"><a class="nexora-btn nexora-btn-dark" href="/contact.html?service=${encodeURIComponent(s.name)}">Get a free quote <i class="bi bi-arrow-right"></i></a><span style="color:var(--muted);font-size:14px">Free consultation · fixed price</span></div></div><div class="service-detail-hero-card"><small>STARTING AT</small><strong>${esc(s.priceLabel)}</strong>${s.options && s.options.length ? `<ul>${s.options.map((o) => `<li><span>${esc(o.label)}<em>${esc(o.note)}</em></span><b>${esc(o.price)}</b></li>`).join('')}</ul>` : `<ul>${s.features.slice(0, 3).map((f) => `<li><span>${esc(f)}</span></li>`).join('')}</ul>`}<a class="nexora-btn nexora-btn-dark" href="/contact.html?service=${encodeURIComponent(s.name)}">Get a free quote</a><div class="hero-card-note"><i class="bi bi-shield-check" aria-hidden="true"></i> Fixed price, no surprises</div></div></div></section>
<section class="service-detail-section"><div class="container service-detail-grid"><div class="service-detail-main"><div class="service-detail-block"><h2>What's included</h2>${features}</div><div class="service-detail-block"><h2>How we deliver</h2><ol class="service-steps"><li><strong>Free consultation</strong><span>Tell us about your business and goals. We recommend the right plan and a fixed price.</span></li><li><strong>Design &amp; approval</strong><span>You review the first design and we refine it until it feels right.</span></li><li><strong>Build &amp; test</strong><span>We build, test on mobile and desktop, and wire up enquiry forms and WhatsApp.</span></li><li><strong>Launch &amp; support</strong><span>We go live, hand over everything, and stay available for support.</span></li></ol></div><div class="service-detail-block"><h2>Frequently asked questions</h2>${faq.map(([q, a]) => `<details style="padding:16px 0;border-bottom:1px solid var(--line)"><summary style="cursor:pointer;font-weight:600">${esc(q)}</summary><p style="margin:10px 0 0;color:var(--muted)">${esc(a)}</p></details>`).join('')}</div></div>
<aside class="service-detail-aside"><small>Start in one working day</small><strong>Fixed price, no surprises</strong>${s.struckPrice ? `<small style="text-transform:none;font-weight:500;letter-spacing:0;color:var(--muted);text-decoration:line-through">${esc(s.struckPrice)} list price</small>` : ''}<p style="margin:14px 0 4px;color:var(--muted)">Tell us about your project and get a detailed, fixed-price quote within one working day.</p><a class="nexora-btn nexora-btn-dark" href="/contact.html?service=${encodeURIComponent(s.name)}">Get a free quote</a><a class="nexora-btn nexora-btn-wa" href="https://wa.me/${site.whatsapp}?text=${encodeURIComponent('Hi Nexora, I am interested in ' + s.name + '.')}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> WhatsApp us</a><a class="nexora-btn nexora-btn-outline" href="tel:${site.phoneHref}"><i class="bi bi-telephone"></i> Call ${site.phone}</a><div class="aside-help">No commitment. You keep full ownership of code, domain and data.</div></aside></div></section>
${related.length ? `<section class="service-detail-section" style="padding-top:0"><div class="container"><div class="eyebrow">More ${esc(group.label.toLowerCase())}</div><h2 style="margin:8px 0 22px;font:600 26px 'Space Grotesk',sans-serif">Related services</h2><div class="row g-4">${relatedCards}</div></div></section>` : ''}
<section class="service-detail-cta"><div class="container"><div class="service-detail-cta-inner"><div><h2>Ready to start your ${esc(s.name.toLowerCase())}?</h2><p>Describe your idea and get a detailed, fixed-price quote within one working day.</p></div><div class="nexora-btn-row"><a class="nexora-btn nexora-btn-lime" href="/contact.html?service=${encodeURIComponent(s.name)}">Get a free quote <i class="bi bi-arrow-right"></i></a><a class="nexora-btn nexora-btn-outline" style="background:#fff" href="/pricing.html#${s.group}">See all prices</a></div></div></div></section>`;

  return content;
}

function buildServicePages() {
  services.forEach((s) => {
    const path = `/services/${s.slug}.html`;
    const faq = GROUP_FAQ[s.group] || [];
    const ld = ldScript({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: s.name,
      serviceType: s.name,
      description: s.blurb,
      url: site.domain + path,
      areaServed: { '@type': 'City', name: 'Bengaluru' },
      provider: { '@type': 'LocalBusiness', name: site.name, telephone: site.phoneHref, url: site.domain, priceRange: '₹₹' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: String(s.priceFrom),
        availability: 'https://schema.org/InStock',
        url: site.domain + path,
        seller: { '@type': 'LocalBusiness', name: site.name, url: site.domain }
      }
    });
    const faqLd = faq.length ? ldScript({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
    }) : '';
    write(`services/${s.slug}.html`, shell({
      page: 'services',
      title: pageTitle(s.name.length + s.priceLabel.length + 3 <= 40 ? `${s.name} — ${s.priceLabel}` : s.name),
      description: (() => {
        const base = `${s.blurb} ${s.priceLabel}.`;
        const quote = 'Get a free fixed-price quote within one working day.';
        return (base + ' ' + quote).length <= 158 ? `${base} ${quote}` : clipDesc(base, 158);
      })(),
      canonical: path,
      bodyClass: `page-service page-service-${s.group}`,
      mainClass: 'service-detail-page',
      extraHead: ld + faqLd + crumbsLd([
        { name: 'Home', url: '/' },
        { name: 'Services', url: '/services.html' },
        { name: s.name, url: path }
      ]),
      content: serviceDetailPage(s)
    }));
  });
}

/* ------------------------------------------------------------------ */
/* 10. Category pages                                                  */
/* ------------------------------------------------------------------ */

function categoryServiceCard(num, icon, price, title, desc, href) {
  return `<a class="category-service-card" href="${href}" data-service="${esc(title)}"><span class="category-service-number">${num}</span><span class="category-service-icon"><i class="${icon}"></i></span><span class="category-service-price">${esc(price)}</span><h3>${esc(title)}</h3><p>${esc(desc)}</p></a>`;
}

function categoryPage(c, index) {
  const [a, b] = tintFor(index);
  const visual = c.thumb
    ? `<img src="/assets/images/category-thumbs/${c.thumb.replace(/\.png$/, '.jpg')}" alt="${esc(c.name)}" decoding="async">`
    : `<span class="category-tile-art" style="--tile-a:${a};--tile-b:${b}"><i class="${c.icon}"></i><b>${esc(c.name)}</b></span>`;
  const question = `I am interested in a website and digital presence for my ${c.name.toLowerCase()} business.`;
  const content = `
<section class="category-detail-hero"><div class="container"><div class="category-detail-breadcrumb"><a href="/">Home</a><i class="bi bi-chevron-right"></i><a href="/categories.html">Categories</a><i class="bi bi-chevron-right"></i><span>${esc(c.name)}</span></div><div class="category-detail-grid"><div class="category-detail-copy"><div class="category-detail-eyebrow"><i class="${c.icon}"></i>Digital solutions for ${esc(c.name.toLowerCase())}</div><h1>${esc(c.name)}</h1><p>${esc(c.intro)}</p></div><div class="category-detail-visual">${visual}<span class="category-detail-visual-tag"><i class="${c.icon}"></i> Built for your business</span></div></div></div></section>
<section class="category-services-section"><div class="container"><div class="category-services-heading"><div class="eyebrow">Choose your services</div><h2>What would you like us to build?</h2><p>Choose the service you need for your ${esc(c.name.toLowerCase())} business.</p></div><div class="category-services-grid">${categoryServiceCard('01', 'bi bi-globe2', 'from ₹5,000', 'Websites designing', 'Business · e-Commerce · Directory · LMS', '/pricing.html#websites')}${categoryServiceCard('02', 'bi bi-diagram-3', 'from ₹2,000', 'Software', 'CRM · ERP · Billing · Portals · Apps', '/pricing.html#software')}${categoryServiceCard('03', 'bi bi-palette', 'from ₹500', 'Branding', 'Logo · Profile · Cards · Brochures', '/pricing.html#branding')}${categoryServiceCard('04', 'bi bi-megaphone', 'from ₹800', 'Digital Marketing', 'GMB · YouTube · Social · Videos', '/pricing.html#marketing')}${categoryServiceCard('05', 'bi bi-layers', 'from ₹3,999', 'Complete Business Online Solutions', 'Website · CRM · Marketing · Branding', '/pricing.html#complete')}</div><div class="nexora-btn-row" style="margin-top:26px;justify-content:center"><a class="nexora-btn nexora-btn-outline" href="/formats.html#format-${c.slug}">See ${esc(c.name)} formats</a></div></div></section>
<section class="category-detail-bottom"><div class="container"><div><div class="eyebrow">Ready when you are</div><h2>Let’s build your ${esc(c.name.toLowerCase())} experience.</h2></div><a class="category-detail-cta light" href="/contact.html?service=Websites&amp;category=${c.slug}&amp;message=${encodeURIComponent(question)}">Get a free quote <i class="bi bi-arrow-right"></i></a></div></section>`;
  return content;
}

function buildCategoryPages() {
  categoriesData.forEach((c, index) => {
    write(`categories/${c.slug}.html`, shell({
      page: 'categories',
      title: pageTitle(`${c.name} websites & software`),
      description: `${(() => {
        const lead = leadSentences(c.intro, 132);
        return lead.length >= 110 ? lead : clipDesc(c.intro, 130);
      })()} Prices from ₹5,000.`,
      canonical: `/categories/${c.slug}.html`,
      bodyClass: 'page-all_categories page-category-detail',
      mainClass: 'category-detail-page',
      extraHead: crumbsLd([
        { name: 'Home', url: '/' },
        { name: 'Categories', url: '/categories.html' },
        { name: c.name, url: '/categories/' + c.slug + '.html' }
      ]),
      content: categoryPage(c, index)
    }));
  });
}

/* ------------------------------------------------------------------ */
/* 11. Policies                                                        */
/* ------------------------------------------------------------------ */

const POLICIES = [
  ['terms-and-conditions', 'Terms & Conditions'],
  ['privacy-policy', 'Privacy Policy'],
  ['shipping-policy', 'Delivery Policy'],
  ['return-policy', 'Return Policy'],
  ['refund-policy', 'Refund Policy'],
  ['cancellation-policy', 'Cancellation Policy']
];

const POLICY_META = {
  'terms-and-conditions': 'The terms that apply when you engage Nexora Softwares for websites, software, branding or marketing — scope, payments and ownership.',
  'privacy-policy': 'How Nexora Softwares collects, uses and protects your personal data when you enquire, subscribe or browse this website.',
  'shipping-policy': 'How Nexora Softwares delivers websites, software, designs and marketing services — timelines, handover and hosting setup.',
  'return-policy': 'What our return policy covers for digital services at Nexora Softwares, and how to raise a return request.',
  'refund-policy': 'When refunds apply at Nexora Softwares, how they are processed, and the timelines you can expect.',
  'cancellation-policy': 'How to cancel or pause a project at Nexora Softwares, and what happens to work already completed or paid for.'
};

function buildPolicies() {
  POLICIES.forEach(([slug, title]) => {
    const raw = readRaw(`policy/${slug}.html`);
    const heroStart = raw.indexOf('<h1>');
    const heroEnd = raw.indexOf('</h1>', heroStart) + 5;
    const heroTitle = heroStart !== -1 ? raw.slice(heroStart + 4, heroEnd - 5) : title;
    const contentStart = raw.indexOf('<div class="policy-content">');
    const contentEnd = raw.indexOf('</div></section>', contentStart);
    if (contentStart === -1 || contentEnd === -1) throw new Error('policy content not found ' + slug);
    let body = raw.slice(contentStart + '<div class="policy-content">'.length, contentEnd);
    body = fixLinks(body);
    body = body
      .replace(/purchasing something from us/g, 'engaging us for services')
      .replace(/purchase and\/or use/g, 'engage and/or use');
    const content = `<section class="inner-hero"><div class="container"><div class="eyebrow">Terms &amp; Policies</div><h1>${heroTitle}</h1></div></section><section class="section-padding"><div class="container"><div class="nexora-breadcrumb"><a href="/">Home</a><i class="bi bi-chevron-right"></i><a href="/policies/terms-and-conditions.html">Policies</a><i class="bi bi-chevron-right"></i><span>${esc(title)}</span></div><div class="policy-content">${body}</div></div></section>`;
    write(`policies/${slug}.html`, shell({
      page: 'policies',
      title: `${title} — ${site.name}`,
      description: POLICY_META[slug],
      canonical: `/policies/${slug}.html`,
      bodyClass: 'page-policy',
      mainClass: 'page-policy',
      extraHead: crumbsLd([
        { name: 'Home', url: '/' },
        { name: 'Policies', url: '/policies/terms-and-conditions.html' },
        { name: title, url: `/policies/${slug}.html` }
      ]),
      content
    }));
  });
}

/* ------------------------------------------------------------------ */
/* 12. 404                                                             */
/* ------------------------------------------------------------------ */

function build404() {
  const content = `<div class="container"><div class="code">404</div><h1>This page took a different route.</h1><p>The page you are looking for does not exist. But your next project can start right here.</p><div class="nexora-btn-row"><a class="nexora-btn nexora-btn-dark" href="/">Go home</a><a class="nexora-btn nexora-btn-outline" href="/services.html">See services</a><a class="nexora-btn nexora-btn-outline" href="/contact.html">Contact us</a></div></div>`;
  write('404.html', shell({
    page: '',
    title: `Page not found — ${site.name}`,
    description: 'The page you are looking for does not exist. Find websites, software, branding and marketing services from Nexora Softwares, or contact us for a quote.',
    canonical: '',
    bodyClass: 'page-not-found',
    mainClass: 'page-404',
    noindex: true,
    content
  }));
}

/* ------------------------------------------------------------------ */
/* 13. Sitemap & robots                                                */
/* ------------------------------------------------------------------ */

function buildSeoFiles() {
  const pages = ['/', '/about.html', '/services.html', '/categories.html', '/formats.html', '/pricing.html', '/work.html', '/contact.html'];
  services.forEach((s) => pages.push(`/services/${s.slug}.html`));
  categoriesData.forEach((c) => pages.push(`/categories/${c.slug}.html`));
  POLICIES.forEach(([slug]) => pages.push(`/policies/${slug}.html`));
  const today = new Date().toISOString().slice(0, 10);
  const priority = (p) => {
    if (p === '/') return '1.0';
    if (p === '/pricing.html') return '0.9';
    if (['/services.html', '/categories.html', '/formats.html', '/contact.html'].includes(p)) return '0.8';
    if (p.startsWith('/services/')) return '0.7';
    if (p.startsWith('/categories/')) return '0.6';
    if (p.startsWith('/policies/')) return '0.3';
    return '0.7';
  };
  const urls = pages.map((p) => `  <url><loc>${site.domain}${p}</loc><lastmod>${today}</lastmod><changefreq>${p === '/' ? 'weekly' : 'monthly'}</changefreq><priority>${priority(p)}</priority></url>`).join('\n');
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /functions/\n\nSitemap: ${site.domain}/sitemap.xml\n`);
}

/* ------------------------------------------------------------------ */
/* Run                                                                 */
/* ------------------------------------------------------------------ */

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });
fs.copyFileSync(path.join(SRC, 'assets', 'favicon.ico'), path.join(DIST, 'favicon.ico'));

bundleAssets();

buildHome();
buildAbout();
buildServices();
buildCategories();
buildFormats();
buildPricing();
buildWork();
buildContact();
buildServicePages();
buildCategoryPages();
buildPolicies();
build404();
buildSeoFiles();

const count = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.html')).length;
console.log('Build complete.');
console.log('HTML pages:', count(DIST));
console.log('Services:', services.length, '| Categories:', categoriesData.length, '| Formats:', formats.length);

/* Sanity: no legacy links left in generated pages */
const legacyLeftovers = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) {
      const html = fs.readFileSync(full, 'utf8');
      for (const bad of ['.php"', 'clean-urls.js', '910000000000', 'dghghgfhgfh"', 'pawelle"', 'veloura"', 'website-theme-editor', 'nexoraBuiltinFormatsMarkup', 'contactus.php']) {
        if (html.includes(bad)) legacyLeftovers.push(path.relative(DIST, full) + ' -> ' + bad);
      }
    }
  }
}
walk(DIST);
if (legacyLeftovers.length) {
  console.log('WARN legacy leftovers:', legacyLeftovers.length);
  console.log(legacyLeftovers.slice(0, 20).join('\n'));
} else {
  console.log('No legacy links or junk content found.');
}

/* Drop superseded original PNGs that every page now loads as optimized JPG. */
function pruneAssets() {
  const texts = [];
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(html|css|js)$/.test(entry.name)) texts.push(fs.readFileSync(full, 'utf8'));
    }
  })(DIST);
  const refs = texts.join('\n');
  const thumbsDir = path.join(DIST, 'assets/images/category-thumbs');
  const candidates = fs.existsSync(thumbsDir)
    ? fs.readdirSync(thumbsDir).filter((n) => n.endsWith('.png')).map((n) => 'assets/images/category-thumbs/' + n)
    : [];
  candidates.push('assets/images/dashboard-preview.png', 'assets/images/dashboard-proof.png');
  let removed = 0;
  for (const rel of candidates) {
    const jpg = path.join(DIST, rel.replace(/\.png$/, '.jpg'));
    const png = path.join(DIST, rel);
    if (!fs.existsSync(png) || !fs.existsSync(jpg)) continue;
    if (refs.includes(rel.split('/').pop())) continue;
    fs.unlinkSync(png);
    removed++;
  }
  if (removed) console.log('Pruned', removed, 'superseded PNG images.');
}
pruneAssets();
