const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin } = require("../middleware/auth");
const {
  BOOK_CONDITIONS,
  DELIVERY_OPTIONS,
  DELIVERY_STATUSES,
  RETURN_COURIER_PAYERS,
  makeId,
  clean,
  normalizePrice,
  sanitizeDeliveryForViewer,
  isBorrowingActive,
  isBorrowingOverdue,
  getDaysOverdue,
  formatGeneralLocation,
  logActivity,
  createNotification,
  notifyAdmins
} = require("../utils/helpers");

const router = express.Router();

function canApproveOrConfirmBorrowing(user, br) {
  if (!user || !br) return false;
  if (user.role === "admin") return true;
  if (br.sourceType === "community" && br.ownerId === user.id) return true;
  return false;
}

function enrichBorrowing(br, booksMap, copiesMap, usersMap, schoolsMap, viewer, now = new Date()) {
  const book = booksMap.get(br.bookId);
  const copy = copiesMap.get(br.copyId);
  const borrower = usersMap.get(br.borrowerId);
  const owner = usersMap.get(br.ownerId);
  const school = br.schoolId ? schoolsMap.get(br.schoolId) : null;
  const approvedBy = br.approvedBy ? usersMap.get(br.approvedBy) : null;
  const returnConfirmedBy = br.returnConfirmedBy ? usersMap.get(br.returnConfirmedBy) : null;
  const overdue = isBorrowingOverdue(br, now);

  // Privacy rule: only expose exact handover instructions once approved / active / completed to authorized parties
  const isParticipant = viewer.id === br.borrowerId || canApproveOrConfirmBorrowing(viewer, br);
  const canSeeHandover =
    ["approved", "borrowed", "return_requested", "returned"].includes(br.status) &&
    isParticipant;

  return {
    ...br,
    ...sanitizeDeliveryForViewer(br, isParticipant),
    copyCode: br.copyCode || copy?.copyCode || "",
    shelfLocation: copy?.shelfLocation || "",
    holdingLibrary: copy?.holdingLibrary || (school ? school.name : formatGeneralLocation(owner?.city, owner?.locality)),
    generalLocation: br.sourceType === "school"
      ? (school ? `${school.locality}, ${school.city}` : "Shivamogga")
      : formatGeneralLocation(owner?.city, owner?.locality),
    preferredHandoverLocation: copy?.preferredHandoverLocation || owner?.preferredHandoverLocation || "",
    deliveryOptions: copy?.deliveryOptions || (br.sourceType === "school" ? ["mutual_pickup"] : ["mutual_pickup", "courier"]),
    bookTitle: book?.title || br.bookTitle || "Book",
    bookAuthor: book?.author || br.bookAuthor || "",
    bookCategory: book?.category || br.bookCategory || "",
    bookIsbn: book?.isbn || "",
    copyStatus: copy?.status || "removed",
    ownerName: br.sourceType === "school" ? (school?.name || "Public Library") : (owner?.name || "Community Member"),
    borrowerName: borrower?.name || br.borrowerName || "Member",
    borrowerRole: borrower?.role || "member",
    borrowerLocation: borrower ? formatGeneralLocation(borrower.city, borrower.locality) : "",
    borrowerOrganization: "",
    borrowerStudentCode: "",
    approvedByName: approvedBy?.name || null,
    returnConfirmedByName: returnConfirmedBy?.name || null,
    handoverInstructions: canSeeHandover ? (br.handoverInstructions || "") : "",
    ownerContactHint: canSeeHandover && br.sourceType === "community" ? (owner?.phone || owner?.email || "") : "",
    canManage: canApproveOrConfirmBorrowing(viewer, br),
    isBorrower: viewer.id === br.borrowerId,
    isOverdue: overdue,
    daysOverdue: getDaysOverdue(br, now)
  };
}

