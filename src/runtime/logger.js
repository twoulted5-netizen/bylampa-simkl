const LEVELS = ['debug', 'info', 'warn', 'error'];

export function createLogger({ sink = null, debug = false } = {}) {
  function write(level, event, details = {}) {
    if (!LEVELS.includes(level)) return;
    if (level === 'debug' && !debug) return;
    const entry = { at: new Date().toISOString(), level, event: String(event || 'event'), details };
    if (typeof sink === 'function') {
      sink(entry);
      return;
    }
    const method = level === 'debug' ? 'log' : level;
    if (typeof console !== 'undefined' && typeof console[method] === 'function') {
      console[method]('[Lampa Sync]', entry);
    }
  }

  return Object.freeze({
    debug: (event, details) => write('debug', event, details),
    info: (event, details) => write('info', event, details),
    warn: (event, details) => write('warn', event, details),
    error: (event, details) => write('error', event, details)
  });
}