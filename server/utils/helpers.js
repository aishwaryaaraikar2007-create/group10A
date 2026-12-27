const crypto = require("crypto");
const { readCollection, writeCollection } = require("../dataStore");

const BOOK_CONDITIONS = ["New", "Like New", "Good", "Fair"];
const USER_ROLES = ["admin", "member"];
const SHARING_OPTIONS = ["borrow", "exchange", "donate", "sale"];
const DELIVERY_OPTIONS = ["mutual_pickup", "courier"];
const DELIVERY_STATUSES = ["arrangement_pending", "ready_for_dispatch", "dispatched", "delivered"];
const RETURN_COURIER_PAYERS = ["borrower", "owner", "split"];
const EXCHANGE_CHARGE_SPLITS = ["each_pays_own", "requester_pays_both", "owner_pays_both", "split"];
const SHIVAMOGGA_LOCALITIES = [
  "Durgigudi",
  "Vidya Nagar",
  "Vinoba Nagar",
  "Kuvempu Nagar",
  "B.H. Road",
  "Gandhi Nagar",
  "Gopala",
  "Jayanagar"
];
const AGE_GROUPS = ["school_student", "college_student", "adult"];
const PAYMENT_METHODS = ["seva_sindhu", "library_counter"];
const CATEGORIES = [
  "Fiction",
  "Science & Technology",
  "Biography",
  "History",
  "Self-Development",
  "Education & Reference",
  "Kannada Literature"
];

function makeId() {
  return crypto.randomUUID();
}

function clean(value, max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidIsbn(isbn) {
  if (!isbn) return true;
  const compact = isbn.replace(/[-\s]/g, "");
  return /^(\d{9}[\dX]|\d{13})$/i.test(compact);
}

function normalizeSharingOptions(input, ownerType = "community") {
  if (ownerType === "school") return ["borrow"];
  const list = Array.isArray(input) ? input : [];
  const valid = list.filter(opt => SHARING_OPTIONS.includes(opt));
  return valid.length ? Array.from(new Set(valid)) : ["borrow"];
}

function normalizeDeliveryOptions(input, ownerType = "community") {
  if (ownerType === "school") return ["mutual_pickup"];
  const list = Array.isArray(input) ? input : [];
  const valid = list.filter(opt => DELIVERY_OPTIONS.includes(opt));
  return valid.length ? Array.from(new Set(valid)) : ["mutual_pickup", "courier"];
}

function normalizePrice(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(50000, Math.round(num * 100) / 100);
}

function formatGeneralLocation(city, locality) {
  const cleanCity = (city || "Shivamogga").trim() || "Shivamogga";
  const cleanLoc = (locality || "").trim();
  return cleanLoc ? `${cleanLoc}, ${cleanCity}` : cleanCity;
}

function sanitizeDeliveryForViewer(record, isParticipant) {
  const method = DELIVERY_OPTIONS.includes(record?.deliveryMethod) ? record.deliveryMethod : "";
  const status = DELIVERY_STATUSES.includes(record?.deliveryStatus) ? record.deliveryStatus : "arrangement_pending";
  return {
    deliveryMethod: method,
    deliveryStatus: status,
    courierCharge: normalizePrice(record?.courierCharge || 0),
    courierChargeAgreed: Boolean(record?.courierChargeAgreed),
    deliveryNotes: isParticipant ? (record?.deliveryNotes || "") : "",
    deliveryAddressPrivate: isParticipant ? (record?.deliveryAddressPrivate || "") : "",
    returnArrangement: isParticipant ? (record?.returnArrangement || "") : "",
    returnCourierPaidBy: RETURN_COURIER_PAYERS.includes(record?.returnCourierPaidBy) ? record.returnCourierPaidBy : "borrower",
    exchangeDeliverySplit: EXCHANGE_CHARGE_SPLITS.includes(record?.exchangeDeliverySplit) ? record.exchangeDeliverySplit : "each_pays_own",
    dispatchedAt: record?.dispatchedAt || null,
    deliveredAt: record?.deliveredAt || null
  };
}

function publicUser(user, includePrivate = false) {
  if (!user) return null;
  const base = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "member",
    city: user.city || "Shivamogga",
    locality: user.locality || "",
    generalLocation: formatGeneralLocation(user.city, user.locality),
    preferredHandoverLocation: user.preferredHandoverLocation || "",
    bio: user.bio || "",
    status: user.status === "suspended" ? "suspended" : "active",
    demoLabel: user.demoLabel || "",
    isDemo: Boolean(user.isDemo),
    createdAt: user.createdAt
  };
  if (includePrivate) {
    base.phone = user.phone || "";
  }
  return base;
}

