import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { openApp } from './helpers.mjs';

const PAY = [
  'Unit: 2008', 'Pay period: 11/22/2026 to 11/28/2026',
  'Block: SYN100 Trip: TR1 11/24/2026 Cost: $1,000.00',
  'Block: SYN200 Trip: TR2 11/27/2026 Cost: $500.00',
  'Gross pay: $1,500.00', 'Company cut 12% $180.00', 'IFTA: $45.00',
].join('\n');
const FUEL = [
  'Truck: 2008', 'Fuel period: 11/26/2026 to 12/02/2026',
  '11/26/2026 Diesel Ref: F001 Gross: $200.00 Discount: $10.00 Gallons: 50',
  '11/30/2026 DEF Ref: F002 Amount: $20.00',
  '12/02/2026 Discount Ref: F003 Amount: $5.00',
  'Net fuel total: $205.00',
].join('\n');

async function withApp(fn, options) {
  const { browser, page } = await openApp(options);
  try { await fn(page); } finally { await browser.close(); }
}

function syntheticPdf(text) {
  const escaped = text.split('\n').map(line => line.replace(/[\\()]/g, '\\$&'));
  const contents = 'BT /F1 12 Tf 48 740 Td 18 TL ' + escaped.map(line => '(' + line + ') Tj T*').join('\n') + ' ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(contents) + ' >>\nstream\n' + contents + '\nendstream',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(body);
    body += (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return offset;
  });
  const xref = Buffer.byteLength(body);
  body += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(body + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
}

test('statements: both cutoff rules target the same Friday and subtract each deduction once', () => withApp(async page => {
  const result = await page.evaluate(([pay, fuel]) => statementEstimate({
    pay: parseCompanyStatement(pay, 'pay'), fuel: parseCompanyStatement(fuel, 'fuel'),
  }), [PAY, FUEL]);
  assert.deepEqual(result, { gross: 150000, cut: 18000, fee: 4500, fuel: 20500, net: 107000, uncertain: false });
}));

test('statements: reject another truck and the wrong week; accept labeled table columns', () => withApp(async page => {
  const result = await page.evaluate(pay => {
    const errors = [pay.replace('2008', '2009'), pay.replace('11/22/2026', '11/23/2026')].map(text => {
      try { parseCompanyStatement(text, 'pay'); } catch (e) { return e.message; }
    });
    const rows = parseCompanyStatement(pay.split('\n').slice(0, 2).concat([
      'Delivery Date | Block ID | Trip ID | Cost',
      '11/24/2026 | SYN100 | TR1 | $100.00',
      'Company cut: $12.00', 'IFTA: $45.00',
    ]).join('\n'), 'pay').rows;
    return { errors, rows };
  }, PAY);
  assert.match(result.errors[0], /2008/);
  assert.match(result.errors[1], /Sunday/);
  assert.equal(result.rows[0].cents, 10000);
  assert.deepEqual(result.rows[0].tripIds, ['TR1']);
}));

test('statements: explicit review fixes amounts and prevents a second add', () => withApp(async page => {
  await page.evaluate(pay => {
    openStatements('2026-12-04');
    blocks = [{ id: 'SYN100', pay: 999, date: '2026-11-24', start: '2026-11-23', miles: 100, dead: 2 }];
    window.reviewPay = parseCompanyStatement(pay, 'pay');
  }, PAY);
  await page.waitForFunction(() => statementLoadedScope === statementScope());
  await page.evaluate(async () => {
    if (statementDb) await statementDb;
    statementView++;
    statementPair = { pay: { id: [statementScope(), '2026-12-04', 'pay'], doc: reviewPay } };
    renderStatements();
  });
  assert.equal(await page.evaluate(() => blocks[0].pay), 999);
  await page.getByRole('button', { name: 'Update ledger' }).click();
  await page.getByRole('button', { name: 'Add to ledger' }).click();
  assert.deepEqual(await page.evaluate(() => blocks.map(b => [b.id, b.pay, b.miles])), [['SYN100', 1000, 100], ['SYN200', 500, 0]]);
  assert.equal(await page.getByRole('button', { name: 'Add to ledger' }).count(), 0);
}));

