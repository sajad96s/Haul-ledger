import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './helpers.mjs';

const date = '2026-12-02';
const food = { cat: 'Food', date, amt: 12, card: false, note: 'Lunch' };
const block = { id: 'FIRST', date, start: date, miles: 10, dead: 2, pay: 80 };

// Shared fake with version checks, so two reads of the same snapshot cannot both commit.
async function withPhones(run) {
  let ledger = { data: { app: 'haul-ledger', blocks: [block], expenses: [food], odo: 100 } };
  let nextBarrier;
  let retried = 0;
  const clients = [];
  function race() {
    let opened;
    const wait = new Promise(resolve => { opened = resolve; });
    nextBarrier = { wait, opened, count: 0 };
  }
  function snapshot() {
    return structuredClone(ledger);
  }
  async function announce() {
    await Promise.all(clients.map(c => c.page.evaluate(value => window.fakeLedgerSnapshot?.(value), snapshot())));
  }
  try {
    for (const uid of ['first', 'second']) {
      const client = await openApp({ signedIn: false });
      const { page } = client;
      const state = { ...client, offline: false };
      clients.push(state);
      await page.exposeFunction('readLedger', async () => {
        if (state.offline) return null;
        const value = snapshot();
        if (nextBarrier) {
          const barrier = nextBarrier;
          if (++barrier.count === 2) { nextBarrier = null; barrier.opened(); }
          await barrier.wait;
        }
        return value;
      });
      await page.exposeFunction('writeLedger', (version, value) => {
        if ((ledger.syncVersion || 0) !== version) { retried++; return false; }
        ledger = value;
        return true;
      });
      state.connect = () => page.evaluate(({ uid, value }) => {
        const snap = v => ({ exists: true, data: () => v, metadata: {} });
        window.confirm = () => false;
        window.firebase = { firestore: { FieldValue: { serverTimestamp: () => 1 } } };
        const doc = { onSnapshot: (_options, cb) => {
          window.fakeLedgerSnapshot = v => cb(snap(v));
          window.fakeLedgerSnapshot(value);
          return () => { window.fakeLedgerSnapshot = null; };
        } };
        window.db = {
          collection: () => ({ doc: () => doc }),
          runTransaction: async run => {
            for (let attempt = 0; attempt < 5; attempt++) {
              const read = await window.readLedger();
              if (!read) throw Object.assign(new Error('Offline'), { code: 'unavailable' });
              let write;
              const result = await run({ get: async () => snap(read), set: (_doc, v) => { write = v; } });
              if (!write || await window.writeLedger(read.syncVersion || 0, write)) return result;
            }
            throw new Error('Retry limit');
          },
        };
        startSync({ uid, email: uid + '@example.com' });
      }, { uid, value: snapshot() });
      await state.connect();
    }
    await run({ clients, snapshot, announce, race, retried: () => retried });
  } finally {
    await Promise.all(clients.map(c => c.browser.close()));
  }
}

function saveBlock(page, id, miles) {
  return page.evaluate(({ id, miles, date }) => {
    show('block');
    $('bId').value = id;
    $('bDate').value = $('bStart').value = date;
    $('bMiles').value = miles;
    $('bPay').value = 100;
    window.saveBlock();
  }, { id, miles, date });
}
function synced(page) {
  return page.waitForFunction(() => $('sync').textContent === 'Synced');
}

test('shared ledger keeps both concurrent additions and adds both mileage increments', async () => withPhones(async ({ clients: [a, b], snapshot, announce, race, retried }) => {
  race();
  await Promise.all([saveBlock(a.page, 'A', 30), saveBlock(b.page, 'B', 40)]);
  await Promise.all([synced(a.page), synced(b.page)]);
  assert.equal(retried(), 1);
  assert.deepEqual(snapshot().data.blocks.map(x => x.id).sort(), ['A', 'B', 'FIRST']);
  assert.equal(snapshot().data.odo, 170);
  await announce();
  for (const { page } of [a, b]) {
    const exported = await page.evaluate(() => JSON.parse(backup()));
    assert.equal(exported.blocks.length, 3);
    assert.ok(exported.blocks.every(x => !('_hlId' in x)));
  }
}));

