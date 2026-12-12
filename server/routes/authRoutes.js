const express = require("express");
const bcrypt = require("bcryptjs");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { DEMO_ACCOUNT_PASSWORD } = require("../seedDemoData");
const { issueSessionToken, revokeSessionToken, requireLogin } = require("../middleware/auth");
const {
  MEMBERSHIP_TYPES,
  makeId,
  clean,
  isValidEmail,
  publicUser,
  logActivity,
  notifyAdmins
} = require("../utils/helpers");

const router = express.Router();

function hasAdminAccount() {
  const users = readCollection("users");
  return users.some(u => u.role === "admin");
}

router.get("/auth/admin-setup-status", (req, res) => {
  res.json({ needsAdminSetup: !hasAdminAccount() });
});

// Public list of clearly identified fictional DEMO accounts only (never real accounts or platform admins)
router.get("/auth/demo-accounts", (req, res) => {
  const users = readCollection("users");
  const schools = readCollection("schools");
  const schoolsMap = new Map(schools.map(s => [s.id, s]));

  const demoAccounts = users
    .filter(u => u.isDemo === true && u.role !== "admin" && u.status === "active")
    .map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      locality: u.locality,
      city: u.city,
      grade: u.grade,
      studentCode: u.studentCode,
      schoolName: u.schoolId ? (schoolsMap.get(u.schoolId)?.name || u.organizationName) : "",
      label: u.role === "school_admin"
        ? `School Librarian · ${schoolsMap.get(u.schoolId)?.libraryName || "School Library"}`
        : u.role === "student"
          ? `Student (${u.grade || "School"}) · ${u.studentCode}`
          : `Community Member · ${[u.locality, u.city].filter(Boolean).join(", ")}`
    }));

  res.json({
    demoAccounts,
    demoPassword: DEMO_ACCOUNT_PASSWORD,
    demoNote: "For demonstration only — fictional test credentials for sample accounts. Real member and Platform Admin passwords are never displayed."
  });
});

// Demo-only quick sign-in strictly limited to fictional isDemo accounts (never admin or real users)
router.post("/auth/demo-login", (req, res) => {
  const userId = clean(req.body.userId, 80);
  if (!userId) {
    return res.status(400).json({ error: "Select a demonstration account to continue." });
  }
  const users = readCollection("users");
  const user = users.find(u => u.id === userId && u.isDemo === true && u.role !== "admin");
  if (!user) {
    return res.status(403).json({ error: "Quick access is restricted strictly to fictional demonstration accounts." });
  }
  if (user.status === "suspended") {
    return res.status(403).json({ error: "This demo account is currently suspended." });
  }

  req.session.userId = user.id;
  const sessionToken = issueSessionToken(user.id);
  res.json({ user: publicUser(user, true), sessionToken });
});

router.post("/auth/setup-admin", async (req, res) => {
  const name = clean(req.body.name, 60);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const organizationName = clean(req.body.organizationName, 100);

  if (!name || !isValidEmail(email) || password.length < 8) {
    return res.status(400).json({
      error: "Provide your name, a valid email address, and an administrator password with at least 8 characters."
    });
  }

  try {
    const result = await withWriteLock(async () => {
      const users = readCollection("users");
      if (users.some(u => u.role === "admin")) {
        return { error: "An administrator account is already configured.", status: 403 };
      }

      const existingByEmail = users.find(u => u.email === email && !u.isDemo);
      const passwordHash = await bcrypt.hash(password, 10);

      let adminUser;
      if (existingByEmail) {
        existingByEmail.name = name;
        existingByEmail.passwordHash = passwordHash;
        existingByEmail.role = "admin";
        existingByEmail.status = "active";
        if (organizationName) existingByEmail.organizationName = organizationName;
        adminUser = existingByEmail;
      } else {
        if (users.some(u => u.email === email)) {
          return { error: "That email is reserved by a demo record. Please choose another email.", status: 409 };
        }
        adminUser = {
          id: makeId(),
          name,
          email,
          passwordHash,
          role: "admin",
          membershipType: organizationName ? "school" : "individual",
          organizationName: organizationName || "OpenShelf Platform",
          schoolId: null,
          studentCode: "",
          grade: "",
          city: "",
          locality: "",
          preferredHandoverLocation: "",
          phone: "",
          bio: "OpenShelf Platform Administrator",
          status: "active",
          isDemo: false,
          createdAt: new Date().toISOString()
        };
        users.push(adminUser);
      }

      writeCollection("users", users);
      logActivity({
        actor: adminUser,
        action: "admin.initialized",
        entityType: "member",
        entityId: adminUser.id,
        summary: `${adminUser.name} configured the initial OpenShelf Platform Administrator account.`
      });
      return { user: adminUser };
    });

    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    req.session.userId = result.user.id;
    const sessionToken = issueSessionToken(result.user.id);
    res.status(201).json({ user: publicUser(result.user, true), sessionToken });
  } catch (error) {
    res.status(500).json({ error: "Could not complete administrator setup." });
  }
});

