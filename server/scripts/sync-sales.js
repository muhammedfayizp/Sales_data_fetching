import { getApiConfig, getDatabasePath } from '../config/env.js';
import { openDatabase, closeDatabase } from '../db/database.js';
import { SalesRepository } from '../repositories/sales.repository.js';
import { syncSales } from '../services/sales.service.js';

let db;
try {
  const config = getApiConfig();
  db = openDatabase(getDatabasePath());
  const started = performance.now();
  const result = await syncSales({ config, repository: new SalesRepository(db) });
  console.log(JSON.stringify({ success: true, ...result, elapsedMs: Math.round(performance.now() - started) }, null, 2));
} catch (error) {
  // Config, mapper and API errors are sanitized; SQLite errors can contain a
  // constraint name but no credential-bearing request URL.
  console.error('Sales sync failed: ' + error.message);
  process.exitCode = 1;
} finally {
  if (db) {
    try { closeDatabase(db); }
    catch { console.error('Failed to close database.'); process.exitCode = 1; }
  }
}