function isBorrowingActive(borrowing) {
  return borrowing && (borrowing.status === "borrowed" || borrowing.status === "return_requested");
}

function isBorrowingOverdue(borrowing, now = new Date()) {
  if (!isBorrowingActive(borrowing) || !borrowing.dueDate) return false;
  const due = new Date(borrowing.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

function getDaysOverdue(borrowing, now = new Date()) {
  if (!isBorrowingOverdue(borrowing, now)) return 0;
  const diffMs = now.getTime() - new Date(borrowing.dueDate).getTime();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

function logActivity({ actor, action, entityType, entityId = null, summary, metadata = {}, isDemo = false, createdAt = null }) {
  const logs = readCollection("activityLogs");
  const entry = {
    id: makeId(),
    actorId: actor?.id || null,
    actorName: actor?.name || "System",
    actorRole: actor?.role || "system",
    action,
    entityType,
    entityId,
    summary,
    metadata,
    isDemo: Boolean(isDemo),
    createdAt: createdAt || new Date().toISOString()
  };
  logs.unshift(entry);
  if (logs.length > 1000) logs.length = 1000;
  writeCollection("activityLogs", logs);
  return entry;
}

function createNotification({ userId, type = "info", title, message, linkView = "member-dashboard", isDemo = false }) {
  if (!userId) return null;
  const notifications = readCollection("notifications");
  const item = {
    id: makeId(),
    userId,
    type,
    title,
    message,
    linkView,
    read: false,
    isDemo: Boolean(isDemo),
    createdAt: new Date().toISOString()
  };
  notifications.unshift(item);
  if (notifications.length > 1000) notifications.length = 1000;
  writeCollection("notifications", notifications);
  return item;
}

function notifyAdmins({ type = "info", title, message, linkView = "admin-dashboard" }) {
  const users = readCollection("users");
  const admins = users.filter(u => u.role === "admin" && u.status !== "suspended");
  admins.forEach(admin => {
    createNotification({ userId: admin.id, type, title, message, linkView });
  });
}

function generateCopyCode(prefix = "OS") {
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${random}`;
}

function ageGroupLabel(ageGroup) {
  if (ageGroup === "school_student") return "School Student";
  if (ageGroup === "college_student") return "College Student";
  return "Adult";
}

function paymentMethodLabel(method) {
  if (method === "seva_sindhu") return "Seva Sindhu Online (where supported)";
  return "In-person at Library Counter";
}

// Public-safe copy enrichment — NEVER exposes private residential/delivery addresses
function enrichCopy(copy, book, usersMap, schoolsMap, borrowingsMap) {
  const owner = copy.ownerId ? usersMap.get(copy.ownerId) : null;
  const holder = copy.currentHolderId ? usersMap.get(copy.currentHolderId) : null;
  const donor = copy.donatedById ? usersMap.get(copy.donatedById) : null;
  const library = copy.schoolId ? schoolsMap.get(copy.schoolId) : null;
  const activeBorrowing = copy.activeBorrowingId ? borrowingsMap.get(copy.activeBorrowingId) : null;

  const isLibrary = copy.ownerType === "school";
  const city = isLibrary ? (library?.city || "Shivamogga") : (copy.city || owner?.city || "Shivamogga");
  const locality = isLibrary ? (library?.locality || "") : (copy.locality || owner?.locality || "");
  const generalLocation = formatGeneralLocation(city, locality);
  const sharingOptions = normalizeSharingOptions(copy.sharingOptions || (copy.exchangeable ? ["borrow", "exchange"] : ["borrow"]), copy.ownerType);
  const deliveryOptions = normalizeDeliveryOptions(copy.deliveryOptions, copy.ownerType);
  const askingPrice = !isLibrary && sharingOptions.includes("sale") ? normalizePrice(copy.askingPrice || 0) : 0;

  return {
    ...copy,
    city,
    locality,
    sharingOptions,
    deliveryOptions,
    askingPrice,
    bookTitle: book?.title || "Untitled Book",
    bookAuthor: book?.author || "Unknown Author",
    bookCategory: book?.category || "General",
    bookIsbn: book?.isbn || "",
    bookDescription: book?.description || "",
    bookCoverTone: book?.coverTone || "",
    ownerName: isLibrary
      ? (library?.name || "Public Library")
      : (owner?.name || "Community Member"),
    libraryName: library?.name || "",
    schoolName: library?.name || "",
    generalLocation,
    preferredHandoverLocation: isLibrary
      ? (library ? `${library.name} Counter` : "Public Library Counter")
      : (copy.preferredHandoverLocation || owner?.preferredHandoverLocation || "Agreed after request acceptance"),
    currentHolderName: holder?.name || (isLibrary ? (library?.name || "Public Library") : (owner?.name || "Owner")),
    donatedByName: donor?.name || null,
    dueDate: activeBorrowing && isBorrowingActive(activeBorrowing) ? activeBorrowing.dueDate : null,
    borrowedAt: activeBorrowing && isBorrowingActive(activeBorrowing) ? activeBorrowing.borrowedAt : null,
    isOverdue: activeBorrowing ? isBorrowingOverdue(activeBorrowing) : false,
    daysOverdue: activeBorrowing ? getDaysOverdue(activeBorrowing) : 0
  };
}

function enrichBookWithCopies(book, allCopies, usersMap, schoolsMap, borrowingsMap) {
  const bookCopies = allCopies
    .filter(c => c.bookId === book.id)
    .map(c => enrichCopy(c, book, usersMap, schoolsMap, borrowingsMap));

  const totalCopies = bookCopies.length;
  const availableCopies = bookCopies.filter(c => c.status === "available").length;
  const borrowedCopies = bookCopies.filter(c => c.status === "borrowed").length;
  const exchangePendingCopies = bookCopies.filter(c => c.status === "exchange_pending").length;
  const primaryCopy = bookCopies.find(c => c.status === "available") || bookCopies[0] || null;
  const library = book.schoolId ? schoolsMap.get(book.schoolId) : null;
  const owner = book.ownerId ? usersMap.get(book.ownerId) : null;

  const allSharingOptions = Array.from(
    new Set(bookCopies.flatMap(c => Array.isArray(c.sharingOptions) ? c.sharingOptions : ["borrow"]))
  );
  const allDeliveryOptions = Array.from(
    new Set(bookCopies.flatMap(c => Array.isArray(c.deliveryOptions) ? c.deliveryOptions : ["mutual_pickup"]))
  );

  const overallStatus = availableCopies > 0
    ? "available"
    : exchangePendingCopies > 0
      ? "exchange_pending"
      : borrowedCopies > 0
        ? "borrowed"
        : "unavailable";

  return {
    ...book,
    status: overallStatus,
    totalCopies,
    availableCopies,
    borrowedCopies,
    exchangePendingCopies,
    sharingOptions: allSharingOptions,
    deliveryOptions: allDeliveryOptions,
    exchangeable: bookCopies.some(c => c.exchangeable && c.ownerType === "community"),
    askingPrice: book.sourceType === "community" && allSharingOptions.includes("sale") ? normalizePrice(primaryCopy?.askingPrice || 0) : 0,
    condition: primaryCopy?.condition || "Good",
    shelfLocation: primaryCopy?.shelfLocation || "",
    city: primaryCopy?.city || (library?.city || "Shivamogga"),
    locality: primaryCopy?.locality || (library?.locality || ""),
    holdingLibrary: primaryCopy?.holdingLibrary || (library ? library.name : formatGeneralLocation(owner?.city, owner?.locality)),
    generalLocation: primaryCopy?.generalLocation || (library ? `${library.locality}, ${library.city}` : formatGeneralLocation(owner?.city, owner?.locality)),
    preferredHandoverLocation: primaryCopy?.preferredHandoverLocation || "",
    libraryName: library?.name || "",
    schoolName: library?.name || "",
    ownerName: book.sourceType === "school"
      ? (library?.name || "Public Library")
      : (owner?.name || primaryCopy?.ownerName || "Community Member"),
    primaryCopyId: primaryCopy?.id || null,
    primaryCopyCode: primaryCopy?.copyCode || "",
    copies: bookCopies
  };
}

module.exports = {
  BOOK_CONDITIONS,
  USER_ROLES,
  SHARING_OPTIONS,
  DELIVERY_OPTIONS,
  DELIVERY_STATUSES,
  RETURN_COURIER_PAYERS,
  EXCHANGE_CHARGE_SPLITS,
  SHIVAMOGGA_LOCALITIES,
  AGE_GROUPS,
  PAYMENT_METHODS,
  CATEGORIES,
  makeId,
  clean,
  isValidEmail,
  isValidIsbn,
  normalizeSharingOptions,
  normalizeDeliveryOptions,
  normalizePrice,
  formatGeneralLocation,
  sanitizeDeliveryForViewer,
  publicUser,
  isBorrowingActive,
  isBorrowingOverdue,
  getDaysOverdue,
  logActivity,
  createNotification,
  notifyAdmins,
  generateCopyCode,
  ageGroupLabel,
  paymentMethodLabel,
  enrichCopy,
  enrichBookWithCopies
};
