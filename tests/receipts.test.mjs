import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, makeImage, makeBlobInPage } from './helpers.mjs';

async function withApp(opts, fn) { const { browser, page } = await openApp(opts); try { await fn(page); } finally { await browser.close(); } }
const longEdge = (page, url) => page.evaluate((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(Math.max(i.naturalWidth, i.naturalHeight)); i.src = u; }), url);

// ---------- Task 1 ----------
test('compress: 4032x3024 noisy photo fits the cap', { timeout: 60000 }, () => withApp({}, async (page) => {
  await makeBlobInPage(page, 4032, 3024, true);
  const r = await page.evaluate(() => compressImage(window.__img).then((r) => ({ ...r, fl: r.full.length, tl: r.thumb.length })));
  assert.ok(r.fl <= 700000, 'full ' + r.fl);
  assert.ok(Math.max(r.w, r.h) <= 1600);
  assert.ok((await longEdge(page, r.thumb)) <= 320);
  assert.equal(r.bytes, r.fl + r.tl);
}));

test('compress: small photo is not upscaled', () => withApp({}, async (page) => {
  await makeBlobInPage(page, 800, 600, false);
  const w = await page.evaluate(() => compressImage(window.__img).then((r) => r.w));
  assert.equal(w, 800);
}));

test('compress: impossible cap rejects', () => withApp({}, async (page) => {
  await makeBlobInPage(page, 800, 600, true);
  const msg = await page.evaluate(() => compressImage(window.__img, 1000).then(() => 'ok', (e) => e.message));
  assert.equal(msg, 'too-big');
}));

test('store: test seam is used', () => withApp({}, async (page) => {
  const r = await page.evaluate(async () => { await receiptStore().put('a', { full: 'x' }); return [(await receiptStore().get('a')).full, await receiptStore().get('nope')]; });
  assert.deepEqual(r, ['x', null]);
}));

// ---------- Task 2 ----------
const today = () => new Date().toISOString().slice(0, 10);
const storeKeys = (page) => page.evaluate(() => [...window.__HL_TEST__.store.m.keys()]);
const exps = (page) => page.evaluate(() => JSON.parse(JSON.stringify(expenses)));
async function addPhoto(page) {
  await page.setInputFiles('#ePhoto', { name: 'r.png', mimeType: 'image/png', buffer: await makeImage(page, 1200, 1600) });
  await page.waitForSelector('#ePrev', { state: 'visible' });
}
async function newExpenseWithPhoto(page) {
  await page.evaluate(() => show('exp'));
  await addPhoto(page);
  await page.fill('#eAmt', '42.10');
  await page.click('#eBtn');
}
const withOld = { data: { expenses: [{ cat: 'Food', date: today(), amt: 10, rid: 'old', rbytes: 5 }] } };
async function seedOld(page) { await page.evaluate(() => window.__HL_TEST__.store.m.set('old', { full: 'x', thumb: 'x', w: 1, h: 1 })); }

test('attach: add photo then save stores one receipt', () => withApp({}, async (page) => {
  await newExpenseWithPhoto(page);
  const keys = await storeKeys(page), e = await exps(page);
  assert.equal(keys.length, 1);
  assert.equal(e[0].rid, keys[0]);
  assert.ok(e[0].rbytes > 0);
}));

test('attach: scan keeps the photo when the reader cannot load', () => withApp({}, async (page) => {
  await page.evaluate(() => show('exp'));
  await page.setInputFiles('#eFile', { name: 'r.png', mimeType: 'image/png', buffer: await makeImage(page, 1200, 1600) });
  await page.waitForSelector('#ePrev', { state: 'visible' });
  await page.fill('#eAmt', '42.10');
  await page.click('#eBtn');
  assert.equal((await storeKeys(page)).length, 1);
}));

test('attach: offline save does not wait', () => withApp({ store: 'hang' }, async (page) => {
  await newExpenseWithPhoto(page);
  await page.waitForSelector('#dash:not(.hidden)', { timeout: 1000 });
  assert.ok((await exps(page))[0].rid);
}));

test('attach: denied write keeps the expense, drops the photo', () => withApp({ store: 'denied' }, async (page) => {
  await newExpenseWithPhoto(page);
  await page.waitForFunction(() => document.getElementById('sync').textContent.startsWith('Receipt'));
  const e = await exps(page);
  assert.equal(e.length, 1);
  assert.equal(e[0].rid, undefined);
  assert.equal(await page.textContent('#sync'), "Receipt photo not saved: sharing isn't set up yet");
}));

test('attach: replace deletes the old receipt', () => withApp(withOld, async (page) => {
  await seedOld(page);
  await page.evaluate(() => editExp(0));
  await addPhoto(page);
  await page.click('#eBtn');
  await page.waitForFunction(() => !window.__HL_TEST__.store.m.has('old'));
  const keys = await storeKeys(page);
  assert.equal(keys.length, 1);
  assert.notEqual(keys[0], 'old');
  assert.equal((await exps(page))[0].rid, keys[0]);
}));

test('attach: remove clears rid and deletes', () => withApp(withOld, async (page) => {
  await seedOld(page);
  await page.evaluate(() => editExp(0));
  await page.click('#eRemove');
  await page.click('#eBtn');
  await page.waitForFunction(() => window.__HL_TEST__.store.m.size === 0);
  assert.equal((await exps(page))[0].rid, undefined);
}));

