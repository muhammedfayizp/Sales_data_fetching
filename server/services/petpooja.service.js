import { setTimeout as delay } from 'node:timers/promises';

class ApiError extends Error {
  constructor(message, { retryable = false, retryAfterMs = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

function retryAfter(value) {
  if (!value) return 0;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

/** Read the actual Petpooja envelope: { success: "1", Records: [...] }. */
export function extractRecords(payload) {
  if (!payload || typeof payload !== 'object' || !['1', 1, true].includes(payload.success)) {
    throw new ApiError('Petpooja reported an unsuccessful response. Verify credentials and date range.');
  }
  if (!Array.isArray(payload.Records)) {
    throw new ApiError('Invalid Petpooja response: expected a Records array.');
  }
  return payload.Records;
}

export async function fetchSales(config, { fetchImpl = fetch, sleep = delay, logger = console } = {}) {
  const url = new URL(config.endpoint);
  for (const [key, value] of Object.entries(config.params)) url.searchParams.set(key, value);
  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    let failure;
    try {
      // Do not follow redirects: the request URL contains sensitive credentials.
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(config.timeoutMs),
        redirect: 'error'
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new ApiError('Petpooja HTTP ' + response.status, {
          retryable: response.status === 408 || response.status === 429 || response.status >= 500,
          retryAfterMs: retryAfter(response.headers.get('retry-after'))
        });
      }
      let payload;
      try { payload = await response.json(); }
      catch (error) {
        if (error.name === 'SyntaxError') throw new ApiError('Petpooja returned invalid JSON.');
        throw error;
      }
      return extractRecords(payload);
    } catch (error) {
      // Never log a raw upstream error or the credential-bearing URL.
      failure = error instanceof ApiError ? error : new ApiError(
        'Petpooja request failed or timed out.', { retryable: true }
      );
    }
    if (!failure.retryable || attempt === config.maxAttempts) throw failure;
    // Bounded exponential backoff plus jitter; honor a short Retry-After.
    const wait = Math.min(60000, Math.max(failure.retryAfterMs, 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250)));
    logger.warn('API attempt ' + attempt + ' failed. Retrying in ' + wait + ' ms.');
    await sleep(wait);
  }
}
