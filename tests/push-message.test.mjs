import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localParts, buildMessage } from '../push/message.mjs';

test('localParts: 04:05 UTC Dec 4 is Dec 3 hour 20 in LA', () =>
  assert.deepEqual(localParts(new Date('2026-12-04T04:05:00Z'), 'America/Los_Angeles'), { ymd: '2026-12-03', hour: 20 }));
test('localParts: 03:05 UTC Jul 2 is Jul 1 hour 20 in LA (daylight)', () =>
  assert.deepEqual(localParts(new Date('2026-07-02T03:05:00Z'), 'America/Los_Angeles'), { ymd: '2026-07-01', hour: 20 }));
test('localParts: 03:05 UTC Dec 4 is hour 19 in LA', () =>
  assert.equal(localParts(new Date('2026-12-04T03:05:00Z'), 'America/Los_Angeles').hour, 19));

test('buildMessage: empty ledger', () => {
  for (const l of [null, undefined, {}]) assert.deepEqual(buildMessage(l, '2026-12-03'),
    { title: 'Haul Ledger', body: 'Nothing logged today. Add your blocks and expenses.' });
});
test('buildMessage: a block today', () =>
  assert.equal(buildMessage({ blocks: [{ date: '2026-12-03' }] }, '2026-12-03').body, 'Anything else from today?'));
test('buildMessage: an expense today, block yesterday', () =>
  assert.equal(buildMessage({ blocks: [{ date: '2026-12-02' }], expenses: [{ date: '2026-12-03' }] }, '2026-12-03').body, 'Anything else from today?'));
test('buildMessage: services due, overdue, fine, sorted most urgent first', () => {
  const l = { odo: 100000, services: [
    { name: 'Tires', every: 50000, last: 50400 },     // 400: due in 400
    { name: 'Oil change', every: 5000, last: 94960 }, // -40: overdue by 40
    { name: 'Brakes', every: 30000, last: 80000 },    // 10,000 left: not shown
    { name: 'Filter', every: 10000, last: 90500 },    // 500 left: shown (<= 500)
    { name: 'Belt', every: 20000, last: 78750 },      // -1,250: overdue by 1,250
  ] };
  assert.equal(buildMessage(l, '2026-12-03').body, [
    'Nothing logged today. Add your blocks and expenses.',
    'Belt overdue by 1,250 mi', 'Oil change overdue by 40 mi', 'Tires due in 400 mi', 'Filter due in 500 mi',
  ].join('\n'));
});
