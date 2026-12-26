window.OpenShelfAPI = (function () {
  let memorySessionToken = null;

  function setSessionToken(token) {
    memorySessionToken = token || null;
  }

  async function api(url, options = {}) {
    const headers = {
      "Content-Type": "application/json",
      "X-Requested-With": "OpenShelf",
      ...(options.headers || {})
    };
    if (memorySessionToken) {
      headers["Authorization"] = `Bearer ${memorySessionToken}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
      credentials: "same-origin"
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Request could not be completed.");
    }
    return data;
  }

  function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[ch]);
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  const STATUS_LABELS = {
    available: "Available",
    borrowed: "Borrowed",
    exchange_pending: "Exchange Pending",
    unavailable: "Unavailable",
    submitted: "Submitted",
    pending_approval: "Pending Approval",
    pending_verification: "Pending Verification",
    pending: "Pending",
    verified: "Verified",
    approved: "Approved",
    rejected: "Rejected",
    added_to_catalogue: "Added to Catalogue",
    requested: "Requested",
    return_requested: "Return Requested",
    returned: "Returned",
    cancelled: "Cancelled",
    accepted: "Accepted",
    completed: "Completed",
    overdue: "Overdue",
    active: "Active",
    suspended: "Suspended"
  };

  function statusBadge(status, isOverdue = false) {
    const effective = isOverdue ? "overdue" : (status || "pending");
    const label = isOverdue ? "Overdue" : (STATUS_LABELS[status] || status || "Pending");
    return `<span class="status-label status-${escapeHtml(effective)}">${escapeHtml(label)}</span>`;
  }

  const TONES = ["forest", "sage", "moss", "teal", "slate", "amber"];

  function hashString(str = "") {
    let sum = 0;
    for (let i = 0; i < str.length; i++) {
      sum = ((sum << 5) - sum + str.charCodeAt(i)) | 0;
    }
    return Math.abs(sum);
  }

  function coverTone(bookOrCat) {
    if (bookOrCat && typeof bookOrCat === "object" && bookOrCat.coverTone && TONES.includes(bookOrCat.coverTone)) {
      return `tone-${bookOrCat.coverTone}`;
    }
    const str = typeof bookOrCat === "string"
      ? bookOrCat
      : `${bookOrCat?.title || bookOrCat?.bookTitle || ""}:${bookOrCat?.category || bookOrCat?.bookCategory || "Book"}`;
    return `tone-${TONES[hashString(str) % TONES.length]}`;
  }

  function coverArtClass(cat = "") {
    const c = String(cat).toLowerCase();
    if (c.includes("science") || c.includes("tech") || c.includes("education")) return "art-science";
    if (c.includes("history") || c.includes("bio")) return "art-history";
    return "art-fiction";
  }

  function libraryPhoto(lib) {
    const key = `${lib?.id || ""} ${lib?.name || ""}`.toLowerCase();
    if (key.includes("lankesh") || key.includes("memorial")) return "/assets/ui/library_memorial_reading.jpg";
    if (key.includes("central") || key.includes("shivamogga")) return "/assets/ui/library_central_hall.jpg";
    return "/assets/ui/hero_library_reading.jpg";
  }

  function renderBookCover(book, size = "md") {
    const tone = coverTone(book);
    const title = book.title || book.bookTitle || "Untitled";
    const author = book.author || book.bookAuthor || "";
    const cat = book.category || book.bookCategory || "Book";
    const art = coverArtClass(cat);
    return `
      <div class="book-cover book-cover-${size} ${art} ${tone}" aria-hidden="true">
        <span class="book-cover-spine"></span>
        <span class="book-cover-cat">${escapeHtml(cat)}</span>
        <div class="book-cover-center">
          <span class="book-cover-title">${escapeHtml(title)}</span>
        </div>
        <span class="book-cover-author">${escapeHtml(author)}</span>
      </div>
    `;
  }

  function renderSkeletonView() {
    return `
      <div class="skeleton-shell" aria-busy="true" aria-label="Loading view">
        <div class="skeleton-row-head">
          <div class="skeleton-bar skeleton-h1"></div>
          <div class="skeleton-bar skeleton-btn"></div>
        </div>
        <div class="skeleton-ribbon"></div>
        <div class="skeleton-grid">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      </div>
    `;
  }

  // Plain crisp typography (no distracting floating letter animations)
  function kineticText(text) {
    return escapeHtml(text);
  }

  function initials(name = "OS") {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "OS";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function roleLabel(role) {
    return role === "admin" ? "Admin" : "Community Member";
  }

  function ageGroupLabel(group) {
    if (group === "school_student") return "School Student";
    if (group === "college_student") return "College Student";
    return "Adult";
  }

  function paymentMethodLabel(method) {
    if (method === "seva_sindhu") return "Seva Sindhu Online (where supported)";
    return "In-person at Library Counter";
  }

  function sharingLabel(options = []) {
    const map = { borrow: "Borrow", exchange: "Exchange", donate: "Donate" };
    const list = Array.isArray(options) && options.length ? options : ["borrow"];
    return list.map(o => map[o] || o).join(" · ");
  }

  function downloadCsv(filename, rows, columns) {
    const csvEscape = val => {
      const str = val === null || val === undefined ? "" : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const header = columns.map(c => csvEscape(c.label)).join(",");
    const body = rows.map(row => columns.map(c => csvEscape(row[c.key])).join(",")).join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return {
    api,
    setSessionToken,
    escapeHtml,
    formatDate,
    formatDateTime,
    statusBadge,
    coverTone,
    libraryPhoto,
    renderBookCover,
    renderSkeletonView,
    kineticText,
    initials,
    roleLabel,
    ageGroupLabel,
    paymentMethodLabel,
    sharingLabel,
    downloadCsv
  };
})();
