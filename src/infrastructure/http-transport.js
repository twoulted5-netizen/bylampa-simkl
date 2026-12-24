import { LAMPA_SYNC_VERSION } from '../version.js';

function parseRetryAfter(response) {
  const header = response.headers?.get?.('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(header);
  return Number.isFinite(at) && at > Date.now() ? at - Date.now() : null;
}

function readRateLimitHeaders(response) {
  const limitHeader = response.headers?.get?.('x-ratelimit-limit');
  const remainingHeader = response.headers?.get?.('x-ratelimit-remaining');
  if (limitHeader === null || typeof limitHeader === 'undefined' ||
      remainingHeader === null || typeof remainingHeader === 'undefined') return null;

  const limit = Number(limitHeader);
  const remaining = Number(remainingHeader);
  if (!Number.isSafeInteger(limit) || limit <= 0 ||
      !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit) return null;
  return { limit, remaining };
}

async function readResponse(response, onRateLimit = null) {
  const rateLimit = readRateLimitHeaders(response);
  const text = await response.text();
  let data = {};
  if (text) {
    try { data = JSON.parse(text); }
    catch { data = { message: text.slice(0, 300) }; }
  }

  if (rateLimit && typeof onRateLimit === 'function') {
    const snapshot = { ...rateLimit, observedAt: Date.now() };
    // Retry-After is the authoritative reset interval only for the daily
    // per-user quota error, not for the separate per-second throttle.
    if (!response.ok && data.error === 'user_limit_exceeded') {
      snapshot.retryAfterMs = parseRetryAfter(response);
    }
    try { onRateLimit(snapshot); } catch {}
  }

  if (!response.ok) {
    const error = new Error(String(data.message || data.error_description || data.error || ('HTTP ' + response.status)).slice(0, 300));
    error.status = response.status;
    error.apiCode = data.error || data.code || '';
    error.retryAfterMs = parseRetryAfter(response);
    const reset = response.headers?.get?.('x-ratelimit-reset');
    if (reset && Number.isFinite(Number(reset))) error.resetAt = Number(reset) * 1000;
    throw error;
  }
  return data;
}

export function createHttpTransport({
  baseUrl = 'https://api.simkl.com',
  fetchImpl = globalThis.fetch,
  timeoutMs = 15_000,
  onRateLimit = null
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Fetch API is required');

  async function send(url, options) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetchImpl(url, {
        ...options,
        signal: controller ? controller.signal : undefined
      });
      return await readResponse(response, onRateLimit);
    } finally {
      if (timeout !== null) clearTimeout(timeout);
    }
  }

  function apiRequest({ method, path, body = null, accessToken, clientId, appName = 'lampa-sync', appVersion = LAMPA_SYNC_VERSION }) {
    if (!clientId) throw new Error('Simkl AUTH V2 Client ID is not configured');
    if (!accessToken) throw new Error('Simkl access token is unavailable');

    const url = new URL(String(path || ''), baseUrl.replace(/\/$/, '') + '/');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('app-name', appName);
    url.searchParams.set('app-version', appVersion);

    const headers = { Authorization: 'Bearer ' + accessToken };
    const options = { method: String(method || 'GET').toUpperCase(), headers };
    if (body !== null && typeof body !== 'undefined') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return send(url.toString(), options);
  }

  function oauthPost(path, values) {
    const url = new URL(String(path || ''), baseUrl.replace(/\/$/, '') + '/');
    const body = Object.keys(values || {}).map((key) =>
      encodeURIComponent(key) + '=' + encodeURIComponent(String(values[key]))
    ).join('&');
    return send(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
  }

  return Object.freeze({ request: apiRequest, oauthPost });
}