router.get("/me", (req, res) => {
  if (!req.user) {
    return res.json({ user: null, unreadNotifications: 0, needsAdminSetup: !hasAdminAccount() });
  }
  const notifications = readCollection("notifications");
  const unreadNotifications = notifications.filter(n => n.userId === req.user.id && !n.read).length;
  res.json({
    user: publicUser(req.user, true),
    unreadNotifications,
    needsAdminSetup: !hasAdminAccount()
  });
});

router.post("/register", async (req, res) => {
  const name = clean(req.body.name, 60);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const membershipType = MEMBERSHIP_TYPES.includes(req.body.membershipType)
    ? req.body.membershipType
    : "individual";
  const organizationName = clean(req.body.organizationName, 100);
  const libraryName = clean(req.body.libraryName, 100);
  const schoolAddress = clean(req.body.schoolAddress, 180);
  const city = clean(req.body.city, 60);
  const locality = clean(req.body.locality, 80);
  const preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120);
  const phone = clean(req.body.phone, 30);

  if (!name || !isValidEmail(email) || password.length < 6) {
    return res.status(400).json({
      error: "Enter your full name, a valid email address, and a password with at least 6 characters."
    });
  }
  if (membershipType === "school" && !organizationName) {
    return res.status(400).json({
      error: "Please enter your school name to register a participating school library."
    });
  }
  if (membershipType === "individual" && (!city || !locality)) {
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
      const userId = makeId();
      const now = new Date().toISOString();
      let schoolId = null;

      if (membershipType === "school") {
        const schools = readCollection("schools");
        schoolId = makeId();
        const schoolRecord = {
          id: schoolId,
          name: organizationName,
          libraryName: libraryName || `${organizationName} Library`,
          address: schoolAddress || [locality, city].filter(Boolean).join(", ") || "Campus Library",
          city: city || "Local City",
          locality: locality || "Campus Area",
          contactEmail: email,
          contactPhone: phone,
          adminUserId: userId,
          borrowingRules: {
            maxLoanDays: 14,
            maxActiveLoansPerStudent: 3,
            allowCommunityBorrowing: true,
            lateNote: "Return books to the school library circulation desk on or before the due date."
          },
          isDemo: false,
          createdAt: now,
          updatedAt: now
        };
        schools.push(schoolRecord);
        writeCollection("schools", schools);
      }

      const user = {
        id: userId,
        name,
        email,
        passwordHash,
        role: membershipType === "school" ? "school_admin" : "member",
        membershipType,
        organizationName: membershipType === "school" ? organizationName : "",
        schoolId,
        studentCode: "",
        grade: "",
        city,
        locality,
        preferredHandoverLocation,
        phone,
        bio: "",
        status: "active",
        isDemo: false,
        createdAt: now
      };
      users.push(user);
      writeCollection("users", users);

      logActivity({
        actor: user,
        action: membershipType === "school" ? "school.registered" : "member.registered",
        entityType: membershipType === "school" ? "school" : "member",
        entityId: schoolId || user.id,
        summary: membershipType === "school"
          ? `${user.name} registered participating school library "${organizationName}".`
          : `${user.name} joined OpenShelf from ${[locality, city].filter(Boolean).join(", ")}.`
      });
      notifyAdmins({
        type: "info",
        title: membershipType === "school" ? "New School Registered" : "New Community Member",
        message: membershipType === "school"
          ? `${organizationName} joined OpenShelf with administrator ${user.name}.`
          : `${user.name} (${[locality, city].filter(Boolean).join(", ")}) joined OpenShelf.`,
        linkView: membershipType === "school" ? "admin-schools" : "admin-members"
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
    return res.status(403).json({ error: "This account has been suspended. Please contact an administrator." });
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
