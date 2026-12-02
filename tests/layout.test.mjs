import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, seedTypicalWeek, makeImage } from './helpers.mjs';

async function withApp(opts, fn) { const { browser, page } = await openApp(opts); try { await fn(page); } finally { await browser.close(); } }
const box = (page, sel) => page.locator(sel).first().boundingBox();
const WIDE = { width: 1440, height: 900 };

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

// ---------- Task 2 ----------
const ORDER = ['Profit trend, last 6 weeks', 'Income', 'Expenses', 'Where the money went', 'Receipts'];
const noOverflow = (page, sel) => page.$eval(sel, (e) => e.scrollHeight <= e.clientHeight + 1);

test('wide: dashboard is three columns', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  const m = await box(page, '.d-money'), t = await box(page, '.d-trend'), i = await box(page, '.d-inc'), p = await box(page, '.d-period');
  assert.ok(m.x < t.x && t.x < i.x, [m.x, t.x, i.x].join(' '));
  assert.ok(Math.abs(p.y - t.y) <= 8 && Math.abs(p.y - i.y) <= 8, [p.y, t.y, i.y].join(' '));
}));

test('wide: typical week fits at 1440x900', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight <= 900), 'page scrolls');
  assert.ok(await noOverflow(page, '.dcol.c1'), 'column 1 overflows');
  assert.ok(await noOverflow(page, '.dcol.c2'), 'column 2 overflows');
  const r = await box(page, '.d-rcpt');
  assert.ok(r.y + r.height <= 900);
}));

test('wide: busy month scrolls inside column 3', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page, { extraMonthExpenses: 30 });
  await page.evaluate(() => setMode('month'));
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight <= 900), 'page scrolls');
  assert.equal(await noOverflow(page, '.dcol.c3'), false);
}));

test('wide: short window keeps every stat reachable', () => withApp({ width: 1440, height: 600 }, async (page) => {
  await seedTypicalWeek(page);
  const last = page.locator('.d-money .row').last();
  await last.scrollIntoViewIfNeeded();
  const b = await last.boundingBox();
  assert.ok(b.y >= 0 && b.y + b.height <= 600, JSON.stringify(b));
}));

test('wide: 1024 window has no sideways scroll', () => withApp({ width: 1024, height: 700 }, async (page) => {
  await seedTypicalWeek(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 1024));
  for (const s of ['.d-money', '.d-trend', '.d-inc']) assert.ok((await box(page, s)).width >= 240, s + ' ' + (await box(page, s)).width);
}));

test('narrow: dashboard order unchanged', () => withApp({}, async (page) => {
  await seedTypicalWeek(page);
  const heads = await page.$$eval('#dbody h2', (h) => h.map((x) => [x.textContent, x.getBoundingClientRect().top]));
  assert.deepEqual(heads.map((h) => h[0]), ORDER);
  assert.deepEqual([...heads].sort((a, b) => a[1] - b[1]).map((h) => h[0]), ORDER);
  for (const w of await page.$$eval('[class^="d-"], [class*=" d-"]', (els) => els.map((e) => e.getBoundingClientRect().width))) assert.ok(w >= 343, 'width ' + w);
}));

// ---------- Task 3 ----------
// n Other receipts this week, each photo the given image.
async function seedReceipts(page, n, url) {
  await page.evaluate(([n, url]) => {
    const p = periodAt('week', 0), add = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return iso(x); };
    expenses = [];
    for (let k = 0; k < n; k++) { expenses.push({ cat: 'Food', date: add(p.s, k % 7), amt: 10 + k, rid: 'r' + k, rbytes: 10 }); window.__HL_TEST__.store.m.set('r' + k, { full: url, thumb: url }); }
    saveLocal(); render();
  }, [n, url]);
}
const pngUrl = async (page, w, h) => 'data:image/png;base64,' + (await makeImage(page, w, h)).toString('base64');

test('wide: expense form is two columns', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => show('exp'));
  const ph = await box(page, '#eAddPhoto'), amt = await box(page, '#eAmt'), save = await box(page, '#eBtn');
  assert.ok(ph.x < amt.x, [ph.x, amt.x].join(' '));
  assert.ok(ph.y < amt.y + amt.height);
  assert.ok(save.width >= 600, 'save ' + save.width);
}));

test('wide: block form is two columns', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => show('block'));
  assert.ok((await box(page, '#block .btn.scan')).x < (await box(page, '#bId')).x);
}));

