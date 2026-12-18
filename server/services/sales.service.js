import { fetchSales } from './petpooja.service.js';
import { mapSales } from './sales.mapper.js';

/** Network and validation happen before starting the SQLite write transaction. */
export async function syncSales({ config, repository, fetchOptions }) {
  const records = await fetchSales(config, fetchOptions);
  const sales = mapSales(records);
  const result = repository.saveAll(sales);
  return { fetched: records.length, ...result, totalStored: repository.count() };
}
