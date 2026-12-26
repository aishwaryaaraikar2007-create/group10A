const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireAdmin } = require("../middleware/auth");
const { clean, isBorrowingOverdue, getDaysOverdue, ageGroupLabel, paymentMethodLabel } = require("../utils/helpers");

const router = express.Router();

router.get("/notifications", requireLogin, (req, res) => {
  const notifications = readCollection("notifications");
  const mine = notifications.filter(n => n.userId === req.user.id).slice(0, 40);
  const unreadCount = mine.filter(n => !n.read).length;
  res.json({ notifications: mine, unreadCount });
});

router.patch("/notifications/read-all", requireLogin, async (req, res) => {
  await withWriteLock(() => {
    const notifications = readCollection("notifications");
    let changed = false;
    notifications.forEach(n => {
      if (n.userId === req.user.id && !n.read) {
        n.read = true;
        changed = true;
      }
    });
    if (changed) writeCollection("notifications", notifications);
  });
  res.json({ message: "All notifications marked as read." });
});

router.get("/activity", requireAdmin, (req, res) => {
  const logs = readCollection("activityLogs");
  const entityType = clean(req.query.entityType, 30);
  const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
  const filtered = entityType ? logs.filter(l => l.entityType === entityType) : logs;
  res.json({ logs: filtered.slice(0, limit) });
});

