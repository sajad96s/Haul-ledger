import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { openApp } from './helpers.mjs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

test('manifest: standalone, relative paths, icon', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.name, 'Haul Ledger');
  assert.ok(Array.isArray(m.icons) && m.icons.length > 0);
  for (const i of m.icons) assert.ok(!i.src.startsWith('/'), i.src);
  assert.equal(m.background_color, '#0b0f14');
  assert.equal(m.theme_color, '#0b0f14');
});

test('index links the manifest', () =>
  assert.ok(read('index.html').includes('<link rel="manifest" href="manifest.webmanifest">')));

// Runs sw.js against a fake service-worker global and returns its listeners and recorders.
function loadSw({ clients = [] } = {}) {
  const listeners = {}, shown = [], opened = [];
  const self = {
    addEventListener: (t, f) => { listeners[t] = f; },
    registration: { scope: 'https://sajad96s.github.io/Haul-ledger/', showNotification: (t, o) => { shown.push([t, o]); return Promise.resolve(); } },
    clients: { matchAll: () => Promise.resolve(clients), openWindow: (u) => { opened.push(u); return Promise.resolve(); } },
  };
  vm.runInNewContext(read('sw.js'), { self, clients: self.clients, Promise, JSON });
  const fire = (type, ev) => { let p = Promise.resolve(); listeners[type]({ ...ev, waitUntil: (x) => { p = x; } }); return p; };
  return { listeners, shown, opened, fire };
}

test('sw: push shows the payload', async () => {
  const sw = loadSw();
  await sw.fire('push', { data: { json: () => ({ title: 'Haul Ledger', body: 'a\nb' }) } });
  // Objects made inside the vm sandbox have its own prototypes, so compare plain copies.
  assert.deepEqual(JSON.parse(JSON.stringify(sw.shown)), [['Haul Ledger', { body: 'a\nb', icon: 'icon.png.PNG', tag: 'evening' }]]);
});

test('sw: bad payload still shows a notification', async () => {
  const sw = loadSw();
  await sw.fire('push', { data: { json: () => { throw new Error('bad'); } } });
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0][0], 'Haul Ledger');
  assert.equal(sw.shown[0][1].body, 'Time to log today.');
});

test('sw: click focuses existing window else opens ./', async () => {
  let focused = 0, closed = 0;
  const win = { url: 'https://sajad96s.github.io/Haul-ledger/index.html', focus: () => { focused++; return Promise.resolve(); } };
  const a = loadSw({ clients: [win] });
  await a.fire('notificationclick', { notification: { close: () => { closed++; } } });
  assert.equal(focused, 1);
  assert.deepEqual(a.opened, []);
  const b = loadSw({ clients: [{ url: 'https://other.example/', focus: () => { focused++; } }] });
  await b.fire('notificationclick', { notification: { close: () => { closed++; } } });
  assert.deepEqual(b.opened, ['./']);
  assert.equal(focused, 1);
  assert.equal(closed, 2);
});

test('sw: no fetch handler', () => {
  const sw = loadSw();
  assert.ok(!('fetch' in sw.listeners));
});

test('app on file:// does not register a worker', { timeout: 60000 }, async () => {
  const { browser, page } = await openApp();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    assert.equal(await page.evaluate(() => swReady), null);
    assert.equal(typeof (await page.evaluate(() => VAPID_PUBLIC)), 'string');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
