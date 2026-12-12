const bcrypt = require("bcryptjs");
const { readCollection, writeCollection } = require("./dataStore");

// Clearly identified test password strictly for fictional demonstration accounts only (never real accounts or Platform Admin)
const DEMO_ACCOUNT_PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD || "OpenShelfDemo#2026";

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 86400000).toISOString();
}

function buildDemoDataset() {
  const demoHash = bcrypt.hashSync(DEMO_ACCOUNT_PASSWORD, 8);

  const SCHOOL_ID = "demo-school-gvhs";
  const SCHOOL_ADMIN_ID = "demo-user-school-admin";

  const schools = [
    {
      id: SCHOOL_ID,
      name: "Green Valley Public High School",
      libraryName: "Vidya Jyoti School Library",
      address: "42 Knowledge Park Road, Jayanagar 4th Block, Bengaluru 560011 (Fictional Demo Campus)",
      city: "Bengaluru",
      locality: "Jayanagar",
      contactEmail: "library@greenvalley-demo.example",
      contactPhone: "+91-80-5550-0142",
      adminUserId: SCHOOL_ADMIN_ID,
      borrowingRules: {
        maxLoanDays: 14,
        maxActiveLoansPerStudent: 3,
        allowCommunityBorrowing: true,
        lateNote: "Students return books to the Vidya Jyoti circulation desk within 14 days; renewals available before due date."
      },
      isDemo: true,
      createdAt: daysAgo(60),
      updatedAt: daysAgo(2)
    }
  ];

  const users = [
    {
      id: SCHOOL_ADMIN_ID,
      name: "Meera Nair",
      email: "meera.librarian@greenvalley-demo.example",
      passwordHash: demoHash,
      role: "school_admin",
      membershipType: "school",
      organizationName: "Green Valley Public High School",
      schoolId: SCHOOL_ID,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Jayanagar",
      preferredHandoverLocation: "Vidya Jyoti School Library Circulation Desk",
      phone: "+91-80-5550-0142",
      bio: "Chief Librarian at Green Valley Public High School managing physical copy inventory and student reading circles.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(60)
    },
    // 4 School Student Accounts
    {
      id: "demo-student-rohan",
      name: "Rohan Kulkarni",
      email: "rohan.k@greenvalley-demo.example",
      passwordHash: demoHash,
      role: "student",
      membershipType: "school",
      organizationName: "Green Valley Public High School",
      schoolId: SCHOOL_ID,
      studentCode: "GVHS-2026-01",
      grade: "Grade 10-A",
      city: "Bengaluru",
      locality: "Jayanagar",
      preferredHandoverLocation: "Vidya Jyoti School Library Desk",
      phone: "",
      bio: "Science club member exploring astrophysics and software fundamentals.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(45)
    },
    {
      id: "demo-student-ananya",
      name: "Ananya Deshmukh",
      email: "ananya.d@greenvalley-demo.example",
      passwordHash: demoHash,
      role: "student",
      membershipType: "school",
      organizationName: "Green Valley Public High School",
      schoolId: SCHOOL_ID,
      studentCode: "GVHS-2026-02",
      grade: "Grade 11-B",
      city: "Bengaluru",
      locality: "JP Nagar",
      preferredHandoverLocation: "Vidya Jyoti School Library Desk",
      phone: "",
      bio: "Debate society captain reading history, biographies, and productivity books.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(44)
    },
    {
      id: "demo-student-kabir",
      name: "Kabir Menon",
      email: "kabir.m@greenvalley-demo.example",
      passwordHash: demoHash,
      role: "student",
      membershipType: "school",
      organizationName: "Green Valley Public High School",
      schoolId: SCHOOL_ID,
      studentCode: "GVHS-2026-03",
      grade: "Grade 9-C",
      city: "Bengaluru",
      locality: "Basavanagudi",
      preferredHandoverLocation: "Vidya Jyoti School Library Desk",
      phone: "",
      bio: "Astronomy enthusiast and young reader.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(42)
    },
    {
      id: "demo-student-diya",
      name: "Diya Subramanian",
      email: "diya.s@greenvalley-demo.example",
      passwordHash: demoHash,
      role: "student",
      membershipType: "school",
      organizationName: "Green Valley Public High School",
      schoolId: SCHOOL_ID,
      studentCode: "GVHS-2026-04",
      grade: "Grade 12-A",
      city: "Bengaluru",
      locality: "BTM Layout",
      preferredHandoverLocation: "Vidya Jyoti School Library Desk",
      phone: "",
      bio: "Literature editor preparing for university entrance exams.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(40)
    },
    // 5 Fictional Community Members
    {
      id: "demo-member-aarav",
      name: "Aarav Sharma",
      email: "aarav.sharma@openshelf-demo.example",
      passwordHash: demoHash,
      role: "member",
      membershipType: "individual",
      organizationName: "",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Vidyanagar",
      preferredHandoverLocation: "Vidyanagar Public Park Main Gate",
      phone: "+91-90000-01001 (Demo)",
      bio: "Community reader sharing biographies, behavioral economics, and creative thinking books.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(50)
    },
    {
      id: "demo-member-sneha",
      name: "Sneha Reddy",
      email: "sneha.reddy@openshelf-demo.example",
      passwordHash: demoHash,
      role: "member",
      membershipType: "individual",
      organizationName: "",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Indiranagar",
      preferredHandoverLocation: "Indiranagar Metro East Plaza",
      phone: "+91-90000-01002 (Demo)",
      bio: "Product designer who loves swapping design, mindfulness, and modern history reads.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(48)
    },
    {
      id: "demo-member-vikram",
      name: "Vikram Joshi",
      email: "vikram.joshi@openshelf-demo.example",
      passwordHash: demoHash,
      role: "member",
      membershipType: "individual",
      organizationName: "",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Koramangala",
      preferredHandoverLocation: "Koramangala BDA Complex Bookshop",
      phone: "+91-90000-01003 (Demo)",
      bio: "Startup mentor donating engineering guides and exchanging leadership books.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(46)
    },
    {
      id: "demo-member-fatima",
      name: "Fatima Khan",
      email: "fatima.khan@openshelf-demo.example",
      passwordHash: demoHash,
      role: "member",
      membershipType: "individual",
      organizationName: "",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Malleswaram",
      preferredHandoverLocation: "Malleswaram 8th Cross Library Courtyard",
      phone: "+91-90000-01004 (Demo)",
      bio: "History teacher and active book donor supporting local school libraries.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(45)
    },
    {
      id: "demo-member-nikhil",
      name: "Nikhil Verma",
      email: "nikhil.verma@openshelf-demo.example",
      passwordHash: demoHash,
      role: "member",
      membershipType: "individual",
      organizationName: "",
      schoolId: null,
      studentCode: "",
      grade: "",
      city: "Bengaluru",
      locality: "Whitefield",
      preferredHandoverLocation: "Whitefield Forum Courtyard Cafe",
      phone: "+91-90000-01005 (Demo)",
      bio: "Weekend book club organizer exchanging popular science and personal finance titles.",
      status: "active",
      isDemo: true,
      createdAt: daysAgo(43)
    }
  ];

  // 30 School Library Titles -> Exactly 50 Independent Physical Copies
  const schoolCatalogSpecs = [
    // Fiction (5 titles, 9 copies)
    { id: "demo-book-gvhs-01", code: "GVHS-FIC-01", title: "Malgudi Days", author: "R. K. Narayan", category: "Fiction", isbn: "9780143039655", year: 1943, pages: 264, tone: "amber", shelf: "Section A · Shelf 1", copies: ["Like New", "Good"], desc: "Timeless short stories set in the fictional South Indian town of Malgudi celebrating everyday humor and humanity." },
    { id: "demo-book-gvhs-02", code: "GVHS-FIC-02", title: "The Alchemist", author: "Paulo Coelho", category: "Fiction", isbn: "9780062315007", year: 1988, pages: 208, tone: "cobalt", shelf: "Section A · Shelf 1", copies: ["New", "Good"], desc: "An allegorical fable following Santiago on a journey of self-discovery across the Egyptian desert." },
    { id: "demo-book-gvhs-03", code: "GVHS-FIC-03", title: "To Kill a Mockingbird", author: "Harper Lee", category: "Fiction", isbn: "9780061120084", year: 1960, pages: 336, tone: "slate", shelf: "Section A · Shelf 2", copies: ["Good", "Fair"], desc: "A coming-of-age classic exploring moral courage, empathy, and justice in a small town." },
    { id: "demo-book-gvhs-04", code: "GVHS-FIC-04", title: "The Kite Runner", author: "Khaled Hosseini", category: "Fiction", isbn: "9781594631931", year: 2003, pages: 371, tone: "indigo", shelf: "Section A · Shelf 2", copies: ["Like New", "Good"], desc: "A deeply moving story of childhood friendship, loyalty, and redemption across decades." },
    { id: "demo-book-gvhs-05", code: "GVHS-FIC-05", title: "The Guide", author: "R. K. Narayan", category: "Fiction", isbn: "9780143039648", year: 1958, pages: 256, tone: "teal", shelf: "Section A · Shelf 3", copies: ["Good"], desc: "Sahitya Akademi Award-winning novel tracing Raju's transformation from railway guide to reluctant sage." },

    // Science & Technology (5 titles, 9 copies)
    { id: "demo-book-gvhs-06", code: "GVHS-SCI-01", title: "A Brief History of Time", author: "Stephen Hawking", category: "Science & Technology", isbn: "9780553380163", year: 1988, pages: 212, tone: "indigo", shelf: "Section B · Shelf 1", copies: ["Like New", "Good"], desc: "Accessible landmark exploration of black holes, space-time, and the origins of our universe." },
    { id: "demo-book-gvhs-07", code: "GVHS-SCI-02", title: "Clean Code", author: "Robert C. Martin", category: "Science & Technology", isbn: "9780132350884", year: 2008, pages: 464, tone: "cobalt", shelf: "Section B · Shelf 1", copies: ["New", "Like New"], desc: "Practical handbook of agile software craftsmanship covering readable, maintainable code." },
    { id: "demo-book-gvhs-08", code: "GVHS-SCI-03", title: "Cosmos", author: "Carl Sagan", category: "Science & Technology", isbn: "9780345539434", year: 1980, pages: 432, tone: "sky", shelf: "Section B · Shelf 2", copies: ["Good", "Like New"], desc: "An inspiring journey through 15 billion years of cosmic evolution, science, and civilization." },
    { id: "demo-book-gvhs-09", code: "GVHS-SCI-04", title: "The Pragmatic Programmer", author: "David Thomas & Andrew Hunt", category: "Science & Technology", isbn: "9780135957059", year: 2019, pages: 352, tone: "teal", shelf: "Section B · Shelf 2", copies: ["Like New", "Good"], desc: "Core practices and engineering habits for building adaptable, resilient software systems." },
    { id: "demo-book-gvhs-10", code: "GVHS-SCI-05", title: "Introduction to Algorithms", author: "Thomas H. Cormen", category: "Science & Technology", isbn: "9780262046305", year: 2022, pages: 1312, tone: "slate", shelf: "Section B · Shelf 3", copies: ["New"], desc: "Comprehensive reference covering data structures, graph algorithms, and computational complexity." },

    // Biography (5 titles, 8 copies)
    { id: "demo-book-gvhs-11", code: "GVHS-BIO-01", title: "Wings of Fire", author: "A. P. J. Abdul Kalam", category: "Biography", isbn: "9788173711466", year: 1999, pages: 180, tone: "sky", shelf: "Section C · Shelf 1", copies: ["Like New", "Good"], desc: "Autobiography of India's Missile Man and former President celebrating curiosity, perseverance, and national service." },
    { id: "demo-book-gvhs-12", code: "GVHS-BIO-02", title: "Steve Jobs", author: "Walter Isaacson", category: "Biography", isbn: "9781451648539", year: 2011, pages: 656, tone: "slate", shelf: "Section C · Shelf 1", copies: ["Good", "Fair"], desc: "Definitive biography examining the intersection of design, technology, and visionary product craft." },
    { id: "demo-book-gvhs-13", code: "GVHS-BIO-03", title: "The Diary of a Young Girl", author: "Anne Frank", category: "Biography", isbn: "9780553296983", year: 1947, pages: 283, tone: "rose", shelf: "Section C · Shelf 2", copies: ["Like New", "Good"], desc: "An enduring firsthand account of hope, courage, and humanity during World War II." },
    { id: "demo-book-gvhs-14", code: "GVHS-BIO-04", title: "Long Walk to Freedom", author: "Nelson Mandela", category: "Biography", isbn: "9780316548182", year: 1994, pages: 656, tone: "emerald", shelf: "Section C · Shelf 2", copies: ["Good"], desc: "Nelson Mandela's inspiring chronicle of resilience, reconciliation, and leadership." },
    { id: "demo-book-gvhs-15", code: "GVHS-BIO-05", title: "Educated", author: "Tara Westover", category: "Biography", isbn: "9780399590504", year: 2018, pages: 334, tone: "amber", shelf: "Section C · Shelf 3", copies: ["Like New"], desc: "A powerful memoir about self-invention and the transformative reach of formal education." },

    // History (5 titles, 8 copies)
    { id: "demo-book-gvhs-16", code: "GVHS-HIS-01", title: "Sapiens: A Brief History of Humankind", author: "Yuval Noah Harari", category: "History", isbn: "9780062316097", year: 2014, pages: 464, tone: "amber", shelf: "Section D · Shelf 1", copies: ["Like New", "Good"], desc: "Sweeping synthesis of human history from the Cognitive Revolution to modern science." },
    { id: "demo-book-gvhs-17", code: "GVHS-HIS-02", title: "The Discovery of India", author: "Jawaharlal Nehru", category: "History", isbn: "9780143031031", year: 1946, pages: 656, tone: "indigo", shelf: "Section D · Shelf 1", copies: ["Good", "Like New"], desc: "A rich exploration of India's cultural heritage, philosophy, and historical continuity." },
    { id: "demo-book-gvhs-18", code: "GVHS-HIS-03", title: "Guns, Germs, and Steel", author: "Jared Diamond", category: "History", isbn: "9780393354324", year: 1997, pages: 528, tone: "teal", shelf: "Section D · Shelf 2", copies: ["Good", "Fair"], desc: "Pulitzer Prize-winning analysis of how geography and environment shaped human societies." },
    { id: "demo-book-gvhs-19", code: "GVHS-HIS-04", title: "India After Gandhi", author: "Ramachandra Guha", category: "History", isbn: "9780060958589", year: 2007, pages: 912, tone: "cobalt", shelf: "Section D · Shelf 2", copies: ["Like New"], desc: "Authoritative modern narrative of the world's largest democracy since 1947." },
    { id: "demo-book-gvhs-20", code: "GVHS-HIS-05", title: "The Silk Roads", author: "Peter Frankopan", category: "History", isbn: "9781101912379", year: 2015, pages: 672, tone: "rose", shelf: "Section D · Shelf 3", copies: ["Good"], desc: "A global history centered on the trade routes that connected East and West for millennia." },

    // Self-Development (5 titles, 8 copies)
    { id: "demo-book-gvhs-21", code: "GVHS-SLF-01", title: "Atomic Habits", author: "James Clear", category: "Self-Development", isbn: "9780735211292", year: 2018, pages: 320, tone: "cobalt", shelf: "Section E · Shelf 1", copies: ["New", "Like New"], desc: "Evidence-based framework showing how tiny daily improvements compound into lasting personal change." },
    { id: "demo-book-gvhs-22", code: "GVHS-SLF-02", title: "Deep Work", author: "Cal Newport", category: "Self-Development", isbn: "9781455586691", year: 2016, pages: 296, tone: "sky", shelf: "Section E · Shelf 1", copies: ["Like New", "Good"], desc: "Practical rules for cultivating distraction-free focus in a noisy digital world." },
    { id: "demo-book-gvhs-23", code: "GVHS-SLF-03", title: "The 7 Habits of Highly Effective People", author: "Stephen R. Covey", category: "Self-Development", isbn: "9781982137274", year: 1989, pages: 432, tone: "emerald", shelf: "Section E · Shelf 2", copies: ["Good", "Fair"], desc: "Principle-centered guide to personal leadership, prioritization, and collaborative teamwork." },
    { id: "demo-book-gvhs-24", code: "GVHS-SLF-04", title: "Mindset: The New Psychology of Success", author: "Carol S. Dweck", category: "Self-Development", isbn: "9780345472328", year: 2006, pages: 320, tone: "teal", shelf: "Section E · Shelf 2", copies: ["Like New"], desc: "Research-backed insights into how a growth mindset fuels learning and resilience." },
    { id: "demo-book-gvhs-25", code: "GVHS-SLF-05", title: "The Power of Habit", author: "Charles Duhigg", category: "Self-Development", isbn: "9780812981605", year: 2012, pages: 416, tone: "amber", shelf: "Section E · Shelf 3", copies: ["Good"], desc: "Clear explanation of the cue-routine-reward habit loop in individuals and communities." },

    // Education & Reference (5 titles, 8 copies)
    { id: "demo-book-gvhs-26", code: "GVHS-REF-01", title: "Concise Oxford English Dictionary", author: "Oxford Languages", category: "Education & Reference", isbn: "9780199601080", year: 2011, pages: 1682, tone: "indigo", shelf: "Reference Bay · Shelf 1", copies: ["Like New", "Good"], desc: "Authoritative student and community desk dictionary with clear usage guidance and etymology." },
    { id: "demo-book-gvhs-27", code: "GVHS-REF-02", title: "Concepts of Physics (Vol. 1)", author: "H. C. Verma", category: "Education & Reference", isbn: "9788177091878", year: 2017, pages: 462, tone: "cobalt", shelf: "Reference Bay · Shelf 1", copies: ["New", "Good"], desc: "Clear conceptual physics textbook with worked examples and foundational problem sets." },
    { id: "demo-book-gvhs-28", code: "GVHS-REF-03", title: "English Grammar in Use", author: "Raymond Murphy", category: "Education & Reference", isbn: "9781108457651", year: 2019, pages: 390, tone: "sky", shelf: "Reference Bay · Shelf 2", copies: ["Like New", "Good"], desc: "Self-study reference and practice book trusted by students and educators worldwide." },
    { id: "demo-book-gvhs-29", code: "GVHS-REF-04", title: "World Atlas & Geography Reference", author: "DK Publishing", category: "Education & Reference", isbn: "9780241417485", year: 2020, pages: 360, tone: "emerald", shelf: "Reference Bay · Shelf 2", copies: ["New"], desc: "High-detail political and physical maps paired with climate and demographic reference data." },
    { id: "demo-book-gvhs-30", code: "GVHS-REF-05", title: "Encyclopedia of Space & Astronomy", author: "DK Publishing", category: "Education & Reference", isbn: "9781465494283", year: 2020, pages: 304, tone: "slate", shelf: "Reference Bay · Shelf 3", copies: ["Like New"], desc: "Illustrated reference guide to planets, stars, telescopes, and space exploration milestones." }
  ];

  const books = [];
  const copies = [];

  schoolCatalogSpecs.forEach((spec, idx) => {
    books.push({
      id: spec.id,
      ownerId: SCHOOL_ADMIN_ID,
      schoolId: SCHOOL_ID,
      title: spec.title,
      author: spec.author,
      category: spec.category,
      isbn: spec.isbn,
      description: spec.desc,
      publishedYear: spec.year,
      pages: spec.pages,
      coverTone: spec.tone,
      sourceType: "school",
      isDemo: true,
      createdAt: daysAgo(58 - Math.floor(idx / 2)),
      updatedAt: daysAgo(2)
    });

    spec.copies.forEach((condition, cIdx) => {
      const copyNum = cIdx + 1;
      const copyId = `${spec.id.replace("demo-book-", "demo-copy-")}-c${copyNum}`;
      const isDonatedCopy = spec.id === "demo-book-gvhs-17" && copyNum === 2;
      copies.push({
        id: copyId,
        copyCode: `${spec.code}-C${copyNum}`,
        bookId: spec.id,
        ownerType: "school",
        ownerId: SCHOOL_ADMIN_ID,
        schoolId: SCHOOL_ID,
        holdingLibrary: "Vidya Jyoti School Library, Green Valley Public High School",
        shelfLocation: spec.shelf,
        city: "Bengaluru",
        locality: "Jayanagar",
        preferredHandoverLocation: "Vidya Jyoti School Library Circulation Desk",
        condition,
        sharingOptions: ["borrow"],
        exchangeable: false,
        status: "available",
        currentHolderId: SCHOOL_ADMIN_ID,
        activeBorrowingId: null,
        activeExchangeId: null,
        donationId: isDonatedCopy ? "demo-don-approved" : null,
        donatedById: isDonatedCopy ? "demo-member-fatima" : null,
        isDemo: true,
        createdAt: daysAgo(55 - idx),
        updatedAt: daysAgo(2)
      });
    });
  });

  // 14 Community Member Physical Books across 5 Fictional Demo Members
  const communitySpecs = [
    // Aarav Sharma (Vidyanagar)
    { id: "demo-book-com-01", copyId: "demo-copy-com-01", code: "COM-BLR-001", ownerId: "demo-member-aarav", title: "Wings of Fire (Community Copy)", author: "A. P. J. Abdul Kalam", category: "Biography", isbn: "9788173711466", year: 1999, pages: 180, tone: "sky", condition: "Like New", sharing: ["borrow", "exchange"], desc: "Personal paperback in great shape—happy to lend locally in Vidyanagar or swap for a biography." },
    { id: "demo-book-com-02", copyId: "demo-copy-com-02", code: "COM-BLR-002", ownerId: "demo-member-aarav", title: "Thinking, Fast and Slow", author: "Daniel Kahneman", category: "Self-Development", isbn: "9780374533557", year: 2011, pages: 499, tone: "cobalt", condition: "Good", sharing: ["borrow"], desc: "Groundbreaking tour of the two systems that drive human judgment and decision-making." },
    { id: "demo-book-com-03", copyId: "demo-copy-com-03", code: "COM-BLR-003", ownerId: "demo-member-aarav", title: "Show Your Work!", author: "Austin Kleon", category: "Self-Development", isbn: "9780761178972", year: 2014, pages: 224, tone: "amber", condition: "Like New", sharing: ["exchange", "borrow"], desc: "Ten ways to share your creative process and build a thoughtful community." },

    // Sneha Reddy (Indiranagar)
    { id: "demo-book-com-04", copyId: "demo-copy-com-04", code: "COM-BLR-004", ownerId: "demo-member-sneha", title: "Ikigai: The Japanese Secret to a Long and Happy Life", author: "Hector Garcia & Francesc Miralles", category: "Self-Development", isbn: "9780143130727", year: 2017, pages: 208, tone: "teal", condition: "New", sharing: ["borrow", "exchange"], desc: "Gentle guide to finding purpose, flow, and joy in daily routines." },
    { id: "demo-book-com-05", copyId: "demo-copy-com-05", code: "COM-BLR-005", ownerId: "demo-member-sneha", title: "Start With Why", author: "Simon Sinek", category: "Self-Development", isbn: "9781591846444", year: 2009, pages: 256, tone: "indigo", condition: "Good", sharing: ["exchange"], desc: "How great leaders and organizations inspire action by starting with clear purpose." },
    // Originally owned by Sneha, now owned by Nikhil after completed exchange!
    { id: "demo-book-com-06", copyId: "demo-copy-com-06", code: "COM-BLR-006", ownerId: "demo-member-nikhil", title: "The Psychology of Money", author: "Morgan Housel", category: "Education & Reference", isbn: "9780857197689", year: 2020, pages: 256, tone: "emerald", condition: "Like New", sharing: ["borrow", "exchange"], desc: "Timeless lessons on wealth, patience, and rational decision-making (exchanged with Sneha)." },

    // Vikram Joshi (Koramangala)
    { id: "demo-book-com-07", copyId: "demo-copy-com-07", code: "COM-BLR-007", ownerId: "demo-member-vikram", title: "The Lean Startup", author: "Eric Ries", category: "Science & Technology", isbn: "9780307887894", year: 2011, pages: 336, tone: "cobalt", condition: "Good", sharing: ["exchange", "borrow"], desc: "Validated learning and rapid experimentation practices for product builders." },
    { id: "demo-book-com-08", copyId: "demo-copy-com-08", code: "COM-BLR-008", ownerId: "demo-member-vikram", title: "Zero to One", author: "Peter Thiel", category: "Science & Technology", isbn: "9780804139298", year: 2014, pages: 224, tone: "sky", condition: "Like New", sharing: ["borrow"], desc: "Notes on building genuinely new technology and thinking independently about the future." },
    { id: "demo-book-com-14", copyId: "demo-copy-com-14", code: "COM-BLR-014", ownerId: "demo-member-vikram", title: "Don't Make Me Think", author: "Steve Krug", category: "Science & Technology", isbn: "9780321965516", year: 2014, pages: 216, tone: "teal", condition: "Good", sharing: ["donate", "borrow"], desc: "Common-sense guide to web and mobile usability—open for borrowing or permanent donation to a student." },

    // Fatima Khan (Malleswaram)
    { id: "demo-book-com-09", copyId: "demo-copy-com-09", code: "COM-BLR-009", ownerId: "demo-member-fatima", title: "Becoming", author: "Michelle Obama", category: "Biography", isbn: "9781524763138", year: 2018, pages: 448, tone: "rose", condition: "Like New", sharing: ["exchange", "borrow"], desc: "Intimate memoir tracing childhood in Chicago, public service, and community advocacy." },
    { id: "demo-book-com-10", copyId: "demo-copy-com-10", code: "COM-BLR-010", ownerId: "demo-member-fatima", title: "The Palace of Illusions", author: "Chitra Banerjee Divakaruni", category: "Fiction", isbn: "9781400096206", year: 2008, pages: 384, tone: "amber", condition: "Good", sharing: ["borrow", "exchange"], desc: "A vivid retelling of the Mahabharata through Draupadi's perspective." },
    { id: "demo-book-com-11", copyId: "demo-copy-com-11", code: "COM-BLR-011", ownerId: "demo-member-fatima", title: "A Short History of Nearly Everything", author: "Bill Bryson", category: "History", isbn: "9780767908184", year: 2003, pages: 544, tone: "indigo", condition: "Good", sharing: ["donate", "borrow"], desc: "Witty narrative explaining major scientific discoveries—available for community borrowing or permanent donation." },

    // Nikhil Verma (Whitefield)
    { id: "demo-book-com-12", copyId: "demo-copy-com-12", code: "COM-BLR-012", ownerId: "demo-member-nikhil", title: "Project Hail Mary", author: "Andy Weir", category: "Fiction", isbn: "9780593135204", year: 2021, pages: 496, tone: "cobalt", condition: "New", sharing: ["borrow", "exchange"], desc: "Science-driven interstellar survival thriller packed with clever problem-solving." },
    // Originally owned by Nikhil, now owned by Sneha after completed exchange!
    { id: "demo-book-com-13", copyId: "demo-copy-com-13", code: "COM-BLR-013", ownerId: "demo-member-sneha", title: "The Art of Thinking Clearly", author: "Rolf Dobelli", category: "Self-Development", isbn: "9780062219695", year: 2013, pages: 384, tone: "slate", condition: "Good", sharing: ["borrow", "exchange"], desc: "Short essays highlighting 99 cognitive biases to recognize in daily decisions (exchanged with Nikhil)." }
  ];

  const usersMap = new Map(users.map(u => [u.id, u]));

  communitySpecs.forEach((spec, idx) => {
    const owner = usersMap.get(spec.ownerId);
    books.push({
      id: spec.id,
      ownerId: spec.ownerId,
      schoolId: null,
      title: spec.title,
      author: spec.author,
      category: spec.category,
      isbn: spec.isbn,
      description: spec.desc,
      publishedYear: spec.year,
      pages: spec.pages,
      coverTone: spec.tone,
      sourceType: "community",
      isDemo: true,
      createdAt: daysAgo(35 - idx),
      updatedAt: daysAgo(2)
    });

    copies.push({
      id: spec.copyId,
      copyCode: spec.code,
      bookId: spec.id,
      ownerType: "community",
      ownerId: spec.ownerId,
      schoolId: null,
      holdingLibrary: `${owner.locality}, ${owner.city}`,
      shelfLocation: "",
      city: owner.city,
      locality: owner.locality,
      preferredHandoverLocation: owner.preferredHandoverLocation,
      condition: spec.condition,
      sharingOptions: spec.sharing,
      exchangeable: spec.sharing.includes("exchange"),
      status: "available",
      currentHolderId: spec.ownerId,
      activeBorrowingId: null,
      activeExchangeId: null,
      donationId: null,
      donatedById: null,
      isDemo: true,
      createdAt: daysAgo(35 - idx),
      updatedAt: daysAgo(2)
    });
  });

  const copiesMap = new Map(copies.map(c => [c.id, c]));

  // Donations (1 approved & added, 1 pending approval, 1 rejected)
  const donations = [
    {
      id: "demo-don-approved",
      donorId: "demo-member-fatima",
      donorName: "Fatima Khan",
      title: "The Discovery of India",
      author: "Jawaharlal Nehru",
      category: "History",
      isbn: "9780143031031",
      condition: "Like New",
      description: "Hardcover edition donated to support Green Valley Public High School's history shelf.",
      targetCollection: "school",
      schoolId: SCHOOL_ID,
      holdingLibrary: "Vidya Jyoti School Library, Green Valley Public High School",
      shelfLocation: "Section D · Shelf 1",
      custodyConfirmed: true,
      notes: "Dropped off at Vidya Jyoti circulation desk.",
      status: "added_to_catalogue",
      reviewedBy: SCHOOL_ADMIN_ID,
      reviewedAt: daysAgo(15),
      reviewNotes: "Physical custody confirmed; catalogued as copy GVHS-HIS-02-C2.",
      catalogueBookId: "demo-book-gvhs-17",
      catalogueCopyId: "demo-copy-gvhs-17-c2",
      isDemo: true,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(15)
    },
    {
      id: "demo-don-pending",
      donorId: "demo-member-vikram",
      donorName: "Vikram Joshi",
      title: "The Design of Everyday Things",
      author: "Don Norman",
      category: "Science & Technology",
      isbn: "9780465050659",
      condition: "Like New",
      description: "Revised and expanded edition on human-centered design for students and readers.",
      targetCollection: "school",
      schoolId: SCHOOL_ID,
      holdingLibrary: "Vidya Jyoti School Library, Green Valley Public High School",
      shelfLocation: "",
      custodyConfirmed: false,
      notes: "Ready to drop off at the school library desk after approval.",
      status: "pending_approval",
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: "",
      catalogueBookId: null,
      catalogueCopyId: null,
      isDemo: true,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2)
    },
    {
      id: "demo-don-rejected",
      donorId: "demo-member-nikhil",
      donorName: "Nikhil Verma",
      title: "Outdated Exam Prep Manual (2009)",
      author: "Editorial Board",
      category: "Education & Reference",
      isbn: "",
      condition: "Fair",
      description: "Old syllabus workbook with water stains on final chapter.",
      targetCollection: "school",
      schoolId: SCHOOL_ID,
      holdingLibrary: "Vidya Jyoti School Library, Green Valley Public High School",
      shelfLocation: "",
      custodyConfirmed: false,
      notes: "Checking if usable.",
      status: "rejected",
      reviewedBy: SCHOOL_ADMIN_ID,
      reviewedAt: daysAgo(8),
      reviewNotes: "Declined due to outdated syllabus and missing/water-stained pages.",
      catalogueBookId: null,
      catalogueCopyId: null,
      isDemo: true,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(8)
    }
  ];

  // Borrowings covering all lifecycle states + keeping copies 100% consistent
  const borrowings = [
    // 1. Active School Loan (Rohan -> A Brief History of Time C2)
    {
      id: "demo-bor-school-active",
      bookId: "demo-book-gvhs-06",
      copyId: "demo-copy-gvhs-06-c2",
      copyCode: "GVHS-SCI-01-C2",
      bookTitle: "A Brief History of Time",
      bookAuthor: "Stephen Hawking",
      bookCategory: "Science & Technology",
      sourceType: "school",
      schoolId: SCHOOL_ID,
      ownerId: SCHOOL_ADMIN_ID,
      borrowerId: "demo-student-rohan",
      borrowerName: "Rohan Kulkarni",
      requestedDays: 14,
      notes: "For Grade 10 astronomy presentation.",
      handoverInstructions: "Picked up at Vidya Jyoti Desk (Section B · Shelf 1).",
      handoverConfirmedAt: daysAgo(5),
      status: "borrowed",
      approvedBy: SCHOOL_ADMIN_ID,
      approvedAt: daysAgo(5),
      adminNotes: "Issued for 14 days per school borrowing rules.",
      borrowedAt: daysAgo(5),
      dueDate: daysFromNow(9),
      returnRequestedAt: null,
      returnNotes: "",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      isDemo: true,
      createdAt: daysAgo(6),
      updatedAt: daysAgo(5)
    },
    // 2. Overdue School Loan (Ananya -> Atomic Habits C2)
    {
      id: "demo-bor-school-overdue",
      bookId: "demo-book-gvhs-21",
      copyId: "demo-copy-gvhs-21-c2",
      copyCode: "GVHS-SLF-01-C2",
      bookTitle: "Atomic Habits",
      bookAuthor: "James Clear",
      bookCategory: "Self-Development",
      sourceType: "school",
      schoolId: SCHOOL_ID,
      ownerId: SCHOOL_ADMIN_ID,
      borrowerId: "demo-student-ananya",
      borrowerName: "Ananya Deshmukh",
      requestedDays: 14,
      notes: "Study habits workshop.",
      handoverInstructions: "Collected from Vidya Jyoti Library Desk.",
      handoverConfirmedAt: daysAgo(18),
      status: "borrowed",
      approvedBy: SCHOOL_ADMIN_ID,
      approvedAt: daysAgo(18),
      adminNotes: "Standard 14-day student issue.",
      borrowedAt: daysAgo(18),
      dueDate: daysAgo(4),
      returnRequestedAt: null,
      returnNotes: "",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      isDemo: true,
      createdAt: daysAgo(19),
      updatedAt: daysAgo(18)
    },
    // 3. Return Requested School Loan (Diya -> The Alchemist C2)
    {
      id: "demo-bor-school-return-req",
      bookId: "demo-book-gvhs-02",
      copyId: "demo-copy-gvhs-02-c2",
      copyCode: "GVHS-FIC-02-C2",
      bookTitle: "The Alchemist",
      bookAuthor: "Paulo Coelho",
      bookCategory: "Fiction",
      sourceType: "school",
      schoolId: SCHOOL_ID,
      ownerId: SCHOOL_ADMIN_ID,
      borrowerId: "demo-student-diya",
      borrowerName: "Diya Subramanian",
      requestedDays: 14,
      notes: "Literature book club.",
      handoverInstructions: "Picked up at Section A desk.",
      handoverConfirmedAt: daysAgo(11),
      status: "return_requested",
      approvedBy: SCHOOL_ADMIN_ID,
      approvedAt: daysAgo(11),
      adminNotes: "Issued in Good condition.",
      borrowedAt: daysAgo(11),
      dueDate: daysFromNow(3),
      returnRequestedAt: daysAgo(1),
      returnNotes: "Finished reading—dropping off at Vidya Jyoti Desk during lunch break.",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      isDemo: true,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(1)
    },
    // 4. Approved School Request Awaiting Physical Handover (Kabir -> Cosmos C2)
    {
      id: "demo-bor-school-approved",
      bookId: "demo-book-gvhs-08",
      copyId: "demo-copy-gvhs-08-c2",
      copyCode: "GVHS-SCI-03-C2",
      bookTitle: "Cosmos",
      bookAuthor: "Carl Sagan",
      bookCategory: "Science & Technology",
      sourceType: "school",
      schoolId: SCHOOL_ID,
      ownerId: SCHOOL_ADMIN_ID,
      borrowerId: "demo-student-kabir",
      borrowerName: "Kabir Menon",
      requestedDays: 14,
      notes: "Science fair research.",
      handoverInstructions: "Reserved at Vidya Jyoti Desk—collect with student ID GVHS-2026-03.",
      handoverConfirmedAt: null,
      status: "approved",
      approvedBy: SCHOOL_ADMIN_ID,
      approvedAt: daysAgo(1),
      adminNotes: "Approved; awaiting student pickup.",
      borrowedAt: null,
      dueDate: daysFromNow(14),
      returnRequestedAt: null,
      returnNotes: "",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      isDemo: true,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1)
    },
    // 5. Active Community Loan (Nikhil holds Aarav's Thinking, Fast and Slow — owner stays Aarav!)
    {
      id: "demo-bor-com-active",
      bookId: "demo-book-com-02",
      copyId: "demo-copy-com-02",
      copyCode: "COM-BLR-002",
      bookTitle: "Thinking, Fast and Slow",
      bookAuthor: "Daniel Kahneman",
      bookCategory: "Self-Development",
      sourceType: "community",
      schoolId: null,
      ownerId: "demo-member-aarav",
      borrowerId: "demo-member-nikhil",
      borrowerName: "Nikhil Verma",
      requestedDays: 14,
      notes: "Would love to read this over two weekends.",
      handoverInstructions: "Met at Vidyanagar Public Park Main Gate on Saturday at 10:30 AM.",
      handoverConfirmedAt: daysAgo(7),
      status: "borrowed",
      approvedBy: "demo-member-aarav",
      approvedAt: daysAgo(7),
      adminNotes: "Handed over cleanly in Good condition.",
      borrowedAt: daysAgo(7),
      dueDate: daysFromNow(7),
      returnRequestedAt: null,
      returnNotes: "",
      returnedAt: null,
      returnConfirmedBy: null,
      returnCondition: "",
      isDemo: true,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(7)
    },
    // 6. Pending Community Borrow Request (Sneha requests Vikram's Zero to One)
    {
      id: "demo-bor-com-requested",
      bookId: "demo-book-com-08",
      copyId: "demo-copy-com-08",
      copyCode: "COM-BLR-008",
      bookTitle: "Zero to One",
      bookAuthor: "Peter Thiel",
      bookCategory: "Science & Technology",
      sourceType: "community",
      schoolId: null,
      ownerId: "demo-member-vikram",
      borrowerId: "demo-member-sneha",
      borrowerName: "Sneha Reddy",
      requestedDays: 10,
      notes: "Can pick up near Koramangala BDA Complex this evening.",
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
      isDemo: true,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1)
    },
    // 7. Completed & Confirmed Return (Fatima borrowed Sneha's Ikigai -> returned & confirmed -> copy back available!)
    {
      id: "demo-bor-com-returned",
      bookId: "demo-book-com-04",
      copyId: "demo-copy-com-04",
      copyCode: "COM-BLR-004",
      bookTitle: "Ikigai: The Japanese Secret to a Long and Happy Life",
      bookAuthor: "Hector Garcia & Francesc Miralles",
      bookCategory: "Self-Development",
      sourceType: "community",
      schoolId: null,
      ownerId: "demo-member-sneha",
      borrowerId: "demo-member-fatima",
      borrowerName: "Fatima Khan",
      requestedDays: 10,
      notes: "Quick weekend read!",
      handoverInstructions: "Exchanged at Indiranagar Metro East Plaza.",
      handoverConfirmedAt: daysAgo(22),
      status: "returned",
      approvedBy: "demo-member-sneha",
      approvedAt: daysAgo(22),
      adminNotes: "Returned spotless—thank you!",
      borrowedAt: daysAgo(22),
      dueDate: daysAgo(12),
      returnRequestedAt: daysAgo(14),
      returnNotes: "Finished early and returning at Metro East Plaza.",
      returnedAt: daysAgo(13),
      returnConfirmedBy: "demo-member-sneha",
      returnCondition: "New",
      isDemo: true,
      createdAt: daysAgo(24),
      updatedAt: daysAgo(13)
    }
  ];

  // Apply active borrowing states cleanly to their physical copies
  const activeCopyBorrowings = [
    { copyId: "demo-copy-gvhs-06-c2", borrowingId: "demo-bor-school-active", holderId: "demo-student-rohan" },
    { copyId: "demo-copy-gvhs-21-c2", borrowingId: "demo-bor-school-overdue", holderId: "demo-student-ananya" },
    { copyId: "demo-copy-gvhs-02-c2", borrowingId: "demo-bor-school-return-req", holderId: "demo-student-diya" },
    { copyId: "demo-copy-com-02", borrowingId: "demo-bor-com-active", holderId: "demo-member-nikhil" }
  ];
  activeCopyBorrowings.forEach(({ copyId, borrowingId, holderId }) => {
    const c = copiesMap.get(copyId);
    if (c) {
      c.status = "borrowed";
      c.currentHolderId = holderId;
      c.activeBorrowingId = borrowingId;
    }
  });

  // Exchanges covering Pending, Accepted (awaiting handover), and Completed (ownership swapped!)
  const exchanges = [
    // 1. Proposed Exchange (Vikram offers The Lean Startup for Fatima's Becoming)
    {
      id: "demo-ex-requested",
      targetBookId: "demo-book-com-09",
      targetCopyId: "demo-copy-com-09",
      targetCopyCode: "COM-BLR-009",
      targetBookTitle: "Becoming",
      offeredBookId: "demo-book-com-07",
      offeredCopyId: "demo-copy-com-07",
      offeredCopyCode: "COM-BLR-007",
      offeredBookTitle: "The Lean Startup",
      requesterId: "demo-member-vikram",
      requesterName: "Vikram Joshi",
      ownerId: "demo-member-fatima",
      ownerName: "Fatima Khan",
      message: "Would you like to swap Becoming for my copy of The Lean Startup?",
      responseNotes: "",
      handoverInstructions: "",
      status: "requested",
      requesterConfirmed: false,
      ownerConfirmed: false,
      respondedAt: null,
      completedAt: null,
      isDemo: true,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2)
    },
    // 2. Accepted Exchange (Aarav & Sneha: Show Your Work <-> Start With Why — both copies locked exchange_pending!)
    {
      id: "demo-ex-accepted",
      targetBookId: "demo-book-com-05",
      targetCopyId: "demo-copy-com-05",
      targetCopyCode: "COM-BLR-005",
      targetBookTitle: "Start With Why",
      offeredBookId: "demo-book-com-03",
      offeredCopyId: "demo-copy-com-03",
      offeredCopyCode: "COM-BLR-003",
      offeredBookTitle: "Show Your Work!",
      requesterId: "demo-member-aarav",
      requesterName: "Aarav Sharma",
      ownerId: "demo-member-sneha",
      ownerName: "Sneha Reddy",
      message: "Happy to meet halfway at Indiranagar Metro East Plaza!",
      responseNotes: "Accepted! Let's meet near Gate B on Sunday morning.",
      handoverInstructions: "Meet at Indiranagar Metro East Plaza, Gate B seating area, Sunday 11:00 AM.",
      status: "accepted",
      requesterConfirmed: true,
      ownerConfirmed: false,
      respondedAt: daysAgo(3),
      completedAt: null,
      isDemo: true,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(1)
    },
    // 3. Completed Exchange (Sneha & Nikhil swapped Psychology of Money <-> The Art of Thinking Clearly; ownership already updated!)
    {
      id: "demo-ex-completed",
      targetBookId: "demo-book-com-13",
      targetCopyId: "demo-copy-com-13",
      targetCopyCode: "COM-BLR-013",
      targetBookTitle: "The Art of Thinking Clearly",
      offeredBookId: "demo-book-com-06",
      offeredCopyId: "demo-copy-com-06",
      offeredCopyCode: "COM-BLR-006",
      offeredBookTitle: "The Psychology of Money",
      requesterId: "demo-member-sneha",
      requesterName: "Sneha Reddy",
      ownerId: "demo-member-nikhil",
      ownerName: "Nikhil Verma",
      message: "Swapping Morgan Housel for Rolf Dobelli!",
      responseNotes: "Great swap—confirmed handover at Whitefield Forum Courtyard.",
      handoverInstructions: "Handed over at Whitefield Forum Courtyard Cafe.",
      status: "completed",
      requesterConfirmed: true,
      ownerConfirmed: true,
      respondedAt: daysAgo(16),
      completedAt: daysAgo(14),
      isDemo: true,
      createdAt: daysAgo(17),
      updatedAt: daysAgo(14)
    }
  ];

  // Lock the 2 copies involved in the accepted exchange
  ["demo-copy-com-03", "demo-copy-com-05"].forEach(cid => {
    const c = copiesMap.get(cid);
    if (c) {
      c.status = "exchange_pending";
      c.activeExchangeId = "demo-ex-accepted";
    }
  });

  const activityLogs = [
    { id: "demo-act-01", actorId: "demo-member-aarav", actorName: "Aarav Sharma", actorRole: "member", action: "book.added", entityType: "book", entityId: "demo-book-com-01", summary: "Aarav Sharma listed \"Wings of Fire (Community Copy)\" in Vidyanagar, Bengaluru for borrowing and exchange.", metadata: { copyCode: "COM-BLR-001" }, isDemo: true, createdAt: daysAgo(25) },
    { id: "demo-act-02", actorId: "demo-member-fatima", actorName: "Fatima Khan", actorRole: "member", action: "donation.submitted", entityType: "donation", entityId: "demo-don-approved", summary: "Fatima Khan submitted a donation of \"The Discovery of India\" to Vidya Jyoti School Library.", metadata: {}, isDemo: true, createdAt: daysAgo(18) },
    { id: "demo-act-03", actorId: SCHOOL_ADMIN_ID, actorName: "Meera Nair", actorRole: "school_admin", action: "donation.added_to_catalogue", entityType: "donation", entityId: "demo-don-approved", summary: "Meera Nair approved Fatima Khan's donation and added copy GVHS-HIS-02-C2 to Vidya Jyoti School Library.", metadata: { copyCode: "GVHS-HIS-02-C2" }, isDemo: true, createdAt: daysAgo(15) },
    { id: "demo-act-04", actorId: "demo-member-sneha", actorName: "Sneha Reddy", actorRole: "member", action: "exchange.completed", entityType: "exchange", entityId: "demo-ex-completed", summary: "Sneha Reddy and Nikhil Verma completed an exchange: \"The Psychology of Money\" ↔ \"The Art of Thinking Clearly\" (ownership updated).", metadata: {}, isDemo: true, createdAt: daysAgo(14) },
    { id: "demo-act-05", actorId: "demo-member-sneha", actorName: "Sneha Reddy", actorRole: "member", action: "borrowing.returned", entityType: "borrowing", entityId: "demo-bor-com-returned", summary: "Sneha Reddy confirmed physical return of \"Ikigai\" from Fatima Khan; copy COM-BLR-004 is available again.", metadata: {}, isDemo: true, createdAt: daysAgo(13) },
    { id: "demo-act-06", actorId: "demo-member-aarav", actorName: "Aarav Sharma", actorRole: "member", action: "borrowing.issued", entityType: "borrowing", entityId: "demo-bor-com-active", summary: "Aarav Sharma approved and handed over \"Thinking, Fast and Slow\" (COM-BLR-002) to Nikhil Verma.", metadata: {}, isDemo: true, createdAt: daysAgo(7) },
    { id: "demo-act-07", actorId: SCHOOL_ADMIN_ID, actorName: "Meera Nair", actorRole: "school_admin", action: "borrowing.issued", entityType: "borrowing", entityId: "demo-bor-school-active", summary: "Meera Nair issued \"A Brief History of Time\" (GVHS-SCI-01-C2) to student Rohan Kulkarni.", metadata: {}, isDemo: true, createdAt: daysAgo(5) },
    { id: "demo-act-08", actorId: "demo-member-sneha", actorName: "Sneha Reddy", actorRole: "member", action: "exchange.accepted", entityType: "exchange", entityId: "demo-ex-accepted", summary: "Sneha Reddy accepted Aarav Sharma's exchange proposal: \"Show Your Work!\" ↔ \"Start With Why\".", metadata: {}, isDemo: true, createdAt: daysAgo(3) },
    { id: "demo-act-09", actorId: "demo-member-vikram", actorName: "Vikram Joshi", actorRole: "member", action: "donation.submitted", entityType: "donation", entityId: "demo-don-pending", summary: "Vikram Joshi submitted \"The Design of Everyday Things\" for donation approval.", metadata: {}, isDemo: true, createdAt: daysAgo(2) },
    { id: "demo-act-10", actorId: "demo-student-diya", actorName: "Diya Subramanian", actorRole: "student", action: "borrowing.return_requested", entityType: "borrowing", entityId: "demo-bor-school-return-req", summary: "Diya Subramanian initiated return for \"The Alchemist\" (GVHS-FIC-02-C2) at Vidya Jyoti Desk.", metadata: {}, isDemo: true, createdAt: daysAgo(1) }
  ];

  const notifications = [
    { id: "demo-not-01", userId: SCHOOL_ADMIN_ID, type: "warning", title: "Overdue School Copy", message: "Ananya Deshmukh's copy of \"Atomic Habits\" (GVHS-SLF-01-C2) is 4 days overdue.", linkView: "school-desk", read: false, isDemo: true, createdAt: daysAgo(1) },
    { id: "demo-not-02", userId: SCHOOL_ADMIN_ID, type: "info", title: "Return Waiting Confirmation", message: "Diya Subramanian requested return confirmation for \"The Alchemist\" (GVHS-FIC-02-C2).", linkView: "school-desk", read: false, isDemo: true, createdAt: daysAgo(1) },
    { id: "demo-not-03", userId: SCHOOL_ADMIN_ID, type: "info", title: "New Donation Submitted", message: "Vikram Joshi offered \"The Design of Everyday Things\" for Vidya Jyoti School Library.", linkView: "school-desk", read: false, isDemo: true, createdAt: daysAgo(2) },
    { id: "demo-not-04", userId: "demo-member-vikram", type: "info", title: "Incoming Borrow Request", message: "Sneha Reddy requested to borrow \"Zero to One\" (COM-BLR-008).", linkView: "borrowing", read: false, isDemo: true, createdAt: daysAgo(1) },
    { id: "demo-not-05", userId: "demo-member-sneha", type: "success", title: "Exchange Handover Pending", message: "Aarav Sharma confirmed handover for \"Show Your Work!\" ↔ \"Start With Why\". Confirm once received!", linkView: "exchanges", read: false, isDemo: true, createdAt: daysAgo(1) },
    { id: "demo-not-06", userId: "demo-member-fatima", type: "info", title: "New Exchange Proposal", message: "Vikram Joshi proposed swapping \"The Lean Startup\" for your copy of \"Becoming\".", linkView: "exchanges", read: false, isDemo: true, createdAt: daysAgo(2) },
    { id: "demo-not-07", userId: "demo-student-kabir", type: "success", title: "Book Ready for Pickup", message: "Your request for \"Cosmos\" (GVHS-SCI-03-C2) was approved. Collect at Vidya Jyoti Library Desk.", linkView: "borrowing", read: false, isDemo: true, createdAt: daysAgo(1) }
  ];

  return {
    schools,
    users,
    books,
    copies,
    donations,
    borrowings,
    exchanges,
    activityLogs,
    notifications
  };
}

