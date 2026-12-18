import { getDatabasePath, getServerConfig } from './config/env.js';
import { openDatabase, closeDatabase } from './db/database.js';
import { SalesRepository } from './repositories/sales.repository.js';
import { createApp } from './app.js';

let db;
try {
  const { host, port } = getServerConfig();
  db = openDatabase(getDatabasePath());
  const server = createApp(new SalesRepository(db)).listen(port, host, () => {
    console.log('Sales dashboard: http://' + host + ':' + port);
  });
  server.on('error', error => {
    console.error('Server failed:', error.code || error.name);
    closeDatabase(db);
    process.exitCode = 1;
  });
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    server.close(() => { closeDatabase(db); });
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error('Startup failed:', error.message);
  if (db) closeDatabase(db);
  process.exitCode = 1;
}
