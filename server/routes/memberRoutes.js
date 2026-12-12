const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireAdmin } = require("../middleware/auth");
const {
  USER_ROLES,
  clean,
  publicUser,
  formatGeneralLocation,
  isBorrowingActive,
  logActivity
} = require("../utils/helpers");

const router = express.Router();

router.get("/profile", requireLogin, (req, res) => {
  const copies = readCollection("copies");
  const books = readCollection("books");
  const donations = readCollection("donations");
  const borrowings = readCollection("borrowings");
  const exchanges = readCollection("exchanges");
  const activityLogs = readCollection("activityLogs");
  const schools = readCollection("schools");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const school = req.user.schoolId ? schools.find(s => s.id === req.user.schoolId) : null;

  const myCopies = copies.filter(c => c.ownerType === "community" && c.ownerId === req.user.id);
  const myBorrowings = borrowings.filter(br => br.borrowerId === req.user.id || br.ownerId === req.user.id);
  const myDonations = donations.filter(d => d.donorId === req.user.id);
  const myExchanges = exchanges.filter(ex => ex.requesterId === req.user.id || ex.ownerId === req.user.id);
  const myActivity = activityLogs.filter(a => a.actorId === req.user.id).slice(0, 30);

  res.json({
    user: publicUser(req.user, true),
    school,
    summary: {
      booksListed: myCopies.length,
      availableListed: myCopies.filter(c => c.status === "available").length,
      activeLoans: borrowings.filter(br => br.borrowerId === req.user.id && isBorrowingActive(br)).length,
      totalBorrowings: myBorrowings.length,
      donationsSubmitted: myDonations.length,
      approvedDonations: myDonations.filter(d => d.status === "approved" || d.status === "added_to_catalogue").length,
      completedExchanges: myExchanges.filter(ex => ex.status === "completed").length
    },
    history: {
      borrowings: myBorrowings.slice(0, 15).map(br => ({
        id: br.id,
        bookTitle: booksMap.get(br.bookId)?.title || br.bookTitle,
        copyCode: br.copyCode || "",
        role: br.borrowerId === req.user.id ? "Borrower" : "Book Owner",
        status: br.status,
        borrowedAt: br.borrowedAt,
        dueDate: br.dueDate,
        returnedAt: br.returnedAt,
        createdAt: br.createdAt
      })),
      donations: myDonations.slice(0, 15),
      exchanges: myExchanges.slice(0, 15),
      activity: myActivity
    }
  });
});

router.patch("/profile", requireLogin, async (req, res) => {
  const name = clean(req.body.name, 60);
  const city = clean(req.body.city, 60);
  const locality = clean(req.body.locality, 80);
  const preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120);
  const phone = clean(req.body.phone, 30);
  const bio = clean(req.body.bio, 260);

  if (!name) {
    return res.status(400).json({ error: "Your name cannot be empty." });
  }

  const result = await withWriteLock(() => {
    const users = readCollection("users");
    const copies = readCollection("copies");
    const user = users.find(u => u.id === req.user.id);
    if (!user) return { status: 404, error: "User not found." };

    user.name = name;
    user.city = city;
    user.locality = locality;
    user.preferredHandoverLocation = preferredHandoverLocation;
    user.phone = phone;
    user.bio = bio;
    writeCollection("users", users);

    // Keep user's owned community copies synced with updated general locality & preferred handover spot
    let copiesChanged = false;
    copies.forEach(c => {
      if (c.ownerType === "community" && c.ownerId === user.id) {
        c.city = city;
        c.locality = locality;
        c.holdingLibrary = formatGeneralLocation(city, locality);
        if (preferredHandoverLocation) c.preferredHandoverLocation = preferredHandoverLocation;
        copiesChanged = true;
      }
    });
    if (copiesChanged) writeCollection("copies", copies);

    logActivity({
      actor: user,
      action: "profile.updated",
      entityType: "member",
      entityId: user.id,
      summary: `${user.name} updated their profile and community handover preferences.`
    });
    return { user: publicUser(user, true) };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Admin: list all members, students, school admins & platform admins
router.get("/members", requireAdmin, (req, res) => {
  const users = readCollection("users");
  const copies = readCollection("copies");
  const borrowings = readCollection("borrowings");
  const donations = readCollection("donations");
  const exchanges = readCollection("exchanges");
  const schools = readCollection("schools");
  const schoolsMap = new Map(schools.map(s => [s.id, s]));

  const roleFilter = clean(req.query.role, 30);
  const search = clean(req.query.search, 100).toLowerCase();

  let list = users.map(u => {
    const school = u.schoolId ? schoolsMap.get(u.schoolId) : null;
    return {
      ...publicUser(u, true),
      schoolName: school?.name || u.organizationName || "",
      stats: {
        booksListed: copies.filter(c => c.ownerType === "community" && c.ownerId === u.id).length,
        activeLoans: borrowings.filter(br => br.borrowerId === u.id && isBorrowingActive(br)).length,
        donations: donations.filter(d => d.donorId === u.id).length,
        completedExchanges: exchanges.filter(
          ex => (ex.requesterId === u.id || ex.ownerId === u.id) && ex.status === "completed"
        ).length
      }
    };
  });

  if (roleFilter) list = list.filter(u => u.role === roleFilter);
  if (search) {
    list = list.filter(u =>
      u.name.toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      (u.generalLocation || "").toLowerCase().includes(search) ||
      (u.schoolName || "").toLowerCase().includes(search)
    );
  }

  res.json({ members: list });
});

router.patch("/members/:id", requireAdmin, async (req, res) => {
  const nextRole = req.body.role;
  const nextStatus = req.body.status;

  const result = await withWriteLock(() => {
    const users = readCollection("users");
    const target = users.find(u => u.id === req.params.id);
    if (!target) return { status: 404, error: "Member not found." };

    const activeAdmins = users.filter(u => u.role === "admin" && u.status !== "suspended");
    if (
      target.role === "admin" &&
      activeAdmins.length <= 1 &&
      ((nextRole && nextRole !== "admin") || nextStatus === "suspended")
    ) {
      return { status: 400, error: "At least one active platform administrator account is required." };
    }

    if (nextRole && USER_ROLES.includes(nextRole)) target.role = nextRole;
    if (nextStatus && ["active", "suspended"].includes(nextStatus)) target.status = nextStatus;

    writeCollection("users", users);
    logActivity({
      actor: req.user,
      action: "member.updated",
      entityType: "member",
      entityId: target.id,
      summary: `${req.user.name} updated ${target.name} (role: ${target.role}, status: ${target.status}).`
    });
    return { member: publicUser(target, true) };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
