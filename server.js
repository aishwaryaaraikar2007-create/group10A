const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, "data");

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || "replace-this-secret-for-your-local-project",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    maxAge: 1000 * 60 * 60 * 3
  }
}));

app.use(express.static(path.join(__dirname, "public")));

function readData(file) {
  const fullPath = path.join(DATA_DIR, file);
  try {
    return JSON.parse(fs.readFileSync(fullPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function writeData(file, data) {
  fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data, null, 2));
}

function makeId() {
  return crypto.randomUUID();
}

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function clean(value, max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

// Check whether the current session belongs to a registered user.
app.get("/api/me", (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = readData("users.json").find(u => u.id === req.session.userId);
  if (!user) {
    req.session.destroy(() => {});
    return res.json({ user: null });
  }
  res.json({ user: publicUser(user) });
});

// Register a new account. Passwords are hashed, never saved as plain text.
app.post("/api/register", async (req, res) => {
  const name = clean(req.body.name, 60);
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!name || !email || password.length < 6) {
    return res.status(400).json({ error: "Enter your name, a valid email, and a password with at least 6 characters." });
  }

  const users = readData("users.json");
  if (users.some(u => u.email === email)) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: makeId(), name, email, passwordHash, createdAt: new Date().toISOString() };
  users.push(user);
  writeData("users.json", users);
  req.session.userId = user.id;
  res.status(201).json({ user: publicUser(user) });
});

app.post("/api/login", async (req, res) => {
  const email = clean(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const user = readData("users.json").find(u => u.email === email);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Incorrect email or password." });
  }

  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

app.post("/api/logout", requireLogin, (req, res) => {
  req.session.destroy(error => {
    if (error) return res.status(500).json({ error: "Could not log out." });
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out." });
  });
});

// Return the book catalogue, including the owner's display name.
app.get("/api/books", (req, res) => {
  const books = readData("books.json");
  const users = readData("users.json");
  const result = books.map(book => ({
    ...book,
    ownerName: users.find(u => u.id === book.ownerId)?.name || "Unknown user"
  }));
  res.json({ books: result });
});

app.post("/api/books", requireLogin, (req, res) => {
  const title = clean(req.body.title, 100);
  const author = clean(req.body.author, 80);
  const category = clean(req.body.category, 50);
  const description = clean(req.body.description, 500);

  if (!title || !author || !category) {
    return res.status(400).json({ error: "Title, author and category are required." });
  }

  const books = readData("books.json");
  const book = {
    id: makeId(),
    ownerId: req.session.userId,
    title,
    author,
    category,
    description,
    status: "available",
    borrowerId: null,
    createdAt: new Date().toISOString()
  };
  books.unshift(book);
  writeData("books.json", books);
  res.status(201).json({ book });
});

app.delete("/api/books/:id", requireLogin, (req, res) => {
  const books = readData("books.json");
  const book = books.find(b => b.id === req.params.id);

  if (!book) return res.status(404).json({ error: "Book not found." });
  if (book.ownerId !== req.session.userId) return res.status(403).json({ error: "You can delete only your own books." });
  if (book.status !== "available") return res.status(400).json({ error: "A borrowed book cannot be deleted." });

  const requests = readData("requests.json");
  if (requests.some(r => r.bookId === book.id && r.status === "pending")) {
    return res.status(400).json({ error: "This book has pending requests. Resolve them before deleting it." });
  }

  writeData("books.json", books.filter(b => b.id !== book.id));
  res.json({ message: "Book deleted." });
});

// Send a borrow or exchange request to the book's owner.
app.post("/api/requests", requireLogin, (req, res) => {
  const type = req.body.type;
  const bookId = req.body.bookId;
  const offeredBookId = req.body.offeredBookId || null;
  if (!["borrow", "exchange"].includes(type)) {
    return res.status(400).json({ error: "Choose borrow or exchange." });
  }

  const books = readData("books.json");
  const targetBook = books.find(b => b.id === bookId);
  if (!targetBook) return res.status(404).json({ error: "Book not found." });
  if (targetBook.ownerId === req.session.userId) return res.status(400).json({ error: "You cannot request your own book." });
  if (targetBook.status !== "available") return res.status(400).json({ error: "This book is not currently available." });

  if (type === "exchange") {
    const offeredBook = books.find(b => b.id === offeredBookId);
    if (!offeredBook || offeredBook.ownerId !== req.session.userId || offeredBook.status !== "available") {
      return res.status(400).json({ error: "Choose one of your own available books to offer." });
    }
  }

  const requests = readData("requests.json");
  const alreadyPending = requests.some(r =>
    r.bookId === bookId && r.requesterId === req.session.userId && r.status === "pending"
  );
  if (alreadyPending) return res.status(409).json({ error: "You already have a pending request for this book." });

  const request = {
    id: makeId(),
    type,
    bookId,
    offeredBookId: type === "exchange" ? offeredBookId : null,
    requesterId: req.session.userId,
    ownerId: targetBook.ownerId,
    status: "pending",
    createdAt: new Date().toISOString()
  };
  requests.unshift(request);
  writeData("requests.json", requests);
  res.status(201).json({ request });
});

app.get("/api/requests", requireLogin, (req, res) => {
  const requests = readData("requests.json");
  const books = readData("books.json");
  const users = readData("users.json");
  const mine = requests
    .filter(r => r.requesterId === req.session.userId || r.ownerId === req.session.userId)
    .map(r => ({
      ...r,
      bookTitle: books.find(b => b.id === r.bookId)?.title || "Deleted book",
      offeredBookTitle: r.offeredBookId ? (books.find(b => b.id === r.offeredBookId)?.title || "Deleted book") : null,
      requesterName: users.find(u => u.id === r.requesterId)?.name || "Unknown user",
      ownerName: users.find(u => u.id === r.ownerId)?.name || "Unknown user",
      direction: r.requesterId === req.session.userId ? "sent" : "received"
    }));
  res.json({ requests: mine });
});

// Only the owner receiving a request can accept or reject it.
app.patch("/api/requests/:id", requireLogin, (req, res) => {
  const action = req.body.action;
  if (!["accept", "reject"].includes(action)) {
    return res.status(400).json({ error: "Action must be accept or reject." });
  }

  const requests = readData("requests.json");
  const request = requests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found." });
  if (request.ownerId !== req.session.userId) return res.status(403).json({ error: "Only the book owner can respond to this request." });
  if (request.status !== "pending") return res.status(400).json({ error: "This request has already been handled." });

  const books = readData("books.json");
  const targetBook = books.find(b => b.id === request.bookId);
  if (!targetBook || targetBook.status !== "available" || targetBook.ownerId !== request.ownerId) {
    return res.status(400).json({ error: "The requested book is no longer available." });
  }

  if (action === "accept") {
    if (request.type === "borrow") {
      targetBook.status = "borrowed";
      targetBook.borrowerId = request.requesterId;
    } else {
      const offeredBook = books.find(b => b.id === request.offeredBookId);
      if (!offeredBook || offeredBook.ownerId !== request.requesterId || offeredBook.status !== "available") {
        return res.status(400).json({ error: "The offered book is no longer available." });
      }
      targetBook.ownerId = request.requesterId;
      offeredBook.ownerId = request.ownerId;
    }
    writeData("books.json", books);
    request.status = "accepted";

    // Other pending requests for the same book are no longer valid.
    requests.forEach(r => {
      if (r.id !== request.id && r.bookId === request.bookId && r.status === "pending") {
        r.status = "rejected";
      }
    });
  } else {
    request.status = "rejected";
  }

  request.respondedAt = new Date().toISOString();
  writeData("requests.json", requests);
  res.json({ message: `Request ${request.status}.` });
});

app.post("/api/books/:id/return", requireLogin, (req, res) => {
  const books = readData("books.json");
  const book = books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: "Book not found." });
  if (book.borrowerId !== req.session.userId || book.status !== "borrowed") {
    return res.status(403).json({ error: "Only the current borrower can return this book." });
  }
  book.status = "available";
  book.borrowerId = null;
  writeData("books.json", books);
  res.json({ message: "Book marked as returned." });
});

async function ensureDemoAccount() {
  const users = readData("users.json");
  const demoEmail = "openshelf.demo@gmail.com";
  const passwordHash = await bcrypt.hash("OpenShelf123", 10);

  const existingUser = users.find(user => user.email === demoEmail);

  if (existingUser) {
    existingUser.passwordHash = passwordHash;
  } else {
    users.push({
      id: makeId(),
      name: "OpenShelf Demo",
      email: demoEmail,
      passwordHash,
      createdAt: new Date().toISOString()
    });
  }

  writeData("users.json", users);
}

ensureDemoAccount()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Digital Public Library running at http://localhost:${PORT}`);
      console.log("Demo login: openshelf.demo@gmail.com / OpenShelf123");
    });
  })
  .catch(error => {
    console.error("Could not prepare the demo account:", error);
    process.exit(1);
  });
