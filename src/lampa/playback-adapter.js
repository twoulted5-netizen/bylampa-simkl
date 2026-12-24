function safeVideoState(Lampa, event) {
  const state = {};
  if (event && typeof event === 'object') {
    for (const key of ['current', 'duration', 'percent', 'down', 'width', 'height', 'fatal']) {
      const value = event[key];
      if (typeof value === 'number' || typeof value === 'boolean') state[key] = value;
    }
    if (event.error) state.error = String(event.error).slice(0, 300);
    if (event.code) state.errorCode = String(event.code).slice(0, 80);
  }

  const video = Lampa?.PlayerVideo?.video?.();
  if (video) {
    for (const key of ['currentTime', 'duration', 'paused', 'ended', 'seeking', 'readyState', 'networkState']) {
      const value = video[key];
      if (typeof value === 'number' && Number.isFinite(value)) state[key === 'duration' ? 'videoDuration' : key] = value;
      else if (typeof value === 'boolean') state[key] = value;
    }
  }
  return state;
}

function readActivity(Lampa) {
  try {
    const active = Lampa?.Activity?.active?.();
    if (!active || typeof active !== 'object') return null;
    return {
      fields: {
        component: active.component,
        title: active.title,
        method: active.method,
        id: active.id,
        source: active.source,
        type: active.type
      },
      movie: active.movie || null,
      card: active.card || null
    };
  } catch {
    return null;
  }
}

function readPlayData(Lampa) {
  try { return Lampa?.Player?.playdata?.() || null; }
  catch { return null; }
}

export function subscribeLampaPlayback(Lampa, publish) {
  const removers = [];
  const playerEvents = {
    start: (data) => publish({
      type: 'player:start',
      data: data || null,
      // The Player listener carries the live start payload. Player.playdata()
      // may still be stale when the start event fires.
      playdata: data || readPlayData(Lampa),
      activity: readActivity(Lampa)
    }),
    ready: (data) => publish({
      type: 'player:ready',
      data: data || null,
      playdata: data || readPlayData(Lampa),
      activity: readActivity(Lampa)
    }),
    destroy: () => publish({
      type: 'player:destroy',
      playdata: readPlayData(Lampa),
      activity: readActivity(Lampa),
      videoState: safeVideoState(Lampa, null)
    }),
    close: (event) => publish({
      type: 'player:close',
      data: event?.data || null,
      playdata: event?.data || null,
      activity: readActivity(Lampa)
    }),
    external: (data) => publish({
      type: 'player:external',
      data: data || null,
      playdata: data || readPlayData(Lampa),
      activity: readActivity(Lampa)
    })
  };

  const videoEvents = ['play', 'pause', 'timeupdate', 'seeking', 'seeked', 'ended', 'error', 'loadeddata', 'canplay'];
  const playerListener = Lampa?.Player?.listener;
  const videoListener = Lampa?.PlayerVideo?.listener;

  if (playerListener?.follow) {
    for (const [name, handler] of Object.entries(playerEvents)) {
      playerListener.follow(name, handler);
      if (playerListener.remove) removers.push(() => playerListener.remove(name, handler));
    }
  }
  if (videoListener?.follow) {
    for (const name of videoEvents) {
      const handler = (event) => publish({
        type: 'video:' + name,
        details: safeVideoState(Lampa, event),
        activity: readActivity(Lampa)
      });
      videoListener.follow(name, handler);
      if (videoListener.remove) removers.push(() => videoListener.remove(name, handler));
    }
  }

  return () => {
    for (const remove of removers.splice(0)) {
      try { remove(); } catch {}
    }
  };
}

export function createPlaybackAdapter({ Lampa = null, subscribe = null } = {}) {
  const listeners = new Set();
  let unsubscribeSource = null;

  function publish(event) {
    for (const listener of [...listeners]) {
      try { listener(Object.freeze({ ...event })); }
      catch (error) { console.error('[Lampa Sync] Playback listener failed', error); }
    }
  }

  return Object.freeze({
    start() {
      if (unsubscribeSource) return;
      const subscribeFn = subscribe || (Lampa ? (listener) => subscribeLampaPlayback(Lampa, listener) : null);
      if (typeof subscribeFn === 'function') unsubscribeSource = subscribeFn(publish) || null;
    },
    stop() {
      if (typeof unsubscribeSource === 'function') unsubscribeSource();
      unsubscribeSource = null;
    },
    onEvent(listener) {
      if (typeof listener !== 'function') throw new TypeError('Playback listener must be a function');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    publish
  });
}

[executed on device: dc-agent (ab7f56f5-56c5-4ecb-91dc-9e8ba30589cf)]