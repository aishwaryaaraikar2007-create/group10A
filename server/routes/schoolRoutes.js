const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireAdmin } = require("../middleware/auth");
const { resetDemoData } = require("../seedDemoData");
const {
  PAYMENT_METHODS,
  makeId,
  clean,
  isValidEmail,
  isBorrowingActive,
  logActivity
} = require("../utils/helpers");

const router = express.Router();

function buildLibrariesPayload() {
  const schools = readCollection("schools");
  const copies = readCollection("copies");
  const books = readCollection("books");
  const memberships = readCollection("memberships");
  const users = readCollection("users");
  const usersMap = new Map(users.map(u => [u.id, u]));

  const libraries = schools.map(s => {
    const libCopies = copies.filter(c => c.ownerType === "school" && c.schoolId === s.id);
    const libTitles = books.filter(b => b.sourceType === "school" && b.schoolId === s.id);
    const libMemberships = memberships.filter(m => m.libraryId === s.id);
    const shelves = Array.from(new Set(libCopies.map(c => c.shelfLocation).filter(Boolean))).sort();

    return {
      ...s,
      membershipFeeNote: s.membershipFeeNote || "Fee as per library rules.",
      supportedPaymentMethods: Array.isArray(s.supportedPaymentMethods) && s.supportedPaymentMethods.length
        ? s.supportedPaymentMethods
        : PAYMENT_METHODS,
      totalTitles: libTitles.length,
      totalCopies: libCopies.length,
      availableCopies: libCopies.filter(c => c.status === "available").length,
      borrowedCopies: libCopies.filter(c => c.status === "borrowed").length,
      membershipCount: libMemberships.length,
      shelves
    };
  });

  // General community localities (never exposing exact home street addresses)
  const localityMap = new Map();
  copies
    .filter(c => c.ownerType === "community")
    .forEach(c => {
      const owner = usersMap.get(c.ownerId);
      const key = [c.locality || owner?.locality, c.city || owner?.city].filter(Boolean).join(", ") || "Shivamogga";
      const entry = localityMap.get(key) || {
        location: key,
        city: c.city || owner?.city || "Shivamogga",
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

  return {
    libraries,
    schools: libraries,
    communityHubs,
    demoNotice: "DEMONSTRATION DATA – Sample books and availability are for project demonstration only."
  };
}

// List public libraries (both /api/libraries and legacy alias /api/schools)
router.get("/libraries", requireLogin, (req, res) => {
  res.json(buildLibrariesPayload());
});

router.get("/schools", requireLogin, (req, res) => {
  res.json(buildLibrariesPayload());
});

// Admin: Create a new public library
router.post("/libraries", requireAdmin, async (req, res) => {
  const name = clean(req.body.name, 100);
  const address = clean(req.body.address, 200);
  const city = clean(req.body.city, 60) || "Shivamogga";
  const locality = clean(req.body.locality, 80);
  const timings = clean(req.body.timings, 100) || "Tue–Sun, 9:00 AM – 7:00 PM (Sample)";
  const contactEmail = clean(req.body.contactEmail, 120).toLowerCase();
  const contactPhone = clean(req.body.contactPhone, 40) || "Demo Contact Only";
  const description = clean(req.body.description, 400);
  const maxLoanDays = Math.min(60, Math.max(3, Number(req.body.maxLoanDays) || 14));
  const rawMethods = Array.isArray(req.body.supportedPaymentMethods)
    ? req.body.supportedPaymentMethods.filter(m => PAYMENT_METHODS.includes(m))
    : PAYMENT_METHODS;

  if (!name || !locality) {
    return res.status(400).json({ error: "Library name and general area/locality are required." });
  }
  if (contactEmail && !isValidEmail(contactEmail)) {
    return res.status(400).json({ error: "Enter a valid contact email or leave it blank." });
  }

  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    if (schools.some(s => s.name.toLowerCase() === name.toLowerCase())) {
      return { status: 409, error: "A library with this name already exists." };
    }
    const now = new Date().toISOString();
    const lib = {
      id: makeId(),
      name,
      libraryName: name,
      address: address || `${locality}, ${city} (Demo Entry)`,
      city,
      locality,
      contactEmail,
      contactPhone,
      timings,
      membershipFeeNote: "Fee as per library rules.",
      supportedPaymentMethods: rawMethods.length ? rawMethods : PAYMENT_METHODS,
      adminUserId: req.user.id,
      description: description || "Public library record added for project demonstration.",
      borrowingRules: {
        maxLoanDays,
        allowCommunityBorrowing: true,
        lateNote: "Return books to the library counter on or before the due date."
      },
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };
    schools.push(lib);
    writeCollection("schools", schools);

    logActivity({
      actor: req.user,
      action: "library.created",
      entityType: "library",
      entityId: lib.id,
      summary: `${req.user.name} added public library "${lib.name}".`
    });
    return { library: lib };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

// Admin: Edit a public library's details
router.patch("/libraries/:id", requireAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const lib = schools.find(s => s.id === req.params.id);
    if (!lib) return { status: 404, error: "Public library not found." };

    if (req.body.name !== undefined) {
      const v = clean(req.body.name, 100);
      if (!v) return { status: 400, error: "Library name cannot be empty." };
      lib.name = v;
      lib.libraryName = v;
    }
    if (req.body.address !== undefined) lib.address = clean(req.body.address, 200);
    if (req.body.city !== undefined) lib.city = clean(req.body.city, 60) || lib.city;
    if (req.body.locality !== undefined) lib.locality = clean(req.body.locality, 80);
    if (req.body.timings !== undefined) lib.timings = clean(req.body.timings, 100);
    if (req.body.contactPhone !== undefined) lib.contactPhone = clean(req.body.contactPhone, 40);
    if (req.body.contactEmail !== undefined) {
      const v = clean(req.body.contactEmail, 120).toLowerCase();
      if (v && !isValidEmail(v)) return { status: 400, error: "Enter a valid contact email." };
      lib.contactEmail = v;
    }
    if (req.body.description !== undefined) lib.description = clean(req.body.description, 400);
    if (Array.isArray(req.body.supportedPaymentMethods)) {
      const valid = req.body.supportedPaymentMethods.filter(m => PAYMENT_METHODS.includes(m));
      if (valid.length) lib.supportedPaymentMethods = valid;
    }
    if (req.body.maxLoanDays !== undefined) {
      lib.borrowingRules = {
        ...(lib.borrowingRules || {}),
        maxLoanDays: Math.min(60, Math.max(3, Number(req.body.maxLoanDays) || 14))
      };
    }

    lib.membershipFeeNote = "Fee as per library rules.";
    lib.updatedAt = new Date().toISOString();
    writeCollection("schools", schools);

    // Sync holdingLibrary display string on this library's copies
    const copies = readCollection("copies");
    let copiesChanged = false;
    copies.forEach(c => {
      if (c.ownerType === "school" && c.schoolId === lib.id) {
        c.holdingLibrary = lib.name;
        c.preferredHandoverLocation = `${lib.name} Counter`;
        c.city = lib.city;
        c.locality = lib.locality;
        copiesChanged = true;
      }
    });
    if (copiesChanged) writeCollection("copies", copies);

    logActivity({
      actor: req.user,
      action: "library.updated",
      entityType: "library",
      entityId: lib.id,
      summary: `${req.user.name} updated details for "${lib.name}".`
    });
    return { library: lib };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Admin: Delete a public library (blocked if active/pending borrowings exist)
router.delete("/libraries/:id", requireAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const books = readCollection("books");
    const copies = readCollection("copies");
    const borrowings = readCollection("borrowings");

    const idx = schools.findIndex(s => s.id === req.params.id);
    if (idx === -1) return { status: 404, error: "Public library not found." };
    const lib = schools[idx];

    const hasActiveLoan = borrowings.some(
      br => br.schoolId === lib.id && (isBorrowingActive(br) || br.status === "requested" || br.status === "approved")
    );
    if (hasActiveLoan) {
      return {
        status: 409,
        error: `Cannot delete "${lib.name}" while it has active or pending borrowing requests.`
      };
    }

    schools.splice(idx, 1);
    const remainingBooks = books.filter(b => !(b.sourceType === "school" && b.schoolId === lib.id));
    const remainingCopies = copies.filter(c => !(c.ownerType === "school" && c.schoolId === lib.id));

    writeCollection("schools", schools);
    writeCollection("books", remainingBooks);
    writeCollection("copies", remainingCopies);

    logActivity({
      actor: req.user,
      action: "library.deleted",
      entityType: "library",
      entityId: lib.id,
      summary: `${req.user.name} deleted public library "${lib.name}".`
    });
    return { message: `Deleted "${lib.name}" and its unloaned sample books.` };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Admin-only safe reset of demonstration data (preserves non-demo real records)
router.post("/demo/reset", requireAdmin, async (req, res) => {
  const result = await withWriteLock(() => {
    const info = resetDemoData();
    logActivity({
      actor: req.user,
      action: "demo.reset",
      entityType: "system",
      entityId: null,
      summary: `${req.user.name} reset demonstration data back to the original sample state.`
    });
    return info;
  });
  res.json({
    message: "Demonstration data restored to its original state.",
    ...result
  });
});

module.exports = router;
