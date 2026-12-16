const MAX_CACHE_ENTRIES = 400;

// Map<namespace, Map<key, { ts: number, ttlMs: number, data: any }>>
const stores = new Map();

function getStore(namespace) {
  let store = stores.get(namespace);
  if (!store) {
    store = new Map();
    stores.set(namespace, store);
  }
  return store;
}

function invalidateCache(...namespaces) {
  for (const ns of namespaces) {
    const store = stores.get(ns);
    if (store) store.clear();
  }
}

/**
 * Caches successful GET JSON responses in memory with per-tenant/user isolation.
 */
function cacheResponse(namespace, { ttlMs = 60000, shared = false } = {}) {
  return (req, res, next) => {
    if (req.method !== "GET") return next();

    const store = getStore(namespace);
    const scope = shared
      ? "public"
      : `${req.user?._id || "anon"}:${req.organizationId || "noorg"}`;
    const key = `${scope}:${req.originalUrl}`;

    const hit = store.get(key);
    if (hit && Date.now() - hit.ts < hit.ttlMs) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json(hit.data);
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && body !== undefined) {
        if (store.size >= MAX_CACHE_ENTRIES) {
          store.delete(store.keys().next().value);
        }
        store.set(key, { ts: Date.now(), ttlMs, data: body });
        res.setHeader("X-Cache", "MISS");
      }
      return originalJson(body);
    };

    next();
  };
}

/**
 * Automatically invalidates specified cache namespaces after a successful write.
 */
function invalidateOnWrite(...namespaces) {
  return (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return next();
    }
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        invalidateCache(...namespaces);
      }
    });
    next();
  };
}

module.exports = {
  cacheResponse,
  invalidateCache,
  invalidateOnWrite,
};
