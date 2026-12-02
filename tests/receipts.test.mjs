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
