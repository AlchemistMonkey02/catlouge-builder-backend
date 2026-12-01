const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

const JWT_SECRET = process.env.JWT_SECRET || "ecommerce_catalogue_builder_jwt_secret_key_2026";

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
    const user = await User.findById(decoded.id).select("-password");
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
          req.user = await User.findById(decoded.id).select("-password");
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
    const defaultOrg = await Organization.findOne().select("_id").lean();
    if (defaultOrg) {
      req.organizationId = defaultOrg._id;
    }
    next();
  } catch (_) {
    next();
  }
};

module.exports = { optionalAuth, tenantContext };
