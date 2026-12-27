const express = require("express");
const { readCollection, writeCollection, withWriteLock } = require("../dataStore");
const { requireLogin, requireSchoolAdminOrAdmin } = require("../middleware/auth");
const {
  BOOK_CONDITIONS,
  makeId,
  clean,
  isValidIsbn,
  normalizeSharingOptions,
  normalizeDeliveryOptions,
  normalizePrice,
  formatGeneralLocation,
  generateCopyCode,
  enrichCopy,
  enrichBookWithCopies,
  isBorrowingActive,
  logActivity
} = require("../utils/helpers");

const router = express.Router();

const COVER_TONES = ["forest", "sage", "moss", "teal", "slate", "amber"];

function canManageBook(user, book) {
  if (!user || !book) return false;
  if (user.role === "admin") return true;
  if (book.sourceType === "community" && book.ownerId === user.id) return true;
  return false;
}

function canManageCopy(user, copy) {
  if (!user || !copy) return false;
  if (user.role === "admin") return true;
  if (copy.ownerType === "community" && copy.ownerId === user.id) return true;
  return false;
}

// Shared searchable catalogue (school library + community member books)
router.get("/books", requireLogin, (req, res) => {
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");
  const schools = readCollection("schools");
  const borrowings = readCollection("borrowings");

  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const borrowingsMap = new Map(borrowings.map(br => [br.id, br]));

  const search = clean(req.query.search, 120).toLowerCase();
  const category = clean(req.query.category, 60).toLowerCase();
  const condition = clean(req.query.condition, 30).toLowerCase();
  const availability = clean(req.query.availability, 30).toLowerCase();
  const source = clean(req.query.source, 30).toLowerCase();
  const sharing = clean(req.query.sharing, 30).toLowerCase();
  const locality = clean(req.query.locality, 80).toLowerCase();
  const schoolId = clean(req.query.schoolId, 80);
  const mine = req.query.mine === "true";
  const sort = clean(req.query.sort, 30) || "newest";

  let enriched = books.map(b => enrichBookWithCopies(b, copies, usersMap, schoolsMap, borrowingsMap));

  if (mine) {
    enriched = enriched.filter(b => b.copies.some(c => c.ownerType === "community" && c.ownerId === req.user.id));
  }
  if (source === "school" || source === "public_library" || source === "library") {
    enriched = enriched.filter(b => b.sourceType === "school");
  } else if (source === "community") {
    enriched = enriched.filter(b => b.sourceType === "community");
  }
  if (schoolId) {
    enriched = enriched.filter(b => b.schoolId === schoolId);
  }
  if (search) {
    enriched = enriched.filter(b =>
      b.title.toLowerCase().includes(search) ||
      b.author.toLowerCase().includes(search) ||
      b.category.toLowerCase().includes(search) ||
      (b.isbn && b.isbn.toLowerCase().includes(search)) ||
      (b.generalLocation && b.generalLocation.toLowerCase().includes(search)) ||
      b.copies.some(c => (c.copyCode || "").toLowerCase().includes(search) || (c.shelfLocation || "").toLowerCase().includes(search))
    );
  }
  if (category) {
    enriched = enriched.filter(b => b.category.toLowerCase() === category);
  }
  if (condition) {
    enriched = enriched.filter(b => b.copies.some(c => c.condition.toLowerCase() === condition));
  }
  if (availability) {
    if (availability === "available") {
      enriched = enriched.filter(b => b.availableCopies > 0);
    } else {
      enriched = enriched.filter(b => b.copies.some(c => c.status.toLowerCase() === availability));
    }
  }
  if (sharing) {
    enriched = enriched.filter(b => b.sharingOptions.includes(sharing));
  }
  if (locality) {
    enriched = enriched.filter(b => (b.generalLocation || "").toLowerCase().includes(locality));
  }

  enriched.sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "author") return a.author.localeCompare(b.author);
    if (sort === "available") return b.availableCopies - a.availableCopies || a.title.localeCompare(b.title);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const categories = Array.from(new Set(books.map(b => b.category).filter(Boolean))).sort();
  res.json({ books: enriched, categories });
});