test('statements: actual PDF and screenshot are archived locally without changing the ledger', async () => {
  const site = new URL('../', import.meta.url);
  const files = new Set(['/index.html', '/vendor/pdfjs/pdf.min.mjs', '/vendor/pdfjs/pdf.worker.min.mjs']);
  const server = createServer(async (req, res) => {
    if (!files.has(req.url)) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', req.url.endsWith('.mjs') ? 'text/javascript' : 'text/html');
    res.end(await readFile(new URL(req.url.slice(1), site)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await withApp(async page => {
      const origin = 'http://127.0.0.1:' + server.address().port;
      const external = [];
      await page.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        external.push(route.request().url());return route.abort();
      });
      await page.goto(origin + '/index.html');
      await page.locator('#tStatements').click();
      page.once('dialog', dialog => dialog.accept('2026-12-04'));
      await page.locator('#stPayFile').setInputFiles({ name: 'synthetic-pay.pdf', mimeType: 'application/pdf', buffer: syntheticPdf(PAY) });
      await page.waitForFunction(() => $('stNotice').textContent.startsWith('Statement saved'));
      await page.evaluate(fuel => { window.Tesseract = { recognize: async () => ({ data: { text: fuel } }) }; }, FUEL);
      await page.locator('#stFuelFile').setInputFiles({ name: 'synthetic-fuel.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) });
      await page.waitForFunction(() => $('stNotice').textContent.startsWith('Statement saved') && !!statementPair.fuel);
      assert.match(await page.locator('#stResults').textContent(), /\$1,070\.00/);
      assert.deepEqual(await page.evaluate(() => [blocks.length, expenses.length]), [0, 0]);
      await page.reload();
      await page.evaluate(() => openStatements('2026-12-04'));
      await page.waitForFunction(() => !!statementPair.pay && !!statementPair.fuel);
      assert.deepEqual(await page.evaluate(() => [statementPair.pay.file.name, statementPair.fuel.file.name]), ['synthetic-pay.pdf', 'synthetic-fuel.png']);
      assert.ok(external.every(url => url.startsWith('https://www.gstatic.com/firebasejs/')), external.join('\n'));
    }, { signedIn: false });
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('statements: fuel additions keep DEF and credits on the correct paycheck and flag ambiguous matches', () => withApp(async page => {
  const result = await page.evaluate(fuel => {
    show('st');
    $('stWeek').value = '2026-12-04';
    const doc = parseCompanyStatement(fuel, 'fuel');
    statementPair = { fuel: { id: [statementScope(), doc.friday, 'fuel'], doc } };
    expenses = [{ cat: 'Diesel', date: '2026-11-26', amt: 191, card: true }, { cat: 'Diesel', date: '2026-11-26', amt: 192, card: true }];
    const review = statementCompare(doc).map(x => x.status);
    expenses.pop();
    renderStatements();
    [0, 1, 2, 2].forEach(i => approveStatementRow('fuel', i));
    return {
      review,
      amounts: expenses.map(e => [e.cat, e.amt, e.card, iso(fuelPayday(pd(e.date)))]),
      after: statementCompare(doc).map(x => x.status),
    };
  }, FUEL);
  assert.deepEqual(result.review, ['Needs review', 'Missing', 'Missing']);
  assert.deepEqual(result.amounts, [['Diesel', 190, true, '2026-12-04'], ['Other', 20, true, '2026-12-04'], ['Other', -5, true, '2026-12-04']]);
  assert.deepEqual(result.after, ['Matched', 'Matched', 'Matched']);
}));

test('statements: a ledger change after review blocks a stale approval', () => withApp(async page => {
  const result = await page.evaluate(pay => {
    show('st');
    $('stWeek').value = '2026-12-04';
    const doc = parseCompanyStatement(pay, 'pay');
    statementPair = { pay: { id: [statementScope(), doc.friday, 'pay'], doc } };
    blocks = [{ id: 'SYN100', date: '2026-11-24', pay: 999 }];
    renderStatements();
    blocks[0].pay = 998;
    approveStatementRow('pay', 0);
    return [blocks[0].pay, $('stNotice').textContent];
  }, PAY);
  assert.deepEqual(result, [998, 'The ledger changed. Review this row again.']);
}));

test('statement layout: undated pay uses the selected Friday and blank block cells are independent trips', () => withApp(async page => {
  const result = await page.evaluate(() => {
    const text = [
      'Block ID | Trips ID | Driver Name | Cost',
      'BLOCK-A | TRIP-101 | Example Driver | $450.00',
      'TRIP-102 | Example Driver | $150.00',
      '| TRIP-103 | Example Driver | $50.00',
      'Total: | $650.00', 'Percentage | $0.12', 'IFTA | $45', 'Final Total | $527.00',
    ].join('\n');
    const doc = parseCompanyStatement(text, 'pay', '2026-03-13');
    return [statementNextFriday(pd('2026-03-12')), statementNextFriday(pd('2026-03-13')), doc];
  });
  assert.deepEqual(result.slice(0, 2), ['2026-03-13', '2026-03-20']);
  const doc = result[2];
  assert.deepEqual([doc.start, doc.end, doc.friday], ['2026-03-01', '2026-03-07', '2026-03-13']);
  assert.deepEqual(doc.rows.map(row => [row.block, row.tripOnly, row.cents]),
    [['BLOCK-A', false, 45000], ['TRIP-102', true, 15000], ['TRIP-103', true, 5000]]);
  assert.equal(doc.total, 65000);
  assert.equal(doc.finalTotal, 52700);
  assert.deepEqual(doc.warnings, []);
}));

test('statement layout: written-out fuel week reconciles three-line transactions and rejects wrong totals', () => withApp(async page => {
  const result = await page.evaluate(() => {
    const text = [
      'Driver Settlement For Unit: 2008',
      'Mar 5–11, 2026',
      'Txn Date Card # Trip # Auth Driver Name Fuel Qty PPG Fuel Gas Cash Disc Gal Subtotal',
      '03/07/26 9000 123456 Example Driver 30.000 $4.000 $120.00 $0.00 $0.00 $0.00 $125.00',
      '01:20 PM 2008 Unassigned 0.000 $0.000 $0.00 $0.00 $0.00 $10.00 $115.00',
      '03/07/26 Example Stop 1.000 $5.000 $5.00 $0.00 $0.00 $0.00',
      '03/10/26 9000 654321 Example Driver 10.000 $4.000 $40.00 $0.00 $0.00 $0.00 $40.00',
      '08:10 AM 2008 Unassigned 0.000 $0.000 $0.00 $0.00 $0.00 $1.00 $39.00',
      '03/10/26 Example Stop 0.000 $0.000 $0.00 $0.00 $0.00 $0.00',
      'Total 40.000 $160.00 $0.00 $0.00 $165.00',
      '0.000 $0.00 $0.00 $11.00 $154.00',
    ].join('\n');
    const doc = parseCompanyStatement(text, 'fuel');
    let error;
    try { parseCompanyStatement(text.replace('$154.00', '$153.00'), 'fuel'); } catch (e) { error = e.message; }
    return { doc, error, crossMonth: statementWrittenPeriod('Feb 26, 2026 - Mar 4, 2026') };
  });
  assert.equal(result.doc.friday, '2026-03-13');
  assert.equal(result.doc.total, 15400);
  assert.deepEqual(result.doc.warnings, []);
  assert.deepEqual(result.doc.rows.map(row => [row.label, row.cents]),
    [['Diesel', 12000], ['DEF', 500], ['Discount', -1000], ['Diesel', 4000], ['Discount', -100]]);
  assert.deepEqual(result.crossMonth, ['2026-02-26', '2026-03-04']);
  assert.match(result.error, /printed net total/);
}));