router.get("/borrowings", requireLogin, (req, res) => {
  const borrowings = readCollection("borrowings");
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");
  const schools = readCollection("schools");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const copiesMap = new Map(copies.map(c => [c.id, c]));
  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const now = new Date();

  const statusFilter = clean(req.query.status, 30);
  const scope = clean(req.query.scope, 30); // "mine" | "incoming" | "school" | "all"
  const overdueOnly = req.query.overdueOnly === "true";

  let items = borrowings;
  if (req.user.role === "admin") {
    items = borrowings;
  } else {
    items = borrowings.filter(br => br.borrowerId === req.user.id || br.ownerId === req.user.id);
  }

  if (scope === "mine") {
    items = items.filter(br => br.borrowerId === req.user.id);
  } else if (scope === "incoming") {
    items = items.filter(br => canApproveOrConfirmBorrowing(req.user, br) && br.borrowerId !== req.user.id);
  } else if (scope === "school" || scope === "library") {
    items = items.filter(br => br.sourceType === "school");
  } else if (scope === "community") {
    items = items.filter(br => br.sourceType === "community");
  }

  if (statusFilter) {
    items = items.filter(br => br.status === statusFilter);
  }

  let enriched = items.map(br => enrichBorrowing(br, booksMap, copiesMap, usersMap, schoolsMap, req.user, now));
  if (overdueOnly) {
    enriched = enriched.filter(br => br.isOverdue);
  }

  res.json({ borrowings: enriched });
});

// Request to borrow a specific physical copy (or first available copy of a title)
router.post("/borrowings", requireLogin, async (req, res) => {
  const bookId = clean(req.body.bookId, 80);
  const requestedCopyId = clean(req.body.copyId, 80);
  const requestedDays = Math.min(30, Math.max(3, Number(req.body.requestedDays) || 14));
  const notes = clean(req.body.notes, 300);

  if (!bookId && !requestedCopyId) {
    return res.status(400).json({ error: "Select a book copy to request borrowing." });
  }

  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const copies = readCollection("copies");
    const borrowings = readCollection("borrowings");
    const schools = readCollection("schools");

    let copy = requestedCopyId ? copies.find(c => c.id === requestedCopyId) : null;
    if (!copy && bookId) {
      copy = copies.find(c => c.bookId === bookId && c.status === "available") || copies.find(c => c.bookId === bookId);
    }
    if (!copy) return { status: 404, error: "Physical book copy not found." };

    const book = books.find(b => b.id === copy.bookId);
    if (!book) return { status: 404, error: "Book title not found." };

    if (copy.status !== "available") {
      return { status: 400, error: "This physical copy is currently unavailable for borrowing." };
    }
    if (copy.sharingOptions && !copy.sharingOptions.includes("borrow")) {
      return { status: 400, error: "The owner has not enabled borrowing for this copy." };
    }
    if (copy.ownerType === "community" && copy.ownerId === req.user.id) {
      return { status: 400, error: "You cannot borrow your own listed book." };
    }

    // Apply public library max loan days rule
    let effectiveDays = requestedDays;
    if (copy.ownerType === "school" && copy.schoolId) {
      const school = schools.find(s => s.id === copy.schoolId);
      if (school?.borrowingRules?.maxLoanDays) {
        effectiveDays = Math.min(requestedDays, school.borrowingRules.maxLoanDays || 14);
      }
    }

    const alreadyActiveForCopy = borrowings.some(
      br => br.copyId === copy.id && (isBorrowingActive(br) || br.status === "approved")
    );
    if (alreadyActiveForCopy) {
      return { status: 409, error: "This physical copy is already reserved or currently borrowed." };
    }

    const duplicateByUser = borrowings.some(
      br => br.copyId === copy.id && br.borrowerId === req.user.id && br.status === "requested"
    );
    if (duplicateByUser) {
      return { status: 409, error: "You already have a pending borrowing request for this copy." };
    }

    const now = new Date().toISOString();
    const borrowing = {
      id: makeId(),
      bookId: book.id,
      copyId: copy.id,
      copyCode: copy.copyCode,
      bookTitle: book.title,
      bookAuthor: book.author,
      bookCategory: book.category,
      sourceType: copy.ownerType,
      schoolId: copy.schoolId || null,
      ownerId: copy.ownerId,
      borrowerId: req.user.id,
      borrowerName: req.user.name,
      requestedDays: effectiveDays,
      notes,
      handoverInstructions: "",
      handoverConfirmedAt: null,
      status: "requested",
      approvedBy: null,
      approvedAt: null,
      adminNotes: "",
      borrowedAt: null,
      dueDate: null,
      returnRequestedAt: null,
      returnNotes: "",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      deliveryMethod: "",
      deliveryStatus: "arrangement_pending",
      courierCharge: 0,
      courierChargeAgreed: false,
      deliveryAddressPrivate: "",
      deliveryNotes: "",
      returnArrangement: "",
      returnCourierPaidBy: "borrower",
      dispatchedAt: null,
      deliveredAt: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };

    borrowings.unshift(borrowing);
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.requested",
      entityType: "borrowing",
      entityId: borrowing.id,
      summary: `${req.user.name} requested to borrow "${book.title}" (Copy ${copy.copyCode}).`
    });

    if (copy.ownerType === "community" && copy.ownerId) {
      createNotification({
        userId: copy.ownerId,
        type: "info",
        title: "Incoming Borrow Request",
        message: `${req.user.name} requested to borrow your copy of "${book.title}" (${copy.copyCode}).`,
        linkView: "incoming-requests"
      });
    }
    notifyAdmins({
      type: "info",
      title: copy.ownerType === "school" ? "New Public Library Borrow Request" : "New Community Borrow Request",
      message: `${req.user.name} requested "${book.title}" (${copy.copyCode}).`,
      linkView: "admin-borrowing"
    });

    return { borrowing };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