router.get("/reports/:type", requireAdmin, (req, res) => {
  const type = clean(req.params.type, 30);
  const users = readCollection("users");
  const books = readCollection("books");
  const copies = readCollection("copies");
  const donations = readCollection("donations");
  const borrowings = readCollection("borrowings");
  const exchanges = readCollection("exchanges");

  const usersMap = new Map(users.map(u => [u.id, u]));
  const booksMap = new Map(books.map(b => [b.id, b]));
  const now = new Date();

  if (type === "donations") {
    const rows = donations.map(d => ({
      id: d.id,
      title: d.title,
      author: d.author,
      category: d.category,
      isbn: d.isbn || "",
      condition: d.condition,
      donorName: usersMap.get(d.donorId)?.name || d.donorName || "Member",
      collection: d.holdingLibrary || d.targetCollection,
      custodyConfirmed: d.custodyConfirmed ? "Yes" : "No",
      status: d.status,
      submittedAt: d.createdAt,
      reviewedAt: d.reviewedAt || "",
      reviewNotes: d.reviewNotes || ""
    }));
    return res.json({
      title: "Book Donations Report",
      summary: {
        totalSubmissions: rows.length,
        approvedAndCatalogued: donations.filter(d => d.status === "approved" || d.status === "added_to_catalogue").length,
        pendingReview: donations.filter(d => d.status === "submitted" || d.status === "pending_approval").length,
        rejected: donations.filter(d => d.status === "rejected").length
      },
      rows
    });
  }

  if (type === "borrowing") {
    const rows = borrowings.map(br => ({
      id: br.id,
      copyCode: br.copyCode || "",
      bookTitle: booksMap.get(br.bookId)?.title || br.bookTitle,
      source: br.sourceType === "school" ? "Public Library" : "Community",
      borrowerName: usersMap.get(br.borrowerId)?.name || br.borrowerName || "Member",
      ownerName: usersMap.get(br.ownerId)?.name || "Library",
      status: br.status,
      requestedAt: br.createdAt,
      borrowedAt: br.borrowedAt || "",
      dueDate: br.dueDate || "",
      overdue: isBorrowingOverdue(br, now) ? `Yes (${getDaysOverdue(br, now)}d)` : "No"
    }));
    return res.json({
      title: "Borrowing Transactions Report",
      summary: {
        totalTransactions: rows.length,
        activeLoans: borrowings.filter(br => br.status === "borrowed" || br.status === "return_requested").length,
        pendingRequests: borrowings.filter(br => br.status === "requested").length,
        overdueCount: borrowings.filter(br => isBorrowingOverdue(br, now)).length
      },
      rows
    });
  }

  if (type === "returns") {
    const rows = borrowings
      .filter(br => br.status === "returned" || br.status === "return_requested" || isBorrowingOverdue(br, now))
      .map(br => ({
        id: br.id,
        copyCode: br.copyCode || "",
        bookTitle: booksMap.get(br.bookId)?.title || br.bookTitle,
        borrowerName: usersMap.get(br.borrowerId)?.name || br.borrowerName || "Member",
        status: br.status,
        borrowedAt: br.borrowedAt || "",
        dueDate: br.dueDate || "",
        returnedAt: br.returnedAt || "",
        returnCondition: br.returnCondition || "",
        overdue: isBorrowingOverdue(br, now) ? `Yes (${getDaysOverdue(br, now)}d)` : "No"
      }));
    return res.json({
      title: "Returns & Overdue Report",
      summary: {
        completedReturns: borrowings.filter(br => br.status === "returned").length,
        pendingReturnConfirmations: borrowings.filter(br => br.status === "return_requested").length,
        overdueActiveLoans: borrowings.filter(br => isBorrowingOverdue(br, now)).length
      },
      rows
    });
  }

  if (type === "exchanges") {
    const rows = exchanges.map(ex => ({
      id: ex.id,
      offeredCopy: `${ex.offeredBookTitle} (${ex.offeredCopyCode || ""})`,
      requestedCopy: `${ex.targetBookTitle} (${ex.targetCopyCode || ""})`,
      requesterName: usersMap.get(ex.requesterId)?.name || ex.requesterName || "Member",
      ownerName: usersMap.get(ex.ownerId)?.name || ex.ownerName || "Member",
      status: ex.status,
      createdAt: ex.createdAt,
      completedAt: ex.completedAt || ""
    }));
    return res.json({
      title: "Member Book Exchange Report",
      summary: {
        totalProposals: rows.length,
        completedExchanges: exchanges.filter(ex => ex.status === "completed").length,
        activeInProgress: exchanges.filter(ex => ex.status === "requested" || ex.status === "accepted").length,
        rejectedOrCancelled: exchanges.filter(ex => ex.status === "rejected" || ex.status === "cancelled").length
      },
      rows
    });
  }

  if (type === "inventory") {
    const rows = copies.map(c => {
      const book = booksMap.get(c.bookId);
      return {
        copyCode: c.copyCode,
        bookTitle: book?.title || "Book",
        author: book?.author || "",
        category: book?.category || "",
        source: c.ownerType === "school" ? "Public Library" : "Community",
        holdingLibrary: c.holdingLibrary || "",
        shelfLocation: c.shelfLocation || "Community Handover",
        condition: c.condition,
        status: c.status,
        currentHolder: usersMap.get(c.currentHolderId)?.name || "Library"
      };
    });
    return res.json({
      title: "Physical Copy Inventory Report",
      summary: {
        totalCopies: rows.length,
        availableCopies: copies.filter(c => c.status === "available").length,
        libraryCopies: copies.filter(c => c.ownerType === "school").length,
        communityCopies: copies.filter(c => c.ownerType === "community").length
      },
      rows
    });
  }

  if (type === "memberships") {
    const memberships = readCollection("memberships");
    const rows = memberships.map(m => ({
      demoReference: m.demoReference,
      memberName: m.memberName,
      libraryName: m.libraryName,
      ageGroup: ageGroupLabel(m.ageGroup),
      guardianVerified: m.ageGroup === "school_student" ? (m.guardianVerified ? "Yes" : "Pending") : "N/A",
      feeLabel: "Fee as per library rules.",
      paymentMethod: paymentMethodLabel(m.paymentMethod),
      paymentLabel: "DEMO PAYMENT",
      verificationStatus: m.verificationStatus,
      membershipStatus: m.membershipStatus,
      submittedAt: m.createdAt
    }));
    return res.json({
      title: "Library Membership (DEMO PAYMENT) Report",
      summary: {
        totalRecords: rows.length,
        verifiedActive: memberships.filter(m => m.membershipStatus === "active").length,
        pendingVerification: memberships.filter(m => m.verificationStatus === "pending_verification").length,
        rejected: memberships.filter(m => m.verificationStatus === "rejected").length
      },
      rows
    });
  }

  return res.status(400).json({ error: "Unknown report type." });
});

module.exports = router;
