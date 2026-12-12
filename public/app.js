const $ = selector => document.querySelector(selector);
let currentUser = null;
let allBooks = [];
let allRequests = [];

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}

function showAuth(mode = "login") {
  $("#auth-view").classList.remove("hidden");
  $("#app-view").classList.add("hidden");
  $("#nav").classList.add("hidden");
  $("#logout-btn").classList.add("hidden");
  $("#login-form").classList.toggle("hidden", mode !== "login");
  $("#register-form").classList.toggle("hidden", mode !== "register");
  $("#show-login").classList.toggle("active", mode === "login");
  $("#show-register").classList.toggle("active", mode === "register");
  $("#auth-message").textContent = "";
}

function showApp() {
  $("#auth-view").classList.add("hidden");
  $("#app-view").classList.remove("hidden");
  $("#nav").classList.remove("hidden");
  $("#logout-btn").classList.remove("hidden");
  $("#user-label").textContent = currentUser.name;
  openView("catalogue");
  refreshData();
}

function openView(view) {
  document.querySelectorAll(".view-panel").forEach(el => el.classList.add("hidden"));
  $(`#${view}-view`).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.view === view));
  const headings = {
    catalogue: ["Explore books", "Find your next read from books shared by members."],
    mybooks: ["My books", "Manage the books you share and the books you borrow."],
    activity: ["My requests", "Keep track of borrowing and exchange requests."]
  };
  $("#view-title").textContent = headings[view][0];
  $("#view-subtitle").textContent = headings[view][1];
}

async function refreshData() {
  try {
    const [bookData, requestData] = await Promise.all([
      api("/api/books"),
      api("/api/requests")
    ]);
    allBooks = bookData.books;
    allRequests = requestData.requests;
    $("#total-books").textContent = allBooks.length;
    $("#available-books").textContent = allBooks.filter(b => b.status === "available").length;
    renderCategoryFilter();
    renderCatalogue();
    renderMyBooks();
    renderRequests();
  } catch (error) {
    toast(error.message);
  }
}

function renderCategoryFilter() {
  const select = $("#category-filter");
  const oldValue = select.value;
  const categories = [...new Set(allBooks.map(b => b.category))].sort();
  select.innerHTML = '<option value="">All categories</option>' +
    categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  select.value = categories.includes(oldValue) ? oldValue : "";
}

function bookCard(book, mode = "catalogue") {
  const isMine = book.ownerId === currentUser.id;
  const offeredBooks = allBooks.filter(b => b.ownerId === currentUser.id && b.status === "available" && b.id !== book.id);
  let actions = "";

  if (mode === "catalogue" && !isMine && book.status === "available") {
    actions = `<div class="card-actions">
      <button class="btn btn-primary btn-small" data-action="borrow" data-id="${book.id}">Request to borrow</button>
      ${offeredBooks.length ? `<select aria-label="Choose your book to exchange" id="offer-${book.id}">
        <option value="">Choose your book</option>
        ${offeredBooks.map(b => `<option value="${b.id}">${escapeHtml(b.title)}</option>`).join("")}
      </select><button class="btn btn-outline btn-small" data-action="exchange" data-id="${book.id}">Exchange</button>` : ""}
    </div>`;
  } else if (mode === "mine" && isMine && book.status === "available") {
    actions = `<div class="card-actions"><button class="btn btn-outline btn-small" data-action="delete" data-id="${book.id}">Remove book</button></div>`;
  } else if (mode === "borrowed" && book.borrowerId === currentUser.id) {
    actions = `<div class="card-actions"><button class="btn btn-primary btn-small" data-action="return" data-id="${book.id}">Mark as returned</button></div>`;
  }

  return `<article class="book-card">
    <div class="book-top"><div class="book-symbol">▤</div><span class="tag ${book.status}">${book.status}</span></div>
    <h3>${escapeHtml(book.title)}</h3>
    <div class="book-author">by ${escapeHtml(book.author)}</div>
    <p class="book-description">${escapeHtml(book.description || "No description provided.")}</p>
    <div class="book-meta">${escapeHtml(book.category)} · Shared by ${escapeHtml(book.ownerName || "member")}</div>
    ${actions}
  </article>`;
}

function renderCatalogue() {
  const search = $("#search-input").value.trim().toLowerCase();
  const category = $("#category-filter").value;
  const filtered = allBooks.filter(b => {
    const matches = `${b.title} ${b.author} ${b.category}`.toLowerCase().includes(search);
    return matches && (!category || b.category === category);
  });
  $("#book-grid").innerHTML = filtered.length
    ? filtered.map(b => bookCard(b)).join("")
    : '<div class="empty">No books found. Try another search or add the first book.</div>';
}

