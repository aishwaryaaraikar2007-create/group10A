const express = require("express");
const bcrypt = require("bcryptjs");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireAdmin, requireSchoolAdminOrAdmin } = require("../middleware/auth");
const { resetDemoData } = require("../seedDemoData");
const {
  makeId,
  clean,
  isValidEmail,
  publicUser,
  isBorrowingActive,
  isBorrowingOverdue,
  logActivity
} = require("../utils/helpers");

const router = express.Router();

// Public-safe directory of participating schools and general community localities ("Libraries & Book Locations")
router.get("/schools", requireLogin, (req, res) => {
  const schools = readCollection("schools");
  const copies = readCollection("copies");
  const books = readCollection("books");
  const users = readCollection("users");
  const usersMap = new Map(users.map(u => [u.id, u]));

  const schoolSummaries = schools.map(s => {
    const schoolCopies = copies.filter(c => c.ownerType === "school" && c.schoolId === s.id);
    const schoolTitles = books.filter(b => b.sourceType === "school" && b.schoolId === s.id);
    const students = users.filter(u => u.role === "student" && u.schoolId === s.id);
    const admin = usersMap.get(s.adminUserId);
    const shelves = Array.from(new Set(schoolCopies.map(c => c.shelfLocation).filter(Boolean))).sort();

    return {
      ...s,
      adminName: admin?.name || "School Librarian",
      totalTitles: schoolTitles.length,
      totalCopies: schoolCopies.length,
      availableCopies: schoolCopies.filter(c => c.status === "available").length,
      borrowedCopies: schoolCopies.filter(c => c.status === "borrowed").length,
      studentCount: students.length,
      shelves
    };
  });

  // General community localities (never exposing street addresses or private phones)
  const localityMap = new Map();
  copies
    .filter(c => c.ownerType === "community")
    .forEach(c => {
      const owner = usersMap.get(c.ownerId);
      const key = [c.locality || owner?.locality, c.city || owner?.city].filter(Boolean).join(", ") || "Local Community";
      const entry = localityMap.get(key) || {
        location: key,
        city: c.city || owner?.city || "",
        locality: c.locality || owner?.locality || "",
        totalCopies: 0,
        availableCopies: 0,
        exchangeableCopies: 0,
        donatableCopies: 0,
        memberIds: new Set(),
        handoverSpots: new Set()
      };
      entry.totalCopies += 1;
      if (c.status === "available") entry.availableCopies += 1;
      if (c.sharingOptions?.includes("exchange")) entry.exchangeableCopies += 1;
      if (c.sharingOptions?.includes("donate")) entry.donatableCopies += 1;
      if (c.ownerId) entry.memberIds.add(c.ownerId);
      if (c.preferredHandoverLocation) entry.handoverSpots.add(c.preferredHandoverLocation);
      localityMap.set(key, entry);
    });

  const communityHubs = Array.from(localityMap.values())
    .map(item => ({
      location: item.location,
      city: item.city,
      locality: item.locality,
      totalCopies: item.totalCopies,
      availableCopies: item.availableCopies,
      exchangeableCopies: item.exchangeableCopies,
      donatableCopies: item.donatableCopies,
      memberCount: item.memberIds.size,
      handoverSpots: Array.from(item.handoverSpots).slice(0, 4)
    }))
    .sort((a, b) => b.totalCopies - a.totalCopies);

  res.json({ schools: schoolSummaries, communityHubs });
});

function resolveManagedSchoolId(req) {
  if (req.user.role === "school_admin") return req.user.schoolId;
  const requested = clean(req.query.schoolId || req.body?.schoolId, 80);
  if (requested) return requested;
  const schools = readCollection("schools");
  return schools[0]?.id || null;
}

// School management detail + students + borrowing rules
router.get("/school/manage", requireSchoolAdminOrAdmin, (req, res) => {
  const schoolId = resolveManagedSchoolId(req);
  const schools = readCollection("schools");
  const school = schools.find(s => s.id === schoolId);
  if (!school) {
    return res.status(404).json({ error: "No participating school found." });
  }

  const users = readCollection("users");
  const borrowings = readCollection("borrowings");
  const now = new Date();

  const students = users
    .filter(u => u.role === "student" && u.schoolId === school.id)
    .map(st => {
      const stBorrows = borrowings.filter(br => br.borrowerId === st.id);
      return {
        ...publicUser(st, true),
        activeBorrows: stBorrows.filter(br => isBorrowingActive(br)).length,
        overdueBorrows: stBorrows.filter(br => isBorrowingOverdue(br, now)).length,
        totalBorrows: stBorrows.length
      };
    });

  res.json({ school, students });
});

