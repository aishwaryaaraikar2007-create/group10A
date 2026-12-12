const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const BUNDLED_DATA_DIR = path.join(__dirname, "..", "data");

function resolveDataDir() {
  const isServerless = Boolean(
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NOW_REGION
  );
  if (isServerless) {
    return path.join(os.tmpdir(), "openshelf-data");
  }
  try {
    if (!fs.existsSync(BUNDLED_DATA_DIR)) {
      fs.mkdirSync(BUNDLED_DATA_DIR, { recursive: true });
    }
    fs.accessSync(BUNDLED_DATA_DIR, fs.constants.W_OK);
    return BUNDLED_DATA_DIR;
  } catch {
    return path.join(os.tmpdir(), "openshelf-data");
  }
}

const DATA_DIR = resolveDataDir();
const IS_EPHEMERAL_STORAGE = DATA_DIR !== BUNDLED_DATA_DIR;

const COLLECTION_FILES = {
  schools: "schools.json",
  users: "users.json",
  books: "books.json",
  copies: "copies.json",
  donations: "donations.json",
  borrowings: "borrowings.json",
  exchanges: "exchanges.json",
  activityLogs: "activityLogs.json",
  notifications: "notifications.json",
  requests: "requests.json"
};

let writeQueue = Promise.resolve();
let ephemeralBootstrapped = false;

function getFilePath(collectionName) {
  const fileName = COLLECTION_FILES[collectionName] || collectionName;
  const resolved = path.resolve(DATA_DIR, fileName);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid data file path.");
  }
  return resolved;
}

