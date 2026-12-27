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
  sales: "sales.json",
  memberships: "memberships.json",
  activityLogs: "activityLogs.json",
  notifications: "notifications.json"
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

function initializeDataStore() {
  ensureDataDir();

  for (const name of Object.keys(COLLECTION_FILES)) {
    const fullPath = getFilePath(name);
    if (!fs.existsSync(fullPath)) {
      writeCollection(name, []);
    }
  }
}

module.exports = {
  DATA_DIR,
  readCollection,
  writeCollection,
  withWriteLock,
  initializeDataStore
};
