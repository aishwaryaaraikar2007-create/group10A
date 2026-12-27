const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin } = require("../middleware/auth");
const {
  DELIVERY_OPTIONS,
  DELIVERY_STATUSES,
  EXCHANGE_CHARGE_SPLITS,
  makeId,
  clean,
  normalizePrice,
  sanitizeDeliveryForViewer,
  formatGeneralLocation,
  logActivity,
  createNotification,
  enrichCopy
} = require("../utils/helpers");

const router = express.Router();

function enrichExchange(ex, booksMap, copiesMap, usersMap, viewer) {
  const targetBook = booksMap.get(ex.targetBookId);
  const offeredBook = booksMap.get(ex.offeredBookId);
  const targetCopy = copiesMap.get(ex.targetCopyId);
  const offeredCopy = copiesMap.get(ex.offeredCopyId);
  const requester = usersMap.get(ex.requesterId);
  const owner = usersMap.get(ex.ownerId);

  const isParticipant = viewer.id === ex.requesterId || viewer.id === ex.ownerId || viewer.role === "admin";
  const canSeeHandover = ["accepted", "completed"].includes(ex.status) && isParticipant;

  return {
    ...ex,
    ...sanitizeDeliveryForViewer(ex, isParticipant),
    targetCopyCode: ex.targetCopyCode || targetCopy?.copyCode || "",
    offeredCopyCode: ex.offeredCopyCode || offeredCopy?.copyCode || "",
    targetBookTitle: targetBook?.title || ex.targetBookTitle || "Book",
    targetBookAuthor: targetBook?.author || "",
    targetBookCategory: targetBook?.category || "",
    targetBookCondition: targetCopy?.condition || "",
    targetLocation: targetCopy ? formatGeneralLocation(targetCopy.city, targetCopy.locality) : formatGeneralLocation(owner?.city, owner?.locality),
    offeredBookTitle: offeredBook?.title || ex.offeredBookTitle || "Book",
    offeredBookAuthor: offeredBook?.author || "",
    offeredBookCategory: offeredBook?.category || "",
    offeredBookCondition: offeredCopy?.condition || "",
    offeredLocation: offeredCopy ? formatGeneralLocation(offeredCopy.city, offeredCopy.locality) : formatGeneralLocation(requester?.city, requester?.locality),
    requesterName: requester?.name || ex.requesterName || "Member",
    requesterLocation: formatGeneralLocation(requester?.city, requester?.locality),
    ownerName: owner?.name || ex.ownerName || "Member",
    ownerLocation: formatGeneralLocation(owner?.city, owner?.locality),
    handoverInstructions: canSeeHandover ? (ex.handoverInstructions || "") : "",
    counterpartyContact: canSeeHandover
      ? (viewer.id === ex.requesterId ? (owner?.phone || owner?.email || "") : (requester?.phone || requester?.email || ""))
      : "",
    direction: ex.requesterId === viewer.id
      ? "outgoing"
      : ex.ownerId === viewer.id
        ? "incoming"
        : "admin_view"
  };
}

router.get("/exchanges/listings", requireLogin, (req, res) => {
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");
  const schools = readCollection("schools");
  const borrowings = readCollection("borrowings");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const borrowingsMap = new Map(borrowings.map(br => [br.id, br]));

  const communityCopies = copies
    .filter(c => c.ownerType === "community")
    .map(c => enrichCopy(c, booksMap.get(c.bookId), usersMap, schoolsMap, borrowingsMap));

  res.json({
    otherListings: communityCopies.filter(c => c.exchangeable && c.status === "available" && c.ownerId !== req.user.id),
    myListings: communityCopies.filter(c => c.ownerId === req.user.id)
  });
});