function bootstrapEphemeralData() {
  if (!IS_EPHEMERAL_STORAGE || ephemeralBootstrapped) return;
  ephemeralBootstrapped = true;

  if (!fs.existsSync(BUNDLED_DATA_DIR)) return;

  for (const fileName of Object.values(COLLECTION_FILES)) {
    const srcPath = path.resolve(BUNDLED_DATA_DIR, fileName);
    const destPath = path.resolve(DATA_DIR, fileName);
    if (!srcPath.startsWith(BUNDLED_DATA_DIR + path.sep) || !destPath.startsWith(DATA_DIR + path.sep)) {
      continue;
    }
    if (!fs.existsSync(destPath) && fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  bootstrapEphemeralData();
}

function readCollection(collectionName) {
  ensureDataDir();
  const fullPath = getFilePath(collectionName);
  try {
    const raw = fs.readFileSync(fullPath, "utf8").replace(/^\uFEFF/, "").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    if (error instanceof SyntaxError) {
      const backupPath = `${fullPath}.corrupt.${Date.now()}.bak`;
      try {
        fs.copyFileSync(fullPath, backupPath);
      } catch {
        // Ignore backup failure if filesystem is restricted
      }
      console.warn(
        `Recovered invalid JSON in ${path.basename(fullPath)} (backup saved to ${path.basename(backupPath)}): ${error.message}`
      );
      writeCollection(collectionName, []);
      return [];
    }
    throw error;
  }
}

function writeCollection(collectionName, data) {
  ensureDataDir();
  const fullPath = getFilePath(collectionName);
  const tempPath = `${fullPath}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const payload = JSON.stringify(Array.isArray(data) ? data : [], null, 2) + "\n";
  fs.writeFileSync(tempPath, payload, "utf8");
  fs.renameSync(tempPath, fullPath);
}

function withWriteLock(task) {
  const run = writeQueue.then(() => task());
  writeQueue = run.catch(() => {});
  return run;
}

const VALID_ROLES = ["member", "student", "school_admin", "admin"];
const VALID_CONDITIONS = ["New", "Like New", "Good", "Fair"];
const VALID_COPY_STATUSES = ["available", "borrowed", "exchange_pending", "unavailable"];

function initializeDataStore() {
  ensureDataDir();

  for (const name of [
    "schools",
    "users",
    "books",
    "copies",
    "donations",
    "borrowings",
    "exchanges",
    "activityLogs",
    "notifications"
  ]) {
    const fullPath = getFilePath(name);
    if (!fs.existsSync(fullPath)) {
      writeCollection(name, []);
    }
  }

  // Normalize users non-destructively (preserving existing real accounts)
  const users = readCollection("users");
  let usersChanged = false;
  const normalizedUsers = users.map(u => {
    const role = VALID_ROLES.includes(u.role) ? u.role : "member";
    const next = {
      id: u.id || crypto.randomUUID(),
      name: typeof u.name === "string" ? u.name : "Community Member",
      email: typeof u.email === "string" ? u.email.toLowerCase() : "",
      passwordHash: u.passwordHash,
      role,
      membershipType: u.membershipType === "school" || role === "school_admin" || role === "student"
        ? "school"
        : "individual",
      organizationName: typeof u.organizationName === "string" ? u.organizationName : "",
      schoolId: u.schoolId || null,
      studentCode: typeof u.studentCode === "string" ? u.studentCode : "",
      grade: typeof u.grade === "string" ? u.grade : "",
      city: typeof u.city === "string" ? u.city : "",
      locality: typeof u.locality === "string" ? u.locality : "",
      preferredHandoverLocation: typeof u.preferredHandoverLocation === "string" ? u.preferredHandoverLocation : "",
      phone: typeof u.phone === "string" ? u.phone : "",
      bio: typeof u.bio === "string" ? u.bio : "",
      status: u.status === "suspended" ? "suspended" : "active",
      isDemo: Boolean(u.isDemo),
      createdAt: u.createdAt || new Date().toISOString()
    };
    if (JSON.stringify(next) !== JSON.stringify(u)) usersChanged = true;
    return next;
  });
  if (usersChanged) writeCollection("users", normalizedUsers);

  // Normalize books and backfill independent physical copies for legacy book records
  const books = readCollection("books");
  const copies = readCollection("copies");
  const usersMap = new Map(normalizedUsers.map(u => [u.id, u]));
  const copiesByBook = new Map();
  copies.forEach(c => {
    if (!copiesByBook.has(c.bookId)) copiesByBook.set(c.bookId, []);
    copiesByBook.get(c.bookId).push(c);
  });

  let booksChanged = false;
  let copiesChanged = false;

  const normalizedBooks = books.map((b, idx) => {
    const sourceType = b.sourceType === "school" || b.sourceType === "library" ? "school" : "community";
    const next = {
      id: b.id || crypto.randomUUID(),
      ownerId: b.ownerId || null,
      schoolId: b.schoolId || null,
      title: typeof b.title === "string" ? b.title : "Untitled Book",
      author: typeof b.author === "string" ? b.author : "Unknown Author",
      category: typeof b.category === "string" ? b.category : "General",
      isbn: typeof b.isbn === "string" ? b.isbn : "",
      description: typeof b.description === "string" ? b.description : "",
      publishedYear: b.publishedYear || null,
      pages: b.pages || null,
      coverTone: typeof b.coverTone === "string" ? b.coverTone : "",
      sourceType,
      isDemo: Boolean(b.isDemo),
      createdAt: b.createdAt || new Date().toISOString(),
      updatedAt: b.updatedAt || b.createdAt || new Date().toISOString()
    };

    // Ensure every legacy book title has at least 1 independent physical copy record
    if (!copiesByBook.has(next.id)) {
      const owner = usersMap.get(next.ownerId);
      const sharingOptions = ["borrow"];
      if (b.exchangeable !== false && sourceType === "community") {
        sharingOptions.push("exchange");
      }
      const legacyCopy = {
        id: crypto.randomUUID(),
        copyCode: `${sourceType === "school" ? "SCH" : "COM"}-LEG-${String(idx + 1).padStart(3, "0")}`,
        bookId: next.id,
        ownerType: sourceType,
        ownerId: next.ownerId,
        schoolId: next.schoolId,
        holdingLibrary: sourceType === "school"
          ? (owner?.organizationName || "School Library")
          : (owner?.locality && owner?.city ? `${owner.locality}, ${owner.city}` : "Community Shelf"),
        shelfLocation: sourceType === "school" ? "General Shelf" : "",
        city: owner?.city || "",
        locality: owner?.locality || "",
        preferredHandoverLocation: owner?.preferredHandoverLocation || "",
        condition: VALID_CONDITIONS.includes(b.condition) ? b.condition : "Good",
        sharingOptions,
        exchangeable: sharingOptions.includes("exchange"),
        status: VALID_COPY_STATUSES.includes(b.status) ? b.status : "available",
        currentHolderId: b.borrowerId || next.ownerId || null,
        activeBorrowingId: b.activeBorrowingId || null,
        activeExchangeId: b.activeExchangeId || null,
        donationId: b.donationId || null,
        donatedById: b.donatedById || null,
        isDemo: Boolean(b.isDemo),
        createdAt: next.createdAt,
        updatedAt: next.updatedAt
      };
      copies.push(legacyCopy);
      copiesByBook.set(next.id, [legacyCopy]);
      copiesChanged = true;
    }

    if (JSON.stringify(next) !== JSON.stringify(b)) booksChanged = true;
    return next;
  });

  if (booksChanged) writeCollection("books", normalizedBooks);
  if (copiesChanged) writeCollection("copies", copies);
}

module.exports = {
  DATA_DIR,
  readCollection,
  writeCollection,
  withWriteLock,
  initializeDataStore
};
