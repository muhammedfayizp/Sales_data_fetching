const columns = [
  'receipt_number', 'sale_date', 'transaction_time', 'sale_amount', 'tax_amount',
  'discount_amount', 'round_off', 'net_sale', 'payment_mode', 'order_type', 'transaction_status'
];
const immutable = new Set(['receipt_number', 'sale_date', 'transaction_status']);
const mutable = columns.filter(column => !immutable.has(column));

export class SalesRepository {
  constructor(db) {
    this.db = db;
    this.upsert = db.prepare(`
      INSERT INTO sales_data (${columns.join(', ')})
      VALUES (${columns.map(() => '?').join(', ')})
      ON CONFLICT(receipt_number, sale_date, transaction_status) DO UPDATE SET
        ${mutable.map(column => column + ' = excluded.' + column).join(', ')}
      WHERE ${mutable.map(column => 'sales_data.' + column + ' IS NOT excluded.' + column).join(' OR ')}
    `);
  }

  /** One prepared statement and one atomic transaction for all rows. */
  saveAll(sales) {
    if (!sales.length) return { processed: 0, changed: 0, unchanged: 0 };
    let changed = 0;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const sale of sales) {
        changed += Number(this.upsert.run(...columns.map(column => sale[column])).changes);
      }
      this.db.exec('COMMIT');
      return { processed: sales.length, changed, unchanged: sales.length - changed };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  count() {
    return this.db.prepare('SELECT COUNT(*) AS total FROM sales_data').get().total;
  }

  list({ page, limit, from, to, status, payment, search }) {
    const clauses = [], values = [];
    for (const [column, operator, value] of [
      ['sale_date', '>=', from], ['sale_date', '<=', to],
      ['transaction_status', '=', status], ['payment_mode', '=', payment]
    ]) {
      if (value) { clauses.push(column + ' ' + operator + ' ?'); values.push(value); }
    }
    if (search) {
      clauses.push("receipt_number LIKE ? ESCAPE '\\'");
      values.push('%' + search.replace(/[\\%_]/g, '\\$&') + '%');
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    // Read all dashboard totals from one aggregate query, for the same filters.
    const summary = this.db.prepare(`
      SELECT COUNT(*) AS total,
        ROUND(COALESCE(SUM(sale_amount),0),2) AS sale_amount,
        ROUND(COALESCE(SUM(discount_amount),0),2) AS discount_amount,
        ROUND(COALESCE(SUM(tax_amount),0),2) AS tax_amount,
        ROUND(COALESCE(SUM(net_sale),0),2) AS net_sale,
        COUNT(CASE WHEN transaction_status='RETURN' THEN 1 END) AS returns
      FROM sales_data${where}`).get(...values);
    const records = this.db.prepare(`
      SELECT id, ${columns.join(', ')} FROM sales_data${where}
      ORDER BY sale_date DESC, transaction_time DESC, id DESC
      LIMIT ? OFFSET ?`).all(...values, limit, (page - 1) * limit);
    return { records, summary, page, limit, totalPages: Math.ceil(summary.total / limit) };
  }
}