// Independent physical copies listing (for Copy Management & My Books views)
router.get("/copies", requireLogin, (req, res) => {
  const books = readCollection("books");
  const copies = readCollection("copies");
  const users = readCollection("users");
  const schools = readCollection("schools");
  const borrowings = readCollection("borrowings");

  const booksMap = new Map(books.map(b => [b.id, b]));
  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const borrowingsMap = new Map(borrowings.map(br => [br.id, br]));

  const ownerType = clean(req.query.ownerType, 30);
  const schoolId = clean(req.query.schoolId, 80);
  const status = clean(req.query.status, 30);
  const mine = req.query.mine === "true";
  const search = clean(req.query.search, 120).toLowerCase();

  let list = copies.map(c => enrichCopy(c, booksMap.get(c.bookId), usersMap, schoolsMap, borrowingsMap));

  if (mine) {
    list = list.filter(c => c.ownerType === "community" && c.ownerId === req.user.id);
  }
  if (ownerType === "school" || ownerType === "public_library" || ownerType === "library") {
    list = list.filter(c => c.ownerType === "school");
  } else if (ownerType === "community") {
    list = list.filter(c => c.ownerType === "community");
  }
  if (schoolId) {
    list = list.filter(c => c.schoolId === schoolId);
  }
  if (status) {
    list = list.filter(c => c.status === status);
  }
  if (search) {
    list = list.filter(c =>
      (c.copyCode || "").toLowerCase().includes(search) ||
      (c.bookTitle || "").toLowerCase().includes(search) ||
      (c.bookAuthor || "").toLowerCase().includes(search) ||
      (c.shelfLocation || "").toLowerCase().includes(search) ||
      (c.generalLocation || "").toLowerCase().includes(search)
    );
  }

  res.json({ copies: list });
});

// Book details + all independent copies + history
router.get("/books/:id", requireLogin, (req, res) => {
  const books = readCollection("books");
  const book = books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: "Book not found." });

  const copies = readCollection("copies");
  const users = readCollection("users");
  const schools = readCollection("schools");
  const borrowings = readCollection("borrowings");
  const exchanges = readCollection("exchanges");

  const usersMap = new Map(users.map(u => [u.id, u]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));
  const borrowingsMap = new Map(borrowings.map(br => [br.id, br]));

  const enriched = enrichBookWithCopies(book, copies, usersMap, schoolsMap, borrowingsMap);
  const school = book.schoolId ? schoolsMap.get(book.schoolId) : null;

  const borrowingHistory = borrowings
    .filter(br => br.bookId === book.id)
    .slice(0, 10)
    .map(br => ({
      id: br.id,
      copyCode: br.copyCode || "",
      borrowerName: usersMap.get(br.borrowerId)?.name || br.borrowerName || "Member",
      status: br.status,
      borrowedAt: br.borrowedAt,
      dueDate: br.dueDate,
      returnedAt: br.returnedAt,
      createdAt: br.createdAt
    }));

  const exchangeHistory = exchanges
    .filter(ex => ex.targetBookId === book.id || ex.offeredBookId === book.id)
    .slice(0, 10)
    .map(ex => ({
      id: ex.id,
      targetBookTitle: ex.targetBookTitle,
      offeredBookTitle: ex.offeredBookTitle,
      requesterName: usersMap.get(ex.requesterId)?.name || ex.requesterName || "Member",
      ownerName: usersMap.get(ex.ownerId)?.name || ex.ownerName || "Member",
      status: ex.status,
      completedAt: ex.completedAt,
      createdAt: ex.createdAt
    }));

  res.json({
    book: enriched,
    schoolRules: school?.borrowingRules || null,
    borrowingHistory,
    exchangeHistory
  });
});

