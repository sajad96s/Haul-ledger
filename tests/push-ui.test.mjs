import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { openApp } from './helpers.mjs';

const LINES = {
  unsupported: 'To get reminders, open Haul Ledger from your Home Screen (iPhone iOS 16.4 or later).',
  signedout: 'Sign in to turn on reminders.',
  off: 'Evening reminder at 8 p.m. and truck service alerts.',
  on: 'On for this phone.',
  blocked: 'Notifications are blocked. Turn them on in iPhone Settings > Notifications > Haul Ledger.',
  saveFailed: 'Could not save. Check your signal and try again.',
};

async function withMore(opts, fn) {
  const { browser, page } = await openApp(opts);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.evaluate(async () => { show('more'); await renderPush(); });
    await fn(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
const card = (page) => page.evaluate(() => ({ line: $('pushLine').textContent, btn: $('pushBtn').textContent, hidden: $('pushBtn').classList.contains('hidden') }));
const click = (page) => page.evaluate(() => pushToggle());
const T = { timeout: 60000 };

test('card: unsupported', T, () => withMore({ push: { supported: false } }, async (page) => {
  const c = await card(page);
  assert.equal(c.line, LINES.unsupported);
  assert.equal(c.hidden, true);
}));

test('card: signed out', T, () => withMore({ signedIn: false, push: {} }, async (page) => {
  const c = await card(page);
  assert.equal(c.line, LINES.signedout);
  assert.equal(c.hidden, true);
}));

test('card: off', T, () => withMore({ push: {} }, async (page) => {
  const c = await card(page);
  assert.equal(c.line, LINES.off);
  assert.equal(c.btn, 'Turn on notifications');
  assert.equal(c.hidden, false);
}));

test('card: blocked', T, () => withMore({ push: { permission: 'denied' } }, async (page) => {
  const c = await card(page);
  assert.equal(c.line, LINES.blocked);
  assert.equal(c.hidden, true);
}));

test('turn on: saves doc keyed by sha256(endpoint) and shows on', T, () => withMore({ push: {} }, async (page) => {
  await click(page);
  const id = createHash('sha256').update('https://push.example/abc').digest('hex');
  const docs = await page.evaluate(() => [...window.__HL_TEST__.pushMap.entries()]);
  assert.equal(docs.length, 1);
  assert.equal(docs[0][0], id);
  assert.equal(docs[0][1].endpoint, 'https://push.example/abc');
  assert.deepEqual(docs[0][1].keys, { p256dh: 'p', auth: 'a' });
  const c = await card(page);
  assert.equal(c.line, LINES.on);
  assert.equal(c.btn, 'Turn off');
}));

test('turn on: denied shows blocked, saves nothing', T, () => withMore({ push: { grant: 'denied' } }, async (page) => {
  await click(page);
  assert.equal((await card(page)).line, LINES.blocked);
  assert.equal(await page.evaluate(() => window.__HL_TEST__.pushMap.size), 0);
}));

test('turn on: save fails unsubscribes and says so', T, () => withMore({ push: { putFails: true } }, async (page) => {
  await click(page);
  const c = await card(page);
  assert.equal(c.line, LINES.saveFailed);
  assert.ok((await page.evaluate(() => window.__HL_TEST__.pushLog)).includes('unsubscribe'));
  assert.notEqual(await page.evaluate(() => pushState()), 'on');
}));

test('turn off: deletes doc, unsubscribes, shows off', T, () => withMore({ push: {} }, async (page) => {
  await click(page);
  await click(page);
  assert.equal(await page.evaluate(() => window.__HL_TEST__.pushMap.size), 0);
  assert.ok((await page.evaluate(() => window.__HL_TEST__.pushLog)).includes('unsubscribe'));
  assert.equal((await card(page)).line, LINES.off);
}));

test('signOut unsubscribes even if delete fails', T, () => withMore({ push: { delFails: true } }, async (page) => {
  await click(page);
  await page.evaluate(() => {
    window.confirm = () => true;
    auth = { signOut() { window.__so = 1; return Promise.resolve(); } };
    signOut();
  });
  await page.waitForFunction(() => window.__so === 1);
  assert.ok((await page.evaluate(() => window.__HL_TEST__.pushLog)).includes('unsubscribe'));
  assert.equal(await page.evaluate(() => localStorage.getItem('hl_push')), null);
}));

test('relaunch: re-saves the subscription when on', T, () => withMore({ push: {} }, async (page) => {
  await click(page);
  await page.evaluate(() => { window.__HL_TEST__.pushMap.clear(); return pushRefresh(); });
  assert.equal(await page.evaluate(() => window.__HL_TEST__.pushMap.size), 1);
}));

test('look: card uses existing classes only', T, () => withMore({ push: {} }, async (page) => {
  const classes = await page.evaluate(() => {
    const sec = $('pushLine').closest('.m-sec'), out = new Set();
    [sec, ...sec.querySelectorAll('*')].forEach((el) => el.classList.forEach((c) => out.add(c)));
    return [...out];
  });
  for (const c of classes) assert.ok(['m-sec', 'card', 'label', 'btn', 'hidden'].includes(c), c);
  const style = (html) => html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  const before = execFileSync('git', ['show', '024bf01:index.html'], { encoding: 'utf8' });
  assert.equal(style(readFileSync(new URL('../index.html', import.meta.url), 'utf8')), style(before));
}));

// Final review fixes. With offline persistence on, a real Firestore write never settles with no signal; it doesn't reject.
test('signOut with no signal (delete never settles) still signs out and unsubscribes', T, () => withMore({ push: { delHangs: true } }, async (page) => {
  await click(page);
  await page.evaluate(() => {
    pushWait = 200;
    window.confirm = () => true;
    auth = { signOut() { window.__so = 1; return Promise.resolve(); } };
    signOut();
  });
  await page.waitForFunction(() => window.__so === 1, null, { timeout: 5000 });
  assert.ok((await page.evaluate(() => window.__HL_TEST__.pushLog)).includes('unsubscribe'));
}));

test('turn on with no signal (save never settles) says so and frees the button', T, () => withMore({ push: { putHangs: true } }, async (page) => {
  await page.evaluate(() => { pushWait = 200; });
  await click(page);
  const c = await card(page);
  assert.equal(c.line, LINES.saveFailed);
  assert.equal(await page.evaluate(() => $('pushBtn').disabled), false);
  assert.ok((await page.evaluate(() => window.__HL_TEST__.pushLog)).includes('unsubscribe'));
}));

test('turn on asks permission in the same tick as the tap (iOS user gesture)', T, () => withMore({ push: {} }, async (page) => {
  const sync = await page.evaluate(() => { pushToggle(); return window.__HL_TEST__.pushLog.slice(); });
  assert.ok(sync.includes('request'), JSON.stringify(sync));
}));
