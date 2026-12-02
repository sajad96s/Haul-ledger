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