function renderMyBooks() {
  const mine = allBooks.filter(b => b.ownerId === currentUser.id);
  $("#my-book-grid").innerHTML = mine.length
    ? mine.map(b => bookCard(b, "mine")).join("")
    : '<div class="empty">You have not added any books yet.</div>';
  const borrowed = allBooks.filter(b => b.borrowerId === currentUser.id);
  $("#borrowed-grid").innerHTML = borrowed.length
    ? borrowed.map(b => bookCard(b, "borrowed")).join("")
    : '<div class="empty">You are not borrowing any books.</div>';
}

function requestCard(request, received) {
  const status = `<span class="status ${request.status}">${request.status}</span>`;
  const detail = request.type === "borrow"
    ? "Borrow request"
    : `Exchange offer: ${escapeHtml(request.offeredBookTitle || "a book")}`;
  const actions = received && request.status === "pending"
    ? `<div class="request-actions">
        <button class="btn btn-primary btn-small" data-action="accept" data-id="${request.id}">Accept</button>
        <button class="btn btn-outline btn-small" data-action="reject" data-id="${request.id}">Reject</button>
      </div>` : "";
  return `<article class="request-card">
    <h3>${escapeHtml(request.bookTitle)}</h3>
    <p>${detail}</p>
    <p>${received ? `From ${escapeHtml(request.requesterName)}` : `To ${escapeHtml(request.ownerName)}`}</p>
    <p>${status}</p>
    ${actions}
  </article>`;
}

function renderRequests() {
  const received = allRequests.filter(r => r.direction === "received");
  const sent = allRequests.filter(r => r.direction === "sent");
  $("#received-list").innerHTML = received.length
    ? received.map(r => requestCard(r, true)).join("")
    : '<div class="empty">No requests received yet.</div>';
  $("#sent-list").innerHTML = sent.length
    ? sent.map(r => requestCard(r, false)).join("")
    : '<div class="empty">You have not sent any requests.</div>';
}

$("#show-login").addEventListener("click", () => showAuth("login"));
$("#show-register").addEventListener("click", () => showAuth("register"));


$("#login-form").addEventListener("submit", async event => {
  event.preventDefault();

  const formElement = event.currentTarget;
  const form = new FormData(formElement);

  try {
    const result = await api("/api/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });

    currentUser = result.user;
    formElement.reset();
    showApp();

  } catch (error) {
    $("#auth-message").textContent = error.message;
  }
});


$("#register-form").addEventListener("submit", async event => {
  event.preventDefault();

  const formElement = event.currentTarget;
  const form = new FormData(formElement);

  try {
    const result = await api("/api/register", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });

    currentUser = result.user;
    formElement.reset();
    showApp();

  } catch (error) {
    $("#auth-message").textContent = error.message;
  }
});
 $("#register-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const result = await api("/api/register", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    currentUser = result.user;
    event.currentTarget.reset();
    showApp();
  } catch (error) {
    $("#auth-message").textContent = error.message;
    }
  });


$("#logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST", body: "{}" });
    currentUser = null;
    showAuth("login");
  } catch (error) { toast(error.message); }
});

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => openView(btn.dataset.view));
});

$("#search-input").addEventListener("input", renderCatalogue);
$("#category-filter").addEventListener("change", renderCatalogue);

$("#add-book-form").addEventListener("submit", async event => {
  event.preventDefault();

  const formElement = event.currentTarget;
  const form = new FormData(formElement);

  try {
    await api("/api/books", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });

    formElement.reset();
    $("#add-message").textContent = "Book added to the library.";
    await refreshData();

  } catch (error) {
    $("#add-message").textContent = error.message;
  }
});
 $("#register-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    await api("/api/books", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    event.currentTarget.reset();
    $("#add-message").textContent = "Book added to the library.";
    await refreshData();
  } catch (error) {
    $("#add-message").textContent = error.message;
  }
});

document.addEventListener("click", async event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  try {
    if (action === "borrow") {
      await api("/api/requests", { method: "POST", body: JSON.stringify({ type: "borrow", bookId: id }) });
      toast("Borrow request sent.");
    } else if (action === "exchange") {
      const offeredBookId = $(`#offer-${CSS.escape(id)}`).value;
      if (!offeredBookId) return toast("Choose a book to offer for exchange.");
      await api("/api/requests", { method: "POST", body: JSON.stringify({ type: "exchange", bookId: id, offeredBookId }) });
      toast("Exchange request sent.");
    } else if (action === "delete") {
      if (!confirm("Remove this book from the library?")) return;
      await api(`/api/books/${id}`, { method: "DELETE" });
      toast("Book removed.");
    } else if (action === "return") {
      await api(`/api/books/${id}/return`, { method: "POST", body: "{}" });
      toast("Book marked as returned.");
    } else if (action === "accept" || action === "reject") {
      await api(`/api/requests/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
      toast(`Request ${action}ed.`);
    }
    await refreshData();
  } catch (error) {
    toast(error.message);
  }
});

(async function init() {
  try {
    const result = await api("/api/me");
    if (result.user) {
      currentUser = result.user;
      showApp();
    } else {
      showAuth("login");
    }
  } catch {
    showAuth("login");
  }
})();