// Approve / issue (confirm physical handover) — allowed for Book Owner, School Admin (school copy), or Platform Admin
router.patch("/borrowings/:id/approve", requireLogin, async (req, res) => {
  const action = clean(req.body.action, 30) || "approve_and_issue";
  const adminNotes = clean(req.body.adminNotes, 300);
  const handoverInstructions = clean(req.body.handoverInstructions, 300);
  const borrowDateInput = clean(req.body.borrowDate, 40);
  const dueDateInput = clean(req.body.dueDate, 40);

  if (!["approve", "issue", "approve_and_issue"].includes(action)) {
    return res.status(400).json({ error: "Invalid borrowing action." });
  }

  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const copies = readCollection("copies");
    const schools = readCollection("schools");

    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing request not found." };
    if (!canApproveOrConfirmBorrowing(req.user, br)) {
      return { status: 403, error: "Only the book owner or Admin can approve this request." };
    }

    const copy = copies.find(c => c.id === br.copyId);
    if (!copy) return { status: 404, error: "Physical book copy no longer exists." };

    const now = new Date();
    const nowIso = now.toISOString();

    const defaultHandover = copy.ownerType === "school"
      ? `Collect at ${copy.preferredHandoverLocation || "Public Library Counter"} (${copy.shelfLocation || "Main Desk"}).`
      : `Meet at ${copy.preferredHandoverLocation || "agreed public handover location"} in ${formatGeneralLocation(copy.city, copy.locality)}.`;

    if (action === "approve") {
      if (br.status !== "requested") {
        return { status: 400, error: "Only requested loans can be approved." };
      }
      if (copy.status !== "available") {
        return { status: 409, error: "This physical copy is no longer available." };
      }
      br.status = "approved";
      br.approvedBy = req.user.id;
      br.approvedAt = nowIso;
      br.adminNotes = adminNotes || "Approved—ready for physical handover.";
      br.handoverInstructions = handoverInstructions || defaultHandover;
      br.updatedAt = nowIso;

      // Auto-reject competing pending requests for this exact physical copy
      borrowings.forEach(other => {
        if (other.id !== br.id && other.copyId === br.copyId && other.status === "requested") {
          other.status = "rejected";
          other.adminNotes = "Another request for this copy was approved first.";
          other.updatedAt = nowIso;
        }
      });

      writeCollection("borrowings", borrowings);
      logActivity({
        actor: req.user,
        action: "borrowing.approved",
        entityType: "borrowing",
        entityId: br.id,
        summary: `${req.user.name} approved ${br.borrowerName}'s borrow request for "${br.bookTitle}" (${br.copyCode}).`
      });
      createNotification({
        userId: br.borrowerId,
        type: "success",
        title: "Borrow Request Approved",
        message: `Your request for "${br.bookTitle}" (${br.copyCode}) was approved! Handover details are now unlocked.`,
        linkView: "borrowing"
      });
      return { borrowing: br };
    }

    // issue or approve_and_issue -> confirms physical handover & marks copy borrowed
    if (action === "issue" && br.status !== "approved") {
      return { status: 400, error: "Approve the request before confirming handover." };
    }
    if (action === "approve_and_issue" && !["requested", "approved"].includes(br.status)) {
      return { status: 400, error: "This request cannot be issued in its current state." };
    }
    if (copy.status !== "available") {
      return { status: 409, error: "This physical copy is not currently available." };
    }

    const borrowedAtDate = borrowDateInput ? new Date(borrowDateInput) : now;
    if (Number.isNaN(borrowedAtDate.getTime())) {
      return { status: 400, error: "Provide a valid borrow date." };
    }

    let maxDays = br.requestedDays || 14;
    if (copy.ownerType === "school" && copy.schoolId) {
      const school = schools.find(s => s.id === copy.schoolId);
      if (school?.borrowingRules?.maxLoanDays) {
        maxDays = Math.min(maxDays, school.borrowingRules.maxLoanDays);
      }
    }

    const dueDateObj = dueDateInput
      ? new Date(dueDateInput)
      : new Date(borrowedAtDate.getTime() + maxDays * 86400000);
    if (Number.isNaN(dueDateObj.getTime()) || dueDateObj.getTime() <= borrowedAtDate.getTime()) {
      return { status: 400, error: "Due date must be after the borrow date." };
    }

    br.status = "borrowed";
    br.approvedBy = br.approvedBy || req.user.id;
    br.approvedAt = br.approvedAt || nowIso;
    br.borrowedAt = borrowedAtDate.toISOString();
    br.handoverConfirmedAt = nowIso;
    br.dueDate = dueDateObj.toISOString();
    br.adminNotes = adminNotes || br.adminNotes || "Physical handover confirmed.";
    br.handoverInstructions = handoverInstructions || br.handoverInstructions || defaultHandover;
    br.updatedAt = nowIso;

    // Ownership stays intact; only current holder & status update!
    copy.status = "borrowed";
    copy.currentHolderId = br.borrowerId;
    copy.activeBorrowingId = br.id;
    copy.updatedAt = nowIso;

    borrowings.forEach(other => {
      if (other.id !== br.id && other.copyId === br.copyId && other.status === "requested") {
        other.status = "rejected";
        other.adminNotes = "This physical copy was issued to another reader.";
        other.updatedAt = nowIso;
        createNotification({
          userId: other.borrowerId,
          type: "info",
          title: "Borrow Request Closed",
          message: `Copy ${br.copyCode} of "${br.bookTitle}" was issued to another member.`,
          linkView: "borrowing"
        });
      }
    });

    writeCollection("copies", copies);
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.issued",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} confirmed physical handover of "${br.bookTitle}" (${br.copyCode}) to ${br.borrowerName} (due ${dueDateObj.toISOString().slice(0, 10)}).`
    });
    createNotification({
      userId: br.borrowerId,
      type: "success",
      title: "Book Handover Confirmed",
      message: `"${br.bookTitle}" (${br.copyCode}) is now borrowed under your account. Due ${dueDateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`,
      linkView: "borrowing"
    });

    return { borrowing: br, copy };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/borrowings/:id/reject", requireLogin, async (req, res) => {
  const adminNotes = clean(req.body.adminNotes, 300);

  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing request not found." };
    if (!canApproveOrConfirmBorrowing(req.user, br)) {
      return { status: 403, error: "You do not have permission to reject this request." };
    }
    if (!["requested", "approved"].includes(br.status)) {
      return { status: 400, error: "Only pending or approved (not yet handed over) requests can be rejected." };
    }

    br.status = "rejected";
    br.approvedBy = req.user.id;
    br.approvedAt = new Date().toISOString();
    br.adminNotes = adminNotes || "Borrow request declined.";
    br.updatedAt = new Date().toISOString();
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.rejected",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} declined ${br.borrowerName}'s borrow request for "${br.bookTitle}" (${br.copyCode}).`
    });
    createNotification({
      userId: br.borrowerId,
      type: "warning",
      title: "Borrow Request Declined",
      message: `Your request for "${br.bookTitle}" (${br.copyCode}) was declined.${adminNotes ? ` Note: ${adminNotes}` : ""}`,
      linkView: "borrowing"
    });
    return { borrowing: br };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/borrowings/:id/cancel", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing request not found." };
    if (br.borrowerId !== req.user.id && req.user.role !== "admin") {
      return { status: 403, error: "You can only cancel your own borrowing requests." };
    }
    if (!["requested", "approved"].includes(br.status)) {
      return { status: 400, error: "Only pending or unissued requests can be cancelled." };
    }

    br.status = "cancelled";
    br.updatedAt = new Date().toISOString();
    writeCollection("borrowings", borrowings);
    logActivity({
      actor: req.user,
      action: "borrowing.cancelled",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} cancelled their borrowing request for "${br.bookTitle}".`
    });
    return { borrowing: br };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Borrower initiates physical return
router.post("/borrowings/:id/return-request", requireLogin, async (req, res) => {
  const returnNotes = clean(req.body.returnNotes, 300);

  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing record not found." };
    if (br.borrowerId !== req.user.id && !canApproveOrConfirmBorrowing(req.user, br)) {
      return { status: 403, error: "You can only initiate returns for books you borrowed." };
    }
    if (br.status !== "borrowed") {
      return { status: 400, error: "Only currently borrowed books can initiate a return." };
    }

    const nowIso = new Date().toISOString();
    br.status = "return_requested";
    br.returnRequestedAt = nowIso;
    br.returnNotes = returnNotes;
    br.updatedAt = nowIso;
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.return_requested",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} initiated return for "${br.bookTitle}" (${br.copyCode}).`
    });

    if (br.sourceType === "community" && br.ownerId) {
      createNotification({
        userId: br.ownerId,
        type: "info",
        title: "Book Return Initiated",
        message: `${br.borrowerName} is ready to return "${br.bookTitle}" (${br.copyCode}). Confirm once received.`,
        linkView: "incoming-requests"
      });
    }
    notifyAdmins({
      type: "info",
      title: "Return Initiated",
      message: `${br.borrowerName} requested return confirmation for "${br.bookTitle}" (${br.copyCode}).`,
      linkView: "admin-borrowing"
    });

    return { borrowing: br };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Owner, School Librarian, or Platform Admin confirms physical return -> restores availability & holder!
