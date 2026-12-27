const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin } = require("../middleware/auth");
const {
  DELIVERY_OPTIONS,
  DELIVERY_STATUSES,
  makeId,
  clean,
  normalizePrice,
  formatGeneralLocation,
  sanitizeDeliveryForViewer,
  logActivity,
  createNotification
} = require("../utils/helpers");

const router = express.Router();

function enrichSale(sale, booksMap, copiesMap, usersMap, viewer) {
  const book = booksMap.get(sale.bookId);
  const copy = copiesMap.get(sale.copyId);
  const buyer = usersMap.get(sale.buyerId);
  const seller = usersMap.get(sale.sellerId);
  const isParticipant = viewer.id === sale.buyerId || viewer.id === sale.sellerId || viewer.role === "admin";
  const delivery = sanitizeDeliveryForViewer(sale, isParticipant);

  return {
    ...sale,
    ...delivery,
    bookTitle: book?.title || sale.bookTitle || "Book",
    bookAuthor: book?.author || sale.bookAuthor || "",
    copyCode: sale.copyCode || copy?.copyCode || "",
    buyerName: buyer?.name || sale.buyerName || "Member",
    sellerName: seller?.name || sale.sellerName || "Member",
    generalLocation: formatGeneralLocation(copy?.city || seller?.city, copy?.locality || seller?.locality),
    askingPrice: normalizePrice(sale.askingPrice || 0),
    direction: viewer.id === sale.buyerId ? "outgoing" : (viewer.id === sale.sellerId ? "incoming" : "admin_view"),
    counterpartyContact: ["accepted", "completed"].includes(sale.status) && isParticipant
      ? (viewer.id === sale.buyerId ? (seller?.phone || seller?.email || "") : (buyer?.phone || buyer?.email || ""))
      : ""
  };
}

router.get("/sales", requireLogin, (req, res) => {
  const sales = readCollection("sales");
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const copiesMap = new Map(copies.map(c => [c.id, c]));
  const usersMap = new Map(users.map(u => [u.id, u]));

  const list = req.user.role === "admin"
    ? sales
    : sales.filter(s => s.buyerId === req.user.id || s.sellerId === req.user.id);

  res.json({ sales: list.map(s => enrichSale(s, booksMap, copiesMap, usersMap, req.user)) });
});

