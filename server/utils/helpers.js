const crypto = require("crypto");
const { readCollection, writeCollection } = require("../dataStore");

const BOOK_CONDITIONS = ["New", "Like New", "Good", "Fair"];
const USER_ROLES = ["admin", "member"];
const SHARING_OPTIONS = ["borrow", "exchange", "donate"];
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

function formatGeneralLocation(city, locality) {
  const parts = [locality, city].map(s => (s || "").trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : "Shivamogga";
}

function publicUser(user, includePrivate = false) {
  if (!user) return null;
  const base = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "member",
    city: user.city || "",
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

function enrichCopy(copy, book, usersMap, schoolsMap, borrowingsMap) {
  const owner = copy.ownerId ? usersMap.get(copy.ownerId) : null;
  const holder = copy.currentHolderId ? usersMap.get(copy.currentHolderId) : null;
  const donor = copy.donatedById ? usersMap.get(copy.donatedById) : null;
  const library = copy.schoolId ? schoolsMap.get(copy.schoolId) : null;
  const activeBorrowing = copy.activeBorrowingId ? borrowingsMap.get(copy.activeBorrowingId) : null;

  const isLibrary = copy.ownerType === "school";
  const generalLocation = isLibrary
    ? (library ? `${library.locality}, ${library.city}` : "Shivamogga")
    : formatGeneralLocation(copy.city || owner?.city, copy.locality || owner?.locality);

  return {
    ...copy,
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
      : (copy.preferredHandoverLocation || owner?.preferredHandoverLocation || "Public handover spot agreed after acceptance"),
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
    exchangeable: bookCopies.some(c => c.exchangeable && c.ownerType === "community"),
    condition: primaryCopy?.condition || "Good",
    shelfLocation: primaryCopy?.shelfLocation || "",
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
  AGE_GROUPS,
  PAYMENT_METHODS,
  CATEGORIES,
  makeId,
  clean,
  isValidEmail,
  isValidIsbn,
  normalizeSharingOptions,
  formatGeneralLocation,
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
