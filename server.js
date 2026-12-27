const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");

const { initializeDataStore, readCollection, writeCollection } = require("./server/dataStore");
const { seedDemoDataIfNeeded } = require("./server/seedDemoData");
const { getSessionSecret, attachUser, requireCsrfGuard } = require("./server/middleware/auth");
const { makeId, isValidEmail } = require("./server/utils/helpers");

const authRoutes = require("./server/routes/authRoutes");
const dashboardRoutes = require("./server/routes/dashboardRoutes");
const bookRoutes = require("./server/routes/bookRoutes");
const donationRoutes = require("./server/routes/donationRoutes");
const borrowingRoutes = require("./server/routes/borrowingRoutes");
const exchangeRoutes = require("./server/routes/exchangeRoutes");
const saleRoutes = require("./server/routes/saleRoutes");
const memberRoutes = require("./server/routes/memberRoutes");
const schoolRoutes = require("./server/routes/schoolRoutes");
const membershipRoutes = require("./server/routes/membershipRoutes");
const reportRoutes = require("./server/routes/reportRoutes");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const INDEX_HTML = path.join(PUBLIC_DIR, "index.html");

app.set("trust proxy", 1);
app.use(express.json({ limit: "256kb" }));

const sessionSecret = getSessionSecret();

app.use((req, res, next) => {
  const isHttps = req.secure || req.get("x-forwarded-proto") === "https";
  const origSetHeader = res.setHeader.bind(res);
  res.setHeader = function patchedSetHeader(name, value) {
    if (String(name).toLowerCase() === "set-cookie" && isHttps) {
      const addAttrs = cookieStr => {
        let updated = String(cookieStr);
        if (!/SameSite=/i.test(updated)) {
          updated += "; SameSite=None";
        } else {
          updated = updated.replace(/SameSite=Lax/i, "SameSite=None");
        }
        if (!/;\s*Secure/i.test(updated)) updated += "; Secure";
        if (!/;\s*Partitioned/i.test(updated)) updated += "; Partitioned";
        return updated;
      };
      value = Array.isArray(value) ? value.map(addAttrs) : addAttrs(value);
    }
    return origSetHeader(name, value);
  };
  next();
});

app.use(
  session({
    name: "openshelf.sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    proxy: true,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: "auto",
      maxAge: 1000 * 60 * 60 * 6
    }
  })
);

app.use(express.static(PUBLIC_DIR));

let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      initializeDataStore();
      seedDemoDataIfNeeded();
      await syncEnvAdminIfConfigured();
    })().catch(error => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

app.use("/api", async (req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api", attachUser);
app.use("/api", requireCsrfGuard);

app.use("/api", authRoutes);
app.use("/api", dashboardRoutes);
app.use("/api", bookRoutes);
app.use("/api", donationRoutes);
app.use("/api", borrowingRoutes);
app.use("/api", exchangeRoutes);
app.use("/api", saleRoutes);
app.use("/api", memberRoutes);
app.use("/api", schoolRoutes);
app.use("/api", membershipRoutes);
app.use("/api", reportRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.get("/", (req, res) => {
  res.sendFile(INDEX_HTML);
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/") || path.extname(req.path)) {
    return next();
  }
  res.sendFile(INDEX_HTML);
});

app.use((err, req, res, _next) => {
  console.error("Unhandled server error:", err.message);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

async function syncEnvAdminIfConfigured() {
  const envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD || "";
  if (!envEmail || !envPassword || !isValidEmail(envEmail) || envPassword.length < 8) {
    return;
  }
  const users = readCollection("users");
  const passwordHash = await bcrypt.hash(envPassword, 10);
  const existing = users.find(u => u.email === envEmail);
  if (existing) {
    existing.role = "admin";
    existing.status = "active";
    existing.passwordHash = passwordHash;
  } else {
    users.push({
      id: makeId(),
      name: "OpenShelf Administrator",
      email: envEmail,
      passwordHash,
      role: "admin",
      membershipType: "individual",
      organizationName: "OpenShelf Platform",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "",
      locality: "",
      preferredHandoverLocation: "",
      phone: "",
      bio: "Platform Administrator",
      status: "active",
      isDemo: false,
      createdAt: new Date().toISOString()
    });
  }
  writeCollection("users", users);
}

async function startServer() {
  await ensureInitialized();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`OpenShelf Digital Public Library running at http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  startServer().catch(error => {
    console.error("Failed to start OpenShelf server:", error);
    process.exit(1);
  });
}

app.app = app;
app.startServer = startServer;
app.ensureInitialized = ensureInitialized;

module.exports = app;
