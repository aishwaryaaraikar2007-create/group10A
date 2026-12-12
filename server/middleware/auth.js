const crypto = require("crypto");
const { readCollection } = require("../dataStore");

const TOKEN_TTL_MS = 1000 * 60 * 60 * 6;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const revokedTokens = new Map();

function getSessionSecret() {
  return SESSION_SECRET;
}

function signPayload(encodedPayload) {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encodedPayload)
    .digest("base64url");
}

function pruneRevokedTokens() {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(jti);
  }
}

function issueSessionToken(userId) {
  const payload = {
    uid: String(userId),
    jti: crypto.randomBytes(16).toString("hex"),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encoded);
  return `v1.${encoded}.${signature}`;
}

function verifySessionToken(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload || typeof payload.uid !== "string" || typeof payload.exp !== "number") {
      return null;
    }
    if (payload.exp <= Date.now()) return null;
    if (payload.jti && revokedTokens.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function revokeSessionToken(token) {
  const payload = verifySessionToken(token);
  if (payload && payload.jti) {
    pruneRevokedTokens();
    revokedTokens.set(payload.jti, payload.exp);
  }
}

function resolveUserIdFromRequest(req) {
  if (req.session && req.session.userId) {
    return req.session.userId;
  }
  const authHeader = req.get("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      return payload.uid;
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
  getSessionSecret,
  issueSessionToken,
  revokeSessionToken,
  attachUser,
  requireLogin,
  requireAdmin,
  requireSchoolAdminOrAdmin,
  requireCsrfGuard
};
