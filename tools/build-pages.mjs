// Builds the static content pages (the guide and the about page) from the
// sources in tools/content/ and rewrites sitemap.xml.
//
//   node tools/build-pages.mjs
//
// Each source file starts with a JSON block in an HTML comment:
//   <!-- { "slug": "guide/example", "title": "...", "h1": "...", "lead": "...",
//          "description": "...", "short": "...", "order": 1 } -->
// followed by the article body. In the body:
//   <!--ad-->        an in-article ad space (hidden on wide screens, where
//                    the side column carries one instead)
//   {{GUIDE_LIST}}   cards linking to every guide article
//   {{CONVERTER}}    the pressure unit converter
// Every <h2 id="..."> becomes an entry in the "On this page" list.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADS, adSlot } from '../js/ads.js';
import { PRESSURE_UNITS, fmtPressure } from '../js/units.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://barocast.nz';
const CONTACT = 'https://github.com/Dec3ptor/BarometricPressureMap/issues';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const pages = readdirSync(join(root, 'tools/content'))
  .filter((f) => f.endsWith('.html'))
  .map((f) => {
    const src = readFileSync(join(root, 'tools/content', f), 'utf8');
    const m = src.match(/^<!--\s*(\{[\s\S]*?\})\s*-->\s*/);
    if (!m) throw new Error(`${f}: missing metadata block`);
    return { ...JSON.parse(m[1]), body: src.slice(m[0].length) };
  });

const guides = pages.filter((p) => p.slug.startsWith('guide/')).sort((a, b) => a.order - b.order);
const url = (slug) => `/${slug}/`;

