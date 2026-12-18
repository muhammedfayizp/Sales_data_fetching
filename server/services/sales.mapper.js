import { isDateTime } from '../config/env.js';

function requiredText(row, key) {
  const value = row[key];
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('Missing or invalid ' + key);
  const result = String(value).trim();
  if (!result) throw new Error('Empty ' + key);
  return result;
}
function number(row, key) {
  const value = row[key];
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') {
    throw new Error('Missing or invalid ' + key);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error('Invalid numeric ' + key);
  return parsed;
}

export function mapSale(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Expected a record object');
  const date = requiredText(row, 'Receipt Date');
  const time = requiredText(row, 'Transaction Time');
  const status = requiredText(row, 'Transaction status').toUpperCase();
  if (!isDateTime(date + ' ' + time)) throw new Error('Invalid Receipt Date or Transaction Time');
  if (!['SALE', 'RETURN'].includes(status)) throw new Error('Unexpected Transaction status');
  return {
    receipt_number: requiredText(row, 'Receipt number'),
    sale_date: date,
    transaction_time: time,
    sale_amount: number(row, 'Invoice amount'),
    tax_amount: number(row, 'Tax amount'),
    discount_amount: number(row, 'Discount amount'),
    round_off: number(row, 'Round Off'),
    net_sale: number(row, 'Net sale'),
    payment_mode: requiredText(row, 'Payment Mode'),
    order_type: requiredText(row, 'Order Type'),
    transaction_status: status
  };
}

export function mapSales(records) {
  const identities = new Set();
  return records.map((record, index) => {
    try {
      const sale = mapSale(record);
      // Reject ambiguous collisions rather than silently dropping source rows.
      const identity = JSON.stringify([sale.receipt_number, sale.sale_date, sale.transaction_status]);
      if (identities.has(identity)) throw new Error('Duplicate receipt/date/status in API response');
      identities.add(identity);
      return sale;
    } catch (error) {
      throw new Error('Record ' + (index + 1) + ': ' + error.message);
    }
  });
}
