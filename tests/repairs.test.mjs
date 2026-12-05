import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './helpers.mjs';

// Made-up shop papers. No real invoice, truck or customer data is kept in the repository.
const LIST = `9:41
somediagnosticsshop
Axle 3 lh tire inner flat has
nail
Valve cover leak class 2
Wires under fifth wheel need to be
strapped down
Brake adjustment needed
Axle 2 rh wheel seal sweat
2:15 PM`;

const INVOICE = `Sample Customer LLC
Sample Truck Repair
100 Main Street
Anytown, CA 90000
Invoice #1234
Invoiced:   03/05/2026
FRONT & REAR BRAKE ADJUSTMENT
FRONT & REAR BRAKE ADJUSTMENT
WE ADJUSTED THE BRAKES.
Description   HRS   Subtotal
1   FRONT & REAR BRAKE ADJUSTMENT   0.25   $40.00
Shop Supplies (3%): $1.20   Tax (7.75%): $0.09   Subtotal: $41.29
TIRE REPAIR
TIRE REPAIR
Description   Price   QTY   HRS   Subtotal
1   TIRE REPAIR AXLE 3 LH INNER   0.5   $80.00
2   PATCH PLUG   $10.00   1   $10.00
Tax (7.75%): $0.78   Subtotal: $90.78
BIT/90 Day Inspection
Description   HRS   Subtotal
1   BIT Inspection   0.38   $60.00
Subtotal: $60.00
Grand Total   $192.07`;

const ESTIMATE = `Sample Truck Repair
100 Main Street
Estimate #77
Date: 03/10/2026
Valve cover gasket   $420.00
Fifth wheel wiring secure   $65.50
Exhaust flex pipe   $310.00
Subtotal   $795.50
Total   $795.50`;

async function withRepairs(run, data = {}) {
  const { page, browser } = await openApp({ data });
  try {
    await page.clock.setFixedTime(new Date('2026-03-12T12:00:00'));
    await page.evaluate(() => show('rep'));
    await run(page);
  } finally { await browser.close(); }
}
async function load(page, input, text) {
  await page.evaluate(t => { window.__HL_TEST__.repText = () => t; }, text);
  await page.locator(input).setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('x') });
}

