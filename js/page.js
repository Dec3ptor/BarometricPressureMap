// Shared script for the static pages (guide and about): side-rail ads,
// in-page ad spaces and the pressure unit converter.

import { adsOn, slotOn, adSlot, fillAds } from './ads.js';
import { fmtPressure, toHpa } from './units.js';

if (adsOn()) {
  if (slotOn('rail')) document.body.classList.add('ads-on');
  document.querySelectorAll('.ad-side').forEach((el) => { el.innerHTML = adSlot('rail'); });
}
// These pages are all text, so ads can load as soon as the page is ready.
document.body.dataset.ready = '1';
fillAds(document);
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => fillAds(document), 400);
});

const conv = document.getElementById('converter');
if (conv) {
  conv.addEventListener('input', (e) => {
    const inp = e.target.closest('input');
    if (!inp) return;
    const v = parseFloat(inp.value.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    const hpa = toHpa(v, inp.dataset.unit);
    conv.querySelectorAll('input').forEach((o) => { if (o !== inp) o.value = fmtPressure(hpa, o.dataset.unit); });
  });
}
