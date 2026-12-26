const bcrypt = require("bcryptjs");
const { readCollection, writeCollection } = require("./dataStore");

// Clearly labeled demonstration-only credentials for college project presentation.
// Passwords are stored strictly as bcrypt hashes in data/users.json and never returned in user records.
const DEMO_ACCOUNTS_CONFIG = [
  {
    id: "demo-admin",
    demoLabel: "Admin",
    name: "OpenShelf Admin",
    email: "admin@openshelf.demo",
    password: process.env.DEMO_ADMIN_PASSWORD || "Admin@2026",
    role: "admin",
    city: "Shivamogga",
    locality: "Platform Office",
    preferredHandoverLocation: "OpenShelf Demo Desk",
    phone: "",
    bio: "Manages public libraries, books, borrowing approvals, donations, membership verification, and demo resets."
  },
  {
    id: "demo-member-1",
    demoLabel: "Member 1",
    name: "Asha Rao",
    email: "member1@openshelf.demo",
    password: process.env.DEMO_MEMBER1_PASSWORD || "Member1@2026",
    role: "member",
    city: "Shivamogga",
    locality: "Vidyanagar",
    preferredHandoverLocation: "Vidyanagar Circle Reading Point",
    phone: "",
    bio: "Community reader sharing Kannada literature, biographies, and self-development books."
  },
  {
    id: "demo-member-2",
    demoLabel: "Member 2",
    name: "Karthik Gowda",
    email: "member2@openshelf.demo",
    password: process.env.DEMO_MEMBER2_PASSWORD || "Member2@2026",
    role: "member",
    city: "Shivamogga",
    locality: "Durgigudi",
    preferredHandoverLocation: "Gandhi Park Main Entrance",
    phone: "",
    bio: "College student sharing science, technology, history, and classic fiction books."
  }
];

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function buildDemoDataset() {
  const LIB_CENTRAL_ID = "demo-lib-shivamogga-central";
  const LIB_LANKESH_ID = "demo-lib-p-lankesh";
  const ADMIN_ID = "demo-admin";

  const users = DEMO_ACCOUNTS_CONFIG.map((cfg, idx) => ({
    id: cfg.id,
    name: cfg.name,
    email: cfg.email,
    passwordHash: bcrypt.hashSync(cfg.password, 8),
    role: cfg.role,
    city: cfg.city,
    locality: cfg.locality,
    preferredHandoverLocation: cfg.preferredHandoverLocation,
    phone: cfg.phone,
    bio: cfg.bio,
    status: "active",
    demoLabel: cfg.demoLabel,
    isDemo: true,
    createdAt: daysAgo(40 - idx * 5)
  }));

  // Two selected public libraries with empty catalogues initially
  const schools = [
    {
      id: LIB_CENTRAL_ID,
      name: "Shivamogga Central Library",
      libraryName: "Shivamogga Central Library",
      address: "B.H. Road, Near District Office Area, Shivamogga, Karnataka (Demo Entry)",
      city: "Shivamogga",
      locality: "B.H. Road",
      contactEmail: "central-demo@openshelf.demo",
      contactPhone: "Demo Contact Only",
      timings: "Tue–Sun, 8:30 AM – 7:30 PM (Sample)",
      membershipFeeNote: "Fee as per library rules.",
      supportedPaymentMethods: ["seva_sindhu", "library_counter"],
      adminUserId: ADMIN_ID,
      description: "Sample public library record demonstrating borrowing requests, availability tracking, and membership records. Not an official partner listing.",
      borrowingRules: {
        maxLoanDays: 14,
        maxActiveLoansPerStudent: 3,
        allowCommunityBorrowing: true,
        lateNote: "Return books to the library counter on or before the due date."
      },
      isDemo: true,
      createdAt: daysAgo(45),
      updatedAt: daysAgo(2)
    },
    {
      id: LIB_LANKESH_ID,
      name: "P. Lankesh Memorial Library",
      libraryName: "P. Lankesh Memorial Library",
      address: "Kuvempu Nagar Main Road, Shivamogga, Karnataka (Demo Entry)",
      city: "Shivamogga",
      locality: "Kuvempu Nagar",
      contactEmail: "lankesh-demo@openshelf.demo",
      contactPhone: "Demo Contact Only",
      timings: "Tue–Sun, 9:00 AM – 7:00 PM (Sample)",
      membershipFeeNote: "Fee as per library rules.",
      supportedPaymentMethods: ["seva_sindhu", "library_counter"],
      adminUserId: ADMIN_ID,
      description: "Sample public library record showcasing Kannada literature, essays, history, and general reference books. Demonstration data only.",
      borrowingRules: {
        maxLoanDays: 14,
        maxActiveLoansPerStudent: 3,
        allowCommunityBorrowing: true,
        lateNote: "Return books to the library counter on or before the due date."
      },
      isDemo: true,
      createdAt: daysAgo(42),
      updatedAt: daysAgo(1)
    }
  ];

  // Clean starting state: no preloaded sample books, borrowings, exchanges, donations, or memberships
  return {
    schools,
    users,
    books: [],
    copies: [],
    borrowings: [],
    exchanges: [],
    donations: [],
    memberships: [],
    activityLogs: [],
    notifications: []
  };
}

function getDemoCredentialsPublic() {
  return DEMO_ACCOUNTS_CONFIG.map(cfg => ({
    id: cfg.id,
    demoLabel: cfg.demoLabel,
    name: cfg.name,
    email: cfg.email,
    password: cfg.password,
    role: cfg.role,
    locality: cfg.locality,
    city: cfg.city,
    description: cfg.role === "admin"
      ? "Opens Admin Dashboard (manages libraries, books, approvals, donations, memberships, reset)"
      : "Opens Community Member Dashboard (shares books, borrows, exchanges, donations, membership)"
  }));
}

function seedDemoDataIfNeeded() {
  const existingSchools = readCollection("schools");
  const existingUsers = readCollection("users");
  const hasBaseDemo =
    existingUsers.some(u => u.id === "demo-admin" && u.role === "admin") &&
    existingUsers.some(u => u.id === "demo-member-1") &&
    existingUsers.some(u => u.id === "demo-member-2") &&
    existingSchools.some(s => s.id === "demo-lib-shivamogga-central") &&
    existingSchools.some(s => s.id === "demo-lib-p-lankesh");

  if (hasBaseDemo) {
    return { seeded: false };
  }
  return resetDemoData();
}

function resetDemoData() {
  const dataset = buildDemoDataset();
  for (const name of Object.keys(dataset)) {
    if (name === "users") {
      // Preserve any newly registered community members while restoring the 3 demo accounts
      const existing = readCollection(name);
      const preserved = existing.filter(item => item && item.isDemo === false);
      const existingIds = new Set(preserved.map(item => item.id));
      const fresh = dataset[name].filter(item => !existingIds.has(item.id));
      writeCollection(name, [...fresh, ...preserved]);
    } else {
      writeCollection(name, dataset[name]);
    }
  }
  return {
    seeded: true,
    counts: {
      libraries: dataset.schools.length,
      libraryBooks: 0,
      communityBooks: 0,
      demoUsers: dataset.users.length,
      borrowings: 0,
      exchanges: 0,
      donations: 0,
      memberships: 0
    }
  };
}

module.exports = {
  DEMO_ACCOUNTS_CONFIG,
  getDemoCredentialsPublic,
  seedDemoDataIfNeeded,
  resetDemoData
};
