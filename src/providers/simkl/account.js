const ACCOUNT_PLANS = new Set(['free', 'pro', 'vip']);

export function createSimklAccountService({ auth, provider, now = () => Date.now() } = {}) {
  if (!auth || typeof auth.isConnected !== 'function' || typeof auth.setAccountStatus !== 'function') {
    throw new TypeError('Simkl AUTH V2 adapter is required');
  }
  if (!provider || typeof provider.request !== 'function') {
    throw new TypeError('Simkl provider adapter is required');
  }

  async function refresh() {
    if (!auth.isConnected()) return null;
    const data = await provider.request('GET', '/users/settings', null, {
      cacheKey: null,
      cacheTtlMs: 0,
      retryReadOnce: true
    });
    const account = data?.account;
    const accountId = Number(account?.id);
    const plan = String(account?.type || '').toLowerCase();
    if (!Number.isFinite(accountId) || accountId <= 0 || !ACCOUNT_PLANS.has(plan)) {
      throw new Error('Simkl returned an invalid account settings response');
    }
    return auth.setAccountStatus({
      account_id: accountId,
      plan,
      checked_at: new Date(now()).toISOString()
    });
  }

  return Object.freeze({
    id: 'simkl-account',
    refresh,
    getStatus: () => auth.getAccountStatus(),
    getAccountId: () => auth.getAccountId()
  });
}