// Add a new book title + initial physical copy/copies
router.post("/books", requireLogin, async (req, res) => {
  const title = clean(req.body.title, 120);
  const author = clean(req.body.author, 100);
  const category = clean(req.body.category, 60);
  const isbn = clean(req.body.isbn, 32);
  const description = clean(req.body.description, 600);
  const condition = BOOK_CONDITIONS.includes(req.body.condition) ? req.body.condition : "Good";
  const publishedYear = req.body.publishedYear ? Number(req.body.publishedYear) : null;
  const pages = req.body.pages ? Number(req.body.pages) : null;
  const requestedSource = clean(req.body.sourceType, 20);
  const shelfLocation = clean(req.body.shelfLocation, 80);
  const city = clean(req.body.city, 60) || req.user.city || "Shivamogga";
  const locality = clean(req.body.locality, 80) || req.user.locality || "";
  const preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120) || req.user.preferredHandoverLocation || "";

  if (!title || !author || !category) {
    return res.status(400).json({ error: "Book title, author, and category are required." });
  }
  if (!isValidIsbn(isbn)) {
    return res.status(400).json({ error: "ISBN must be a valid 10- or 13-digit number." });
  }

  const isLibraryBook = (requestedSource === "school" || requestedSource === "public_library") && req.user.role === "admin";
  const copyCount = isLibraryBook ? Math.min(10, Math.max(1, Number(req.body.copyCount) || 1)) : 1;

  const result = await withWriteLock(() => {
    const schools = readCollection("schools");
    const books = readCollection("books");
    const copies = readCollection("copies");
    const users = readCollection("users");

    let targetSchool = null;
    if (isLibraryBook) {
      const targetSchoolId = clean(req.body.schoolId || req.body.libraryId, 80) || schools[0]?.id;
      targetSchool = schools.find(s => s.id === targetSchoolId);
      if (!targetSchool) {
        return { status: 400, error: "Select a valid public library." };
      }
    }

    const now = new Date().toISOString();
    const bookId = makeId();
    const coverTone = COVER_TONES.includes(req.body.coverTone)
      ? req.body.coverTone
      : COVER_TONES[books.length % COVER_TONES.length];

    const book = {
      id: bookId,
      ownerId: isLibraryBook ? (targetSchool.adminUserId || req.user.id) : req.user.id,
      schoolId: isLibraryBook ? targetSchool.id : null,
      title,
      author,
      category,
      isbn,
      description,
      publishedYear: Number.isFinite(publishedYear) && publishedYear > 1400 && publishedYear <= 2100 ? publishedYear : null,
      pages: Number.isFinite(pages) && pages > 0 && pages < 10000 ? pages : null,
      coverTone,
      sourceType: isLibraryBook ? "school" : "community",
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };
    books.unshift(book);

    const rawSharing = Array.isArray(req.body.sharingOptions)
      ? req.body.sharingOptions
      : (req.body.exchangeable ? ["borrow", "exchange"] : ["borrow"]);
    const sharingOptions = normalizeSharingOptions(rawSharing, book.sourceType);
    const deliveryOptions = normalizeDeliveryOptions(req.body.deliveryOptions, book.sourceType);
    const askingPrice = !isLibraryBook && sharingOptions.includes("sale")
      ? normalizePrice(req.body.askingPrice)
      : 0;

    const createdCopies = [];
    for (let i = 0; i < copyCount; i++) {
      const prefix = isLibraryBook ? "LIB" : "COM";
      const customCode = i === 0 ? clean(req.body.copyCode, 40) : "";
      const copyCode = customCode || `${generateCopyCode(prefix)}-C${i + 1}`;
      const copy = {
        id: makeId(),
        copyCode,
        bookId,
        ownerType: book.sourceType,
        ownerId: book.ownerId,
        schoolId: book.schoolId,
        holdingLibrary: isLibraryBook
          ? targetSchool.name
          : formatGeneralLocation(city, locality),
        shelfLocation: isLibraryBook ? (shelfLocation || "General Shelf") : "",
        city: isLibraryBook ? targetSchool.city : city,
        locality: isLibraryBook ? targetSchool.locality : locality,
        preferredHandoverLocation: isLibraryBook
          ? `${targetSchool.name} Counter`
          : preferredHandoverLocation,
        condition,
        sharingOptions,
        exchangeable: sharingOptions.includes("exchange"),
        askingPrice,
        deliveryOptions,
        status: "available",
        currentHolderId: book.ownerId,
        activeBorrowingId: null,
        activeExchangeId: null,
        donationId: null,
        donatedById: null,
        isDemo: false,
        createdAt: now,
        updatedAt: now
      };
      copies.unshift(copy);
      createdCopies.push(copy);
    }

    writeCollection("books", books);
    writeCollection("copies", copies);

    logActivity({
      actor: req.user,
      action: "book.added",
      entityType: isLibraryBook ? "library" : "book",
      entityId: book.id,
      summary: isLibraryBook
        ? `${req.user.name} added "${book.title}" (${copyCount} ${copyCount === 1 ? "copy" : "copies"}) to ${targetSchool.name}.`
        : `${req.user.name} listed "${book.title}" in ${formatGeneralLocation(city, locality)} (${sharingOptions.join(", ")}).`
    });

    const usersMap = new Map(users.map(u => [u.id, u]));
    const schoolsMap = new Map(schools.map(s => [s.id, s]));
    const borrowingsMap = new Map();
    return {
      book: enrichBookWithCopies(book, copies, usersMap, schoolsMap, borrowingsMap),
      copies: createdCopies
    };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

// Add an additional independent physical copy to an existing school title
router.post("/books/:id/copies", requireSchoolAdminOrAdmin, async (req, res) => {
  const condition = BOOK_CONDITIONS.includes(req.body.condition) ? req.body.condition : "Good";
  const shelfLocation = clean(req.body.shelfLocation, 80);
  const requestedCode = clean(req.body.copyCode, 40);

  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const copies = readCollection("copies");
    const schools = readCollection("schools");
    const book = books.find(b => b.id === req.params.id);

    if (!book) return { status: 404, error: "Book title not found." };
    if (!canManageBook(req.user, book)) {
      return { status: 403, error: "You do not have permission to add copies to this book." };
    }
    if (book.sourceType !== "school") {
      return { status: 400, error: "Additional physical copies can only be attached to public library titles." };
    }

    const school = schools.find(s => s.id === book.schoolId);
    const existingForBook = copies.filter(c => c.bookId === book.id);
    const copyCode = requestedCode || `${generateCopyCode("LIB")}-C${existingForBook.length + 1}`;
    if (copies.some(c => c.copyCode.toLowerCase() === copyCode.toLowerCase())) {
      return { status: 409, error: "A physical copy with this Copy ID already exists." };
    }

    const now = new Date().toISOString();
    const copy = {
      id: makeId(),
      copyCode,
      bookId: book.id,
      ownerType: "school",
      ownerId: school?.adminUserId || req.user.id,
      schoolId: book.schoolId,
      holdingLibrary: school ? school.name : "Public Library",
      shelfLocation: shelfLocation || existingForBook[0]?.shelfLocation || "General Shelf",
      city: school?.city || "Shivamogga",
      locality: school?.locality || "",
      preferredHandoverLocation: school ? `${school.name} Counter` : "Public Library Counter",
      condition,
      sharingOptions: ["borrow"],
      exchangeable: false,
      status: "available",
      currentHolderId: school?.adminUserId || req.user.id,
      activeBorrowingId: null,
      activeExchangeId: null,
      donationId: null,
      donatedById: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now
    };
    copies.unshift(copy);
    writeCollection("copies", copies);

    logActivity({
      actor: req.user,
      action: "copy.added",
      entityType: "library",
      entityId: copy.id,
      summary: `${req.user.name} registered physical copy ${copy.copyCode} of "${book.title}" (${copy.shelfLocation}).`
    });
    return { copy };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.status(201).json(result);
});

// Edit book title details
router.patch("/books/:id", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const book = books.find(b => b.id === req.params.id);
    if (!book) return { status: 404, error: "Book not found." };
    if (!canManageBook(req.user, book)) {
      return { status: 403, error: "You do not have permission to edit this book." };
    }

    if (req.body.title !== undefined) {
      const v = clean(req.body.title, 120);
      if (!v) return { status: 400, error: "Title cannot be empty." };
      book.title = v;
    }
    if (req.body.author !== undefined) {
      const v = clean(req.body.author, 100);
      if (!v) return { status: 400, error: "Author cannot be empty." };
      book.author = v;
    }
    if (req.body.category !== undefined) {
      const v = clean(req.body.category, 60);
      if (!v) return { status: 400, error: "Category cannot be empty." };
      book.category = v;
    }
    if (req.body.isbn !== undefined) {
      const v = clean(req.body.isbn, 32);
      if (!isValidIsbn(v)) return { status: 400, error: "Invalid ISBN format." };
      book.isbn = v;
    }
    if (req.body.description !== undefined) {
      book.description = clean(req.body.description, 600);
    }

    const now = new Date().toISOString();
    book.updatedAt = now;
    writeCollection("books", books);

    if (book.sourceType === "community") {
      const copies = readCollection("copies");
      const copy = copies.find(c => c.bookId === book.id && (req.user.role === "admin" || c.ownerId === req.user.id));
      if (copy) {
        if (req.body.condition !== undefined && BOOK_CONDITIONS.includes(req.body.condition)) {
          copy.condition = req.body.condition;
        }
        if (req.body.city !== undefined) {
          copy.city = clean(req.body.city, 60) || "Shivamogga";
        }
        if (req.body.locality !== undefined) {
          copy.locality = clean(req.body.locality, 80);
        }
        if (req.body.city !== undefined || req.body.locality !== undefined) {
          copy.holdingLibrary = formatGeneralLocation(copy.city, copy.locality);
        }
        if (req.body.preferredHandoverLocation !== undefined) {
          copy.preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120);
        }
        if (req.body.sharingOptions !== undefined) {
          const nextSharing = normalizeSharingOptions(req.body.sharingOptions, "community");
          copy.sharingOptions = nextSharing;
          copy.exchangeable = nextSharing.includes("exchange");
        } else if (typeof req.body.exchangeable === "boolean") {
          const set = new Set(copy.sharingOptions || ["borrow"]);
          if (req.body.exchangeable) set.add("exchange");
          else set.delete("exchange");
          if (set.size === 0) set.add("borrow");
          copy.sharingOptions = Array.from(set);
          copy.exchangeable = copy.sharingOptions.includes("exchange");
        }
        if (req.body.deliveryOptions !== undefined) {
          copy.deliveryOptions = normalizeDeliveryOptions(req.body.deliveryOptions, "community");
        }
        if (req.body.askingPrice !== undefined || req.body.sharingOptions !== undefined) {
          copy.askingPrice = copy.sharingOptions.includes("sale")
            ? normalizePrice(req.body.askingPrice !== undefined ? req.body.askingPrice : copy.askingPrice)
            : 0;
        }
        copy.updatedAt = now;
        writeCollection("copies", copies);
      }
    }

    logActivity({
      actor: req.user,
      action: "book.updated",
      entityType: "book",
      entityId: book.id,
      summary: `${req.user.name} updated details for "${book.title}".`
    });
    return { book };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Edit an individual physical copy
router.patch("/copies/:id", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const copies = readCollection("copies");
    const books = readCollection("books");
    const copy = copies.find(c => c.id === req.params.id);
    if (!copy) return { status: 404, error: "Physical copy not found." };
    if (!canManageCopy(req.user, copy)) {
      return { status: 403, error: "You do not have permission to update this physical copy." };
    }

    const book = books.find(b => b.id === copy.bookId);

    if (req.body.condition !== undefined) {
      if (!BOOK_CONDITIONS.includes(req.body.condition)) {
        return { status: 400, error: "Select a valid book condition." };
      }
      copy.condition = req.body.condition;
    }
    if (req.body.shelfLocation !== undefined && copy.ownerType === "school") {
      copy.shelfLocation = clean(req.body.shelfLocation, 80);
    }
    if (req.body.preferredHandoverLocation !== undefined && copy.ownerType === "community") {
      copy.preferredHandoverLocation = clean(req.body.preferredHandoverLocation, 120);
    }
    if (req.body.sharingOptions !== undefined && copy.ownerType === "community") {
      const nextSharing = normalizeSharingOptions(req.body.sharingOptions, "community");
      copy.sharingOptions = nextSharing;
      copy.exchangeable = nextSharing.includes("exchange");
    } else if (typeof req.body.exchangeable === "boolean" && copy.ownerType === "community") {
      const set = new Set(copy.sharingOptions || ["borrow"]);
      if (req.body.exchangeable) set.add("exchange");
      else set.delete("exchange");
      if (set.size === 0) set.add("borrow");
      copy.sharingOptions = Array.from(set);
      copy.exchangeable = copy.sharingOptions.includes("exchange");
    }
    if (req.body.status !== undefined && ["available", "unavailable"].includes(req.body.status)) {
      if (copy.status === "borrowed" || copy.status === "exchange_pending") {
        return { status: 409, error: "Cannot change availability while this copy is actively borrowed or in an exchange." };
      }
      copy.status = req.body.status;
    }

    copy.updatedAt = new Date().toISOString();
    writeCollection("copies", copies);
    logActivity({
      actor: req.user,
      action: "copy.updated",
      entityType: copy.ownerType === "school" ? "school" : "book",
      entityId: copy.id,
      summary: `${req.user.name} updated copy ${copy.copyCode} of "${book?.title || "Book"}".`
    });
    return { copy };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Delete a physical copy (and its parent book if no copies remain)
router.delete("/copies/:id", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const copies = readCollection("copies");
    const books = readCollection("books");
    const borrowings = readCollection("borrowings");
    const exchanges = readCollection("exchanges");

    const idx = copies.findIndex(c => c.id === req.params.id);
    if (idx === -1) return { status: 404, error: "Physical copy not found." };
    const copy = copies[idx];
    if (!canManageCopy(req.user, copy)) {
      return { status: 403, error: "You do not have permission to remove this copy." };
    }

    const hasActiveLoan = borrowings.some(
      br => br.copyId === copy.id && (isBorrowingActive(br) || br.status === "requested" || br.status === "approved")
    );
    if (hasActiveLoan || copy.status === "borrowed") {
      return { status: 409, error: "Cannot remove a copy with active or pending borrowing transactions." };
    }
    const hasActiveEx = exchanges.some(
      ex => (ex.targetCopyId === copy.id || ex.offeredCopyId === copy.id) &&
        (ex.status === "requested" || ex.status === "accepted")
    );
    if (hasActiveEx || copy.status === "exchange_pending") {
      return { status: 409, error: "Cannot remove a copy involved in an active exchange." };
    }

    const book = books.find(b => b.id === copy.bookId);
    copies.splice(idx, 1);
    writeCollection("copies", copies);

    const remainingForBook = copies.filter(c => c.bookId === copy.bookId);
    if (remainingForBook.length === 0 && book) {
      const bIdx = books.findIndex(b => b.id === book.id);
      if (bIdx !== -1) {
        books.splice(bIdx, 1);
        writeCollection("books", books);
      }
    }

    logActivity({
      actor: req.user,
      action: "copy.removed",
      entityType: copy.ownerType === "school" ? "school" : "book",
      entityId: copy.id,
      summary: `${req.user.name} removed physical copy ${copy.copyCode} of "${book?.title || "Book"}".`
    });
    return { message: "Physical copy removed." };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

// Delete an entire book title (only if none of its copies have active/pending transactions)
router.delete("/books/:id", requireLogin, async (req, res) => {
  const result = await withWriteLock(() => {
    const books = readCollection("books");
    const copies = readCollection("copies");
    const borrowings = readCollection("borrowings");
    const exchanges = readCollection("exchanges");

    const idx = books.findIndex(b => b.id === req.params.id);
    if (idx === -1) return { status: 404, error: "Book not found." };
    const book = books[idx];
    if (!canManageBook(req.user, book)) {
      return { status: 403, error: "You do not have permission to delete this book." };
    }

    const bookCopyIds = new Set(copies.filter(c => c.bookId === book.id).map(c => c.id));
    const hasLoan = borrowings.some(
      br => (br.bookId === book.id || bookCopyIds.has(br.copyId)) &&
        (isBorrowingActive(br) || br.status === "requested" || br.status === "approved")
    );
    if (hasLoan) {
      return { status: 409, error: "Cannot delete a book with active or pending borrowing requests." };
    }
    const hasEx = exchanges.some(
      ex => (ex.targetBookId === book.id || ex.offeredBookId === book.id) &&
        (ex.status === "requested" || ex.status === "accepted")
    );
    if (hasEx) {
      return { status: 409, error: "Cannot delete a book with pending or accepted exchange proposals." };
    }

    books.splice(idx, 1);
    const remainingCopies = copies.filter(c => c.bookId !== book.id);
    writeCollection("books", books);
    writeCollection("copies", remainingCopies);

    logActivity({
      actor: req.user,
      action: "book.deleted",
      entityType: "book",
      entityId: book.id,
      summary: `${req.user.name} removed "${book.title}" and its physical copies from the catalogue.`
    });
    return { message: "Book removed from catalogue." };
  });

  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  res.json(result);
});

module.exports = router;