test('attach: deleting the expense deletes its receipt', () => withApp(withOld, async (page) => {
  await seedOld(page);
  page.on('dialog', (d) => d.accept());
  await page.evaluate(() => delExp(0));
  await page.waitForFunction(() => window.__HL_TEST__.store.m.size === 0);
}));

test('attach: signed out disables photos', () => withApp({ signedIn: false }, async (page) => {
  await page.evaluate(() => show('exp'));
  assert.equal(await page.isDisabled('#eAddPhoto'), true);
  assert.equal(await page.textContent('#eNoPhoto'), 'Sign in to keep receipt photos.');
}));

// ---------- Task 3 ----------
// Seeds this week: a Diesel expense in the fuel-card window for this paycheck, two Food expenses
// with photos on the block week's first two days, one Food expense without a photo, and one whose
// photo document is gone. Dates come from the app's own pay-week functions.
async function seedWeek(page, { gone = false } = {}) {
  await page.evaluate((gone) => {
    const p = periodAt('week', 0), add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); };
    const m = window.__HL_TEST__.store.m, rec = (c) => ({ full: c, thumb: c, w: 1, h: 1 });
    const px = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    expenses = [
      { cat: 'Diesel', date: add(p.pay, -4), amt: 165.33, gal: 42.5, rid: 'd1', rbytes: 10 },
      { cat: 'Food', date: add(p.s, 0), amt: 12, rid: 'f1', rbytes: 10 },
      { cat: 'Food', date: add(p.s, 1), amt: 14, rid: 'f2', rbytes: 10 },
      { cat: 'Food', date: add(p.s, 1), amt: 9 },
    ];
    if (gone) expenses.push({ cat: 'Tolls', date: add(p.s, 2), amt: 6, rid: 'gone', rbytes: 10 });
    ['d1', 'f1', 'f2'].forEach((k) => m.set(k, rec(px)));
    saveLocal(); render();
  }, gone);
}

test('folders: counts follow pay-week rules', () => withApp({}, async (page) => {
  await seedWeek(page);
  assert.match(await page.textContent('#tDiesel'), /1 receipt$/);
  assert.match(await page.textContent('#tOther'), /2 receipts$/);
  await page.evaluate(() => move(-1));
  assert.match(await page.textContent('#tDiesel'), /No receipts$/);
  assert.match(await page.textContent('#tOther'), /No receipts$/);
}));

test('folders: grid is newest first', () => withApp({}, async (page) => {
  await seedWeek(page);
  await page.click('#tOther');
  const dates = await page.$$eval('#rGrid .thumb', (b) => b.map((x) => expenses[+x.dataset.i].date));
  assert.equal(dates.length, 2);
  assert.ok(dates[0] > dates[1]);
}));

test('folders: month view uses month selection', () => withApp({}, async (page) => {
  await seedWeek(page);
  await page.evaluate(() => setMode('month'));
  const want = await page.evaluate(() => { const ex = summarize(periodAt('month', 0)).ex.filter((e) => e.rid); return [ex.filter((e) => e.cat === 'Diesel').length, ex.filter((e) => e.cat !== 'Diesel').length]; });
  const lab = (n) => (n === 0 ? 'No receipts' : n === 1 ? '1 receipt' : n + ' receipts');
  assert.ok((await page.textContent('#tDiesel')).endsWith(lab(want[0])));
  assert.ok((await page.textContent('#tOther')).endsWith(lab(want[1])));
}));

test('viewer: Esc closes and returns focus', () => withApp({}, async (page) => {
  await seedWeek(page);
  await page.click('#tOther');
  await page.click('#rGrid .thumb >> nth=0');
  await page.waitForSelector('#viewer:not(.hidden)');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#viewer.hidden', { state: 'attached' });
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#rGrid .thumb')), true);
}));

test('viewer: missing document shows placeholder', () => withApp({}, async (page) => {
  await seedWeek(page, { gone: true });
  await page.click('#tOther');
  const tile = page.locator('#rGrid .thumb', { hasText: 'Photo not available' });
  await tile.waitFor();
  await tile.click();
  await page.waitForSelector('#viewer:not(.hidden)');
  await page.waitForFunction(() => document.getElementById('viewer').textContent.includes('Photo not available'));
}));

test('list: receipt icon opens the viewer', () => withApp({}, async (page) => {
  await seedWeek(page);
  await page.click('button[aria-label="View receipt"] >> nth=0');
  await page.waitForSelector('#viewer:not(.hidden) img');
}));

// ---------- Task 4 ----------
const withBytes = (list) => ({ data: { expenses: list.map((b, k) => ({ cat: 'Food', date: today(), amt: 1, rid: 'r' + k, rbytes: b })) } });

test('storage: sums rbytes', () => withApp(withBytes([1048576, 2097152]), async (page) => {
  await page.evaluate(() => show('more'));
  assert.equal(await page.textContent('#storeLine'), 'Receipt photos: 2, about 3 MB of the free 1 GB');
}));

test('storage: warns at 80%', () => withApp(withBytes([900000000]), async (page) => {
  await page.evaluate(() => show('more'));
  assert.ok((await page.getAttribute('#storeLine', 'class')).split(' ').includes('yel'));
  assert.ok((await page.textContent('#storeLine')).includes('Storage is getting full.'));
}));
