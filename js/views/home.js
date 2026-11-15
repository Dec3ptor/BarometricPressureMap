// Home: search, "use my location", favourites with live readings, shortcuts.

import { fetchMulti } from '../api.js';
import { settings, getFavorites, getRecents, getLastPlace, placeKey, cacheGet, cacheSet } from '../store.js';
import { PRESSURE_UNITS, fmtPressure, fmtDelta } from '../units.js';
import { HOUR, valueAt, changeOver, tendency, level } from '../analysis.js';
import { esc, icon, trendIcon, sparkline, placeHref } from '../ui.js';
import { canInstall, promptInstall } from '../main.js';
import { grid, createPressureLayer, addBaseLayers, PAST_H, STATIC_MAP } from '../pressure-layer.js';
import { loadWorld } from '../world-data.js';
import { ADS, adSlot } from '../ads.js';

const STARTERS = [
  { name: 'London', region: 'England, United Kingdom', lat: 51.507, lon: -0.128 },
  { name: 'New York', region: 'New York, United States', lat: 40.713, lon: -74.006 },
  { name: 'Tokyo', region: 'Japan', lat: 35.69, lon: 139.692 },
  { name: 'Sydney', region: 'New South Wales, Australia', lat: -33.869, lon: 151.209 },
  { name: 'Denver', region: 'Colorado, United States', lat: 39.739, lon: -104.99 },
  { name: 'Reykjavík', region: 'Iceland', lat: 64.147, lon: -21.943 },
];