test('wide: More cards sit in two columns', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => show('more'));
  const a = await box(page, '.m-sec >> nth=0'), b = await box(page, '.m-sec >> nth=1');
  assert.notEqual(a.x, b.x);
  assert.ok(Math.abs(a.y - b.y) <= 8, [a.y, b.y].join(' '));
}));

test('wide: receipt grid fills the width', () => withApp(WIDE, async (page) => {
  await seedReceipts(page, 8, await pngUrl(page, 60, 80));
  await page.click('#tOther');
  const tops = await page.$$eval('#rGrid .thumb', (b) => b.map((x) => Math.round(x.getBoundingClientRect().top)));
  assert.ok(tops.filter((t) => t === tops[0]).length >= 5, tops.join(' '));
}));

test('wide: viewer photo fits the window height', () => withApp(WIDE, async (page) => {
  await seedReceipts(page, 1, await pngUrl(page, 900, 1600));
  await page.click('#tOther');
  await page.click('#rGrid .thumb >> nth=0');
  await page.waitForSelector('#vImg img');
  await page.waitForFunction(() => document.querySelector('#vImg img').complete);
  const b = await box(page, '#vImg img');
  assert.ok(b.y + b.height <= 900, 'bottom ' + (b.y + b.height));
  assert.ok(b.height >= 600, 'height ' + b.height);
}));

test('narrow: forms and More unchanged', () => withApp({}, async (page) => {
  await page.evaluate(() => show('exp'));
  const ph = await box(page, '#eAddPhoto'), amt = await box(page, '#eAmt'), cancel = await box(page, '#exp .btn.scan');
  assert.equal(Math.round(cancel.x), Math.round(amt.x));
  assert.ok(amt.y > ph.y);
  await page.evaluate(() => show('more'));
  const secs = await page.$$eval('#more h2', (h) => h.map((x) => Math.round(x.getBoundingClientRect().x)));
  assert.ok(secs.every((x) => x === secs[0]));
}));

// ---------- Final review fixes ----------
// Nothing in the wide layout may overflow its box: columns, money figures, buttons, the sidebar title.
async function overflowing(page) {
  return page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('.dcol').forEach((c) => { if (c.scrollWidth > c.clientWidth + 1) bad.push(c.className + ' scrolls sideways ' + c.scrollWidth + '/' + c.clientWidth); });
    document.querySelectorAll('.c1 .mid, .c1 .big, .c1 .btn').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) bad.push((e.textContent || '').trim() + ' ' + e.scrollWidth + '/' + e.clientWidth); });
    const h = document.querySelector('header h1').getBoundingClientRect(), n = document.querySelector('nav.tabs').getBoundingClientRect();
    if (h.right > n.right - 8) bad.push('title ' + h.right + ' past sidebar ' + n.right);
    return bad;
  });
}
async function seedBigMonth(page) {
  await seedTypicalWeek(page);
  await page.evaluate(() => { const ms = periodAt('month', 0).s; for (let k = 0; k < 12; k++) { const d = new Date(ms); d.setDate(d.getDate() + k); blocks.push({ id: 'M' + k, start: iso(d), date: iso(d), miles: 300, dead: 10, pay: 1265 }); } saveLocal(); setMode('month'); });
}

for (const w of [1024, 1180, 1280]) {
  test(`fix: nothing overflows at ${w} in month mode`, () => withApp({ width: w, height: 700 }, async (page) => {
    await seedBigMonth(page);
    assert.deepEqual(await overflowing(page), []);
  }));
}

test('fix: deleting an expense keeps column 3 where it was', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page, { extraMonthExpenses: 30 });
  await page.evaluate(() => setMode('month'));
  await page.$eval('.c3', (c) => { c.scrollTop = 1500; });
  page.on('dialog', (d) => d.accept());
  await page.evaluate(() => delExp(expenses.length - 1));
  const top = await page.$eval('.c3', (c) => c.scrollTop);
  assert.ok(Math.abs(top - 1500) < 200, 'scrollTop ' + top);
}));

test('fix: a sync re-render keeps column scroll', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page, { extraMonthExpenses: 30 });
  await page.evaluate(() => setMode('month'));
  await page.$eval('.c3', (c) => { c.scrollTop = 1200; });
  await page.evaluate(() => refreshView());
  assert.equal(await page.$eval('.c3', (c) => c.scrollTop), 1200);
}));