// Update school details & borrowing rules
router.patch("/school/profile", requireSchoolAdminOrAdmin, async (req, res) => {
  const schoolId = resolveManagedSchoolId(req);
  if (!schoolId) return res.status(404).json({ error: "School not found." });

  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const school = schools.find(s => s.id === schoolId);
    if (!school) return { status: 404, error: "School not found." };
    if (req.user.role === "school_admin" && req.user.schoolId !== school.id) {
      return { status: 403, error: "You can only manage your assigned school library." };
    }

    if (req.body.name !== undefined) {
      const v = clean(req.body.name, 100);
      if (v) school.name = v;
    }
    if (req.body.libraryName !== undefined) {
      const v = clean(req.body.libraryName, 100);
      if (v) school.libraryName = v;
    }
    if (req.body.address !== undefined) school.address = clean(req.body.address, 180);
    if (req.body.city !== undefined) school.city = clean(req.body.city, 60);
    if (req.body.locality !== undefined) school.locality = clean(req.body.locality, 80);
    if (req.body.contactEmail !== undefined) {
      const v = clean(req.body.contactEmail, 120).toLowerCase();
      if (v && isValidEmail(v)) school.contactEmail = v;
    }
    if (req.body.contactPhone !== undefined) school.contactPhone = clean(req.body.contactPhone, 30);

    if (req.body.borrowingRules && typeof req.body.borrowingRules === "object") {
      const r = req.body.borrowingRules;
      school.borrowingRules = {
        maxLoanDays: Math.min(60, Math.max(3, Number(r.maxLoanDays) || school.borrowingRules?.maxLoanDays || 14)),
        maxActiveLoansPerStudent: Math.min(10, Math.max(1, Number(r.maxActiveLoansPerStudent) || school.borrowingRules?.maxActiveLoansPerStudent || 3)),
        allowCommunityBorrowing: typeof r.allowCommunityBorrowing === "boolean"
          ? r.allowCommunityBorrowing
          : Boolean(school.borrowingRules?.allowCommunityBorrowing ?? true),
        lateNote: clean(r.lateNote, 240) || school.borrowingRules?.lateNote || ""
      };
    }

    school.updatedAt = new Date().toISOString();
    writeCollection("schools", schools);

    logActivity({
      actor: req.user,
      action: "school.updated",
      entityType: "school",
      entityId: school.id,
      summary: `${req.user.name} updated ${school.name} library details and borrowing rules.`
    });

    return { school };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json({ school: result.school });
});

// Create a school-managed student account
router.post("/school/students", requireSchoolAdminOrAdmin, async (req, res) => {
  const schoolId = resolveManagedSchoolId(req);
  const name = clean(req.body.name, 60);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const grade = clean(req.body.grade, 40);
  const studentCode = clean(req.body.studentCode, 40);

  if (!schoolId) return res.status(404).json({ error: "School not found." });
  if (!name || !isValidEmail(email) || password.length < 6) {
    return res.status(400).json({
      error: "Provide student name, a valid email address, and an initial password (6+ characters)."
    });
  }

  const result = await withWriteLock(async () => {
    const schools = readCollection("schools");
    const school = schools.find(s => s.id === schoolId);
    if (!school) return { status: 404, error: "School not found." };
    if (req.user.role === "school_admin" && req.user.schoolId !== school.id) {
      return { status: 403, error: "You can only manage students in your school." };
    }

    const users = readCollection("users");
    if (users.some(u => u.email === email)) {
      return { status: 409, error: "An account with this email already exists." };
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const existingCount = users.filter(u => u.role === "student" && u.schoolId === school.id).length;
    const student = {
      id: makeId(),
      name,
      email,
      passwordHash,
      role: "student",
      membershipType: "school",
      organizationName: school.name,
      schoolId: school.id,
      studentCode: studentCode || `STU-${new Date().getFullYear()}-${String(existingCount + 1).padStart(2, "0")}`,
      grade: grade || "Grade 10",
      city: school.city || "",
      locality: school.locality || "",
      preferredHandoverLocation: `${school.libraryName} Circulation Desk`,
      phone: "",
      bio: `Student member at ${school.name}`,
      status: "active",
      isDemo: false,
      createdAt: new Date().toISOString()
    };

    users.push(student);
    writeCollection("users", users);

    logActivity({
      actor: req.user,
      action: "school.student_created",
      entityType: "school",
      entityId: student.id,
      summary: `${req.user.name} registered student account ${student.name} (${student.studentCode}) at ${school.name}.`
    });

    return { student: publicUser(student, true) };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

// Update student status or grade
router.patch("/school/students/:id", requireSchoolAdminOrAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const users = readCollection("users");
    const student = users.find(u => u.id === req.params.id && u.role === "student");
    if (!student) return { status: 404, error: "Student account not found." };
    if (req.user.role === "school_admin" && student.schoolId !== req.user.schoolId) {
      return { status: 403, error: "You can only manage students belonging to your school." };
    }

    if (req.body.grade !== undefined) student.grade = clean(req.body.grade, 40);
    if (req.body.studentCode !== undefined) student.studentCode = clean(req.body.studentCode, 40);
    if (req.body.status !== undefined && ["active", "suspended"].includes(req.body.status)) {
      student.status = req.body.status;
    }

    writeCollection("users", users);
    logActivity({
      actor: req.user,
      action: "school.student_updated",
      entityType: "school",
      entityId: student.id,
      summary: `${req.user.name} updated student ${student.name} (${student.status}).`
    });
    return { student: publicUser(student, true) };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Admin-only safe reset of demonstration data (preserves ALL real non-demo records!)
router.post("/demo/reset", requireAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const info = resetDemoData();
    logActivity({
      actor: req.user,
      action: "demo.reset",
      entityType: "system",
      entityId: null,
      summary: `${req.user.name} refreshed the isolated demonstration dataset (real user records preserved).`
    });
    return info;
  });
  res.json({ message: "Demonstration dataset refreshed cleanly without affecting real user records.", ...result });
});

module.exports = router;