export async function render(main, params, { ready, intro } = {}) {
  const favs = getFavorites();
  const last = getLastPlace();
  const recents = getRecents().filter((r) => !favs.some((f) => placeKey(f) === placeKey(r))).slice(0, 4);

  main.innerHTML = `<div class="page page-wide">
    <div class="home-top">
    <section class="home-hero">
      <svg class="hero-isobars" viewBox="0 0 420 300" aria-hidden="true">
        ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-20 + i * 10},${300 - i * 18} C ${90 + i * 20},${190 - i * 30} ${150 + i * 14},${250 - i * 34} ${250 - i * 4},${150 - i * 10} S ${360 - i * 10},${40 + i * 8} ${440},${30 + i * 26}"/>`).join('')}
        <circle cx="300" cy="105" r="22" style="fill:none;stroke:var(--accent);stroke-width:1.4;opacity:.35"/>
        <circle cx="300" cy="105" r="44" style="fill:none;stroke:var(--accent);stroke-width:1.4;opacity:.25"/>
      </svg>
      <h1>Barometric pressure, anywhere on Earth.</h1>
      <p class="lead">Two weeks of history, a 16-day forecast, trend alerts and a live isobar map, for any place you choose.</p>
      <div class="hero-search">
        <button type="button" class="fake-input" data-action="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <span>Search a city or town</span>
        </button>
        <button type="button" class="btn btn-primary" data-action="locate">${icon.locate} Use my location</button>
      </div>
    </section>
    <section class="card home-map" aria-label="Pressure map preview">
      <div class="hm-head"><div><div class="card-title">Pressure right now</div><div class="card-sub">Isobars, highs and lows${last ? ` around ${esc(last.name)}` : ''}</div></div></div>
      <div class="home-map-el" id="hmap"></div>
    </section>
    </div>

    ${last && !favs.some((f) => placeKey(f) === placeKey(last)) ? `
      <h2 class="section-title">Last viewed</h2>
      <div class="place-cards few" data-group="last">${cardShell(last)}</div>` : ''}

    <h2 class="section-title">${favs.length ? 'Favourites' : 'Popular places <span class="muted">tap ☆ on any place to pin it here instead</span>'}</h2>
    ${favs.length
      ? `<div class="place-cards${favs.length < 3 ? ' few' : ''}" data-group="favs">${favs.map(cardShell).join('')}</div>`
      : `<div class="place-cards" data-group="starters">${STARTERS.map(cardShell).join('')}</div>`}

    ${recents.length ? `<h2 class="section-title">Recent</h2><div class="place-cards${recents.length < 3 ? ' few' : ''}" data-group="recents">${recents.map(cardShell).join('')}</div>` : ''}

    ${adSlot('banner', 'home-ad')}

    <div class="home-bottom">
    <section class="world-now" aria-label="World right now">
      <h2 class="section-title">World right now <a class="muted small" href="#/world" style="margin-left:auto">All rankings →</a></h2>
      <div class="card"><div class="wn-grid" id="world-now"><div class="skeleton" style="height:180px;grid-column:1/-1"></div></div></div>
    </section>
    <section class="explore">
    <h2 class="section-title">Explore</h2>
    <div class="quick-links">
      <a class="quick-link" href="#/world"><span class="ql-icon">${icon.globe}</span><span><strong>World rankings</strong><span>Highest, lowest and fastest-changing pressure today</span></span></a>
      <a class="quick-link" href="#/report"><span class="ql-icon">${icon.doc}</span><span><strong>Conditions reports</strong><span>PDF or CSV for any place, day or time window</span></span></a>
      <a class="quick-link" href="guide/"><span class="ql-icon">${icon.book}</span><span><strong>Barometric pressure guide</strong><span>What the readings mean, with worked examples and a unit converter</span></span></a>
    </div>
    ${adSlot('box', 'home-adbox')}
    </section>
    </div>

    <div id="intro-slot"></div>

    ${adSlot('multiplex', 'mx-ad')}

    <div id="install-slot"></div>

    <footer class="footer">${ADS.mode === 'adsense' ? 'Free to use, supported by ads.' : 'Free to use, with no tracking.'} Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>. · <a href="guide/">Guide</a> · <a href="about/">About</a> · <a href="privacy.html">Privacy</a></footer>
  </div>`;

  const showInstall = () => {
    if (!canInstall()) return;
    const slot = main.querySelector('#install-slot');
    if (!slot) return;
    slot.innerHTML = `<h2 class="section-title">Install</h2><div class="card install-card"><p>Add BaroCast to your home screen for one-tap access. It opens like a native app.</p><button class="btn btn-primary" type="button">Install app</button></div>`;
    slot.querySelector('button').onclick = async () => { if (await promptInstall()) slot.innerHTML = ''; };
  };
  showInstall();
  window.addEventListener('installavailable', showInstall, { once: true });

  if (intro) main.querySelector('#intro-slot').replaceWith(intro.cloneNode(true));
  // The home page always has text content, so ads can load straight away.
  ready?.();

  const cleanups = [];
  initMapPreview(main, last, favs, cleanups);
  lazy(main.querySelector('#world-now'), () => renderWorldNow(main.querySelector('#world-now')), cleanups);

  loadCards(main);
  return () => cleanups.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
}

// Live readings + sparklines for every place card on the page.
async function loadCards(main) {
  const all = [...main.querySelectorAll('.place-card')];
  const unique = [];
  all.forEach((el) => { if (!unique.some((u) => u.dataset.key === el.dataset.key)) unique.push(el); });
  const points = unique.map((el) => ({ lat: +el.dataset.lat, lon: +el.dataset.lon, key: el.dataset.key }));
  if (!points.length) return;

  const cacheKey = 'cards:' + points.map((p) => p.key).join('|');
  let results = cacheGet(cacheKey, 15 * 60e3);
  if (!results) {
    try {
      const r = await fetchMulti(points, { vars: ['pressure_msl', 'surface_pressure'], pastHours: 24, forecastHours: 48 });
      results = r.map((x, i) => ({ key: points[i].key, time: x.time, msl: x.series.pressure_msl, sp: x.series.surface_pressure }));
      cacheSet(cacheKey, results);
    } catch (e) {
      // Fall back to the last saved readings (up to a day old) if there are any.
      const stale = cacheGet(cacheKey, 24 * 3600e3);
      main.querySelector('.place-cards')?.insertAdjacentHTML('beforebegin', `<div class="alert info" style="margin-bottom:12px">${icon.info}<div>${esc(e.message)}</div></div>`);
      if (!stale) {
        all.forEach((el) => { el.querySelector('.pc-trend').textContent = 'unavailable'; });
        return;
      }
      results = stale;
    }
  }
  const unit = settings.pressureUnit;
  const now = Date.now();
  results.forEach((r) => {
    const series = settings.pressureMode === 'station' ? r.sp : r.msl;
    const v = valueAt(r.time, series, now);
    const d3 = changeOver(r.time, series, now, 3);
    const tend = tendency(d3);
    const lvl = level(valueAt(r.time, r.msl, now));
    const nowIndex = r.time.findIndex((t) => t > now) - 1;
    main.querySelectorAll(`.place-card[data-key="${r.key}"]`).forEach((el) => {
      el.querySelector('.pc-value').innerHTML = `${fmtPressure(v, unit)}<small>${PRESSURE_UNITS[unit].label}</small><span class="pc-trend ${tend.key}">${trendIcon(tend).replace('<svg', '<svg width="13" height="13" style="display:inline;vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round"')} ${esc(tend.short)} ${fmtDelta(d3, unit)}</span>`;
      el.querySelector('.pc-spark').innerHTML = sparkline(series, { nowIndex: Math.max(0, nowIndex), color: lvl.key === 'normal' ? 'var(--accent)' : lvl.color });
      el.setAttribute('aria-label', `${el.dataset.name}: ${fmtPressure(v, unit, { withUnit: true })}, ${tend.label}`);
    });
  });
}

// Run fn once the element scrolls near the viewport.
function lazy(el, fn, cleanups) {
  if (!el) return;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    fn();
  }, { rootMargin: '300px' });
  io.observe(el);
  cleanups.push(() => io.disconnect());
}

// Small live isobar map beside the hero (larger screens only).
function initMapPreview(main, last, favs, cleanups) {
  const el = main.querySelector('#hmap');
  if (!el || !el.offsetParent) return; // hidden on small screens
  const center = last || favs[0];
  // A fixed view: one data load, no panning or zooming (keeps API use low).
  const map = L.map(el, STATIC_MAP)
    .setView(center ? [center.lat, center.lon] : regionFromTimeZone(), 4);
  cleanups.push(addBaseLayers(map));
  const layer = createPressureLayer({ isobars: true, centers: true, cities: true, opacity: 0.6 }).addTo(map);
  if (center) {
    L.marker([center.lat, center.lon], { icon: L.divIcon({ className: '', html: '<div class="me-marker"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map);
  }
  const ctrl = new AbortController();
  let timer;
  const load = async () => {
    try {
      const field = await grid.field(map.getBounds().pad(0.1), { signal: ctrl.signal, maxPoints: 42 });
      layer.setTime(PAST_H + Math.round((Date.now() - (grid.base + PAST_H * HOUR)) / HOUR));
      layer.setField(field);
    } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
  };
  map.on('resize', () => { clearTimeout(timer); timer = setTimeout(load, 450); });
  load();
  cleanups.push(() => { ctrl.abort(); clearTimeout(timer); map.remove(); });
}

// First visit, no saved place: centre the preview on the visitor's region,
// guessed from the device time zone (no location permission needed).
function regionFromTimeZone() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  const table = [
    [/^Pacific\/(Auckland|Chatham)/, [-41, 173]],
    [/^Australia\/(Perth|Darwin)/, [-25, 128]],
    [/^Australia\//, [-32, 145]],
    [/^Pacific\//, [-15, 175]],
    [/^Asia\/(Tokyo|Seoul|Shanghai|Hong_Kong|Taipei)/, [35, 125]],
    [/^Asia\/(Kolkata|Calcutta|Dhaka|Karachi|Colombo|Kathmandu)/, [24, 78]],
    [/^Asia\//, [25, 105]],
    [/^Europe\/(London|Dublin|Lisbon)/, [53, -5]],
    [/^Europe\//, [50, 12]],
    [/^Africa\//, [5, 20]],
    [/^America\/(Argentina|Sao_Paulo|Santiago|Lima|Bogota|Caracas|Montevideo)/, [-20, -60]],
    [/^America\/(Los_Angeles|Vancouver|Phoenix|Denver|Edmonton)/, [42, -115]],
    [/^America\//, [40, -90]],
  ];
  for (const [re, c] of table) if (re.test(tz)) return c;
  return [48, 0];
}

// Compact leaderboards from the World page data.
async function renderWorldNow(el) {
  let cities;
  try {
    ({ cities } = await loadWorld());
  } catch (e) {
    el.innerHTML = `<p class="muted" style="margin:0;grid-column:1/-1">${esc(e.message)}</p>`;
    return;
  }
  const unit = settings.pressureUnit;
  const U = PRESSURE_UNITS[unit];
  const lists = [
    { title: 'Highest now', sort: (a, b) => b.now - a.now, val: (c) => fmtPressure(c.now, unit) },
    { title: 'Lowest now', sort: (a, b) => a.now - b.now, val: (c) => fmtPressure(c.now, unit) },
    { title: 'Falling fastest', filter: (c) => c.d3 != null, sort: (a, b) => a.d3 - b.d3, val: (c) => deltaHtml(c.d3, unit) },
    { title: 'Rising fastest', filter: (c) => c.d3 != null, sort: (a, b) => b.d3 - a.d3, val: (c) => deltaHtml(c.d3, unit) },
  ];
  el.innerHTML = lists.map((l) => `<div class="wn-col"><div class="wn-title">${esc(l.title)} <span class="muted">${l.title.includes('est now') ? U.label : `${U.label} / 3 h`}</span></div>
    <ol class="leader-list">${cities.filter(l.filter || (() => true)).sort(l.sort).slice(0, 5).map((c, i) =>
      `<li><span class="rank">${i + 1}</span><a href="${placeHref({ lat: c.lat, lon: c.lon, name: c.n, region: c.c })}">${esc(c.n)}<small>${esc(c.c)}</small></a><span class="lv">${l.val(c)}</span></li>`).join('')}</ol></div>`).join('');
}

function deltaHtml(d, unit) {
  const cls = Math.abs(d) < 0.5 ? 'steady' : d > 0 ? 'rise' : 'fall';
  return `<span class="${cls}">${fmtDelta(d, unit)}</span>`;
}

function cardShell(p) {
  return `<a class="place-card" href="${placeHref(p)}" data-key="${placeKey(p)}" data-lat="${p.lat}" data-lon="${p.lon}" data-name="${esc(p.name)}">
    <span class="pc-name">${esc(p.name)}</span>
    <span class="pc-value"><span class="skeleton" style="display:inline-block;width:64px;height:22px"></span><span class="pc-trend muted">&nbsp;</span></span>
    <span class="pc-region">${esc(p.region || '')}</span>
    <span class="pc-spark"></span>
  </a>`;
}
