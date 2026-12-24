import { assertProvider } from '../providers/contracts.js';

export function createSyncEngine({ provider, modules = [], logger = null } = {}) {
  const activeProvider = assertProvider(provider);
  const registered = new Map();
  const startedModules = [];
  let started = false;
  let transition = null;

  for (const module of modules) {
    if (!module || typeof module.id !== 'string' || typeof module.start !== 'function') {
      throw new TypeError('Every feature module must expose id and start()');
    }
    if (registered.has(module.id)) throw new Error('Duplicate feature module: ' + module.id);
    registered.set(module.id, module);
  }

  async function stopStartedModules() {
    const errors = [];
    for (const module of startedModules.splice(0).reverse()) {
      if (typeof module.stop !== 'function') continue;
      try {
        await module.stop();
        logger?.info?.('feature_stopped', { id: module.id, provider: activeProvider.id });
      } catch (error) {
        errors.push({ id: module.id, message: error?.message || 'unknown' });
        logger?.error?.('feature_stop_failed', { id: module.id, message: error?.message || 'unknown' });
      }
    }
    started = false;
    return errors;
  }

  return Object.freeze({
    provider: activeProvider,

    async start(context = {}) {
      if (started) return;
      if (transition) return transition;

      transition = (async () => {
        let currentModule = null;
        try {
          for (const module of registered.values()) {
            currentModule = module;
            await module.start({ ...context, provider: activeProvider });
            startedModules.push(module);
            logger?.info?.('feature_started', { id: module.id, provider: activeProvider.id });
          }
          started = true;
        } catch (error) {
          logger?.error?.('feature_start_failed', { id: currentModule?.id || 'unknown', message: error?.message || 'unknown' });
          const cleanupErrors = await stopStartedModules();
          if (cleanupErrors.length) {
            logger?.error?.('feature_start_cleanup_failed', { count: cleanupErrors.length });
          }
          throw error;
        } finally {
          transition = null;
        }
      })();

      return transition;
    },

    async stop() {
      if (transition) await transition;
      if (!started && !startedModules.length) return;
      const errors = await stopStartedModules();
      if (errors.length) {
        const error = new Error('One or more feature modules failed to stop');
        error.code = 'FEATURE_STOP_FAILED';
        error.failures = errors;
        throw error;
      }
    },

    listModules() { return [...registered.keys()]; },
    isStarted() { return started; },
    getStartedModules() { return startedModules.map((module) => module.id); }
  });
}