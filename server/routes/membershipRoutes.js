const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireAdmin } = require("../middleware/auth");
const {
  AGE_GROUPS,
  PAYMENT_METHODS,
  makeId,
  clean,
  ageGroupLabel,
  paymentMethodLabel,
  logActivity,
  createNotification,
  notifyAdmins
} = require("../utils/helpers");

const router = express.Router();

function enrichMembership(m, schoolsMap, usersMap) {
  const lib = schoolsMap.get(m.libraryId);
  const user = usersMap.get(m.userId);
  return {
    ...m,
    libraryName: lib?.name || m.libraryName || "Public Library",
    applicantEmail: user?.email || "",
    ageGroupLabel: ageGroupLabel(m.ageGroup),
    paymentMethodLabel: paymentMethodLabel(m.paymentMethod),
    feeLabel: "Fee as per library rules.",
    paymentLabel: "DEMO PAYMENT"
  };
}

// List memberships (Admin sees all, Community Member sees only their own)
router.get("/memberships", requireLogin, (req, res) => {
  const memberships = readCollection("memberships");
  const schools = readCollection("schools");
  const users = readCollection("users");
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const usersMap = new Map(users.map(u => [u.id, u]));

  const statusFilter = clean(req.query.status, 30);
  const libraryFilter = clean(req.query.libraryId, 80);

  let list = req.user.role === "admin"
    ? memberships
    : memberships.filter(m => m.userId === req.user.id);

  if (statusFilter) {
    list = list.filter(m => m.verificationStatus === statusFilter || m.membershipStatus === statusFilter);
  }
  if (libraryFilter) {
    list = list.filter(m => m.libraryId === libraryFilter);
  }

  res.json({
    memberships: list.map(m => enrichMembership(m, schoolsMap, usersMap)),
    demoNotice: "DEMO PAYMENT — No real online payments or banking credentials are collected. Membership activates only after Admin verification."
  });
});

// Submit a library membership demonstration record (never auto-activates!)
router.post("/memberships", requireLogin, async (req, res) => {
  const libraryId = clean(req.body.libraryId, 80);
  const memberName = clean(req.body.memberName, 80) || req.user.name;
  const ageGroup = clean(req.body.ageGroup, 30);
  const applicantAgeRaw = req.body.applicantAge !== undefined && req.body.applicantAge !== "" ? Number(req.body.applicantAge) : null;
  const paymentMethod = clean(req.body.paymentMethod, 30);
  const guardianName = clean(req.body.guardianName, 80);
  const guardianContact = clean(req.body.guardianContact, 40);
  const notes = clean(req.body.notes, 300);

  if (!libraryId) {
    return res.status(400).json({ error: "Please select a public library." });
  }
  if (!AGE_GROUPS.includes(ageGroup)) {
    return res.status(400).json({ error: "Select a valid age group: School Student, College Student, or Adult." });
  }
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    return res.status(400).json({ error: "Select either Seva Sindhu online payment or in-person payment at the library counter." });
  }
  if (applicantAgeRaw !== null && (!Number.isFinite(applicantAgeRaw) || applicantAgeRaw < 5 || applicantAgeRaw > 120)) {
    return res.status(400).json({ error: "Please enter a valid age between 5 and 120." });
  }

  const isMinor = ageGroup === "school_student" || (applicantAgeRaw !== null && applicantAgeRaw < 18);
  if (isMinor && !guardianName) {
    return res.status(400).json({
      error: "Guardian name is required for minor/school student membership applications."
    });
  }

  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const library = schools.find(s => s.id === libraryId);
    if (!library) {
      return { status: 404, error: "Selected public library not found." };
    }

    const supported = Array.isArray(library.supportedPaymentMethods) && library.supportedPaymentMethods.length
      ? library.supportedPaymentMethods
      : PAYMENT_METHODS;
    if (!supported.includes(paymentMethod)) {
      return {
        status: 400,
        error: `${library.name} does not currently list ${paymentMethodLabel(paymentMethod)} as supported.`
      };
    }

    const memberships = readCollection("memberships");
    const now = new Date().toISOString();
    const prefix = paymentMethod === "seva_sindhu" ? "DEMO-SS" : "DEMO-CTR";
    const refNumber = Math.floor(100 + Math.random() * 900);
    const membership = {
      id: makeId(),
      userId: req.user.id,
      memberName,
      libraryId: library.id,
      libraryName: library.name,
      ageGroup,
      applicantAge: applicantAgeRaw,
      guardianName: isMinor ? guardianName : "",
      guardianContact: isMinor ? guardianContact : "",
      guardianVerified: false,
      feeLabel: "Fee as per library rules.",
      paymentMethod,
      paymentLabel: "DEMO PAYMENT",
      demoReference: `${prefix}-${new Date().getFullYear()}-${refNumber}`,
      verificationStatus: "pending_verification",
      membershipStatus: "pending",
      notes,
      adminNotes: "",
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };

    memberships.unshift(membership);
    writeCollection("memberships", memberships);

    logActivity({
      actor: req.user,
      action: "membership.submitted",
      entityType: "membership",
      entityId: membership.id,
      summary: `${req.user.name} submitted a DEMO PAYMENT membership request for ${library.name} (${ageGroupLabel(ageGroup)}, ${paymentMethod === "seva_sindhu" ? "Seva Sindhu" : "Counter"}).`
    });

    notifyAdmins({
      type: "info",
      title: "New Membership Request (DEMO)",
      message: `${memberName} submitted a ${ageGroupLabel(ageGroup)} membership record for ${library.name}. Verification pending.`,
      linkView: "admin-memberships"
    });

    return { membership };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json({
    membership: result.membership,
    message: "Membership demonstration record saved with status Pending Verification. It will NOT activate until Admin verifies it."
  });
});