function syncDemoAccountPasswords() {
  const users = readCollection("users");
  const demoUsers = users.filter(u => u.isDemo === true && u.role !== "admin");
  if (!demoUsers.length) return;

  const needsUpdate = demoUsers.some(
    u => !u.passwordHash || !bcrypt.compareSync(DEMO_ACCOUNT_PASSWORD, u.passwordHash)
  );
  if (!needsUpdate) return;

  const demoHash = bcrypt.hashSync(DEMO_ACCOUNT_PASSWORD, 8);
  let changed = false;
  for (const user of users) {
    if (user.isDemo === true && user.role !== "admin") {
      user.passwordHash = demoHash;
      changed = true;
    }
  }
  if (changed) {
    writeCollection("users", users);
  }
}

function seedDemoDataIfNeeded() {
  const existingSchools = readCollection("schools");
  const existingUsers = readCollection("users");
  const existingBooks = readCollection("books");
  const existingCopies = readCollection("copies");
  if (
    existingSchools.some(s => s.isDemo) &&
    existingUsers.some(u => u.isDemo) &&
    existingBooks.some(b => b.isDemo) &&
    existingCopies.some(c => c.isDemo)
  ) {
    syncDemoAccountPasswords();
    return { seeded: false };
  }
  const result = insertDemoRecords(false);
  syncDemoAccountPasswords();
  return result;
}

function insertDemoRecords(replaceExistingDemo = false) {
  const dataset = buildDemoDataset();
  const collectionNames = Object.keys(dataset);

  for (const name of collectionNames) {
    const existing = readCollection(name);
    const preserved = replaceExistingDemo
      ? existing.filter(item => !item.isDemo)
      : existing;
    const existingIds = new Set(preserved.map(item => item.id));
    const toAdd = dataset[name].filter(item => !existingIds.has(item.id));
    writeCollection(name, [...preserved, ...toAdd]);
  }

  return {
    seeded: true,
    counts: {
      schools: dataset.schools.length,
      demoUsers: dataset.users.length,
      bookTitles: dataset.books.length,
      physicalCopies: dataset.copies.length,
      donations: dataset.donations.length,
      borrowings: dataset.borrowings.length,
      exchanges: dataset.exchanges.length
    }
  };
}

function resetDemoData() {
  return insertDemoRecords(true);
}

module.exports = {
  DEMO_ACCOUNT_PASSWORD,
  seedDemoDataIfNeeded,
  resetDemoData
};
