// Per-process token buckets. Enough for one instance; put a shared limiter at the edge before scaling out.
export function createRateLimiter({ trustProxy = false, now = Date.now, maxKeys = 20000 } = {}) {
  const buckets = new Map();
  return (req, { name, perMinute }, who) => {
    // Behind one trusted proxy, the last hop it appended is the only address the client cannot forge.
    const forwarded = trustProxy
      ? String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          .trim()
      : '';
    const key = name + '|' + (who ?? (forwarded || req.socket?.remoteAddress || 'unknown'));
    const t = now();
    const b = buckets.get(key) ?? { tokens: perMinute, at: t };
    b.tokens = Math.min(perMinute, b.tokens + ((t - b.at) * perMinute) / 60000);
    b.at = t;
    buckets.delete(key);
    buckets.set(key, b);
    if (buckets.size > maxKeys) buckets.delete(buckets.keys().next().value);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  };
}
