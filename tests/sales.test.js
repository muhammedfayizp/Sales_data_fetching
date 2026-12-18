import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, closeDatabase } from '../server/db/database.js';
import { SalesRepository } from '../server/repositories/sales.repository.js';
import { extractRecords, fetchSales } from '../server/services/petpooja.service.js';
import { mapSale, mapSales } from '../server/services/sales.mapper.js';
import { syncSales } from '../server/services/sales.service.js';
import { createApp } from '../server/app.js';

const raw = (overrides = {}) => ({
  'Receipt number': 'TEST-001', 'Receipt Date': '2025-05-03',
  'Transaction Time': '11:30:00', 'Invoice amount': '100.00',
  'Discount amount': '5.00', 'Tax amount': '4.75', 'Round Off': '+0.25',
  'Net sale': '100.00', 'Payment Mode': 'Cash', 'Order Type': 'Pickup',
  'Transaction status': 'SALE', ...overrides
});
const config = {
  endpoint: 'https://example.test/api', params: { app_key: 'fake-test-key' },
  timeoutMs: 1000, maxAttempts: 3
};
const success = records => Response.json({ success: '1', Records: records });
const options = fetchImpl => ({ fetchImpl, sleep: async () => {}, logger: { warn() {} } });
const list = (repository, filters = {}) => repository.list({ page: 1, limit: 25, ...filters });

test('maps actual Petpooja fields and numeric strings, including positive round-off', () => {
  assert.deepEqual(mapSale(raw()), {
    receipt_number: 'TEST-001', sale_date: '2025-05-03', transaction_time: '11:30:00',
    sale_amount: 100, tax_amount: 4.75, discount_amount: 5, round_off: 0.25,
    net_sale: 100, payment_mode: 'Cash', order_type: 'Pickup', transaction_status: 'SALE'
  });
});
test('preserves RETURN status, negative values and leading-zero receipt number', () => {
  const result = mapSale(raw({ 'Receipt number': '00001', 'Transaction status': 'RETURN', 'Net sale': '-100.50' }));
  assert.equal(result.receipt_number, '00001');
  assert.equal(result.transaction_status, 'RETURN');
  assert.equal(result.net_sale, -100.5);
});
test('rejects missing/invalid numbers, dates, unknown status and duplicate source identity', () => {
  for (const patch of [{ 'Net sale': '' }, { 'Net sale': 'abc' }, { 'Receipt Date': '2025-02-30' }, { 'Transaction status': 'UNKNOWN' }]) {
    assert.throws(() => mapSales([raw(patch)]), /Record 1/);
  }
  assert.throws(() => mapSales([raw(), raw()]), /Duplicate receipt/);
});
test('checks API envelope and accepts valid empty result', () => {
  assert.deepEqual(extractRecords({ success: '1', Records: [] }), []);
  assert.throws(() => extractRecords({ success: '0', Records: [] }), /unsuccessful/);
  assert.throws(() => extractRecords({ success: '1' }), /Records array/);
});
test('retries 503 and 429, then returns records; credentials passed safely as query params', async () => {
  let attempts = 0;
  const records = await fetchSales(config, options(async url => {
    assert.equal(url.searchParams.get('app_key'), 'fake-test-key');
    attempts++;
    if (attempts === 1) return new Response('', { status: 503 });
    if (attempts === 2) return new Response('', { status: 429, headers: { 'Retry-After': '1' } });
    return success([raw()]);
  }));
  assert.equal(attempts, 3);
  assert.equal(records.length, 1);
});
test('does not retry authentication or invalid JSON, and never leaks URL', async () => {
  let attempts = 0;
  await assert.rejects(fetchSales(config, options(async () => {
    attempts++; return new Response('', { status: 401 });
  })), /HTTP 401/);
  assert.equal(attempts, 1);
  await assert.rejects(fetchSales(config, options(async () => new Response('bad json'))), /invalid JSON/);
  await assert.rejects(fetchSales(config, options(async () => { throw new Error('secret fake-test-key'); })), error =>
    /request failed/.test(error.message) && !error.message.includes('fake-test-key'));
});
test('upsert is idempotent, updates existing sale and keeps returns distinct', () => {
  const db = openDatabase(':memory:');
  try {
    const repository = new SalesRepository(db);
    const original = mapSale(raw());
    assert.deepEqual(repository.saveAll([original]), { processed: 1, changed: 1, unchanged: 0 });
    assert.deepEqual(repository.saveAll([original]), { processed: 1, changed: 0, unchanged: 1 });
    const id = list(repository).records[0].id;
    repository.saveAll([{ ...original, net_sale: 90 }]);
    assert.equal(repository.count(), 1);
    assert.equal(list(repository).records[0].net_sale, 90);
    assert.equal(list(repository).records[0].id, id);
    repository.saveAll([{ ...original, transaction_status: 'RETURN', net_sale: -90 }]);
    assert.equal(repository.count(), 2);
    assert.equal(list(repository, { status: 'RETURN' }).summary.net_sale, -90);
  } finally { closeDatabase(db); }
});
test('rolls back batch if a later row fails', () => {
  const db = openDatabase(':memory:');
  try {
    db.exec("CREATE TRIGGER reject_test BEFORE INSERT ON sales_data WHEN NEW.receipt_number = 'BAD' BEGIN SELECT RAISE(ABORT, 'rejected'); END;");
    const repository = new SalesRepository(db);
    assert.throws(() => repository.saveAll([mapSale(raw()), mapSale(raw({ 'Receipt number': 'BAD' }))]), /rejected/);
    assert.equal(repository.count(), 0);
  } finally { closeDatabase(db); }
});
test('sync service refuses malformed payload before DB writes', async () => {
  const db = openDatabase(':memory:');
  try {
    const repository = new SalesRepository(db);
    await assert.rejects(syncSales({
      config, repository, fetchOptions: options(async () => success([raw(), raw({ 'Net sale': '' })]))
    }), /Record 2/);
    assert.equal(repository.count(), 0);
    const result = await syncSales({ config, repository, fetchOptions: options(async () => success([raw()])) });
    assert.equal(result.totalStored, 1);
  } finally { closeDatabase(db); }
});
test('SQL filters are bound and literal wildcards are escaped; pagination is stable', () => {
  const db = openDatabase(':memory:');
  try {
    const repository = new SalesRepository(db);
    repository.saveAll(mapSales([raw(), raw({ 'Receipt number': 'TEST_%', 'Transaction Time': '12:00:00' })]));
    assert.equal(list(repository, { search: '%' }).summary.total, 1);
    assert.equal(list(repository, { search: "' OR 1=1 --" }).summary.total, 0);
    assert.equal(list(repository, { page: 1, limit: 1 }).records[0].receipt_number, 'TEST_%');
    assert.equal(list(repository, { page: 2, limit: 1 }).records[0].receipt_number, 'TEST-001');
  } finally { closeDatabase(db); }
});
test('Express endpoint returns paginated data and validates bad query params', async () => {
  const db = openDatabase(':memory:');
  const repository = new SalesRepository(db);
  repository.saveAll(mapSales([raw()]));
  const server = createApp(repository, { serveClient: false }).listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const url = 'http://127.0.0.1:' + server.address().port + '/api/sales';
    const response = await fetch(url + '?page=1&limit=1');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).summary.total, 1);
    assert.equal((await fetch(url + '?limit=101')).status, 400);
    assert.equal((await fetch(url + '?from=2025-02-30')).status, 400);
    assert.equal((await fetch(url + '?status=INVALID')).status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
    closeDatabase(db);
  }
});
