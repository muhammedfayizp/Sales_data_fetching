import { isDateTime } from '../config/env.js';

export function salesController(repository) {
  return (req, res) => {
    const q = req.query;
    const page = Number(q.page ?? 1), limit = Number(q.limit ?? 25);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ error: 'page must be 1–100000 and limit 1–100.' });
    }
    const filters = {};
    for (const name of ['from', 'to', 'status', 'payment', 'search']) {
      if (q[name] !== undefined) {
        if (typeof q[name] !== 'string' || q[name].length > 100) return res.status(400).json({ error: 'Invalid ' + name });
        filters[name] = q[name].trim();
      }
    }
    if (['from', 'to'].some(name => filters[name] && !isDateTime(filters[name] + ' 00:00:00')) ||
        (filters.from && filters.to && filters.from > filters.to)) {
      return res.status(400).json({ error: 'Use valid YYYY-MM-DD dates in chronological order.' });
    }
    if (filters.status && !['SALE', 'RETURN'].includes(filters.status)) {
      return res.status(400).json({ error: 'Invalid transaction status.' });
    }
    res.json(repository.list({ page, limit, ...filters }));
  };
}
