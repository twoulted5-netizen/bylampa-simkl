const CLIENT_ID_KEY = 'lampa_sync_simkl_client_id';
const AUTH_KEY = 'lampa_sync_simkl_auth_v2';
const REMEMBER_KEY = 'lampa_sync_remember_auth';
const REFRESH_KEY = 'lampa_sync_simkl_refresh_token_v1';
const ACCOUNT_STATUS_KEY = 'lampa_sync_provider_account_status';
const REFRESH_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nowIso(now) {
  return new Date(now()).toISOString();
}

export function createSimklAuthAdapter({ storage, http, now = () => Date.now() } = {}) {
  if (!storage || !http || typeof http.oauthPost !== 'function') {
    throw new TypeError('Storage and Simkl OAuth transport are required');
  }

  let auth = null;
  let refreshPromise = null;
  let devicePollId = 0;
  let accountStatus = storage.get(ACCOUNT_STATUS_KEY, null);

  function getClientId() {
    return String(storage.get(CLIENT_ID_KEY, '') || '').trim();
  }

  function rememberEnabled() {
    const value = storage.get(REMEMBER_KEY, false);
    return value === true || value === 'true' || value === 1;
  }

  function clearRememberedRefresh() {
    storage.set(REFRESH_KEY, null);
  }

  function clearAuth() {
    auth = null;
    storage.set(AUTH_KEY, null);
    clearRememberedRefresh();
    storage.set(ACCOUNT_STATUS_KEY, null);
    accountStatus = null;
  }

  function persistRefreshToken(value) {
    if (!rememberEnabled() || !value?.client_id || !value?.refresh_token) return false;
    const saved = {
      client_id: String(value.client_id),
      refresh_token: String(value.refresh_token),
      refresh_expires_at: now() + REFRESH_LIFETIME_MS,
      saved_at: nowIso(now)
    };
    storage.set(REFRESH_KEY, saved);
    const check = storage.get(REFRESH_KEY, null);
    return isObject(check) &&
      check.client_id === saved.client_id &&
      check.refresh_token === saved.refresh_token;
  }

  function acceptTokenResponse(tokenData, clientId, { resetAccount = false } = {}) {
    if (!isObject(tokenData) || !tokenData.access_token || !tokenData.refresh_token) {
      throw new Error('Simkl OAuth token response is incomplete');
    }
    const scope = String(tokenData.scope || '');
    if (!scope.split(/\s+/).includes('media:write')) {
      throw new Error('Simkl AUTH V2 did not grant media:write');
    }

    if (resetAccount) {
      accountStatus = null;
      storage.set(ACCOUNT_STATUS_KEY, null);
    }

    auth = {
      client_id: String(clientId),
      access_token: String(tokenData.access_token),
      refresh_token: String(tokenData.refresh_token),
      expires_at: now() + (Number(tokenData.expires_in) || 604800) * 1000,
      scope,
      connected_at: nowIso(now)
    };

    if (rememberEnabled() && !persistRefreshToken(auth)) {
      throw new Error('Could not persist the Simkl refresh token');
    }
    storage.set(AUTH_KEY, null);
    return auth;
  }

  async function refreshAccessToken() {
    if (refreshPromise) return refreshPromise;
    if (!auth?.refresh_token) throw new Error('Simkl is not connected');

    const current = auth;
    refreshPromise = http.oauthPost('/oauth2/token', {
      grant_type: 'refresh_token',
      client_id: current.client_id,
      refresh_token: current.refresh_token
    }).then((data) => acceptTokenResponse(data, current.client_id)).then((value) => value.access_token)
      .catch((error) => {
        if (Number(error.status) === 400 || Number(error.status) === 401) clearAuth();
        throw error;
      }).finally(() => {
        refreshPromise = null;
      });
    return refreshPromise;
  }

  async function restore() {
    const clientId = getClientId();
    if (!clientId) return { state: 'client-id-missing' };

    const legacySession = storage.get(AUTH_KEY, null);
    if (isObject(legacySession) && legacySession.client_id !== clientId) storage.set(AUTH_KEY, null);
    if (isObject(legacySession) && legacySession.client_id === clientId &&
        legacySession.access_token && legacySession.refresh_token) {
      auth = {
        ...legacySession,
        expires_at: Number(legacySession.expires_at) || 0
      };
      storage.set(AUTH_KEY, null);
      if (rememberEnabled()) persistRefreshToken(auth);
      return { state: 'session-restored' };
    }

    if (!rememberEnabled()) {
      clearRememberedRefresh();
      return { state: 'not-remembering' };
    }

    const saved = storage.get(REFRESH_KEY, null);
    if (!isObject(saved) || !saved.refresh_token) return { state: 'not-connected' };
    if (saved.client_id !== clientId) {
      clearRememberedRefresh();
      return { state: 'client-id-mismatch' };
    }
    if (Number(saved.refresh_expires_at) <= now()) {
      clearRememberedRefresh();
      return { state: 'refresh-expired' };
    }

    auth = {
      client_id: clientId,
      access_token: '',
      refresh_token: String(saved.refresh_token),
      expires_at: 0,
      scope: 'media:read media:write',
      connected_at: saved.saved_at || nowIso(now)
    };
    await refreshAccessToken();
    return { state: 'restored' };
  }

  function setClientId(value) {
    const next = String(value || '').trim();
    if (!next) throw new TypeError('Simkl Client ID cannot be empty');
    if (getClientId() !== next) clearAuth();
    storage.set(CLIENT_ID_KEY, next);
    return next;
  }

  function setRememberEnabled(enabled) {
    storage.set(REMEMBER_KEY, Boolean(enabled));
    if (!enabled) clearRememberedRefresh();
    else if (auth) persistRefreshToken(auth);
  }

  async function requestDeviceCode() {
    const clientId = getClientId();
    if (!clientId) throw new Error('Simkl AUTH V2 Client ID is not configured');
    return http.oauthPost('/oauth2/device', {
      client_id: clientId,
      scope: 'media:read media:write'
    });
  }

  async function exchangeDeviceCode(deviceCode) {
    const clientId = getClientId();
    if (!deviceCode) throw new TypeError('Device code is required');
    const tokenData = await http.oauthPost('/oauth2/token', {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: clientId,
      device_code: deviceCode
    });
    return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
  }

  function cancelDeviceAuthorization() {
    devicePollId += 1;
  }

  async function pollDeviceAuthorization(device, {
    onPending = null,
    isCancelled = () => false,
    sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
  } = {}) {
    if (!isObject(device) || !device.device_code) throw new TypeError('Simkl device authorization response is invalid');
    const clientId = getClientId();
    const pollId = ++devicePollId;
    const expiresAt = now() + Math.max(1, Number(device.expires_in) || 900) * 1000;
    let intervalMs = Math.max(5, Number(device.interval) || 5) * 1000;

    while (now() < expiresAt) {
      if (pollId !== devicePollId || isCancelled()) {
        const error = new Error('Simkl device authorization was cancelled');
        error.code = 'AUTH_CANCELLED';
        throw error;
      }
      await sleep(Math.min(intervalMs, Math.max(0, expiresAt - now())));
      if (pollId !== devicePollId || isCancelled()) {
        const error = new Error('Simkl device authorization was cancelled');
        error.code = 'AUTH_CANCELLED';
        throw error;
      }
      if (now() >= expiresAt) break;
      try {
        const tokenData = await http.oauthPost('/oauth2/token', {
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          client_id: clientId,
          device_code: String(device.device_code)
        });
        if (pollId !== devicePollId || isCancelled()) {
          const error = new Error('Simkl device authorization was cancelled');
          error.code = 'AUTH_CANCELLED';
          throw error;
        }
        return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
      } catch (error) {
        const code = String(error?.apiCode || error?.code || '').toLowerCase();
        if (code === 'authorization_pending') {
          onPending?.({ intervalMs, expiresAt });
          continue;
        }
        if (code === 'slow_down') {
          intervalMs += 5000;
          onPending?.({ intervalMs, expiresAt, slowDown: true });
          continue;
        }
        if (code === 'access_denied' || code === 'expired_token' || code === 'AUTH_CANCELLED') throw error;
        throw error;
      }
    }
    const error = new Error('Simkl device authorization code expired');
    error.code = 'EXPIRED_TOKEN';
    throw error;
  }

  async function getAccessToken() {
    if (!auth?.refresh_token) throw new Error('Simkl is not connected');
    if (auth.access_token && Number(auth.expires_at) > now() + 60_000) return auth.access_token;
    return refreshAccessToken();
  }

  function setAccountStatus(status) {
    if (!isObject(status) || !Number.isFinite(Number(status.account_id)) || Number(status.account_id) <= 0) {
      throw new TypeError('Invalid Simkl account status');
    }
    accountStatus = {
      client_id: getClientId(),
      account_id: Number(status.account_id),
      plan: String(status.plan || 'unknown'),
      checked_at: String(status.checked_at || nowIso(now))
    };
    storage.set(ACCOUNT_STATUS_KEY, accountStatus);
    return accountStatus;
  }

  function getAccountId() {
    if (!isObject(accountStatus) || accountStatus.client_id !== getClientId()) return '';
    return Number(accountStatus.account_id) > 0 ? String(accountStatus.account_id) : '';
  }

  function isConnected() {
    return Boolean(auth?.client_id === getClientId() && auth?.refresh_token);
  }

  function disconnect() {
    clearAuth();
  }

  return Object.freeze({
    getClientId,
    setClientId,
    rememberEnabled,
    setRememberEnabled,
    restore,
    requestDeviceCode,
    exchangeDeviceCode,
    pollDeviceAuthorization,
    cancelDeviceAuthorization,
    getAccessToken,
    refreshAccessToken,
    isConnected,
    getAccountId,
    getAccountStatus: () => accountStatus?.client_id === getClientId() ? accountStatus : null,
    setAccountStatus,
    disconnect
  });
}