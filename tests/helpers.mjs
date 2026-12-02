// Test helpers: open index.html in Chromium with Firebase and Tesseract blocked,
// a fake receipt store installed through window.__HL_TEST__, and seeded data.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;

export async function openApp({ signedIn = true, store = 'ok', getFails = null, data = {}, width = 375, height = 812, cloud = false } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route(/gstatic\.com|jsdelivr\.net/, (r) => r.abort());
  await page.addInitScript(([signedIn, store, getFails, data]) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem('hl_' + k, JSON.stringify(v));
    const m = new Map();
    window.__HL_TEST__ = {
      user: signedIn ? { email: 'test@example.com' } : null,
      store: {
        m,
        put(rid, rec) {
          if (store === 'hang') return new Promise(() => {});
          if (store === 'denied') return Promise.reject({ code: 'permission-denied' });
          m.set(rid, rec); return Promise.resolve();
        },
        get(rid) { if (getFails) return Promise.reject({ code: getFails }); return Promise.resolve(m.has(rid) ? m.get(rid) : null); },
        del(rid) { m.delete(rid); return Promise.resolve(); },
      },
    };
  }, [signedIn, store, getFails, data]);
  await page.goto(APP);
  // cloud: stand in for a signed-in Firestore ledger so pushCloud() and its setSync() calls really run.
  if (cloud) await page.evaluate(() => {
    window.firebase = { firestore: { FieldValue: { serverTimestamp: () => 0 } } };
    user = { email: 'test@example.com' };
    ref = { set: () => Promise.resolve(), collection: () => { throw new Error('use the test store'); } };
  });
  return { browser, page };
}

// A PNG drawn on a canvas: a gradient, with low-amplitude noise when asked.
export async function makeImage(page, w, h, { noise = false } = {}) {
  const b64 = await page.evaluate(([w, h, noise]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f4efe4'); g.addColorStop(1, '#6b7a8f'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (noise) { const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 32; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
    x.fillStyle = '#111'; x.font = Math.round(h / 20) + 'px sans-serif'; x.fillText('LOVES #312  DIESEL  42.5 GAL  $165.33', w / 20, h / 2);
    return c.toDataURL('image/png').split(',')[1];
  }, [w, h, noise]);
  return Buffer.from(b64, 'base64');
}

// Builds the same image inside the page as a Blob in window.__img, without a round trip.
export async function makeBlobInPage(page, w, h, noise) {
  await page.evaluate(([w, h, noise]) => new Promise((ok) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f4efe4'); g.addColorStop(1, '#6b7a8f'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (noise) { const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 32; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
    c.toBlob((b) => { window.__img = b; ok(); }, 'image/jpeg', 0.92);
  }), [w, h, noise]);
}