// Admin updates verification status & guardian verification (never auto-activated by member)
router.patch("/memberships/:id/verify", requireAdmin, async (req, res) => {
  const verificationStatus = clean(req.body.verificationStatus, 30);
  const adminNotes = clean(req.body.adminNotes, 300);
  const guardianVerifiedInput = req.body.guardianVerified;

  if (!["pending_verification", "verified", "rejected"].includes(verificationStatus)) {
    return res.status(400).json({ error: "Select a valid verification status: Pending Verification, Verified, or Rejected." });
  }

  const result = await withWriteLock(() => {
    const memberships = readCollection("memberships");
    const membership = memberships.find(m => m.id === req.params.id);
    if (!membership) {
      return { status: 404, error: "Membership record not found." };
    }

    const isMinor = membership.ageGroup === "school_student" || (membership.applicantAge !== null && membership.applicantAge < 18);
    if (typeof guardianVerifiedInput === "boolean") {
      membership.guardianVerified = guardianVerifiedInput;
    }

    if (verificationStatus === "verified" && isMinor && !membership.guardianVerified) {
      return {
        status: 400,
        error: "Please confirm guardian verification before activating a minor/school student membership."
      };
    }

    membership.verificationStatus = verificationStatus;
    membership.membershipStatus = verificationStatus === "verified"
      ? "active"
      : verificationStatus === "rejected"
        ? "rejected"
        : "pending";
    if (adminNotes !== undefined) {
      membership.adminNotes = adminNotes || membership.adminNotes;
    }
    membership.verifiedBy = req.user.id;
    membership.verifiedAt = new Date().toISOString();
    membership.updatedAt = membership.verifiedAt;

    writeCollection("memberships", memberships);

    logActivity({
      actor: req.user,
      action: "membership.verified",
      entityType: "membership",
      entityId: membership.id,
      summary: `${req.user.name} updated membership ${membership.demoReference} (${membership.libraryName}) to ${membership.membershipStatus.toUpperCase()}.`
    });

    createNotification({
      userId: membership.userId,
      type: verificationStatus === "verified" ? "success" : verificationStatus === "rejected" ? "warning" : "info",
      title: "Library Membership Status Updated",
      message: `${membership.libraryName} membership (${membership.demoReference}) is now ${membership.membershipStatus}.`,
      linkView: "membership"
    });

    return { membership };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Admin can delete a membership record
router.delete("/memberships/:id", requireAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const memberships = readCollection("memberships");
    const idx = memberships.findIndex(m => m.id === req.params.id);
    if (idx === -1) return { status: 404, error: "Membership record not found." };
    const [removed] = memberships.splice(idx, 1);
    writeCollection("memberships", memberships);

    logActivity({
      actor: req.user,
      action: "membership.deleted",
      entityType: "membership",
      entityId: removed.id,
      summary: `${req.user.name} deleted membership record ${removed.demoReference}.`
    });
    return { message: "Membership record removed." };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
