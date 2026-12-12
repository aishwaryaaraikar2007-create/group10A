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
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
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
    const effective = isOverdue ? "overdue" : status;
    const label = isOverdue ? "Overdue" : (STATUS_LABELS[status] || status);
    return `<span class="status-label status-${escapeHtml(effective)}">${escapeHtml(label)}</span>`;
  }

  const TONES = ["sunburst", "electric", "violet", "editorial-light", "crimson", "cobalt", "emerald", "cream-blue"];
  const JACKET_STYLES = ["jacket-banded", "jacket-editorial", "jacket-framed", "jacket-archival", "jacket-split", "jacket-classic"];
  const AVATAR_TONES = ["av-blue", "av-indigo", "av-teal", "av-sky", "av-amber", "av-slate"];

  function hashString(str = "") {
    let sum = 0;
    for (let i = 0; i < str.length; i++) {
      sum = ((sum << 5) - sum + str.charCodeAt(i)) | 0;
    }
    return Math.abs(sum);
  }

  function coverTone(bookOrCat) {
    const legacyMap = {
      sky: "electric",
      indigo: "violet",
      teal: "emerald",
      amber: "sunburst",
      slate: "editorial-light",
      rose: "crimson"
    };
    if (bookOrCat && typeof bookOrCat === "object" && bookOrCat.coverTone) {
      const mapped = legacyMap[bookOrCat.coverTone] || bookOrCat.coverTone;
      if (TONES.includes(mapped)) return `tone-${mapped}`;
    }
    const str = typeof bookOrCat === "string"
      ? bookOrCat
      : `${bookOrCat?.title || bookOrCat?.bookTitle || ""}:${bookOrCat?.category || bookOrCat?.bookCategory || "Book"}`;
    return `tone-${TONES[hashString(str) % TONES.length]}`;
  }

  function coverArtForCategory(category = "") {
    const c = String(category).toLowerCase();
    if (c.includes("science") || c.includes("tech") || c.includes("math") || c.includes("computer")) {
      return "/assets/ui/cover_art_science.jpg";
    }
    if (c.includes("history") || c.includes("biography") || c.includes("education") || c.includes("reference")) {
      return "/assets/ui/cover_art_history.jpg";
    }
    return "/assets/ui/cover_art_fiction.jpg";
  }

  function avatarTone(name = "") {
    return AVATAR_TONES[hashString(String(name)) % AVATAR_TONES.length];
  }

  function renderBookCover(book, size = "md") {
    const tone = coverTone(book);
    const title = book.title || book.bookTitle || "Untitled";
    const author = book.author || book.bookAuthor || "";
    const cat = book.category || book.bookCategory || "Library";
    const jacketStyle = JACKET_STYLES[hashString(`${title}:${author}`) % JACKET_STYLES.length];
    const artSrc = coverArtForCategory(cat);
    const isLightJacket = tone === "tone-editorial-light" || tone === "tone-cream-blue" || tone === "tone-sunburst";
    return `
      <div class="book-cover-stage book-cover-stage-${size}">
        <div class="book-cover book-cover-${size} ${tone} ${jacketStyle} ${isLightJacket ? "book-cover-light" : ""}" aria-hidden="true">
          <img
            class="book-cover-art"
            src="${artSrc}"
            alt=""
            referrerpolicy="no-referrer"
            loading="lazy"
            onerror="this.style.display='none'"
          >
          <span class="book-cover-scrim"></span>
          <span class="book-cover-spine"></span>
          <span class="book-cover-cat">${escapeHtml(cat)}</span>
          <div class="book-cover-center">
            <span class="book-cover-title">${escapeHtml(title)}</span>
          </div>
          <span class="book-cover-author">${escapeHtml(author)}</span>
        </div>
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

  function kineticText(text, continuousFloat = false) {
    let idx = 0;
    const cls = continuousFloat ? "kinetic-letter kinetic-letter-float" : "kinetic-letter";
    return String(text)
      .split(" ")
      .map(word => {
        const letters = Array.from(word)
          .map(ch => `<span class="${cls}" style="--i:${idx++}">${escapeHtml(ch)}</span>`)
          .join("");
        return `<span class="kinetic-word">${letters}</span>`;
      })
      .join("");
  }

  function initials(name = "OS") {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "OS";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function roleLabel(role) {
    if (role === "admin") return "Platform Admin";
    if (role === "school_admin") return "School Librarian";
    if (role === "student") return "School Student";
    return "Community Member";
  }

  function sharingLabel(options = []) {
    const map = { borrow: "Borrowing", exchange: "Exchange", donate: "Donation" };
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
    avatarTone,
    renderBookCover,
    renderSkeletonView,
    kineticText,
    initials,
    roleLabel,
    sharingLabel,
    downloadCsv
  };
})();
