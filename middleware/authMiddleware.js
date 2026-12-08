const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

const JWT_SECRET = process.env.JWT_SECRET || "ecommerce_catalogue_builder_jwt_secret_key_2026";

// Fast in-memory caches to avoid redundant MongoDB lookups on every request
const USER_CACHE_TTL = 30000;
const userCache = new Map();
let cachedDefaultOrgId = null;
let cachedDefaultOrgTs = 0;

const getCachedUser = async (userId) => {
  const key = String(userId);
  const entry = userCache.get(key);
  if (entry && Date.now() - entry.ts < USER_CACHE_TTL) {
    return entry.user;
  }
  const user = await User.findById(userId).select("-password").lean();
  if (user) {
    userCache.set(key, { ts: Date.now(), user });
  }
  return user;
};

const getDefaultOrgId = async () => {
  if (cachedDefaultOrgId && Date.now() - cachedDefaultOrgTs < 300000) {
    return cachedDefaultOrgId;
  }
  const defaultOrg = await Organization.findOne().select("_id").lean();
  if (defaultOrg) {
    cachedDefaultOrgId = defaultOrg._id;
    cachedDefaultOrgTs = Date.now();
  }
  return cachedDefaultOrgId;
};

const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      req.user = null;
      return next();
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      req.user = null;
      return next();
    }
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await getCachedUser(decoded.id);
    req.user = user || null;
    next();
  } catch (_) {
    req.user = null;
    next();
  }
};

const tenantContext = async (req, res, next) => {
  try {
    if (!req.user) {
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ")) {
        try {
          const decoded = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET);
          req.user = await getCachedUser(decoded.id);
        } catch (_) {}
      }
    }
    if (req.user && req.user.organizationId) {
      req.organizationId = req.user.organizationId;
      return next();
    }
    if (req.headers["x-organization-id"]) {
      req.organizationId = req.headers["x-organization-id"];
      return next();
    }
    const defaultOrgId = await getDefaultOrgId();
    if (defaultOrgId) {
      req.organizationId = defaultOrgId;
    }
    next();
  } catch (_) {
    next();
  }
};

module.exports = { optionalAuth, tenantContext };