test('priorities follow the out-of-service rules', () => withRepairs(async page => {
  const p = await page.evaluate(() => [
    'Axle 3 lh tire inner flat has nail', 'Axle 2 rh x3 lug nuts need threads showing', 'Leaf spring bushing worn',
    'Flex pipe exhaust leak', 'Small cut on sidewall of tire front rh', 'Brake chamber applied leak axle 3 rh',
    'Oil pan gasket leak class 3 possible cracked oil pan', 'Wires under fifth wheel', 'Loose side fairing', 'Front tire uneven wear',
    'Valve cover leak class 2', 'Bell housing sweat',
  ].map(repPriority));
  assert.deepEqual(p, [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
}));

test('a shop list joins wrapped lines, drops chat clutter and adds the ticked repairs', () => withRepairs(async page => {
  await load(page, '#repListFile', LIST);
  await page.getByText('Add from the shop list').waitFor();
  const rows = await page.evaluate(() => repReview.rows.map(r => [r.name, r.pri]));
  assert.deepEqual(rows, [
    ['Axle 3 lh tire inner flat has nail', 1], ['Valve cover leak class 2', 3],
    ['Wires under fifth wheel need to be strapped down', 2], ['Brake adjustment needed', 2], ['Axle 2 rh wheel seal sweat', 3],
  ]);
  await page.locator('#repPanel input[type=checkbox]').nth(1).uncheck();
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  assert.equal(await page.evaluate(() => repairs.length), 4);
  const text = await page.locator('#repLists').textContent();
  assert.match(text, /Could put you out of service.*nail.*Could get a ticket.*Keep an eye on/);
  assert.match(await page.locator('#repSum').textContent(), /4.*1 could put you out of service/);
}));

test('an invoice is read, matching repairs are ticked, and saving moves them to Fixed', () => withRepairs(async page => {
  await load(page, '#repListFile', LIST);
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  await load(page, '#repDocFile', INVOICE);
  await page.locator('#rvShop').waitFor();
  const d = await page.evaluate(() => ({ doc: repReview.doc, shop: repReview.shop, no: repReview.no, date: repReview.date, total: repReview.total, jobs: repReview.jobs.map(j => [j.name, j.amt]), fixed: Object.keys(repReview.fixed).map(i => repairs[i].name) }));
  assert.deepEqual(d, {
    doc: 'invoice', shop: 'Sample Truck Repair', no: '1234', date: '2026-03-05', total: 192.07,
    jobs: [['Front & rear brake adjustment', 41.29], ['Tire repair axle 3 LH inner', 90.78], ['Bit inspection', 60]],
    fixed: ['Axle 3 lh tire inner flat has nail', 'Brake adjustment needed'],
  });
  const before = await page.evaluate(() => expenses.length);
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  const r = await page.evaluate(() => ({ open: repOpen().length, done: repItems().filter(x => x.status === 'done').map(x => x.done), exp: expenses.length }));
  assert.deepEqual(r, { open: 3, done: ['2026-03-05', '2026-03-05'], exp: before });
  assert.match(await page.locator('#repLists').textContent(), /Fixed.*Sample Truck Repair.*#1234.*\$192\.07.*✓ Axle 3 lh tire/);
}));

test('an invoice can also be added to expenses as Maintenance', () => withRepairs(async page => {
  await load(page, '#repDocFile', INVOICE);
  await page.locator('#rvAdd').check();
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  const e = await page.evaluate(() => expenses[expenses.length - 1]);
  assert.deepEqual([e.cat, e.date, e.amt, e.note], ['Maintenance', '2026-03-05', 192.07, 'Sample Truck Repair invoice #1234']);
}));

test('an estimate prices matching repairs and adds the rest as new repairs', () => withRepairs(async page => {
  await load(page, '#repListFile', LIST);
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  await load(page, '#repDocFile', ESTIMATE);
  await page.locator('#rvShop').waitFor();
  const d = await page.evaluate(() => ({ doc: repReview.doc, jobs: repReview.jobs.map(j => [j.name, j.amt, j.to === 'new' ? 'new' : repairs[+j.to].name]) }));
  assert.equal(d.doc, 'estimate');
  assert.deepEqual(d.jobs, [
    ['Valve cover gasket', 420, 'Valve cover leak class 2'],
    ['Fifth wheel wiring secure', 65.5, 'Wires under fifth wheel need to be strapped down'],
    ['Exhaust flex pipe', 310, 'new'],
  ]);
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  const r = await page.evaluate(() => repOpen().filter(x => x.price > 0).map(x => [x.name, x.price, x.pri]));
  assert.deepEqual(r, [['Valve cover leak class 2', 420, 3], ['Wires under fifth wheel need to be strapped down', 65.5, 2], ['Exhaust flex pipe', 310, 1]]);
  assert.match(await page.locator('#repSum').textContent(), /\$795\.50.*3 without a price yet/);
}));

test('add, edit, plan and mark a repair fixed with a cost', () => withRepairs(async page => {
  await page.getByRole('button', { name: 'Add repair' }).click();
  await page.locator('#reName').fill('Lug nuts axle 2 rh');
  await page.locator('#rePrice').fill('45');
  await page.locator('#reDue').fill('2026-03-20');
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  let r = await page.evaluate(() => repairs[0]);
  assert.deepEqual([r.name, r.pri, r.price, r.due, r.status], ['Lug nuts axle 2 rh', 1, 45, '2026-03-20', 'todo']);
  assert.match(await page.locator('#repLists').textContent(), /Planned Mar 20, 2026/);
  await page.locator('#repLists .rrow').first().click();
  await page.locator('#reCost').fill('52.5');
  await page.getByRole('button', { name: 'Mark fixed' }).click();
  r = await page.evaluate(() => [repairs[0].status, repairs[0].done, repairs[0].cost, expenses[expenses.length - 1]]);
  assert.deepEqual(r.slice(0, 3), ['done', '2026-03-12', 52.5]);
  assert.deepEqual([r[3].cat, r[3].amt, r[3].note], ['Maintenance', 52.5, 'Repair: Lug nuts axle 2 rh']);
}));

test('ask for an estimate writes a message with the unpriced repairs, most urgent first', () => withRepairs(async page => {
  await load(page, '#repListFile', LIST);
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  await page.getByRole('button', { name: 'Ask for estimate' }).click();
  await page.locator('#raWhen').fill('2026-03-26');
  const t = await page.locator('#raText').inputValue();
  assert.match(t, /^Hi, can you send me an estimate/);
  assert.match(t, /\n1\. Axle 3 lh tire inner flat has nail\nI would like/);
  assert.match(t, /done by Mar 26, 2026/);
  await page.locator('#repLists input[type=checkbox]').nth(1).check();
  assert.match(await page.evaluate(() => repAskText()), /1\. Axle 3 lh tire inner flat has nail\n2\. Wires under fifth wheel/);
  await page.locator('#repLists input[type=checkbox]').first().uncheck();
  assert.doesNotMatch(await page.evaluate(() => repAskText()), /nail/);
}));

test('ask for an estimate starts with ticket risks when nothing could put you out of service', () => withRepairs(async page => {
  await load(page, '#repListFile', LIST);
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  await page.evaluate(() => { repairs[0].price = 120; saveAll(); });
  await page.getByRole('button', { name: 'Ask for estimate' }).click();
  const t = await page.locator('#raText').inputValue();
  assert.match(t, /1\. Wires under fifth wheel need to be strapped down\n2\. Brake adjustment needed\nThank you/);
}));

test('repairs sync and back up with the rest of the ledger', () => withRepairs(async page => {
  const r = await page.evaluate(() => {
    repairs.push({ kind: 'item', name: 'Test', pri: 2, status: 'todo' }); saveAll();
    return { list: syncLists.includes('repairs'), backup: JSON.parse(backup()).repairs.length, local: JSON.parse(localStorage.getItem('hl_repairs')).length };
  });
  assert.deepEqual(r, { list: true, backup: 1, local: 1 });
}));

test('a shop list loaded after the invoice puts what the invoice fixed under Fixed', () => withRepairs(async page => {
  await load(page, '#repDocFile', INVOICE);
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  await load(page, '#repListFile', LIST);
  await page.getByText('Add from the shop list').waitFor();
  assert.match(await page.locator('#repPanel').textContent(), /2 look already fixed.*Axle 3 lh tire inner flat has nail.*Already fixed on Sample Truck Repair #1234/);
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  const r = await page.evaluate(() => repItems().map(x => [x.name, x.status, x.done || '']));
  assert.deepEqual(r, [
    ['Axle 3 lh tire inner flat has nail', 'done', '2026-03-05'], ['Valve cover leak class 2', 'todo', ''],
    ['Wires under fifth wheel need to be strapped down', 'todo', ''], ['Brake adjustment needed', 'done', '2026-03-05'], ['Axle 2 rh wheel seal sweat', 'todo', ''],
  ]);
}));

test('uploading the same invoice again updates it instead of adding a second one', () => withRepairs(async page => {
  await load(page, '#repDocFile', INVOICE);
  await page.locator('#rvAdd').check();
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  await load(page, '#repListFile', LIST);
  await page.locator('#repPanel input[type=checkbox]').nth(1).uncheck(); // keep the nail one under To fix
  await page.getByRole('button', { name: 'Add to To fix' }).click();
  const exp = await page.evaluate(() => expenses.length);
  await load(page, '#repDocFile', INVOICE);
  await page.locator('#rvAdd').check();
  await page.locator('#repPanel').getByRole('button', { name: 'Save', exact: true }).click();
  const r = await page.evaluate(() => ({ visits: repairs.filter(x => x.kind === 'visit').length, done: repItems().filter(x => x.status === 'done').length, exp: expenses.length }));
  assert.deepEqual(r, { visits: 1, done: 2, exp });
}));
