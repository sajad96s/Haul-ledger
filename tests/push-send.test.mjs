import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, sendHint } from '../push/send.mjs';

const AT8 = new Date('2026-12-04T04:05:00Z'); // 8:05 p.m. Dec 3, Pacific
const AT7 = new Date('2026-12-04T03:05:00Z'); // 7:05 p.m. Dec 3, Pacific
const TZ = 'America/Los_Angeles';

function fakeDb({ ledger = { blocks: [], expenses: [] }, subs = [], lastSent = null } = {}) {
  const st = { ledger, subs: subs.map((s) => ({ ...s })), lastSent, deleted: [] };
  st.db = {
    getLedger: async () => st.ledger,
    listSubs: async () => st.subs.map((s) => ({ ...s })),
    deleteSub: async (id) => { st.deleted.push(id); st.subs = st.subs.filter((s) => s.id !== id); },
    getLastSent: async () => st.lastSent,
    setLastSent: async (d) => { st.lastSent = d; },
  };
  return st;
}
const sub = (id) => ({ id, endpoint: 'https://push.example/' + id, keys: { p256dh: 'p', auth: 'a' } });
function fakeSend(fail = {}) {
  const calls = [];
  const send = async (s, payload) => {
    calls.push({ endpoint: s.endpoint, payload });
    const id = s.endpoint.split('/').pop();
    if (fail[id]) { const e = new Error('push failed'); e.statusCode = fail[id]; throw e; }
  };
  return { send, calls };
}

test('run: wrong hour sends nothing', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT7, tz: TZ, force: false });
  assert.equal(r.skipped, 'hour');
  assert.equal(r.sent, 0);
  assert.equal(f.calls.length, 0);
  assert.equal(st.lastSent, null);
});

test('run: sends to every sub and records the day', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.sent, 2);
  assert.equal(st.lastSent, '2026-12-03');
  for (const c of f.calls) {
    const p = JSON.parse(c.payload);
    assert.equal(p.title, 'Haul Ledger');
    assert.equal(typeof p.body, 'string');
  }
});

test('run: second run same day sends nothing', async () => {
  const st = fakeDb({ subs: [sub('a')], lastSent: '2026-12-03' }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.skipped, 'sent-today');
  assert.equal(f.calls.length, 0);
});

test('run: 410 deletes doc, 500 skips, others still sent', async () => {
  const st = fakeDb({ subs: [sub('A'), sub('B'), sub('C'), sub('D')] }), f = fakeSend({ A: 410, B: 500, D: 404 });
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.sent, 1);
  assert.equal(r.removed, 2);
  assert.equal(r.failed, 1);
  assert.deepEqual(st.deleted.sort(), ['A', 'D']);
  assert.deepEqual(st.subs.map((s) => s.id).sort(), ['B', 'C']);
  assert.equal(st.lastSent, '2026-12-03');
});

test('run: forced run ignores hour and lastSent and does not record', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')], lastSent: '2026-12-03' }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT7, tz: TZ, force: true });
  assert.equal(r.sent, 2);
  assert.equal(st.lastSent, '2026-12-03');
  const st2 = fakeDb({ subs: [sub('a')] });
  await run({ db: st2.db, send: fakeSend().send, now: AT8, tz: TZ, force: true });
  assert.equal(st2.lastSent, null);
});

test('run: missing ledger still sends the evening line', async () => {
  const st = fakeDb({ ledger: null, subs: [sub('a')] }), f = fakeSend();
  await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(JSON.parse(f.calls[0].payload).body, 'Nothing logged today. Add your blocks and expenses.');
});

test('run: a run that starts late, in the 9 p.m. hour, still sends', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-12-04T05:40:00Z'), tz: TZ, force: false });
  assert.equal(r.sent, 1);
  assert.equal(st.lastSent, '2026-12-03');
});

test('run: 10 p.m. is too late', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-12-04T06:05:00Z'), tz: TZ, force: false });
  assert.equal(r.skipped, 'hour');
});

test('workflow: runs never overlap', async () => {
  const { readFileSync } = await import('node:fs');
  const y = readFileSync(new URL('../.github/workflows/reminders.yml', import.meta.url), 'utf8');
  assert.match(y, /^concurrency:\n\s+group: reminders\n\s+cancel-in-progress: false$/m);
});

test('rules: the subscription keys field is read with brackets, not confused with keys()', async () => {
  const { readFileSync } = await import('node:fs');
  const r = readFileSync(new URL('../docs/firestore-rules.md', import.meta.url), 'utf8');
  const block = r.slice(r.indexOf('match /push/{pid}'));
  assert.ok(!/data\.keys(?!\(\))/.test(block), 'uses data.keys as a field');
  assert.ok(block.includes("request.resource.data['keys'].keys().hasOnly(['p256dh', 'auth'])"));
});

// Why a send failed: the push service's status and reply, with the host but never the full endpoint.
test('run: a failed send reports host, status and the push service reply, not the endpoint', async () => {
  const st = fakeDb({ subs: [sub('B')] });
  const send = async (s) => { const e = new Error('Received unexpected response code'); e.statusCode = 403; e.body = '{"reason":"BadJwtToken"}'; e.endpoint = s.endpoint; throw e; };
  const r = await run({ db: st.db, send, now: AT8, tz: TZ, force: false });
  assert.equal(r.failed, 1);
  assert.deepEqual(r.errors, [{ host: 'push.example', status: 403, reason: '{"reason":"BadJwtToken"}' }]);
  assert.ok(!JSON.stringify(r).includes('push.example/B'), JSON.stringify(r));
});

test('run: a failure with no status (network) reports its message, with the endpoint cut to its host', async () => {
  const st = fakeDb({ subs: [sub('B')] });
  const send = async (s) => { throw new Error('connect ETIMEDOUT for ' + s.endpoint); };
  const r = await run({ db: st.db, send, now: AT8, tz: TZ, force: false });
  assert.deepEqual(r.errors, [{ host: 'push.example', status: null, reason: 'connect ETIMEDOUT for push.example' }]);
});

test('run: a long reply is cut to 300 characters', async () => {
  const st = fakeDb({ subs: [sub('B')] });
  const send = async () => { const e = new Error('x'); e.statusCode = 400; e.body = 'y'.repeat(1000); throw e; };
  const r = await run({ db: st.db, send, now: AT8, tz: TZ, force: false });
  assert.equal(r.errors[0].reason.length, 300);
});

test('run: all sent means an empty error list', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  assert.deepEqual((await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false })).errors, []);
});

test('sendHint: names what to check for common push service replies', () => {
  assert.match(sendHint([{ host: 'web.push.apple.com', status: 403, reason: '{"reason":"BadJwtToken"}' }]), /VAPID_PUBLIC.*VAPID_PRIVATE.*VAPID_SUBJECT/s);
  assert.match(sendHint([{ host: 'web.push.apple.com', status: 400, reason: '{"reason":"BadWebPushTopic"}' }]), /Claude/);
  assert.equal(sendHint([]), '');
});
