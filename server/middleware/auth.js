const crypto = require("crypto");
const { readCollection } = require("../dataStore");

const sessionTokens = new Map();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 6;

function issueSessionToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  sessionTokens.set(token, { userId, expiresAt: Date.now() + TOKEN_TTL_MS });
  return token;
}

function revokeSessionToken(token) {
  if (token) sessionTokens.delete(token);
}

function resolveUserIdFromRequest(req) {
  if (req.session && req.session.userId) {
    return req.session.userId;
  }
  const authHeader = req.get("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const record = sessionTokens.get(token);
    if (record) {
      if (record.expiresAt > Date.now()) {
        return record.userId;
      }
      sessionTokens.delete(token);
    }
  }
  return null;
}

function attachUser(req, res, next) {
  const userId = resolveUserIdFromRequest(req);
  if (!userId) {
    req.user = null;
    return next();
  }
  const users = readCollection("users");
  const user = users.find(u => u.id === userId) || null;
  if (!user || user.status === "suspended") {
    req.user = null;
    return next();
  }
  req.user = user;
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Please log in to continue." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Please log in to continue." });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Platform administrator permission is required for this action." });
  }
  next();
}

function requireSchoolAdminOrAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Please log in to continue." });
  }
  if (req.user.role !== "admin" && req.user.role !== "school_admin") {
    return res.status(403).json({ error: "School library administrator or platform administrator permission is required." });
  }
  next();
}

function requireCsrfGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }
  if (req.get("X-Requested-With") === "OpenShelf") {
    return next();
  }
  const origin = req.get("Origin");
  const host = req.get("X-Forwarded-Host") || req.get("Host");
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host) return next();
    } catch {
      // fall through
    }
  }
  if ((req.get("Authorization") || "").startsWith("Bearer ")) {
    return next();
  }
  return res.status(403).json({ error: "Request origin verification failed." });
}

module.exports = {
  issueSessionToken,
  revokeSessionToken,
  attachUser,
  requireLogin,
  requireAdmin,
  requireSchoolAdminOrAdmin,
  requireCsrfGuard
};