router.post("/sales", requireLogin, async (req, res) => {
  const copyId = clean(req.body.copyId, 80);
  const bookId = clean(req.body.bookId, 80);
  const message = clean(req.body.message, 300);
  const deliveryMethod = DELIVERY_OPTIONS.includes(req.body.deliveryMethod) ? req.body.deliveryMethod : "";

  if (!copyId && !bookId) {
    return res.status(400).json({ error: "Select a community book listed for sale." });
  }

  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const copies = readCollection("copies");
    const sales = readCollection("sales");
    const users = readCollection("users");
    const usersMap = new Map(users.map(u => [u.id, u]));

    const copy = copyId
      ? copies.find(c => c.id === copyId)
      : copies.find(c => c.bookId === bookId && c.ownerType === "community" && c.status === "available");

    if (!copy) return { status: 404, error: "Book listing not found." };
    const book = books.find(b => b.id === copy.bookId);
    if (!book || copy.ownerType !== "community") {
      return { status: 400, error: "Only community members' personal books can be purchased." };
    }
    if (!Array.isArray(copy.sharingOptions) || !copy.sharingOptions.includes("sale")) {
      return { status: 400, error: "This book is not listed for sale." };
    }
    if (copy.ownerId === req.user.id) {
      return { status: 400, error: "You cannot buy your own listed book." };
    }
    if (copy.status !== "available") {
      return { status: 409, error: "This book is not currently available." };
    }

    const duplicate = sales.some(
      s => s.copyId === copy.id && s.buyerId === req.user.id && (s.status === "requested" || s.status === "accepted")
    );
    if (duplicate) {
      return { status: 409, error: "You already have an active purchase request for this book." };
    }

    const seller = usersMap.get(copy.ownerId);
    const now = new Date().toISOString();
    const sale = {
      id: makeId(),
      bookId: book.id,
      copyId: copy.id,
      copyCode: copy.copyCode,
      bookTitle: book.title,
      bookAuthor: book.author,
      buyerId: req.user.id,
      buyerName: req.user.name,
      sellerId: copy.ownerId,
      sellerName: seller?.name || "Member",
      askingPrice: normalizePrice(copy.askingPrice || 0),
      message,
      responseNotes: "",
      deliveryMethod,
      deliveryStatus: "arrangement_pending",
      courierCharge: 0,
      courierChargeAgreed: false,
      deliveryAddressPrivate: "",
      deliveryNotes: "",
      dispatchedAt: null,
      deliveredAt: null,
      buyerConfirmed: false,
      sellerConfirmed: false,
      status: "requested",
      completedAt: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };

    sales.unshift(sale);
    writeCollection("sales", sales);

    logActivity({
      actor: req.user,
      action: "sale.requested",
      entityType: "sale",
      entityId: sale.id,
      summary: `${req.user.name} sent a purchase request for "${book.title}" (₹${sale.askingPrice}, demo record).`
    });
    createNotification({
      userId: seller?.id || copy.ownerId,
      type: "info",
      title: "New Purchase Request",
      message: `${req.user.name} requested to buy "${book.title}" (₹${sale.askingPrice}).`,
      linkView: "sales"
    });

    return { sale };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

router.patch("/sales/:id/respond", requireLogin, async (req, res) => {
  const action = clean(req.body.action, 20);
  const responseNotes = clean(req.body.responseNotes, 300);
  if (!["accept", "reject"].includes(action)) {
    return res.status(400).json({ error: "Specify either accept or reject." });
  }

  const result = await withWriteLock(() => {
    const sales = readCollection("sales");
    const copies = readCollection("copies");
    const sale = sales.find(s => s.id === req.params.id);
    if (!sale) return { status: 404, error: "Sale request not found." };
    if (sale.sellerId !== req.user.id && req.user.role !== "admin") {
      return { status: 403, error: "Only the seller or Admin can respond to this request." };
    }
    if (sale.status !== "requested") {
      return { status: 400, error: "This sale request has already been handled." };
    }

    const now = new Date().toISOString();
    if (action === "reject") {
      sale.status = "rejected";
      sale.responseNotes = responseNotes || "Declined by seller.";
      sale.updatedAt = now;
      writeCollection("sales", sales);
      createNotification({
        userId: sale.buyerId,
        type: "warning",
        title: "Sale Request Rejected",
        message: `${req.user.name} declined your purchase request for "${sale.bookTitle}".`,
        linkView: "sales"
      });
      return { sale };
    }

    const copy = copies.find(c => c.id === sale.copyId);
    if (!copy || copy.status !== "available") {
      return { status: 409, error: "This book copy is no longer available." };
    }

    sale.status = "accepted";
    sale.responseNotes = responseNotes || "Request accepted! Agree on Mutual Pickup or Courier Delivery.";
    sale.deliveryStatus = "arrangement_pending";
    sale.updatedAt = now;

    copy.status = "unavailable";
    copy.updatedAt = now;

    sales.forEach(other => {
      if (other.id !== sale.id && other.copyId === sale.copyId && other.status === "requested") {
        other.status = "rejected";
        other.responseNotes = "Another buyer's request was accepted first.";
        other.updatedAt = now;
      }
    });

    writeCollection("copies", copies);
    writeCollection("sales", sales);
    logActivity({
      actor: req.user,
      action: "sale.accepted",
      entityType: "sale",
      entityId: sale.id,
      summary: `${req.user.name} accepted ${sale.buyerName}'s purchase request for "${sale.bookTitle}".`
    });
    createNotification({
      userId: sale.buyerId,
      type: "success",
      title: "Sale Request Accepted",
      message: `${req.user.name} accepted your request for "${sale.bookTitle}". Arrange Mutual Pickup or Courier Delivery.`,
      linkView: "sales"
    });
    return { sale };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/sales/:id/delivery", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const sales = readCollection("sales");
    const sale = sales.find(s => s.id === req.params.id);
    if (!sale) return { status: 404, error: "Sale record not found." };

    const isParticipant = req.user.id === sale.buyerId || req.user.id === sale.sellerId || req.user.role === "admin";
    if (!isParticipant) {
      return { status: 403, error: "Only the buyer, seller, or Admin can update delivery details." };
    }
    if (sale.status !== "accepted") {
      return { status: 400, error: "Delivery can only be arranged for accepted sale requests." };
    }

    const now = new Date().toISOString();
    if (req.body.deliveryMethod && DELIVERY_OPTIONS.includes(req.body.deliveryMethod)) {
      sale.deliveryMethod = req.body.deliveryMethod;
    }
    if (req.body.courierCharge !== undefined) {
      sale.courierCharge = normalizePrice(req.body.courierCharge);
    }
    if (typeof req.body.courierChargeAgreed === "boolean") {
      sale.courierChargeAgreed = req.body.courierChargeAgreed;
    }
    if (req.body.deliveryAddressPrivate !== undefined) {
      sale.deliveryAddressPrivate = clean(req.body.deliveryAddressPrivate, 300);
    }
    if (req.body.deliveryNotes !== undefined) {
      sale.deliveryNotes = clean(req.body.deliveryNotes, 300);
    }
    if (req.body.deliveryStatus && DELIVERY_STATUSES.includes(req.body.deliveryStatus)) {
      sale.deliveryStatus = req.body.deliveryStatus;
      if (req.body.deliveryStatus === "dispatched" && !sale.dispatchedAt) sale.dispatchedAt = now;
      if (req.body.deliveryStatus === "delivered" && !sale.deliveredAt) sale.deliveredAt = now;
    }
    sale.updatedAt = now;
    writeCollection("sales", sales);

    logActivity({
      actor: req.user,
      action: "sale.delivery_updated",
      entityType: "sale",
      entityId: sale.id,
      summary: `${req.user.name} updated delivery (${sale.deliveryMethod || "pending"} / ${sale.deliveryStatus}) for sale of "${sale.bookTitle}".`
    });
    return { sale };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/sales/:id/complete", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const sales = readCollection("sales");
    const copies = readCollection("copies");
    const books = readCollection("books");
    const users = readCollection("users");
    const usersMap = new Map(users.map(u => [u.id, u]));

    const sale = sales.find(s => s.id === req.params.id);
    if (!sale) return { status: 404, error: "Sale record not found." };
    if (sale.status !== "accepted") {
      return { status: 400, error: "Only accepted sales can be confirmed as completed." };
    }

    const isBuyer = req.user.id === sale.buyerId;
    const isSeller = req.user.id === sale.sellerId;
    const isAdmin = req.user.role === "admin";
    if (!isBuyer && !isSeller && !isAdmin) {
      return { status: 403, error: "Only the buyer, seller, or Admin can confirm completion." };
    }

    const now = new Date().toISOString();
    if (isAdmin) {
      sale.buyerConfirmed = true;
      sale.sellerConfirmed = true;
    } else if (isBuyer) {
      sale.buyerConfirmed = true;
    } else {
      sale.sellerConfirmed = true;
    }

    if (!sale.buyerConfirmed || !sale.sellerConfirmed) {
      sale.updatedAt = now;
      writeCollection("sales", sales);
      return {
        sale,
        completed: false,
        message: "Your confirmation is saved. Both buyer and seller must agree before marking the sale completed."
      };
    }

    const copy = copies.find(c => c.id === sale.copyId);
    const buyer = usersMap.get(sale.buyerId);
    if (copy) {
      copy.ownerId = sale.buyerId;
      copy.currentHolderId = sale.buyerId;
      copy.city = buyer?.city || "Shivamogga";
      copy.locality = buyer?.locality || copy.locality;
      copy.holdingLibrary = formatGeneralLocation(copy.city, copy.locality);
      copy.status = "available";
      copy.sharingOptions = ["borrow"];
      copy.exchangeable = false;
      copy.askingPrice = 0;
      copy.updatedAt = now;
    }
    const book = books.find(b => b.id === sale.bookId);
    if (book && book.sourceType === "community") {
      book.ownerId = sale.buyerId;
      book.updatedAt = now;
    }

    sale.status = "completed";
    sale.completedAt = now;
    if (sale.deliveryMethod === "courier" && sale.deliveryStatus !== "delivered") {
      sale.deliveryStatus = "delivered";
      sale.deliveredAt = now;
    }
    sale.updatedAt = now;

    writeCollection("books", books);
    writeCollection("copies", copies);
    writeCollection("sales", sales);

    logActivity({
      actor: req.user,
      action: "sale.completed",
      entityType: "sale",
      entityId: sale.id,
      summary: `Completed sale of "${sale.bookTitle}" (Price ₹${sale.askingPrice}, Courier ₹${sale.courierCharge}, demo record) from ${sale.sellerName} to ${sale.buyerName}.`
    });
    return { sale, completed: true, message: "Sale completed and ownership transferred to the buyer." };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

router.patch("/sales/:id/cancel", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const sales = readCollection("sales");
    const copies = readCollection("copies");
    const sale = sales.find(s => s.id === req.params.id);
    if (!sale) return { status: 404, error: "Sale record not found." };

    const isBuyer = req.user.id === sale.buyerId;
    const isSeller = req.user.id === sale.sellerId;
    const isAdmin = req.user.role === "admin";
    if (!isBuyer && !isSeller && !isAdmin) {
      return { status: 403, error: "Only participants or Admin can cancel this sale." };
    }
    if (!["requested", "accepted"].includes(sale.status)) {
      return { status: 400, error: "Only pending or accepted sales can be cancelled." };
    }

    const now = new Date().toISOString();
    if (sale.status === "accepted") {
      const copy = copies.find(c => c.id === sale.copyId);
      if (copy && copy.status === "unavailable") {
        copy.status = "available";
        copy.updatedAt = now;
        writeCollection("copies", copies);
      }
    }
    sale.status = "cancelled";
    sale.updatedAt = now;
    writeCollection("sales", sales);
    return { sale };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
