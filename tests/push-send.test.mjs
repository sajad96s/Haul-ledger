import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, reportResult, sendHint } from '../push/send.mjs';

const AT8 = new Date('2026-12-04T04:05:00Z'); // 8:05 p.m. Dec 3, Pacific
const AT7 = new Date('2026-12-04T03:05:00Z'); // 7:05 p.m. Dec 3, Pacific
const TZ = 'America/Los_Angeles';

function fakeDb({ ledger = { blocks: [], expenses: [] }, subs = [], lastSent = null } = {}) {
  const st = { ledger, subs: subs.map((s) => ({ ...s })), lastSent, deliveryDate: null, acceptedIds: [], deleted: [] };
  st.db = {
    getLedger: async () => st.ledger,
    listSubs: async () => st.subs.map((s) => ({ ...s })),
    deleteSub: async (id) => { st.deleted.push(id); st.subs = st.subs.filter((s) => s.id !== id); },
    getDeliveryState: async () => ({ lastSent: st.lastSent, deliveryDate: st.deliveryDate, acceptedIds: st.acceptedIds }),
    saveAccepted: async (date, ids) => { st.deliveryDate = date; st.acceptedIds = ids; },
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
  assert.equal(r.skipped, 'before-evening');
  assert.equal(r.sent, 0);
  assert.equal(f.calls.length, 0);
  assert.equal(st.deliveryDate, null);
});

test('run: sends to every sub and records the day', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.sent, 2);
  assert.equal(st.deliveryDate, '2026-12-03');
  for (const c of f.calls) {
    const p = JSON.parse(c.payload);
    assert.equal(p.title, 'Haul Ledger');
    assert.equal(typeof p.body, 'string');
  }
});

test('run: second run same day sends nothing', async () => {
  const st = fakeDb({ subs: [sub('a')], lastSent: '2026-12-03' }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.skipped, 'already-sent');
  assert.equal(f.calls.length, 0);
});

test('run: expired subscriptions fail and are removed while other devices are attempted', async () => {
  const st = fakeDb({ subs: [sub('A'), sub('B'), sub('C'), sub('D')] }), f = fakeSend({ A: 410, B: 500, D: 404 });
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ, force: false });
  assert.equal(r.sent, 1);
  assert.equal(r.removed, 2);
  assert.equal(r.failed, 3);
  assert.equal(r.attempted, 4);
  assert.deepEqual(r.outcomes.map(x => x.outcome), ['expired', 'failed', 'accepted', 'expired']);
  assert.deepEqual(st.acceptedIds, ['C']);
  assert.deepEqual(st.deleted.sort(), ['A', 'D']);
  assert.deepEqual(st.subs.map((s) => s.id).sort(), ['B', 'C']);
  assert.equal(st.deliveryDate, '2026-12-03');
});

test('run: forced run ignores hour and lastSent and does not record', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')], lastSent: '2026-12-03' }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT7, tz: TZ, force: true });
  assert.equal(r.sent, 2);
  assert.equal(st.lastSent, '2026-12-03');
  assert.equal(st.deliveryDate, null);
  const st2 = fakeDb({ subs: [sub('a')] });
  await run({ db: st2.db, send: fakeSend().send, now: AT8, tz: TZ, force: true });
  assert.equal(st2.deliveryDate, null);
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
  assert.equal(st.deliveryDate, '2026-12-03');
});

test('run: a scheduled run that starts at 10 p.m. still sends', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-12-04T06:19:00Z'), tz: TZ, scheduled: true });
  assert.equal(r.sent, 1);
  assert.equal(r.date, '2026-12-03');
});

