import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './helpers.mjs';

async function withApp(run) {
  const { page, browser } = await openApp();
  try { await run(page); } finally { await browser.close(); }
}
function stat(page, name) {
  return page.locator('.d-money .row').filter({ has: page.getByText(name, { exact: true }) }).locator('b').textContent();
}
function income(page, id) {
  return page.locator('.d-inc .item').filter({ has: page.getByText(id, { exact: true }) });
}

test('cost per mile: week and month use existing totals and show each block alongside its rate', () => withApp(async page => {
  await page.clock.setFixedTime(new Date('2026-03-12T12:00:00'));
  await page.evaluate(() => {
    blocks = [
      { id: 'FIRST', date: '2026-03-12', start: '2026-03-08', miles: 80, dead: 20, pay: 300 },
      { id: 'SECOND', date: '2026-03-14', start: '2026-03-13', miles: 150, dead: 50, pay: 500 },
    ];
    expenses = [
      { date: '2026-03-12', cat: 'Diesel', amt: 90, card: true },
      { date: '2026-03-10', cat: 'Diesel', amt: 70, card: true },
      { date: '2026-03-16', cat: 'Diesel', amt: 30, card: true },
      { date: '2026-03-16', cat: 'Other', amt: 20, card: true, statementProduct: 'DEF' },
      { date: '2026-03-16', cat: 'Other', amt: -5, card: true, statementProduct: 'Discount' },
      { date: '2026-03-09', cat: 'Tolls', amt: 15 },
    ];
    fixed = [{ amt: 10, freq: 'week' }];
    setMode('week');
  });
  assert.equal(await stat(page, 'Rate per mile (paid miles)'), '$3.48');
  assert.equal(await stat(page, 'Cost per mile (all miles)'), '$1.00');
  assert.equal(await stat(page, 'Profit per mile (all miles)'), '+$1.66');
  assert.match(await income(page, 'FIRST').textContent(), /Rate \$3\.75 · Cost \$1\.64 · Profit \+\$1\.36 per mile/);
  assert.match(await income(page, 'SECOND').textContent(), /Rate \$3\.33 · Cost \$0\.68 · Profit \+\$1\.82 per mile/);
  const weekly = await page.evaluate(() => {
    const summary = summarize(periodAt('week', 0));
    return [summary.profit, summary.arriving, allBlockCosts(summary).reduce((a, b) => a+b, 0)];
  });
  assert.deepEqual(weekly.map(n => Math.round(n * 100)), [49900, 52400, 30100]);
  await page.evaluate(() => setMode('month'));
  assert.equal(await stat(page, 'Cost per mile (all miles)'), '$1.87');
  assert.equal(await stat(page, 'Profit per mile (all miles)'), '+$0.80');
  assert.match(await income(page, 'FIRST').textContent(), /Rate \$3\.75 · Cost \$2\.97 · Profit \+\$0\.03 per mile/);
}));

test('cost per mile: split overlapping diesel by total miles and keep costs on zero-mile blocks', () => withApp(async page => {
  const result = await page.evaluate(() => {
    blocks = [
      { id: 'ONE', date: '2026-03-14', start: '2026-03-12', miles: 30, dead: 10, pay: 100 },
      { id: 'TWO', date: '2026-03-14', start: '2026-03-12', miles: 40, dead: 20, pay: 100 },
      { id: 'NO-MILES', date: '2026-03-11', pay: 100 },
    ];
    expenses = [{ date: '2026-03-12', cat: 'Diesel', card: true, amt: 50 }];
    const s = summarize({ s: pd('2026-03-08'), e: pd('2026-03-14'), pay: pd('2026-03-20'), wk: true });
    return { costs: allBlockCosts(s), period: periodCosts(s), noMiles: costRate(12, totalBlockMiles(blocks[2])), loss: profitRate(-60, 40) };
  });
  assert.deepEqual(result, { costs: [50, 69, 12], period: 131, noMiles: '—', loss: '-$1.50' });
}));

test('cost per mile: deadhead-only blocks show costs and profit without a paid-mile rate', () => withApp(async page => {
  await page.evaluate(() => {
    blocks = [{ id: 'DEADHEAD-ONLY', date: iso(periodAt('week', 0).s), miles: 0, dead: 20, pay: 25 }];
    setMode('week');
  });
  assert.equal(await stat(page, 'Rate per mile (paid miles)'), '—');
  assert.match(await income(page, 'DEADHEAD-ONLY').textContent(), /Rate — · Cost \$2\.40 · Profit -\$1\.15 per mile/);
}));