test('an open expense form keeps the other phone’s changes to different fields', async () => withPhones(async ({ clients: [a, b], snapshot, announce }) => {
  await Promise.all([a.page.evaluate(() => editExp(0)), b.page.evaluate(() => editExp(0))]);
  await a.page.evaluate(() => { $('eAmt').value = 18; saveExp(); });
  await synced(a.page);
  await announce();
  await b.page.evaluate(() => { $('eNote').value = 'Client lunch'; saveExp(); });
  await synced(b.page);
  const [expense] = snapshot().data.expenses;
  assert.equal(snapshot().data.expenses.length, 1);
  assert.equal(expense.amt, 18);
  assert.equal(expense.note, 'Client lunch');
}));

test('editing the same field preserves the second edit locally without overwriting the first', async () => withPhones(async ({ clients: [a, b], snapshot, race }) => {
  race();
  await Promise.all([a.page.evaluate(() => { editExp(0); $('eAmt').value = 18; saveExp(); }),
    b.page.evaluate(() => { editExp(0); $('eAmt').value = 24; saveExp(); })]);
  await Promise.all([a.page, b.page].map(page => page.waitForFunction(() => /^(Synced|Sync conflict)/.test($('sync').textContent))));
  const saved = snapshot().data.expenses[0].amt;
  const losing = saved === 18 ? b : a;
  assert.equal(await losing.page.evaluate(() => expenses[0].amt), saved === 18 ? 24 : 18);
  assert.equal(await losing.page.evaluate(() => ld(syncSession.key, {}).pending.length), 1);
  assert.match(await losing.page.locator('#sync').textContent(), /Sync conflict/);
}));

test('an offline edit survives reload and syncs without removing the other phone’s entry', async () => withPhones(async ({ clients: [a, b], snapshot }) => {
  a.offline = true;
  await saveBlock(a.page, 'OFFLINE', 20);
  await a.page.waitForFunction(() => $('sync').textContent.startsWith('Not synced'));
  await saveBlock(b.page, 'ONLINE', 30);
  await synced(b.page);
  await a.page.reload();
  a.offline = false;
  await a.connect();
  await synced(a.page);
  assert.deepEqual(snapshot().data.blocks.map(x => x.id).sort(), ['FIRST', 'OFFLINE', 'ONLINE']);
  assert.equal(snapshot().data.odo, 150);
}));

test('a deletion and an unrelated edit can both commit against a legacy ledger', async () => withPhones(async ({ clients: [a, b], snapshot, race }) => {
  race();
  await Promise.all([
    a.page.evaluate(() => { window.confirm = () => true; delBlock(0); }),
    b.page.evaluate(() => { editExp(0); $('eNote').value = 'Updated'; saveExp(); }),
  ]);
  await Promise.all([synced(a.page), synced(b.page)]);
  assert.equal(snapshot().data.blocks.length, 0);
  assert.equal(snapshot().data.expenses[0].note, 'Updated');
}));

test('a deleted expense is not silently recreated by an open edit', async () => withPhones(async ({ clients: [a, b], snapshot, announce }) => {
  await b.page.evaluate(() => editExp(0));
  await a.page.evaluate(() => { window.confirm = () => true; delExp(0); });
  await synced(a.page);
  await announce();
  await b.page.evaluate(() => { $('eNote').value = 'Preserve this edit'; saveExp(); });
  await b.page.waitForFunction(() => $('sync').textContent.startsWith('Sync conflict'));
  assert.equal(snapshot().data.expenses.length, 0);
  assert.equal(await b.page.evaluate(() => expenses[0].note), 'Preserve this edit');
}));