router.patch("/borrowings/:id/confirm-return", requireLogin, async (req, res) => {
  const returnCondition = BOOK_CONDITIONS.includes(req.body.returnCondition) ? req.body.returnCondition : "";
  const adminNotes = clean(req.body.adminNotes, 300);

  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const copies = readCollection("copies");

    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing record not found." };
    if (!canApproveOrConfirmBorrowing(req.user, br)) {
      return { status: 403, error: "Only the book owner or Admin can confirm this return." };
    }
    if (!isBorrowingActive(br)) {
      return { status: 400, error: "This book is not currently borrowed." };
    }

    const nowIso = new Date().toISOString();
    br.status = "returned";
    br.returnedAt = nowIso;
    br.returnConfirmedBy = req.user.id;
    br.returnCondition = returnCondition;
    if (adminNotes) br.adminNotes = adminNotes;
    br.updatedAt = nowIso;

    const copy = copies.find(c => c.id === br.copyId);
    if (copy) {
      if (returnCondition) copy.condition = returnCondition;
      copy.currentHolderId = copy.ownerId;
      copy.activeBorrowingId = null;
      if (copy.status === "borrowed") {
        copy.status = "available";
      }
      copy.updatedAt = nowIso;
    }

    writeCollection("copies", copies);
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.returned",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} confirmed physical return of "${br.bookTitle}" (${br.copyCode}) from ${br.borrowerName}; copy is now available.`
    });
    createNotification({
      userId: br.borrowerId,
      type: "success",
      title: "Return Confirmed",
      message: `Your return of "${br.bookTitle}" (${br.copyCode}) has been confirmed. Thank you!`,
      linkView: "borrowing"
    });

    return { borrowing: br, copy };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Update optional courier delivery or mutual pickup arrangement for an accepted community borrowing
