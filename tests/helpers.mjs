// Test helpers: open index.html in Chromium with Firebase and Tesseract blocked,
// a fake receipt store installed through window.__HL_TEST__, and seeded data.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;

export async function openApp({ signedIn = true, store = 'ok', getFails = null, data = {}, width = 375, height = 812, cloud = false, push = null } = {}) {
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
  // push: a fake browser push adapter and subscription store, so the Notifications card can be tested on file://.
  if (push) await page.addInitScript((o) => {
    const opt = Object.assign({ supported: true, permission: 'default', grant: 'granted', subscribeFails: false, putFails: false, delFails: false, putHangs: false, delHangs: false }, o);
    const log = [], map = new Map(), SUB = { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } };
    let perm = opt.permission, sub = null;
    window.__HL_TEST__.pushLog = log;
    window.__HL_TEST__.pushMap = map;
    window.__HL_TEST__.push = {
      supported: () => opt.supported,
      permission: () => perm,
      request: () => { log.push('request'); perm = opt.grant; return Promise.resolve(perm); },
      current: () => Promise.resolve(sub && JSON.parse(JSON.stringify(sub))),
      subscribe: () => { log.push('subscribe'); if (opt.subscribeFails) return Promise.reject(new Error('subscribe failed')); sub = SUB; return Promise.resolve(JSON.parse(JSON.stringify(sub))); },
      unsubscribe: () => { log.push('unsubscribe'); sub = null; return Promise.resolve(); },
    };
    window.__HL_TEST__.pushDocs = {
      put: (id, rec) => { log.push('put'); if (opt.putHangs) return new Promise(() => {}); if (opt.putFails) return Promise.reject({ code: 'unavailable' }); map.set(id, rec); return Promise.resolve(); },
      del: (id) => { log.push('del'); if (opt.delHangs) return new Promise(() => {}); if (opt.delFails) return Promise.reject({ code: 'unavailable' }); map.delete(id); return Promise.resolve(); },
    };
  }, push);
  await page.goto(APP);
  // cloud: stand in for a signed-in Firestore ledger so pushCloud() and its setSync() calls really run.
  if (cloud) await page.evaluate(() => {
    window.firebase = { firestore: { FieldValue: { serverTimestamp: () => 0 } } };
    const doc = { onSnapshot: () => () => {} };
    let data;
    db = {
      collection: () => ({ doc: () => doc }),
      runTransaction: run => run({
        get: async () => ({ exists: !!data, data: () => data }),
        set: (_doc, value) => { data = value; },
      }),
    };
    startSync({ email: 'test@example.com' });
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

// 3 blocks and 10 expenses in the current week, with a target, fee and ELD set. Dates come from the app's own pay-week functions.
export async function seedTypicalWeek(page, { extraMonthExpenses = 0 } = {}) {
  await page.evaluate((extra) => {
    const p = periodAt('week', 0), add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); };
    blocks = [0, 2, 4].map((n, k) => ({ id: 'BLK' + k, start: add(p.s, n), date: add(p.s, n), miles: 150 + k * 40, dead: 20, pay: 900 + k * 60 }));
    const cats = ['Food', 'Tolls', 'Parking', 'Food', 'Maintenance', 'Other', 'Food', 'Tolls'];
    expenses = cats.map((c, k) => ({ cat: c, date: add(p.s, k % 7), amt: 10 + k * 3, note: k % 2 ? 'Note ' + k : '' }));
    expenses.push({ cat: 'Diesel', date: add(p.pay, -4), amt: 165.33, gal: 42.5 }, { cat: 'Diesel', date: add(p.pay, -6), amt: 150.1, gal: 39 });
    const ms = periodAt('month', 0).s;
    for (let k = 0; k < extra; k++) expenses.push({ cat: 'Food', date: add(ms, k % 20), amt: 5 + k });
    target = 1500; feeRate = 12; eldWk = 45; saveLocal(); render();
  }, extraMonthExpenses);
}
