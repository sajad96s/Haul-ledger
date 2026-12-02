import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

async function withApp(opts, fn) { const { browser, page } = await openApp(opts); try { await fn(page); } finally { await browser.close(); } }
const box = (page, sel) => page.locator(sel).first().boundingBox();
const WIDE = { width: 1440, height: 900 };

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

// ---------- Task 1 ----------
test('wide: tabs become a left sidebar', () => withApp(WIDE, async (page) => {
  const nav = await box(page, 'nav.tabs');
  assert.ok(nav.x >= 80 && nav.x <= 104, 'x ' + nav.x); // frame left edge at 1440 is (1440-1280)/2 = 80
  assert.ok(nav.width >= 200 && nav.width <= 260, 'width ' + nav.width);
  assert.ok(nav.height > 600, 'height ' + nav.height);
  assert.ok((await box(page, '#t-more')).y > (await box(page, '#t-dash')).y);
  const sync = await box(page, '#sync'), logo = await box(page, '#logo');
  assert.ok(sync.y + sync.height > 800, 'sync bottom ' + (sync.y + sync.height));
  assert.ok(logo.y < 60 && logo.x >= nav.x && logo.x < nav.x + nav.width);
}));

test('wide: frame is capped at 1280 and centred', () => withApp({ width: 1920, height: 1080 }, async (page) => {
  const nav = await box(page, 'nav.tabs'), dash = await box(page, '#dash');
  assert.ok(nav.x >= 320, 'nav x ' + nav.x);
  assert.ok(dash.x + dash.width <= 1600, 'dash right ' + (dash.x + dash.width));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1920);
}));

test('wide: sign-in overlay covers the sidebar', () => withApp({ ...WIDE, signedIn: false }, async (page) => {
  await page.evaluate(() => { $('login').className = 'login'; });
  assert.equal(await page.evaluate(() => !!document.elementFromPoint(100, 400).closest('#login')), true);
}));

test('narrow: tabs stay at the bottom', () => withApp({}, async (page) => {
  const nav = await box(page, 'nav.tabs');
  assert.ok(nav.y > 700);
  assert.equal(nav.width, 375);
}));