router.patch("/borrowings/:id/delivery", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const borrowings = readCollection("borrowings");
    const br = borrowings.find(item => item.id === req.params.id);
    if (!br) return { status: 404, error: "Borrowing record not found." };

    const isParticipant = req.user.id === br.borrowerId || canApproveOrConfirmBorrowing(req.user, br);
    if (!isParticipant) {
      return { status: 403, error: "Only the borrower, owner, or Admin can manage delivery details." };
    }
    if (br.sourceType !== "community") {
      return { status: 400, error: "Public library books are collected directly from the library counter." };
    }
    if (!["approved", "borrowed", "return_requested"].includes(br.status)) {
      return { status: 400, error: "Delivery arrangement is available after a borrow request is accepted." };
    }

    const now = new Date().toISOString();
    if (req.body.deliveryMethod !== undefined) {
      const m = clean(req.body.deliveryMethod, 30);
      if (m && !DELIVERY_OPTIONS.includes(m)) {
        return { status: 400, error: "Select Mutual Pickup or Courier Delivery." };
      }
      br.deliveryMethod = m;
    }
    if (req.body.courierCharge !== undefined) {
      br.courierCharge = normalizePrice(req.body.courierCharge);
    }
    if (typeof req.body.courierChargeAgreed === "boolean") {
      br.courierChargeAgreed = req.body.courierChargeAgreed;
    }
    if (req.body.deliveryAddressPrivate !== undefined) {
      br.deliveryAddressPrivate = clean(req.body.deliveryAddressPrivate, 260);
    }
    if (req.body.deliveryNotes !== undefined) {
      br.deliveryNotes = clean(req.body.deliveryNotes, 260);
    }
    if (req.body.returnArrangement !== undefined) {
      br.returnArrangement = clean(req.body.returnArrangement, 260);
    }
    if (req.body.returnCourierPaidBy !== undefined) {
      const payer = clean(req.body.returnCourierPaidBy, 30);
      if (!RETURN_COURIER_PAYERS.includes(payer)) {
        return { status: 400, error: "Select who pays the return courier charge." };
      }
      br.returnCourierPaidBy = payer;
    }
    if (req.body.deliveryStatus !== undefined) {
      const nextStatus = clean(req.body.deliveryStatus, 30);
      if (!DELIVERY_STATUSES.includes(nextStatus)) {
        return { status: 400, error: "Select a valid delivery status." };
      }
      br.deliveryStatus = nextStatus;
      if (nextStatus === "dispatched" && !br.dispatchedAt) br.dispatchedAt = now;
      if (nextStatus === "delivered" && !br.deliveredAt) br.deliveredAt = now;
    }

    br.updatedAt = now;
    writeCollection("borrowings", borrowings);

    logActivity({
      actor: req.user,
      action: "borrowing.delivery_updated",
      entityType: "borrowing",
      entityId: br.id,
      summary: `${req.user.name} updated delivery details for "${br.bookTitle}" (${br.deliveryMethod || "pending"}, ${br.deliveryStatus}).`
    });
    const otherUserId = req.user.id === br.borrowerId ? br.ownerId : br.borrowerId;
    if (otherUserId && otherUserId !== req.user.id) {
      createNotification({
        userId: otherUserId,
        type: "info",
        title: "Borrowing Delivery Updated",
        message: `${req.user.name} updated delivery status for "${br.bookTitle}".`,
        linkView: otherUserId === br.borrowerId ? "borrowing" : "incoming-requests"
      });
    }

    return { borrowing: { ...br, ...sanitizeDeliveryForViewer(br, true) } };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
