const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireSchoolAdminOrAdmin } = require("../middleware/auth");
const {
  BOOK_CONDITIONS,
  makeId,
  clean,
  isValidIsbn,
  generateCopyCode,
  formatGeneralLocation,
  logActivity,
  createNotification,
  notifyAdmins,
  notifySchoolAdmins
} = require("../utils/helpers");

const router = express.Router();

function enrichDonation(d, usersMap, schoolsMap) {
  const donor = usersMap.get(d.donorId);
  const reviewer = d.reviewedBy ? usersMap.get(d.reviewedBy) : null;
  const school = d.schoolId ? schoolsMap.get(d.schoolId) : null;
  return {
    ...d,
    donorName: donor?.name || d.donorName || "Member",
    donorLocation: donor ? formatGeneralLocation(donor.city, donor.locality) : "",
    reviewerName: reviewer?.name || null,
    schoolName: school?.name || "",
    libraryName: school?.libraryName || d.holdingLibrary || "OpenShelf Community Collection"
  };
}

router.get("/donations", requireLogin, (req, res) => {
  const donations = readCollection("donations");
  const users = readCollection("users");
  const schools = readCollection("schools");
  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));

  const statusFilter = clean(req.query.status, 30);
  let list = donations;
  if (req.user.role === "admin") {
    list = donations;
  } else if (req.user.role === "school_admin") {
    list = donations.filter(d => d.schoolId === req.user.schoolId || d.donorId === req.user.id);
  } else {
    list = donations.filter(d => d.donorId === req.user.id);
  }

  if (statusFilter) {
    list = list.filter(d => d.status === statusFilter);
  }

  res.json({ donations: list.map(d => enrichDonation(d, usersMap, schoolsMap)) });
});

router.post("/donations", requireLogin, async (req, res) => {
  const title = clean(req.body.title, 120);
  const author = clean(req.body.author, 100);
  const category = clean(req.body.category, 60);
  const isbn = clean(req.body.isbn, 32);
  const condition = BOOK_CONDITIONS.includes(req.body.condition) ? req.body.condition : "Good";
  const description = clean(req.body.description, 600);
  const notes = clean(req.body.notes, 300);
  const targetCollection = req.body.targetCollection === "community" ? "community" : "school";
  const requestedSchoolId = clean(req.body.schoolId, 80);

  if (!title || !author || !category) {
    return res.status(400).json({ error: "Title, author, and category are required to submit a donation." });
  }
  if (!isValidIsbn(isbn)) {
    return res.status(400).json({ error: "ISBN must be a valid 10- or 13-digit number." });
  }

  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const donations = readCollection("donations");
    const targetSchool = targetCollection === "school"
      ? (schools.find(s => s.id === requestedSchoolId) || schools[0] || null)
      : null;

    const now = new Date().toISOString();
    const donation = {
      id: makeId(),
      donorId: req.user.id,
      donorName: req.user.name,
      title,
      author,
      category,
      isbn,
      condition,
      description,
      targetCollection: targetSchool ? "school" : "community",
      schoolId: targetSchool ? targetSchool.id : null,
      holdingLibrary: targetSchool
        ? `${targetSchool.libraryName}, ${targetSchool.name}`
        : formatGeneralLocation(req.user.city, req.user.locality),
      shelfLocation: "",
      custodyConfirmed: false,
      notes,
      status: "pending_approval",
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: "",
      catalogueBookId: null,
      catalogueCopyId: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };

    donations.unshift(donation);
    writeCollection("donations", donations);

    logActivity({
      actor: req.user,
      action: "donation.submitted",
      entityType: "donation",
      entityId: donation.id,
      summary: `${req.user.name} submitted "${donation.title}" for donation to ${donation.holdingLibrary}.`
    });

    if (targetSchool) {
      notifySchoolAdmins(targetSchool.id, {
        type: "info",
        title: "New Book Donation Submitted",
        message: `${req.user.name} offered "${donation.title}" (${donation.condition}) for ${targetSchool.libraryName}.`,
        linkView: "school-desk"
      });
    }
    notifyAdmins({
      type: "info",
      title: "New Book Donation Submitted",
      message: `${req.user.name} submitted "${donation.title}" (${donation.condition}) for review.`,
      linkView: "admin-donations"
    });

    return { donation };
  });

  res.status(201).json(result);
});

