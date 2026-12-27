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
    locality: "Vidya Nagar",
    preferredHandoverLocation: "Vidya Nagar Circle Reading Point",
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

  // Two selected public libraries in Shivamogga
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

  // Exactly 5 demonstration books for Shivamogga Central Library
  const centralBookDefs = [
    { id: "demo-book-scl-01", code: "SCL-001", title: "Wings of Fire", author: "A. P. J. Abdul Kalam", category: "Biography", isbn: "9788173711466", shelf: "Biography · Rack A1", tone: "forest", condition: "Good", desc: "Autobiography of Dr. A. P. J. Abdul Kalam tracing his journey from Rameswaram to India's space and missile programs. (DEMONSTRATION DATA)" },
    { id: "demo-book-scl-02", code: "SCL-002", title: "Malgudi Days", author: "R. K. Narayan", category: "Fiction", isbn: "9788185986173", shelf: "Fiction · Rack B2", tone: "sage", condition: "Good", desc: "Beloved collection of short stories set in the fictional South Indian town of Malgudi. (DEMONSTRATION DATA)" },
    { id: "demo-book-scl-03", code: "SCL-003", title: "A Brief History of Time", author: "Stephen Hawking", category: "Science & Technology", isbn: "9780553380163", shelf: "Science · Rack C1", tone: "teal", condition: "Like New", desc: "Accessible introduction to cosmology, black holes, space-time, and the origins of the universe. (DEMONSTRATION DATA)" },
    { id: "demo-book-scl-04", code: "SCL-004", title: "The Discovery of India", author: "Jawaharlal Nehru", category: "History", isbn: "9780143031031", shelf: "History · Rack D1", tone: "slate", condition: "Good", desc: "Historical overview of India's cultural heritage, philosophy, and freedom movement. (DEMONSTRATION DATA)" },
    { id: "demo-book-scl-05", code: "SCL-005", title: "Atomic Habits", author: "James Clear", category: "Self-Development", isbn: "9781847941831", shelf: "Self-Dev · Rack E1", tone: "moss", condition: "New", desc: "Practical guide to building small daily habits that compound into meaningful change. (DEMONSTRATION DATA)" }
  ];

  // Exactly 5 demonstration books for P. Lankesh Memorial Library
  const lankeshBookDefs = [
    { id: "demo-book-plm-01", code: "PLM-001", title: "Huli Mavina Mara", author: "P. Lankesh", category: "Biography", isbn: "", shelf: "Kannada · Shelf K1", tone: "forest", condition: "Good", desc: "Widely read Kannada autobiography reflecting on literature, journalism, and Karnataka society. (DEMONSTRATION DATA)" },
    { id: "demo-book-plm-02", code: "PLM-002", title: "Kusumabale", author: "Devanura Mahadeva", category: "Kannada Literature", isbn: "", shelf: "Kannada · Shelf K2", tone: "sage", condition: "Good", desc: "Acclaimed Kannada literary work blending poetic realism and folk storytelling. (DEMONSTRATION DATA)" },
    { id: "demo-book-plm-03", code: "PLM-003", title: "Malegalalli Madumagalu", author: "Kuvempu", category: "Kannada Literature", isbn: "", shelf: "Kannada · Shelf K1", tone: "moss", condition: "Like New", desc: "Epic Kannada novel set in the misty Malnad hills portraying rural life and nature. (DEMONSTRATION DATA)" },
    { id: "demo-book-plm-04", code: "PLM-004", title: "Mookajjiya Kanasugalu", author: "K. Shivaram Karanth", category: "Kannada Literature", isbn: "", shelf: "Kannada · Shelf K3", tone: "teal", condition: "Good", desc: "Jnanpith Award-winning novel exploring history, myth, and human curiosity through an elderly grandmother. (DEMONSTRATION DATA)" },
    { id: "demo-book-plm-05", code: "PLM-005", title: "Samskara", author: "U. R. Ananthamurthy", category: "Fiction", isbn: "9780195609196", shelf: "Fiction · Shelf F1", tone: "amber", condition: "Good", desc: "Classic modern Indian novel examining tradition, conscience, and social change. (DEMONSTRATION DATA)" }
  ];

  const books = [];
  const copies = [];

  const addLibraryBooks = (defs, library, dayOffset) => {
    defs.forEach((def, idx) => {
      const createdAt = daysAgo(dayOffset - idx);
      books.push({
        id: def.id,
        ownerId: ADMIN_ID,
        schoolId: library.id,
        title: def.title,
        author: def.author,
        category: def.category,
        isbn: def.isbn,
        description: def.desc,
        publishedYear: null,
        pages: null,
        coverTone: def.tone,
        sourceType: "school",
        isDemo: true,
        createdAt,
        updatedAt: daysAgo(1)
      });

      copies.push({
        id: `${def.id}-c1`,
        copyCode: def.code,
        bookId: def.id,
        ownerType: "school",
        ownerId: ADMIN_ID,
        schoolId: library.id,
        holdingLibrary: library.name,
        shelfLocation: def.shelf,
        city: library.city,
        locality: library.locality,
        preferredHandoverLocation: `${library.name} Counter`,
        condition: def.condition,
        sharingOptions: ["borrow"],
        deliveryOptions: ["mutual_pickup"],
        askingPrice: 0,
        exchangeable: false,
        status: "available",
        currentHolderId: ADMIN_ID,
        activeBorrowingId: null,
        activeExchangeId: null,
        donationId: null,
        donatedById: null,
        isDemo: true,
        createdAt,
        updatedAt: daysAgo(1)
      });
    });
  };

  addLibraryBooks(centralBookDefs, schools[0], 30);
  addLibraryBooks(lankeshBookDefs, schools[1], 24);

  // Zero personal listings, zero borrowings, zero exchanges, zero sales, zero donations, zero memberships initially
  return {
    schools,
    users,
    books,
    copies,
    borrowings: [],
    exchanges: [],
    sales: [],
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
      : "Opens Community Member Dashboard (shares books, borrows, exchanges, sales, donations, membership)"
  }));
}

function seedDemoDataIfNeeded() {
  const existingSchools = readCollection("schools");
  const existingUsers = readCollection("users");
  const existingBooks = readCollection("books");
  const hasBaseDemo =
    existingUsers.some(u => u.id === "demo-admin" && u.role === "admin") &&
    existingUsers.some(u => u.id === "demo-member-1") &&
    existingUsers.some(u => u.id === "demo-member-2") &&
    existingSchools.some(s => s.id === "demo-lib-shivamogga-central") &&
    existingSchools.some(s => s.id === "demo-lib-p-lankesh") &&
    existingBooks.some(b => b.id === "demo-book-scl-01") &&
    existingBooks.some(b => b.id === "demo-book-plm-01");

  if (hasBaseDemo) {
    return { seeded: false };
  }
  return resetDemoData();
}

function resetDemoData() {
  const dataset = buildDemoDataset();
  for (const name of Object.keys(dataset)) {
    if (name === "users") {
      // Preserve newly registered community members while restoring the 3 demo accounts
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
      libraryBooks: dataset.books.filter(b => b.sourceType === "school").length,
      communityBooks: 0,
      demoUsers: dataset.users.length,
      borrowings: 0,
      exchanges: 0,
      sales: 0,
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