const icons = {
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

function guideList() {
  return `<div class="guide-list">${guides.map((g) => `
    <a class="guide-card" href="${url(g.slug)}"><strong>${esc(g.h1)}</strong><span>${esc(g.description)}</span></a>`).join('')}
  </div>`;
}

function converter() {
  return `<div class="converter" id="converter">${Object.entries(PRESSURE_UNITS).map(([k, u]) =>
    `<label>${esc(u.label)}<input class="input" inputmode="decimal" data-unit="${k}" value="${fmtPressure(1013.25, k)}" aria-label="${esc(u.name)}"></label>`).join('')}</div>`;
}

function render(page) {
  const isGuide = page.slug.startsWith('guide');
  const isHub = page.slug === 'guide';
  const body = page.body
    .replace(/<!--ad-->/g, adSlot('banner', 'learn-ad-inline'))
    .replace('{{GUIDE_LIST}}', guideList())
    .replace('{{CONVERTER}}', converter())
    // Wide tables scroll sideways on small phones instead of widening the page.
    .replace(/<table class="ref-table">/g, '<div class="table-wrap"><table class="ref-table">')
    .replace(/<\/table>/g, '</table></div>');
  const toc = [...body.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map(([, id, t]) => [id, t.replace(/<[^>]+>/g, '')]);
  const idx = guides.indexOf(page);
  const prev = idx > 0 ? guides[idx - 1] : null;
  const next = idx >= 0 && idx < guides.length - 1 ? guides[idx + 1] : null;
  const canonical = `${SITE}${url(page.slug)}`;
  const crumbs = [['Home', '/'], ...(isGuide && !isHub ? [['Guide', '/guide/']] : []), [page.short, null]];

  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': isHub || !isGuide ? 'WebPage' : 'Article',
      headline: page.h1,
      description: page.description,
      url: canonical,
      dateModified: page.updated,
      inLanguage: 'en',
      publisher: { '@type': 'Organization', name: 'BaroCast', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/assets/icon-512.png` } },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: href ? `${SITE}${href}` : canonical })),
    },
  ];

  const navLink = (href, label, active) => `<a href="${href}"${active ? ' class="active" aria-current="page"' : ''}>${label}</a>`;

  return `<!doctype html>
<html lang="en" data-theme="auto">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(page.title)} · BaroCast</title>
  <meta name="description" content="${esc(page.description)}">
  <meta name="theme-color" content="#f4f6fa" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0d1320" media="(prefers-color-scheme: dark)">
  <meta name="color-scheme" content="light dark">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="${isGuide && !isHub ? 'article' : 'website'}">
  <meta property="og:site_name" content="BaroCast">
  <meta property="og:url" content="${canonical}">
  <meta property="og:title" content="${esc(page.h1)}">
  <meta property="og:description" content="${esc(page.description)}">
  <meta property="og:image" content="${SITE}/assets/icon-512.png">
  <meta name="twitter:card" content="summary">
  <link rel="privacy-policy" href="/privacy.html">
  ${ADS.mode === 'adsense' ? `<meta name="google-adsense-account" content="${ADS.adsense.client}">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS.adsense.client}" crossorigin="anonymous"></script>` : ''}
  <link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
  <link rel="icon" href="/assets/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="preload" href="/assets/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/app.css">
  <script>
    try {
      var s = JSON.parse(localStorage.getItem('bpm:settings') || '{}');
      if (s.theme) document.documentElement.dataset.theme = s.theme;
    } catch (e) {}
  </script>
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body class="static-page">
  <a class="skip-link" href="#main">Skip to content</a>

  <header class="topbar">
    <a class="brand" href="/" aria-label="BaroCast home">
      <img src="/assets/icon.svg" alt="" width="30" height="30">
      <span class="brand-name">Baro<span>Cast</span></span>
    </a>
    <nav class="nav-desktop" aria-label="Main">
      ${navLink('/', 'Home')}
      ${navLink('/#/world', 'World')}
      ${navLink('/#/report', 'Reports')}
      ${navLink('/guide/', 'Guide', isGuide)}
    </nav>
    <div class="topbar-actions">
      <a class="icon-btn search-trigger" href="/#/search" aria-label="Search for a place">
        ${svg('search')}
        <span class="search-trigger-label">Search places</span>
      </a>
    </div>
  </header>

  <aside class="ad-side ad-side-left" aria-label="Advertisement"></aside>
  <main id="main" tabindex="-1">
    <div class="page page-learn">
      <nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([n, h]) => (h ? `<a href="${h}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`)).join('<span aria-hidden="true">›</span>')}</nav>
      <div class="page-head"><h1>${esc(page.h1)}</h1><p>${esc(page.lead)}</p>${page.updated ? `<p class="muted small page-date">Updated ${new Date(page.updated + 'T00:00:00Z').toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>` : ''}</div>
      <div class="learn-layout">
        <nav class="learn-toc" aria-label="On this page">${toc.length > 1 ? `<span class="toc-title">On this page</span>${toc.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join('')}` : ''}</nav>
        <article class="prose">
${body.trim()}
${prev || next ? `
          <nav class="guide-pager" aria-label="More guides">
            ${prev ? `<a href="${url(prev.slug)}"><small>Previous</small>${esc(prev.h1)}</a>` : '<span></span>'}
            ${next ? `<a class="next" href="${url(next.slug)}"><small>Next</small>${esc(next.h1)}</a>` : ''}
          </nav>` : ''}
        </article>
        <aside class="learn-rail" aria-label="Guides">
          <section class="card">
            <div class="card-title" style="margin-bottom:8px">Guides</div>
            <ul class="rail-guides">${guides.map((g) => `<li><a href="${url(g.slug)}"${g === page ? ' aria-current="page"' : ''}>${esc(g.short)}</a></li>`).join('')}</ul>
          </section>
          ${adSlot('box')}
        </aside>
      </div>
      ${adSlot('multiplex', 'mx-ad')}
      <footer class="footer">
        <nav class="footer-links" aria-label="Site"><a href="/">Home</a><a href="/guide/">Guide</a><a href="/about/">About</a><a href="/privacy.html">Privacy</a><a href="${CONTACT}" rel="noopener">Contact</a></nav>
        <p>Weather data © <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> (CC BY 4.0). Map tiles © Esri, HERE, Garmin, © OpenStreetMap contributors.</p>
      </footer>
    </div>
  </main>
  <aside class="ad-side ad-side-right" aria-label="Advertisement"></aside>

  <nav class="tabbar" aria-label="Main">
    <a href="/">${svg('home')}<span>Home</span></a>
    <a href="/#/world">${svg('globe')}<span>World</span></a>
    <a href="/#/search" class="tab-search">${svg('search')}<span>Search</span></a>
    <a href="/#/report">${svg('doc')}<span>Reports</span></a>
    <a href="/guide/"${isGuide ? ' class="active"' : ''}>${svg('book')}<span>Guide</span></a>
  </nav>

  <script type="module" src="/js/page.js"></script>
</body>
</html>
`;
}

for (const page of pages) {
  const dir = join(root, page.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), render(page));
  console.log('wrote', `${page.slug}/index.html`);
}

// Sitemap: the app's home page, every content page and the privacy policy.
const latest = pages.map((p) => p.updated).sort().pop();
const entries = [
  ['/', latest, 'daily', '1.0'],
  ['/guide/', pages.find((p) => p.slug === 'guide')?.updated || latest, 'monthly', '0.9'],
  ...guides.map((g) => [url(g.slug), g.updated, 'monthly', '0.8']),
  ...pages.filter((p) => !p.slug.startsWith('guide')).map((p) => [url(p.slug), p.updated, 'yearly', '0.5']),
  ['/privacy.html', '2026-11-15', 'yearly', '0.3'],
];
writeFileSync(join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(([loc, mod, freq, pri]) => `  <url><loc>${SITE}${loc}</loc><lastmod>${mod}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`).join('\n')}
</urlset>
`);
console.log('wrote sitemap.xml');