// Review donation: approve, reject, add_to_catalogue, or approve_and_add (with physical custody & shelf/location confirmation)
router.patch("/donations/:id/review", requireSchoolAdminOrAdmin, async (req, res) => {
  const action = clean(req.body.action, 30);
  const reviewNotes = clean(req.body.reviewNotes, 300);
  const shelfLocation = clean(req.body.shelfLocation, 80);
  const custodyConfirmed = req.body.custodyConfirmed !== false;

  if (!["approve", "reject", "add_to_catalogue", "approve_and_add"].includes(action)) {
    return res.status(400).json({ error: "Invalid donation review action." });
  }

  const result = await withWriteLock(() => {
    const donations = readCollection("donations");
    const books = readCollection("books");
    const copies = readCollection("copies");
    const schools = readCollection("schools");
    const users = readCollection("users");

    const donation = donations.find(d => d.id === req.params.id);
    if (!donation) return { status: 404, error: "Donation record not found." };

    if (req.user.role === "school_admin" && donation.schoolId !== req.user.schoolId) {
      return { status: 403, error: "School librarians can only review donations directed to their school library." };
    }

    const now = new Date().toISOString();
    let createdBook = null;
    let createdCopy = null;

    if (action === "reject") {
      if (donation.status === "added_to_catalogue") {
        return { status: 409, error: "This donation has already been catalogued and cannot be rejected." };
      }
      donation.status = "rejected";
      donation.reviewedBy = req.user.id;
      donation.reviewedAt = now;
      donation.reviewNotes = reviewNotes || "Declined during collection review.";
      donation.updatedAt = now;
      writeCollection("donations", donations);

      logActivity({
        actor: req.user,
        action: "donation.rejected",
        entityType: "donation",
        entityId: donation.id,
        summary: `${req.user.name} rejected donation "${donation.title}".`
      });
      createNotification({
        userId: donation.donorId,
        type: "warning",
        title: "Donation Update",
        message: `Your donation "${donation.title}" was not accepted.${reviewNotes ? ` Note: ${reviewNotes}` : ""}`,
        linkView: "donations"
      });
      return { donation };
    }

    if (action === "approve") {
      if (donation.status === "added_to_catalogue") {
        return { status: 409, error: "This donation is already in the catalogue." };
      }
      donation.status = "approved";
      donation.reviewedBy = req.user.id;
      donation.reviewedAt = now;
      donation.reviewNotes = reviewNotes || "Approved—awaiting physical handover and cataloguing.";
      donation.updatedAt = now;
      writeCollection("donations", donations);

      logActivity({
        actor: req.user,
        action: "donation.approved",
        entityType: "donation",
        entityId: donation.id,
        summary: `${req.user.name} approved donation "${donation.title}" (awaiting physical custody confirmation).`
      });
      createNotification({
        userId: donation.donorId,
        type: "success",
        title: "Donation Approved",
        message: `Your donation "${donation.title}" was approved! Coordinate drop-off at ${donation.holdingLibrary}.`,
        linkView: "donations"
      });
      return { donation };
    }

    // add_to_catalogue or approve_and_add: requires physical custody confirmation
    if (donation.status === "added_to_catalogue") {
      return { status: 409, error: "This donation has already been added to the catalogue." };
    }
    if (action === "add_to_catalogue" && donation.status !== "approved") {
      return { status: 400, error: "Approve the donation before adding it to the catalogue." };
    }
    if (!custodyConfirmed) {
      return { status: 400, error: "Confirm physical custody or holding location before adding the donated book to the catalogue." };
    }

    const school = donation.schoolId ? schools.find(s => s.id === donation.schoolId) : null;
    const isSchoolTarget = donation.targetCollection === "school" && school;
    const donor = users.find(u => u.id === donation.donorId);

    // Check if an existing school title with matching title + author already exists so we add a physical copy cleanly
    let book = isSchoolTarget
      ? books.find(
          b => b.sourceType === "school" &&
            b.schoolId === school.id &&
            b.title.toLowerCase() === donation.title.toLowerCase() &&
            b.author.toLowerCase() === donation.author.toLowerCase()
        )
      : null;

    if (!book) {
      book = {
        id: makeId(),
        ownerId: isSchoolTarget ? (school.adminUserId || req.user.id) : donation.donorId,
        schoolId: isSchoolTarget ? school.id : null,
        title: donation.title,
        author: donation.author,
        category: donation.category,
        isbn: donation.isbn || "",
        description: donation.description || "",
        publishedYear: null,
        pages: null,
        coverTone: "sky",
        sourceType: isSchoolTarget ? "school" : "community",
        isDemo: Boolean(donation.isDemo),
        createdAt: now,
        updatedAt: now
      };
      books.unshift(book);
    }

    const existingCopiesForBook = copies.filter(c => c.bookId === book.id).length;
    const copyCode = `${generateCopyCode(isSchoolTarget ? "DON-SCH" : "DON-COM")}-C${existingCopiesForBook + 1}`;
    createdCopy = {
      id: makeId(),
      copyCode,
      bookId: book.id,
      ownerType: isSchoolTarget ? "school" : "community",
      ownerId: isSchoolTarget ? (school.adminUserId || req.user.id) : donation.donorId,
      schoolId: isSchoolTarget ? school.id : null,
      holdingLibrary: isSchoolTarget
        ? `${school.libraryName}, ${school.name}`
        : formatGeneralLocation(donor?.city, donor?.locality),
      shelfLocation: isSchoolTarget ? (shelfLocation || "Donated Shelf · Section A") : "",
      city: isSchoolTarget ? school.city : (donor?.city || ""),
      locality: isSchoolTarget ? school.locality : (donor?.locality || ""),
      preferredHandoverLocation: isSchoolTarget
        ? `${school.libraryName} Circulation Desk`
        : (donor?.preferredHandoverLocation || "Community Handover Spot"),
      condition: donation.condition || "Good",
      sharingOptions: isSchoolTarget ? ["borrow"] : ["borrow", "donate"],
      exchangeable: false,
      status: "available",
      currentHolderId: isSchoolTarget ? (school.adminUserId || req.user.id) : donation.donorId,
      activeBorrowingId: null,
      activeExchangeId: null,
      donationId: donation.id,
      donatedById: donation.donorId,
      isDemo: Boolean(donation.isDemo),
      createdAt: now,
      updatedAt: now
    };
    copies.unshift(createdCopy);

    donation.status = "added_to_catalogue";
    donation.custodyConfirmed = true;
    donation.shelfLocation = createdCopy.shelfLocation;
    donation.reviewedBy = donation.reviewedBy || req.user.id;
    donation.reviewedAt = donation.reviewedAt || now;
    donation.reviewNotes = reviewNotes || donation.reviewNotes || `Physical custody confirmed; added as copy ${copyCode}.`;
    donation.catalogueBookId = book.id;
    donation.catalogueCopyId = createdCopy.id;
    donation.updatedAt = now;

    writeCollection("books", books);
    writeCollection("copies", copies);
    writeCollection("donations", donations);

    createdBook = book;
    logActivity({
      actor: req.user,
      action: "donation.added_to_catalogue",
      entityType: "donation",
      entityId: donation.id,
      summary: `${req.user.name} confirmed physical custody and catalogued donated copy ${copyCode} of "${donation.title}".`
    });
    createNotification({
      userId: donation.donorId,
      type: "success",
      title: "Donation Added to Catalogue",
      message: `Thank you! "${donation.title}" (${copyCode}) is now available in ${createdCopy.holdingLibrary}.`,
      linkView: "donations"
    });

    return { donation, book: createdBook, copy: createdCopy };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