test('run: a schedule delayed past midnight uses the previous Pacific evening', async () => {
  const st = fakeDb({ subs: [sub('a')], ledger: { blocks: [{ date: '2026-07-01' }] } }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-07-02T07:25:00Z'), tz: TZ, scheduled: true });
  assert.equal(r.date, '2026-07-01');
  assert.equal(JSON.parse(f.calls[0].payload).body, 'Anything else from today?');
});

test('run: retry sends only to devices whose earlier send failed', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')] });
  const args = { db: st.db, now: AT8, tz: TZ };
  const first = await run({ ...args, send: fakeSend({ b: 503 }).send });
  assert.equal(first.sent, 1);
  assert.equal(first.failed, 1);
  assert.equal(reportResult(first, [], () => {}), 1);
  const retry = fakeSend();
  const second = await run({ ...args, send: retry.send });
  assert.deepEqual(retry.calls.map(x => x.endpoint), [sub('b').endpoint]);
  assert.deepEqual(second.outcomes, [{ device: 1, outcome: 'accepted-earlier' }, { device: 2, outcome: 'accepted' }]);
  assert.equal(reportResult(second, [], () => {}), 0);
  const third = await run({ ...args, send: retry.send });
  assert.equal(third.skipped, 'already-sent');
  assert.equal(third.attempted, 0);
  assert.equal(reportResult(third, [], () => {}), 1);
});

test('run: no subscriptions is reported as a failed skipped send', async () => {
  const st = fakeDb(), f = fakeSend(), lines = [];
  const r = await run({ db: st.db, send: f.send, now: AT8, tz: TZ });
  assert.equal(r.skipped, 'no-devices');
  assert.equal(r.devices, 0);
  assert.equal(st.deliveryDate, null);
  assert.equal(reportResult(r, [], line => lines.push(line)), 1);
  assert.match(lines.join(' '), /Reminder did not send: no-devices/);
});

test('run: all devices failing leaves the evening available for retry', async () => {
  const st = fakeDb({ subs: [sub('a')] });
  const args = { db: st.db, now: AT8, tz: TZ };
  const failed = await run({ ...args, send: fakeSend({ a: 503 }).send });
  assert.equal(reportResult(failed, [], () => {}), 1);
  assert.equal(st.deliveryDate, null);
  const retry = await run({ ...args, send: fakeSend().send });
  assert.equal(retry.sent, 1);
});

test('run: a checkpoint failure is red while preserving the acceptance count', async () => {
  const st = fakeDb({ subs: [sub('a')] });
  st.db.saveAccepted = async () => { throw new Error('Firestore unavailable'); };
  const r = await run({ db: st.db, send: fakeSend().send, now: AT8, tz: TZ });
  assert.equal(r.sent, 1);
  assert.deepEqual(r.outcomes, [{ device: 1, outcome: 'accepted-checkpoint-failed' }]);
  assert.equal(reportResult(r, [], () => {}), 1);
});

test('workflow: runs never overlap', async () => {
  const { readFileSync } = await import('node:fs');
  const y = readFileSync(new URL('../.github/workflows/reminders.yml', import.meta.url), 'utf8');
  assert.equal((y.match(/- cron:/g) || []).length, 1);
  assert.match(y, /cron: '5 20 \* \* \*'\n\s+timezone: 'America\/Los_Angeles'/);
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
  assert.deepEqual(r.errors, [{ device: 1, host: 'push.example', status: 403, reason: '{"reason":"BadJwtToken"}' }]);
  assert.ok(!JSON.stringify(r).includes('push.example/B'), JSON.stringify(r));
});

test('run: a failure with no status (network) reports its message, with the endpoint cut to its host', async () => {
  const st = fakeDb({ subs: [sub('B')] });
  const send = async (s) => { throw new Error('connect ETIMEDOUT for ' + s.endpoint); };
  const r = await run({ db: st.db, send, now: AT8, tz: TZ, force: false });
  assert.deepEqual(r.errors, [{ device: 1, host: 'push.example', status: null, reason: 'connect ETIMEDOUT for push.example' }]);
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

test('run: provider diagnostics redact subscription keys, other URLs and email addresses', async () => {
  const device = { ...sub('a'), keys: { p256dh: 'public-key-material', auth: 'auth-key-material' } };
  const st = fakeDb({ subs: [device] });
  const send = async () => {
    throw new Error('public-key-material auth-key-material https://other.example/private test@example.org');
  };
  const r = await run({ db: st.db, send, now: AT8, tz: TZ });
  assert.equal(r.errors[0].reason, '[hidden] [hidden] [url] [email]');
});