router.get("/exchanges", requireLogin, (req, res) => {
  const exchanges = readCollection("exchanges");
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const copiesMap = new Map(copies.map(c => [c.id, c]));
  const usersMap = new Map(users.map(u => [u.id, u]));

  const statusFilter = clean(req.query.status, 30);
  let list = req.user.role === "admin"
    ? exchanges
    : exchanges.filter(ex => ex.requesterId === req.user.id || ex.ownerId === req.user.id);

  if (statusFilter) {
    list = list.filter(ex => ex.status === statusFilter);
  }

  res.json({
    exchanges: list.map(ex => enrichExchange(ex, booksMap, copiesMap, usersMap, req.user))
  });
});

router.post("/exchanges", requireLogin, async (req, res) => {
  const targetCopyId = clean(req.body.targetCopyId, 80);
  const offeredCopyId = clean(req.body.offeredCopyId, 80);
  const targetBookId = clean(req.body.targetBookId, 80);
  const offeredBookId = clean(req.body.offeredBookId, 80);
  const message = clean(req.body.message, 300);

  if ((!targetCopyId && !targetBookId) || (!offeredCopyId && !offeredBookId)) {
    return res.status(400).json({ error: "Select both the book you want and the personal book you are offering in return." });
  }

  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const copies = readCollection("copies");
    const exchanges = readCollection("exchanges");
    const users = readCollection("users");
    const usersMap = new Map(users.map(u => [u.id, u]));

    const targetCopy = targetCopyId
      ? copies.find(c => c.id === targetCopyId)
      : copies.find(c => c.bookId === targetBookId && c.ownerType === "community" && c.exchangeable && c.status === "available");
    const offeredCopy = offeredCopyId
      ? copies.find(c => c.id === offeredCopyId)
      : copies.find(c => c.bookId === offeredBookId && c.ownerType === "community" && c.ownerId === req.user.id && c.status === "available");

    if (!targetCopy) return { status: 404, error: "Requested community book copy not found or unavailable." };
    if (!offeredCopy) return { status: 404, error: "Offered personal book copy not found or unavailable." };
    if (targetCopy.id === offeredCopy.id) {
      return { status: 400, error: "You cannot exchange a book copy with itself." };
    }

    const targetBook = books.find(b => b.id === targetCopy.bookId);
    const offeredBook = books.find(b => b.id === offeredCopy.bookId);
    if (!targetBook || !offeredBook) return { status: 404, error: "Book details not found." };

    if (targetCopy.ownerId === req.user.id) {
      return { status: 400, error: "You cannot propose an exchange for your own book." };
    }
    if (offeredCopy.ownerId !== req.user.id) {
      return { status: 403, error: "You can only offer community books that you currently own." };
    }
    if (targetCopy.ownerType !== "community" || !targetCopy.exchangeable) {
      return { status: 400, error: "This copy is not open for member-to-member book exchange." };
    }
    if (offeredCopy.ownerType !== "community") {
      return { status: 400, error: "Public library books cannot be offered in community exchanges." };
    }
    if (targetCopy.status !== "available") {
      return { status: 409, error: "The requested copy is not currently available for exchange." };
    }
    if (offeredCopy.status !== "available") {
      return { status: 409, error: "Your offered copy must be available (not currently borrowed or locked)." };
    }

    const duplicate = exchanges.some(
      ex => ex.requesterId === req.user.id &&
        ex.targetCopyId === targetCopy.id &&
        ex.offeredCopyId === offeredCopy.id &&
        (ex.status === "requested" || ex.status === "accepted")
    );
    if (duplicate) {
      return { status: 409, error: "You already have an active exchange proposal for these two copies." };
    }

    const owner = usersMap.get(targetCopy.ownerId);
    const now = new Date().toISOString();
    const exchange = {
      id: makeId(),
      targetBookId: targetBook.id,
      targetCopyId: targetCopy.id,
      targetCopyCode: targetCopy.copyCode,
      targetBookTitle: targetBook.title,
      offeredBookId: offeredBook.id,
      offeredCopyId: offeredCopy.id,
      offeredCopyCode: offeredCopy.copyCode,
      offeredBookTitle: offeredBook.title,
      requesterId: req.user.id,
      requesterName: req.user.name,
      ownerId: targetCopy.ownerId,
      ownerName: owner?.name || "Member",
      message,
      responseNotes: "",
      handoverInstructions: "",
      status: "requested",
      requesterConfirmed: false,
      ownerConfirmed: false,
      respondedAt: null,
      completedAt: null,
      deliveryMethod: "",
      deliveryStatus: "arrangement_pending",
      courierCharge: 0,
      courierChargeAgreed: false,
      deliveryAddressPrivate: "",
      deliveryNotes: "",
      exchangeDeliverySplit: "each_pays_own",
      dispatchedAt: null,
      deliveredAt: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };

    exchanges.unshift(exchange);
    writeCollection("exchanges", exchanges);

    logActivity({
      actor: req.user,
      action: "exchange.requested",
      entityType: "exchange",
      entityId: exchange.id,
      summary: `${req.user.name} proposed exchanging "${offeredBook.title}" for ${exchange.ownerName}'s "${targetBook.title}".`
    });
    createNotification({
      userId: targetCopy.ownerId,
      type: "info",
      title: "New Book Exchange Proposal",
      message: `${req.user.name} offered "${offeredBook.title}" in exchange for your copy of "${targetBook.title}".`,
      linkView: "exchanges"
    });

    return { exchange };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

router.patch("/exchanges/:id/respond", requireLogin, async (req, res) => {
  const action = clean(req.body.action, 20);
  const responseNotes = clean(req.body.responseNotes, 300);
  const handoverInstructions = clean(req.body.handoverInstructions, 300);

  if (!["accept", "reject"].includes(action)) {
    return res.status(400).json({ error: "Specify either accept or reject." });
  }

  const result = await withWriteLock(() => {
    const exchanges = readCollection("exchanges");
    const copies = readCollection("copies");
    const borrowings = readCollection("borrowings");

    const ex = exchanges.find(item => item.id === req.params.id);
    if (!ex) return { status: 404, error: "Exchange proposal not found." };
    if (ex.ownerId !== req.user.id && req.user.role !== "admin") {
      return { status: 403, error: "Only the owner of the requested book can respond to this proposal." };
    }
    if (ex.status !== "requested") {
      return { status: 400, error: "This exchange proposal has already been handled." };
    }

    const now = new Date().toISOString();

    if (action === "reject") {
      ex.status = "rejected";
      ex.responseNotes = responseNotes || "Declined by book owner.";
      ex.respondedAt = now;
      ex.updatedAt = now;
      writeCollection("exchanges", exchanges);

      logActivity({
        actor: req.user,
        action: "exchange.rejected",
        entityType: "exchange",
        entityId: ex.id,
        summary: `${req.user.name} declined ${ex.requesterName}'s exchange proposal for "${ex.targetBookTitle}".`
      });
      createNotification({
        userId: ex.requesterId,
        type: "warning",
        title: "Exchange Proposal Declined",
        message: `${req.user.name} declined your swap for "${ex.targetBookTitle}".`,
        linkView: "exchanges"
      });
      return { exchange: ex };
    }

    const targetCopy = copies.find(c => c.id === ex.targetCopyId);
    const offeredCopy = copies.find(c => c.id === ex.offeredCopyId);
    if (!targetCopy || !offeredCopy) {
      return { status: 404, error: "One of the physical copies in this exchange is no longer available." };
    }
    if (targetCopy.status !== "available" || offeredCopy.status !== "available") {
      return { status: 409, error: "Both copies must be available before accepting an exchange." };
    }

    ex.status = "accepted";
    ex.responseNotes = responseNotes || "Accepted! Arrange physical handover at your chosen public location.";
    ex.handoverInstructions = handoverInstructions || `Meet at ${targetCopy.preferredHandoverLocation || "public location in " + formatGeneralLocation(targetCopy.city, targetCopy.locality)} to swap books.`;
    ex.respondedAt = now;
    ex.updatedAt = now;

    targetCopy.status = "exchange_pending";
    targetCopy.activeExchangeId = ex.id;
    targetCopy.updatedAt = now;

    offeredCopy.status = "exchange_pending";
    offeredCopy.activeExchangeId = ex.id;
    offeredCopy.updatedAt = now;

    // Auto-reject competing pending exchanges and pending borrow requests on either copy
    exchanges.forEach(other => {
      if (
        other.id !== ex.id &&
        other.status === "requested" &&
        (other.targetCopyId === targetCopy.id ||
          other.offeredCopyId === targetCopy.id ||
          other.targetCopyId === offeredCopy.id ||
          other.offeredCopyId === offeredCopy.id)
      ) {
        other.status = "rejected";
        other.responseNotes = "One of the books was committed to another accepted exchange.";
        other.respondedAt = now;
        other.updatedAt = now;
      }
    });

    borrowings.forEach(br => {
      if ((br.copyId === targetCopy.id || br.copyId === offeredCopy.id) && br.status === "requested") {
        br.status = "rejected";
        br.adminNotes = "This copy is reserved for an accepted member book exchange.";
        br.updatedAt = now;
      }
    });

    writeCollection("copies", copies);
    writeCollection("borrowings", borrowings);
    writeCollection("exchanges", exchanges);

    logActivity({
      actor: req.user,
      action: "exchange.accepted",
      entityType: "exchange",
      entityId: ex.id,
      summary: `${req.user.name} accepted ${ex.requesterName}'s exchange: "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}".`
    });
    createNotification({
      userId: ex.requesterId,
      type: "success",
      title: "Exchange Accepted — Handover Details Unlocked",
      message: `${req.user.name} accepted your swap for "${ex.targetBookTitle}". Confirm handover once you exchange books!`,
      linkView: "exchanges"
    });

    return { exchange: ex };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/exchanges/:id/cancel", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const exchanges = readCollection("exchanges");
    const copies = readCollection("copies");

    const ex = exchanges.find(item => item.id === req.params.id);
    if (!ex) return { status: 404, error: "Exchange proposal not found." };

    const isRequester = ex.requesterId === req.user.id;
    const isOwner = ex.ownerId === req.user.id;
    const isAdmin = req.user.role === "admin";

    if (ex.status === "requested" && !isRequester && !isAdmin) {
      return { status: 403, error: "Only the member who proposed this exchange can cancel it." };
    }
    if (ex.status === "accepted" && !isRequester && !isOwner && !isAdmin) {
      return { status: 403, error: "Only exchange participants or an administrator can cancel an accepted exchange." };
    }
    if (!["requested", "accepted"].includes(ex.status)) {
      return { status: 400, error: "Only pending or accepted exchanges can be cancelled." };
    }

    const now = new Date().toISOString();
    if (ex.status === "accepted") {
      [ex.targetCopyId, ex.offeredCopyId].forEach(cid => {
        const copy = copies.find(c => c.id === cid);
        if (copy && copy.activeExchangeId === ex.id) {
          copy.status = "available";
          copy.activeExchangeId = null;
          copy.updatedAt = now;
        }
      });
      writeCollection("copies", copies);
    }

    ex.status = "cancelled";
    ex.updatedAt = now;
    writeCollection("exchanges", exchanges);

    logActivity({
      actor: req.user,
      action: "exchange.cancelled",
      entityType: "exchange",
      entityId: ex.id,
      summary: `${req.user.name} cancelled exchange "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}".`
    });
    return { exchange: ex };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Dual handover confirmation (or Admin finalization) -> atomically swaps ownership!
router.patch("/exchanges/:id/complete", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const exchanges = readCollection("exchanges");
    const copies = readCollection("copies");
    const books = readCollection("books");
    const users = readCollection("users");
    const usersMap = new Map(users.map(u => [u.id, u]));

    const ex = exchanges.find(item => item.id === req.params.id);
    if (!ex) return { status: 404, error: "Exchange not found." };
    if (ex.status !== "accepted") {
      return { status: 400, error: "Only accepted exchanges can be confirmed as completed." };
    }

    const isRequester = ex.requesterId === req.user.id;
    const isOwner = ex.ownerId === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isRequester && !isOwner && !isAdmin) {
      return { status: 403, error: "Only exchange participants or an administrator can confirm handover." };
    }

    const now = new Date().toISOString();
    if (isAdmin) {
      ex.requesterConfirmed = true;
      ex.ownerConfirmed = true;
    } else if (isRequester) {
      ex.requesterConfirmed = true;
    } else if (isOwner) {
      ex.ownerConfirmed = true;
    }

    if (!ex.requesterConfirmed || !ex.ownerConfirmed) {
      ex.updatedAt = now;
      writeCollection("exchanges", exchanges);
      const otherUserId = isRequester ? ex.ownerId : ex.requesterId;
      createNotification({
        userId: otherUserId,
        type: "info",
        title: "Exchange Handover Confirmed by Partner",
        message: `${req.user.name} confirmed physical handover for "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}". Please confirm once you have your book.`,
        linkView: "exchanges"
      });
      return {
        exchange: ex,
        completed: false,
        message: "Your handover confirmation is saved. Waiting for the other member to confirm."
      };
    }

    const targetCopy = copies.find(c => c.id === ex.targetCopyId);
    const offeredCopy = copies.find(c => c.id === ex.offeredCopyId);
    if (!targetCopy || !offeredCopy) {
      return { status: 404, error: "Could not locate both physical copies to finalize ownership transfer." };
    }

    const requesterUser = usersMap.get(ex.requesterId);
    const ownerUser = usersMap.get(ex.ownerId);

    // Swap ownership, current holder, and community locality cleanly!
    targetCopy.ownerId = ex.requesterId;
    targetCopy.currentHolderId = ex.requesterId;
    targetCopy.city = requesterUser?.city || targetCopy.city;
    targetCopy.locality = requesterUser?.locality || targetCopy.locality;
    targetCopy.holdingLibrary = formatGeneralLocation(targetCopy.city, targetCopy.locality);
    targetCopy.preferredHandoverLocation = requesterUser?.preferredHandoverLocation || targetCopy.preferredHandoverLocation;
    targetCopy.status = "available";
    targetCopy.activeExchangeId = null;
    targetCopy.updatedAt = now;

    offeredCopy.ownerId = ex.ownerId;
    offeredCopy.currentHolderId = ex.ownerId;
    offeredCopy.city = ownerUser?.city || offeredCopy.city;
    offeredCopy.locality = ownerUser?.locality || offeredCopy.locality;
    offeredCopy.holdingLibrary = formatGeneralLocation(offeredCopy.city, offeredCopy.locality);
    offeredCopy.preferredHandoverLocation = ownerUser?.preferredHandoverLocation || offeredCopy.preferredHandoverLocation;
    offeredCopy.status = "available";
    offeredCopy.activeExchangeId = null;
    offeredCopy.updatedAt = now;

    const targetBook = books.find(b => b.id === targetCopy.bookId);
    const offeredBook = books.find(b => b.id === offeredCopy.bookId);
    if (targetBook && targetBook.sourceType === "community") {
      targetBook.ownerId = ex.requesterId;
      targetBook.updatedAt = now;
    }
    if (offeredBook && offeredBook.sourceType === "community") {
      offeredBook.ownerId = ex.ownerId;
      offeredBook.updatedAt = now;
    }

    ex.status = "completed";
    ex.completedAt = now;
    ex.updatedAt = now;

    writeCollection("books", books);
    writeCollection("copies", copies);
    writeCollection("exchanges", exchanges);

    logActivity({
      actor: req.user,
      action: "exchange.completed",
      entityType: "exchange",
      entityId: ex.id,
      summary: `Completed book exchange: "${ex.offeredBookTitle}" (${ex.offeredCopyCode}) ↔ "${ex.targetBookTitle}" (${ex.targetCopyCode}) between ${ex.requesterName} and ${ex.ownerName}.`
    });
    [ex.requesterId, ex.ownerId].forEach(uid => {
      createNotification({
        userId: uid,
        type: "success",
        title: "Book Exchange Completed",
        message: `Ownership updated for "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}". Your new book is now on your shelf!`,
        linkView: "my-books"
      });
    });

    return { exchange: ex, completed: true, message: "Exchange completed and ownership updated!" };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Update optional courier delivery or mutual pickup arrangement for an accepted exchange
router.patch("/exchanges/:id/delivery", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const exchanges = readCollection("exchanges");
    const ex = exchanges.find(item => item.id === req.params.id);
    if (!ex) return { status: 404, error: "Exchange proposal not found." };

    const isParticipant = req.user.id === ex.requesterId || req.user.id === ex.ownerId || req.user.role === "admin";
    if (!isParticipant) {
      return { status: 403, error: "Only exchange participants or Admin can manage delivery details." };
    }
    if (ex.status !== "accepted") {
      return { status: 400, error: "Delivery arrangement is available after an exchange proposal is accepted." };
    }

    const now = new Date().toISOString();
    if (req.body.deliveryMethod !== undefined) {
      const m = clean(req.body.deliveryMethod, 30);
      if (m && !DELIVERY_OPTIONS.includes(m)) {
        return { status: 400, error: "Select Mutual Pickup or Courier Delivery." };
      }
      ex.deliveryMethod = m;
    }
    if (req.body.courierCharge !== undefined) {
      ex.courierCharge = normalizePrice(req.body.courierCharge);
    }
    if (typeof req.body.courierChargeAgreed === "boolean") {
      ex.courierChargeAgreed = req.body.courierChargeAgreed;
    }
    if (req.body.deliveryAddressPrivate !== undefined) {
      ex.deliveryAddressPrivate = clean(req.body.deliveryAddressPrivate, 260);
    }
    if (req.body.deliveryNotes !== undefined) {
      ex.deliveryNotes = clean(req.body.deliveryNotes, 260);
    }
    if (req.body.exchangeDeliverySplit !== undefined) {
      const split = clean(req.body.exchangeDeliverySplit, 40);
      if (!EXCHANGE_CHARGE_SPLITS.includes(split)) {
        return { status: 400, error: "Select a valid delivery charge split option." };
      }
      ex.exchangeDeliverySplit = split;
    }
    if (req.body.deliveryStatus !== undefined) {
      const nextStatus = clean(req.body.deliveryStatus, 30);
      if (!DELIVERY_STATUSES.includes(nextStatus)) {
        return { status: 400, error: "Select a valid delivery status." };
      }
      ex.deliveryStatus = nextStatus;
      if (nextStatus === "dispatched" && !ex.dispatchedAt) ex.dispatchedAt = now;
      if (nextStatus === "delivered" && !ex.deliveredAt) ex.deliveredAt = now;
    }

    ex.updatedAt = now;
    writeCollection("exchanges", exchanges);

    logActivity({
      actor: req.user,
      action: "exchange.delivery_updated",
      entityType: "exchange",
      entityId: ex.id,
      summary: `${req.user.name} updated delivery details for exchange "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}" (${ex.deliveryMethod || "pending"}, ${ex.deliveryStatus}).`
    });
    const otherUserId = req.user.id === ex.requesterId ? ex.ownerId : ex.requesterId;
    if (otherUserId && otherUserId !== req.user.id) {
      createNotification({
        userId: otherUserId,
        type: "info",
        title: "Exchange Delivery Updated",
        message: `${req.user.name} updated delivery details for "${ex.offeredBookTitle}" ↔ "${ex.targetBookTitle}".`,
        linkView: "exchanges"
      });
    }

    return { exchange: { ...ex, ...sanitizeDeliveryForViewer(ex, true) } };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
