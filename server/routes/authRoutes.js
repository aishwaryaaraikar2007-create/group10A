const express = require("express");
const bcrypt = require("bcryptjs");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { getDemoCredentialsPublic } = require("../seedDemoData");
const { issueSessionToken, revokeSessionToken, requireLogin } = require("../middleware/auth");
const {
  makeId,
  clean,
  isValidEmail,
  publicUser,
  logActivity,
  notifyAdmins
} = require("../utils/helpers");

const router = express.Router();

// Returns the 3 clearly labeled college demonstration accounts (Admin, Member 1, Member 2)
router.get("/auth/demo-accounts", (req, res) => {
  res.json({
    demoAccounts: getDemoCredentialsPublic(),
    demoNote: "DEMONSTRATION DATA – These 3 sample accounts are for college project demonstration only. Passwords are stored as bcrypt hashes in data/users.json and never exposed in user records."
  });
});

// Quick Sign-In strictly restricted to the 3 preloaded fictional isDemo accounts
router.post("/auth/demo-login", (req, res) => {
  const userId = clean(req.body.userId, 80);
  if (!userId) {
    return res.status(400).json({ error: "Select a demonstration account to continue." });
  }
  const allowedDemoIds = new Set(["demo-admin", "demo-member-1", "demo-member-2"]);
  if (!allowedDemoIds.has(userId)) {
    return res.status(403).json({ error: "Quick Sign-In is restricted strictly to the 3 demo accounts." });
  }

  const users = readCollection("users");
  const user = users.find(u => u.id === userId && u.isDemo === true);
  if (!user) {
    return res.status(404).json({ error: "Demo account not found. Ask Admin to reset demo data." });
  }
  if (user.status === "suspended") {
    return res.status(403).json({ error: "This demo account is currently suspended." });
  }

  req.session.userId = user.id;
  const sessionToken = issueSessionToken(user.id);
  res.json({ user: publicUser(user, true), sessionToken });
});

router.get("/auth/admin-setup-status", (req, res) => {
  res.json({ needsAdminSetup: false });
});

router.get("/me", (req, res) => {
  if (!req.user) {
    return res.json({ user: null, unreadNotifications: 0, needsAdminSetup: false });
  }
  const notifications = readCollection("notifications");
  const unreadNotifications = notifications.filter(n => n.userId === req.user.id && !n.read).length;
  res.json({
    user: publicUser(req.user, true),
    unreadNotifications,
    needsAdminSetup: false
  });
});

// Normal registration ALWAYS assigns the Community Member role ("member"). Nobody can register as Admin.
router.post("/register", async (req, res) => {
  const name = clean(req.body.name, 60);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const city = clean(req.body.city, 60);
  const locality = clean(req.body.locality, 80);
  const preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120);
  const phone = clean(req.body.phone, 30);

  if (!name || !isValidEmail(email) || password.length < 6) {
    return res.status(400).json({
      error: "Enter your full name, a valid email address, and a password with at least 6 characters."
    });
  }
  if (!city || !locality) {
    return res.status(400).json({
      error: "Enter your city and general locality (never your exact home street address)."
    });
  }

  try {
    const result = await withWriteLock(async () => {
      const users = readCollection("users");
      if (users.some(u => u.email === email)) {
        return { error: "An account with this email already exists.", status: 409 };
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const now = new Date().toISOString();

      const user = {
        id: makeId(),
        name,
        email,
        passwordHash,
        role: "member", // Strictly enforced — self-registration as Admin is blocked
        city,
        locality,
        preferredHandoverLocation: preferredHandoverLocation || `${locality} public reading spot`,
        phone,
        bio: "",
        status: "active",
        demoLabel: "",
        isDemo: false,
        createdAt: now
      };
      users.push(user);
      writeCollection("users", users);

      logActivity({
        actor: user,
        action: "member.registered",
        entityType: "member",
        entityId: user.id,
        summary: `${user.name} registered as a Community Member from ${[locality, city].filter(Boolean).join(", ")}.`
      });
      notifyAdmins({
        type: "info",
        title: "New Community Member",
        message: `${user.name} (${[locality, city].filter(Boolean).join(", ")}) joined OpenShelf.`,
        linkView: "admin-members"
      });
      return { user };
    });

    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    req.session.userId = result.user.id;
    const sessionToken = issueSessionToken(result.user.id);
    res.status(201).json({ user: publicUser(result.user, true), sessionToken });
  } catch (error) {
    res.status(500).json({ error: "Registration failed. Please try again." });
  }
});

router.post("/login", async (req, res) => {
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const users = readCollection("users");
  const user = users.find(u => u.email === email);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Incorrect email or password." });
  }
  if (user.status === "suspended") {
    return res.status(403).json({ error: "This account has been suspended. Please contact the Admin." });
  }

  req.session.userId = user.id;
  const sessionToken = issueSessionToken(user.id);
  res.json({ user: publicUser(user, true), sessionToken });
});

router.post("/logout", requireLogin, (req, res) => {
  const authHeader = req.get("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    revokeSessionToken(authHeader.slice(7).trim());
  }
  req.session.destroy(() => {
    res.clearCookie("openshelf.sid");
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out successfully." });
  });
});

module.exports = router;
