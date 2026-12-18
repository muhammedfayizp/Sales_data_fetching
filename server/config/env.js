import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const DEFAULTS = {
  endpoint: 'https://api.petpooja.com/V1/orders/get_sales_data/',
  from: '2025-05-03 00:00:00',
  to: '2025-05-30 23:59:19'
};

function integerEnv(name, fallback, min, max) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(name + ' must be an integer between ' + min + ' and ' + max);
  }
  return value;
}

export function isDateTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return false;
  const iso = value.replace(' ', 'T') + 'Z';
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === iso.slice(0, 19);
}

export function getDatabasePath() {
  return path.resolve(root, process.env.DB_PATH || 'sales_data.db');
}

export function getApiConfig() {
  const envNames = ['PETPOOJA_APP_KEY', 'PETPOOJA_APP_SECRET', 'PETPOOJA_ACCESS_TOKEN', 'PETPOOJA_REST_ID'];
  const missing = envNames.filter(name => !process.env[name]?.trim());
  if (missing.length) throw new Error('Missing environment variables: ' + missing.join(', ') + '. Copy .env.example to .env.');
  const endpoint = process.env.PETPOOJA_API_URL || DEFAULTS.endpoint;
  let url;
  try { url = new URL(endpoint); } catch { throw new Error('PETPOOJA_API_URL must be a valid URL'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('PETPOOJA_API_URL must use HTTPS without embedded credentials');
  const from = process.env.FROM_DATE || DEFAULTS.from;
  const to = process.env.TO_DATE || DEFAULTS.to;
  if (!isDateTime(from) || !isDateTime(to) || from > to) throw new Error('Invalid FROM_DATE or TO_DATE; use YYYY-MM-DD HH:mm:ss and a chronological range.');
  return {
    endpoint,
    params: {
      app_key: process.env.PETPOOJA_APP_KEY.trim(),
      app_secret: process.env.PETPOOJA_APP_SECRET.trim(),
      access_token: process.env.PETPOOJA_ACCESS_TOKEN.trim(),
      restID: process.env.PETPOOJA_REST_ID.trim(),
      from_date: from,
      to_date: to
    },
    timeoutMs: integerEnv('API_TIMEOUT_MS', 45000, 1000, 120000),
    maxAttempts: integerEnv('API_MAX_ATTEMPTS', 3, 1, 8)
  };
}

export function getServerConfig() {
  return { port: integerEnv('PORT', 4000, 1, 65535), host: process.env.HOST || '127.0.0.1' };
}
