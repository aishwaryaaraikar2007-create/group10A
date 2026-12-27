window.OpenShelfAdminViews = (function () {
  const {
    api,
    escapeHtml,
    formatDate,
    formatDateTime,
    statusBadge,
    roleLabel,
    ageGroupLabel,
    paymentMethodLabel,
    formatRupees,
    deliveryMethodLabel,
    deliveryStatusLabel,
    downloadCsv,
    libraryPhoto
  } = window.OpenShelfAPI;
  const { renderDonutChart, renderBarChart } = window.OpenShelfCharts;

  async function renderAdminDashboard(ctx) {
    const data = await api("/api/dashboard/stats");
    const s = data.stats;

    ctx.root.innerHTML = `
      <section class="dashboard-hero-banner">
        <img src="/assets/ui/library_central_hall.jpg" alt="OpenShelf public library reading hall" referrerpolicy="no-referrer">
        <div class="dashboard-hero-scrim">
          <div>
            <h1>Admin Dashboard</h1>
            <p>Manage public libraries, sample books, members, borrowing requests, exchanges, donations, and demo memberships.</p>
          </div>
          <div class="dashboard-hero-actions">
            <button type="button" class="btn btn-secondary" id="admin-add-lib-btn">+ Add Library</button>
            <button type="button" class="btn btn-primary" id="admin-add-lib-book-btn">+ Add Library Book</button>
            <button type="button" class="btn btn-danger" id="admin-reset-demo-btn">Reset Demo Data</button>
          </div>
        </div>
      </section>

      <div class="demo-banner">
        <strong>DEMONSTRATION DATA</strong> – Sample books, availability, and payment records are for college project demonstration only.
      </div>

      <section class="kpi-strip">
        <div class="kpi-card clickable" data-nav-jump="admin-libraries">
          <div class="kpi-label">Total Libraries</div>
          <div class="kpi-value">${s.totalLibraries}</div>
          <div class="kpi-sub">Public libraries</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="admin-library-books">
          <div class="kpi-label">Total Library Books</div>
          <div class="kpi-value">${s.totalLibraryBooks}</div>
          <div class="kpi-sub">${s.totalLibraryCopies} physical copies</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="admin-members">
          <div class="kpi-label">Community Members</div>
          <div class="kpi-value">${s.totalCommunityMembers}</div>
          <div class="kpi-sub">${s.totalCommunityBooks} member books</div>
        </div>
        <div class="kpi-card clickable ${s.pendingBorrowingRequests > 0 ? "alert" : ""}" data-nav-jump="admin-borrowing">
          <div class="kpi-label">Pending Borrowing Requests</div>
          <div class="kpi-value">${s.pendingBorrowingRequests}</div>
          <div class="kpi-sub">${s.pendingLibraryBorrowings} library · ${s.pendingCommunityBorrowings} community</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="admin-exchanges">
          <div class="kpi-label">Exchange Requests</div>
          <div class="kpi-value">${s.totalExchanges}</div>
          <div class="kpi-sub">${s.pendingExchangeRequests} active · ${s.completedExchanges} completed</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="admin-donations">
          <div class="kpi-label">Donation Records</div>
          <div class="kpi-value">${s.totalDonations}</div>
          <div class="kpi-sub">${s.pendingDonationRequests} pending review</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="admin-memberships">
          <div class="kpi-label">Membership Records</div>
          <div class="kpi-value">${s.totalMemberships}</div>
          <div class="kpi-sub">${s.pendingMemberships} pending · ${s.activeMemberships} active</div>
        </div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Catalogue Copy Status</h2></div>
          ${renderDonutChart(data.charts.statusBreakdown, "Copies")}
        </section>
        <section class="panel">
          <div class="section-header"><h2>Books by Category</h2></div>
          ${renderBarChart(data.charts.categoryBreakdown, "No books yet")}
        </section>
      </div>

      <section class="panel">
        <div class="section-header">
          <h2>Recent Activity</h2>
          <button type="button" class="inline-link" data-nav-jump="admin-reports">View full log →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>When</th><th>Actor</th><th>Action</th></tr></thead>
            <tbody>
              ${(data.recent.activity || []).map(log => `
                <tr>
                  <td class="num muted-text" style="white-space:nowrap;">${formatDateTime(log.createdAt)}</td>
                  <td><strong>${escapeHtml(log.actorName)}</strong></td>
                  <td>${escapeHtml(log.summary)}</td>
                </tr>
              `).join("") || `<tr><td colspan="3" class="muted-text">No activity yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-nav-jump]").forEach(el => {
      el.addEventListener("click", () => ctx.navigate(el.dataset.navJump));
    });
    document.getElementById("admin-add-lib-btn").addEventListener("click", () => openLibraryModal(ctx, null));
    document.getElementById("admin-add-lib-book-btn").addEventListener("click", () => ctx.openAddBookModal({ forceLibrary: true }));
    document.getElementById("admin-reset-demo-btn").addEventListener("click", async () => {
      const ok = await ctx.confirm(
        "Reset demonstration data?",
        "This will restore the 3 demo accounts (Admin, Member 1, Member 2), the 2 Shivamogga public libraries with 5 demo books each (10 total), and zero community listings, borrowing, exchange, sale, donation, or membership records."
      );
      if (!ok) return;
      try {
        const res = await api("/api/demo/reset", { method: "POST" });
        ctx.toast(res.message || "Demonstration data restored.", "success");
        ctx.renderCurrentView();
      } catch (err) {
        ctx.toast(err.message, "error");
      }
    });
  }

  function openLibraryModal(ctx, lib) {
    const isEdit = Boolean(lib);
    const methods = Array.isArray(lib?.supportedPaymentMethods) ? lib.supportedPaymentMethods : ["seva_sindhu", "library_counter"];
    ctx.openModal(isEdit ? `Edit Library — ${lib.name}` : "Add Public Library", `
      <form id="library-form">
        <div class="field">
          <label>Library Name *</label>
          <input name="name" required maxlength="100" value="${escapeHtml(lib?.name || "")}" placeholder="e.g. Kuvempu Town Library">
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>City *</label>
            <input name="city" required maxlength="60" value="${escapeHtml(lib?.city || "Shivamogga")}">
          </div>
          <div class="field">
            <label>Area / Locality *</label>
            <input name="locality" required maxlength="80" value="${escapeHtml(lib?.locality || "")}" placeholder="e.g. B.H. Road">
          </div>
        </div>
        <div class="field">
          <label>Display Address (Demo Entry)</label>
          <input name="address" maxlength="200" value="${escapeHtml(lib?.address || "")}" placeholder="Area address (Demo Entry)">
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Timings</label>
            <input name="timings" maxlength="100" value="${escapeHtml(lib?.timings || "Tue–Sun, 9:00 AM – 7:00 PM (Sample)")}">
          </div>
          <div class="field">
            <label>Max Loan Days</label>
            <input name="maxLoanDays" type="number" min="3" max="60" value="${lib?.borrowingRules?.maxLoanDays || 14}">
          </div>
        </div>
        <div class="field">
          <label>Supported Membership Payment Methods (DEMO PAYMENT)</label>
          <div class="checkbox-row">
            <label class="checkbox-item"><input type="checkbox" name="pm_seva" ${methods.includes("seva_sindhu") ? "checked" : ""}> Seva Sindhu Online</label>
            <label class="checkbox-item"><input type="checkbox" name="pm_counter" ${methods.includes("library_counter") ? "checked" : ""}> In-person at Library Counter</label>
          </div>
        </div>
        <div class="field">
          <label>Short Description</label>
          <textarea name="description" maxlength="400">${escapeHtml(lib?.description || "")}</textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Add Library"}</button>
        </div>
      </form>
    `);

    document.getElementById("library-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const supportedPaymentMethods = [];
      if (e.target.querySelector('[name="pm_seva"]').checked) supportedPaymentMethods.push("seva_sindhu");
      if (e.target.querySelector('[name="pm_counter"]').checked) supportedPaymentMethods.push("library_counter");
      if (!supportedPaymentMethods.length) {
        ctx.toast("Select at least one payment method.", "error");
        return;
      }

      const payload = {
        name: fd.get("name"),
        city: fd.get("city"),
        locality: fd.get("locality"),
        address: fd.get("address"),
        timings: fd.get("timings"),
        maxLoanDays: Number(fd.get("maxLoanDays")) || 14,
        supportedPaymentMethods,
        description: fd.get("description")
      };

      try {
        if (isEdit) {
          await api(`/api/libraries/${lib.id}`, { method: "PATCH", body: JSON.stringify(payload) });
          ctx.toast("Public library updated.", "success");
        } else {
          await api("/api/libraries", { method: "POST", body: JSON.stringify(payload) });
          ctx.toast("Public library added.", "success");
        }
        ctx.closeModal();
        ctx.renderCurrentView();
      } catch (err) {
        ctx.toast(err.message, "error");
      }
    });
  }

  async function renderAdminLibraries(ctx) {
    const data = await api("/api/libraries");
    const libraries = data.libraries || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Public Libraries</h1>
          <p>Add, edit, or delete public library records displayed to Community Members.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="new-library-btn">+ Add Public Library</button>
        </div>
      </div>

      <div class="demo-banner">
        <strong>DEMONSTRATION DATA</strong> – Sample books and availability are for project demonstration only.
      </div>

      <section class="grid-2">
        ${libraries.map(lib => `
          <div class="library-card">
            <img class="library-card-photo" src="${escapeHtml(libraryPhoto(lib))}" alt="${escapeHtml(lib.name)} reading room" referrerpolicy="no-referrer">
            <div class="library-card-body">
              <h3>${escapeHtml(lib.name)}</h3>
              <div class="muted-text">${escapeHtml(lib.address || `${lib.locality}, ${lib.city}`)}</div>
              <div class="muted-text"><strong>Timings:</strong> ${escapeHtml(lib.timings || "—")}</div>
              <div class="muted-text"><strong>Membership Fee:</strong> Fee as per library rules.</div>
              <div class="meta-line">
                <span><strong>${lib.totalTitles}</strong> sample titles</span> ·
                <span><strong>${lib.availableCopies}</strong> available / ${lib.totalCopies} copies</span> ·
                <span><strong>${lib.membershipCount || 0}</strong> membership records</span>
              </div>
              <div class="table-actions" style="margin-top:8px;">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-lib="${escapeHtml(lib.id)}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-delete-lib="${escapeHtml(lib.id)}" data-lib-name="${escapeHtml(lib.name)}">Delete</button>
              </div>
            </div>
          </div>
        `).join("") || `<div class="empty-state"><h3>No public libraries found</h3></div>`}
      </section>
    `;

    document.getElementById("new-library-btn").addEventListener("click", () => openLibraryModal(ctx, null));
    ctx.root.querySelectorAll("[data-edit-lib]").forEach(btn => {
      btn.addEventListener("click", () => {
        const lib = libraries.find(l => l.id === btn.dataset.editLib);
        if (lib) openLibraryModal(ctx, lib);
      });
    });
    ctx.root.querySelectorAll("[data-delete-lib]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Delete public library?", `Remove "${btn.dataset.libName}" and its unloaned sample books?`);
        if (!ok) return;
        try {
          await api(`/api/libraries/${btn.dataset.deleteLib}`, { method: "DELETE" });
          ctx.toast("Public library deleted.", "success");
          ctx.renderCurrentView();
        } catch (err) {
          ctx.toast(err.message, "error");
        }
      });
    });
  }

  async function renderAdminLibraryBooks(ctx) {
    const libFilter = ctx.state.adminLibFilter || "";
    const searchVal = ctx.state.adminLibBookSearch || "";

    const [libData, bookData] = await Promise.all([
      api("/api/libraries"),
      api(`/api/books?source=public_library${libFilter ? `&schoolId=${encodeURIComponent(libFilter)}` : ""}${searchVal ? `&search=${encodeURIComponent(searchVal)}` : ""}`)
    ]);
    const libraries = libData.libraries || [];
    const books = bookData.books || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Public Library Books</h1>
          <p>Add, edit, or remove sample books under Shivamogga Central Library and P. Lankesh Memorial Library.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="admin-new-lib-book">+ Add Library Book</button>
        </div>
      </div>

      <section class="panel">
        <form id="admin-lib-book-filter" class="toolbar">
          <input type="search" id="admin-lib-search" class="grow" value="${escapeHtml(searchVal)}" placeholder="Search title, author, category, or Copy ID...">
          <select id="admin-lib-select">
            <option value="">All Public Libraries</option>
            ${libraries.map(l => `<option value="${escapeHtml(l.id)}" ${libFilter === l.id ? "selected" : ""}>${escapeHtml(l.name)}</option>`).join("")}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Filter</button>
        </form>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Title &amp; Author</th><th>Library</th><th>Category</th><th>Copies</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${books.map(b => `
                <tr>
                  <td>
                    <strong>${escapeHtml(b.title)}</strong>
                    <div class="muted-text">${escapeHtml(b.author)}</div>
                  </td>
                  <td>${escapeHtml(b.libraryName || "Public Library")}</td>
                  <td>${escapeHtml(b.category)}</td>
                  <td class="num">${b.availableCopies} avail / ${b.totalCopies} total</td>
                  <td>${statusBadge(b.availableCopies > 0 ? "available" : "borrowed")}</td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-book="${escapeHtml(b.id)}">Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-add-copy="${escapeHtml(b.id)}" data-book-title="${escapeHtml(b.title)}">+ Copy</button>
                      <button type="button" class="btn btn-danger btn-sm" data-delete-book="${escapeHtml(b.id)}" data-book-title="${escapeHtml(b.title)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted-text">${(libFilter || searchVal) ? "No matching library books." : "No books listed yet."}</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById("admin-new-lib-book").addEventListener("click", () => ctx.openAddBookModal({ forceLibrary: true, libraryId: libFilter }));
    document.getElementById("admin-lib-book-filter").addEventListener("submit", e => {
      e.preventDefault();
      ctx.state.adminLibBookSearch = document.getElementById("admin-lib-search").value.trim();
      ctx.state.adminLibFilter = document.getElementById("admin-lib-select").value;
      ctx.renderCurrentView();
    });
    document.getElementById("admin-lib-select").addEventListener("change", e => {
      ctx.state.adminLibFilter = e.target.value;
      ctx.renderCurrentView();
    });
    ctx.root.querySelectorAll("[data-edit-book]").forEach(btn => {
      const b = books.find(x => x.id === btn.dataset.editBook);
      btn.addEventListener("click", () => { if (b) ctx.openEditBookModal(b); });
    });
    ctx.root.querySelectorAll("[data-add-copy]").forEach(btn => {
      btn.addEventListener("click", () => openAddCopyModal(ctx, btn.dataset.addCopy, btn.dataset.bookTitle));
    });
    ctx.root.querySelectorAll("[data-delete-book]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Delete library book?", `Remove "${btn.dataset.bookTitle}" from the public library catalogue?`);
        if (!ok) return;
        try {
          await api(`/api/books/${btn.dataset.deleteBook}`, { method: "DELETE" });
          ctx.toast("Library book removed.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  function openAddCopyModal(ctx, bookId, bookTitle) {
    ctx.openModal(`Add Physical Copy — ${bookTitle}`, `
      <form id="admin-add-copy-form">
        <div class="field-row-2">
          <div class="field">
            <label>Condition</label>
            <select name="condition">
              <option value="New">New</option>
              <option value="Like New">Like New</option>
              <option value="Good" selected>Good</option>
              <option value="Fair">Fair</option>
            </select>
          </div>
          <div class="field">
            <label>Shelf / Section</label>
            <input name="shelfLocation" maxlength="80" placeholder="e.g. Rack B2">
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Add Copy</button>
        </div>
      </form>
    `);
    document.getElementById("admin-add-copy-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/books/${bookId}/copies`, {
          method: "POST",
          body: JSON.stringify({ condition: fd.get("condition"), shelfLocation: fd.get("shelfLocation") })
        });
        ctx.closeModal();
        ctx.toast("Physical copy added.", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    });
  }

  async function renderAdminBorrowing(ctx) {
    const scopeFilter = ctx.state.adminBorrowScope || "all";
    const data = await api(`/api/borrowings${scopeFilter !== "all" ? `?scope=${encodeURIComponent(scopeFilter)}` : ""}`);
    const list = data.borrowings || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Borrowing Requests</h1>
          <p>Approve, reject, issue, and confirm returns for public library requests, and monitor community loans.</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented-control">
          <button type="button" class="seg-btn ${scopeFilter === "all" ? "active" : ""}" data-bscope="all">All Requests</button>
          <button type="button" class="seg-btn ${scopeFilter === "library" ? "active" : ""}" data-bscope="library">Public Library Only</button>
          <button type="button" class="seg-btn ${scopeFilter === "community" ? "active" : ""}" data-bscope="community">Community Member Loans</button>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Book &amp; Copy</th><th>Source</th><th>Borrower</th><th>Owner / Library</th><th>Dates</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${list.map(br => `
                <tr>
                  <td>
                    <strong>${escapeHtml(br.bookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(br.copyCode)}</div>
                  </td>
                  <td><span class="source-tag ${br.sourceType === "community" ? "community" : ""}">${br.sourceType === "school" ? "Public Library" : "Community"}</span></td>
                  <td>${escapeHtml(br.borrowerName)}</td>
                  <td>${escapeHtml(br.ownerName)}</td>
                  <td class="num">
                    <div>${br.borrowedAt ? `Issued ${formatDate(br.borrowedAt)}` : `Requested ${formatDate(br.createdAt)}`}</div>
                    <div class="muted-text">${br.dueDate ? `Due ${formatDate(br.dueDate)}` : `${br.requestedDays}d requested`}</div>
                  </td>
                  <td>
                    ${statusBadge(br.status, br.isOverdue)}
                    ${br.isOverdue ? `<div class="muted-text">${br.daysOverdue}d overdue</div>` : ""}
                  </td>
                  <td>
                    <div class="table-actions">
                      ${br.status === "requested" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-bor-issue="${br.id}">Approve &amp; Issue</button>
                        <button type="button" class="btn btn-danger btn-sm" data-bor-reject="${br.id}">Reject</button>
                      ` : ""}
                      ${br.status === "approved" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-bor-handover="${br.id}">Issue Book</button>
                      ` : ""}
                      ${(br.status === "borrowed" || br.status === "return_requested") ? `
                        <button type="button" class="btn btn-success btn-sm" data-bor-return="${br.id}">Confirm Return</button>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="muted-text">No borrowing requests found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-bscope]").forEach(btn => {
      btn.addEventListener("click", () => {
        ctx.state.adminBorrowScope = btn.dataset.bscope;
        ctx.renderCurrentView();
      });
    });
    ctx.root.querySelectorAll("[data-bor-issue]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.borIssue, "approve_and_issue"));
    });
    ctx.root.querySelectorAll("[data-bor-handover]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.borHandover, "issue"));
    });
    ctx.root.querySelectorAll("[data-bor-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Reject borrowing request?", "The book copy will stay available for other readers.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.borReject}/reject`, { method: "PATCH", body: JSON.stringify({}) });
          ctx.toast("Borrowing request rejected.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    ctx.root.querySelectorAll("[data-bor-return]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openConfirmReturnModal(btn.dataset.borReturn));
    });
  }

  async function renderAdminCommunityBooks(ctx) {
    const data = await api("/api/books?source=community");
    const books = data.books || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Community Member Books</h1>
          <p>Overview of personally owned books listed by community members for borrowing, exchange, or donation.</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Book</th><th>Owner</th><th>Area</th><th>Sharing Options</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${books.map(b => `
                <tr>
                  <td>
                    <strong>${escapeHtml(b.title)}</strong>
                    <div class="muted-text">${escapeHtml(b.author)} · ${escapeHtml(b.category)}</div>
                  </td>
                  <td>${escapeHtml(b.ownerName)}</td>
                  <td>${escapeHtml(b.generalLocation || "Shivamogga")}</td>
                  <td>
                    ${escapeHtml((b.sharingOptions || ["borrow"]).join(", "))}
                    ${b.askingPrice > 0 ? `<div class="muted-text">Price: ${formatRupees(b.askingPrice)}</div>` : ""}
                  </td>
                  <td>${statusBadge(b.status)}</td>
                  <td>
                    <button type="button" class="btn btn-danger btn-sm" data-del-com-book="${escapeHtml(b.id)}" data-title="${escapeHtml(b.title)}">Remove</button>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted-text">No community books listed yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-del-com-book]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Remove community listing?", `Remove "${btn.dataset.title}"?`);
        if (!ok) return;
        try {
          await api(`/api/books/${btn.dataset.delComBook}`, { method: "DELETE" });
          ctx.toast("Community listing removed.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminExchanges(ctx) {
    const data = await api("/api/exchanges");
    const list = data.exchanges || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Exchange Requests</h1>
          <p>Member-to-member book exchanges only. Public libraries do not participate in book exchanges.</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Offered Book</th><th>Requested Book</th><th>Members</th><th>Confirmations</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map(ex => `
                <tr>
                  <td>
                    <strong>${escapeHtml(ex.offeredBookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(ex.offeredCopyCode)}</div>
                  </td>
                  <td>
                    <strong>${escapeHtml(ex.targetBookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(ex.targetCopyCode)}</div>
                  </td>
                  <td>${escapeHtml(ex.requesterName)} ↔ ${escapeHtml(ex.ownerName)}</td>
                  <td class="muted-text">
                    ${ex.requesterName}: ${ex.requesterConfirmed ? "Yes" : "Pending"}<br>
                    ${ex.ownerName}: ${ex.ownerConfirmed ? "Yes" : "Pending"}
                  </td>
                  <td>${statusBadge(ex.status)}</td>
                  <td>
                    ${ex.status === "accepted" ? `<button type="button" class="btn btn-success btn-sm" data-ex-finalize="${ex.id}">Finalize Swap</button>` : "—"}
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted-text">No exchange requests yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-ex-finalize]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Finalize this exchange?", "Ownership of both community books will swap immediately.");
        if (!ok) return;
        try {
          await api(`/api/exchanges/${btn.dataset.exFinalize}/complete`, { method: "PATCH" });
          ctx.toast("Exchange finalized and ownership updated.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminDonations(ctx) {
    const data = await api("/api/donations");
    const list = data.donations || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Donation Records</h1>
          <p>Review donated books, approve or reject submissions, and catalogue received books.</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Book</th><th>Donor</th><th>Target</th><th>Condition</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map(d => `
                <tr>
                  <td>
                    <strong>${escapeHtml(d.title)}</strong>
                    <div class="muted-text">${escapeHtml(d.author)} · ${escapeHtml(d.category)}</div>
                  </td>
                  <td>${escapeHtml(d.donorName)}</td>
                  <td>${escapeHtml(d.holdingLibrary || "Public Library")}</td>
                  <td>${escapeHtml(d.condition)}</td>
                  <td>${statusBadge(d.status)}</td>
                  <td>
                    <div class="table-actions">
                      ${(d.status === "pending_approval" || d.status === "submitted") ? `
                        <button type="button" class="btn btn-primary btn-sm" data-don-cat="${d.id}">Approve &amp; Add</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-don-approve="${d.id}">Approve Only</button>
                        <button type="button" class="btn btn-danger btn-sm" data-don-reject="${d.id}">Reject</button>
                      ` : ""}
                      ${d.status === "approved" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-don-cat="${d.id}">Confirm Custody &amp; Add</button>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="muted-text">No donation records yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-don-approve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/donations/${btn.dataset.donApprove}/review`, {
            method: "PATCH",
            body: JSON.stringify({ action: "approve" })
          });
          ctx.toast("Donation approved.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    ctx.root.querySelectorAll("[data-don-cat]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openDonationCatalogueModal(btn.dataset.donCat));
    });
    ctx.root.querySelectorAll("[data-don-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Reject donation?", "The donor will be notified.");
        if (!ok) return;
        try {
          await api(`/api/donations/${btn.dataset.donReject}/review`, {
            method: "PATCH",
            body: JSON.stringify({ action: "reject" })
          });
          ctx.toast("Donation rejected.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminMemberships(ctx) {
    const data = await api("/api/memberships");
    const list = data.memberships || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Memberships (Demo Payment Records)</h1>
          <p>Verify library membership applications and demonstration payment records. Membership activates only after Admin verification.</p>
        </div>
      </div>

      <div class="notice-box">
        <strong>DEMO PAYMENT:</strong> All records below represent sample demonstration payments (Fee as per library rules). No real banking data is collected. For minor/school student applicants, confirm guardian verification before activating.
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Ref &amp; Library</th><th>Applicant &amp; Age Group</th><th>Payment Method</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map(m => {
                const isMinor = m.ageGroup === "school_student" || (m.applicantAge !== null && m.applicantAge < 18);
                return `
                  <tr>
                    <td>
                      <div class="mono">${escapeHtml(m.demoReference)}</div>
                      <strong>${escapeHtml(m.libraryName)}</strong>
                      <div class="muted-text">${formatDate(m.createdAt)}</div>
                    </td>
                    <td>
                      <strong>${escapeHtml(m.memberName)}</strong>
                      <div class="muted-text">${escapeHtml(ageGroupLabel(m.ageGroup))}${m.applicantAge ? ` (Age ${m.applicantAge})` : ""}</div>
                      ${isMinor ? `<div class="muted-text">Guardian: ${escapeHtml(m.guardianName || "—")} · ${m.guardianVerified ? "<strong>Verified</strong>" : "Not verified yet"}</div>` : ""}
                    </td>
                    <td>
                      <span class="demo-payment-tag">DEMO PAYMENT</span>
                      <div class="muted-text" style="margin-top:3px;">${escapeHtml(paymentMethodLabel(m.paymentMethod))}</div>
                    </td>
                    <td>
                      <div>${statusBadge(m.verificationStatus)}</div>
                      <div class="muted-text">Membership: ${statusBadge(m.membershipStatus)}</div>
                    </td>
                    <td>
                      <button type="button" class="btn btn-primary btn-sm" data-verify-mem="${escapeHtml(m.id)}">Update Status</button>
                    </td>
                  </tr>
                `;
              }).join("") || `<tr><td colspan="5" class="muted-text">No membership records yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-verify-mem]").forEach(btn => {
      btn.addEventListener("click", () => {
        const m = list.find(x => x.id === btn.dataset.verifyMem);
        if (!m) return;
        const isMinor = m.ageGroup === "school_student" || (m.applicantAge !== null && m.applicantAge < 18);
        ctx.openModal(`Verify Membership — ${m.demoReference}`, `
          <form id="verify-mem-form">
            <div class="info-box" style="margin-bottom:14px;">
              <strong>Applicant:</strong> ${escapeHtml(m.memberName)} (${escapeHtml(ageGroupLabel(m.ageGroup))})<br>
              <strong>Library:</strong> ${escapeHtml(m.libraryName)}<br>
              <strong>Payment:</strong> <span class="demo-payment-tag">DEMO PAYMENT</span> · ${escapeHtml(paymentMethodLabel(m.paymentMethod))}
            </div>
            <div class="field">
              <label>Verification Status</label>
              <select name="verificationStatus">
                <option value="pending_verification" ${m.verificationStatus === "pending_verification" ? "selected" : ""}>Pending Verification</option>
                <option value="verified" ${m.verificationStatus === "verified" ? "selected" : ""}>Verified (Activates Membership)</option>
                <option value="rejected" ${m.verificationStatus === "rejected" ? "selected" : ""}>Rejected</option>
              </select>
            </div>
            ${isMinor ? `
              <div class="field">
                <label class="checkbox-item">
                  <input type="checkbox" name="guardianVerified" ${m.guardianVerified ? "checked" : ""}>
                  Guardian verification confirmed for minor (${escapeHtml(m.guardianName || "Guardian")})
                </label>
              </div>
            ` : ""}
            <div class="field">
              <label>Admin Notes</label>
              <textarea name="adminNotes" maxlength="300">${escapeHtml(m.adminNotes || "")}</textarea>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
              <button type="submit" class="btn btn-primary">Save Verification</button>
            </div>
          </form>
        `);
        document.getElementById("verify-mem-form").addEventListener("submit", async e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            verificationStatus: fd.get("verificationStatus"),
            adminNotes: fd.get("adminNotes")
          };
          if (isMinor) {
            payload.guardianVerified = e.target.querySelector('[name="guardianVerified"]').checked;
          }
          try {
            await api(`/api/memberships/${m.id}/verify`, { method: "PATCH", body: JSON.stringify(payload) });
            ctx.closeModal();
            ctx.toast("Membership verification updated.", "success");
            ctx.renderCurrentView();
          } catch (err) { ctx.toast(err.message, "error"); }
        });
      });
    });
  }

  async function renderAdminMembers(ctx) {
    const data = await api("/api/members");
    const list = data.members || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Registered Members</h1>
          <p>View Admin and Community Member accounts (passwords are securely hashed and never shown).</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Name &amp; Email</th><th>Role</th><th>Area</th><th>Activity Stats</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map(u => `
                <tr>
                  <td>
                    <strong>${escapeHtml(u.name)}</strong>${u.demoLabel ? ` <span class="demo-role-tag ${u.role === "admin" ? "admin" : ""}">${escapeHtml(u.demoLabel)}</span>` : ""}
                    <div class="muted-text">${escapeHtml(u.email)}</div>
                  </td>
                  <td>${escapeHtml(roleLabel(u.role))}</td>
                  <td>${escapeHtml(u.generalLocation || "Shivamogga")}</td>
                  <td class="muted-text">
                    ${u.stats.booksListed} listed · ${u.stats.activeLoans} active loans · ${u.stats.donations} donations
                  </td>
                  <td>${statusBadge(u.status)}</td>
                  <td>
                    ${u.role !== "admin" ? `
                      <button type="button" class="btn btn-secondary btn-sm" data-toggle-member="${escapeHtml(u.id)}" data-next-status="${u.status === "active" ? "suspended" : "active"}">
                        ${u.status === "active" ? "Suspend" : "Activate"}
                      </button>
                    ` : `<span class="muted-text">Protected</span>`}
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-toggle-member]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/members/${btn.dataset.toggleMember}`, {
            method: "PATCH",
            body: JSON.stringify({ status: btn.dataset.nextStatus })
          });
          ctx.toast("Member status updated.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminReports(ctx) {
    const actData = await api("/api/activity?limit=60");
    const logs = actData.logs || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Reports &amp; Activity</h1>
          <p>Export simple CSV summaries or review recent actions performed on OpenShelf.</p>
        </div>
      </div>

      <section class="panel">
        <div class="section-header"><h2>Export CSV Reports</h2></div>
        <div class="table-actions">
          <button type="button" class="btn btn-secondary" data-export="inventory">Library &amp; Community Inventory CSV</button>
          <button type="button" class="btn btn-secondary" data-export="borrowing">Borrowing Requests CSV</button>
          <button type="button" class="btn btn-secondary" data-export="exchanges">Exchange Requests CSV</button>
          <button type="button" class="btn btn-secondary" data-export="donations">Donations CSV</button>
          <button type="button" class="btn btn-secondary" data-export="memberships">Memberships (DEMO) CSV</button>
        </div>
      </section>

      <section class="panel">
        <div class="section-header"><h2>Recent Activity Log (${logs.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>When</th><th>Actor</th><th>Type</th><th>Summary</th></tr></thead>
            <tbody>
              ${logs.map(l => `
                <tr>
                  <td class="num muted-text" style="white-space:nowrap;">${formatDateTime(l.createdAt)}</td>
                  <td><strong>${escapeHtml(l.actorName)}</strong></td>
                  <td class="mono">${escapeHtml(l.entityType)}</td>
                  <td>${escapeHtml(l.summary)}</td>
                </tr>
              `).join("") || `<tr><td colspan="4" class="muted-text">No activity logged yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-export]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const type = btn.dataset.export;
        try {
          const data = await api(`/api/reports/${type}`);
          const rows = data.rows || [];
          if (!rows.length) {
            ctx.toast("No rows available to export.", "error");
            return;
          }
          const cols = Object.keys(rows[0]).map(k => ({ key: k, label: k }));
          downloadCsv(`openshelf-${type}.csv`, rows, cols);
          ctx.toast(`Exported ${type} CSV.`, "success");
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminSales(ctx) {
    const data = await api("/api/sales");
    const list = data.sales || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Community Sale Records</h1>
          <p>Demo records of member-to-member book sales. Book price and courier charge are tracked separately; no real payments occur.</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Book</th><th>Buyer &amp; Seller</th><th>Price &amp; Courier</th><th>Delivery</th><th>Confirmations</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map(s => `
                <tr>
                  <td>
                    <strong>${escapeHtml(s.bookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(s.copyCode)}</div>
                  </td>
                  <td>${escapeHtml(s.buyerName)} ← ${escapeHtml(s.sellerName)}</td>
                  <td class="num">
                    <div>Book: <strong>${formatRupees(s.askingPrice)}</strong></div>
                    <div class="muted-text">Courier: ${formatRupees(s.courierCharge)}</div>
                  </td>
                  <td>
                    <div>${escapeHtml(deliveryMethodLabel(s.deliveryMethod))}</div>
                    <div class="muted-text">${escapeHtml(deliveryStatusLabel(s.deliveryStatus))}</div>
                    ${s.deliveryAddressPrivate ? `<div class="privacy-box"><strong>Private Address:</strong> ${escapeHtml(s.deliveryAddressPrivate)}</div>` : ""}
                  </td>
                  <td class="muted-text">
                    Buyer: ${s.buyerConfirmed ? "Yes" : "Pending"}<br>
                    Seller: ${s.sellerConfirmed ? "Yes" : "Pending"}
                  </td>
                  <td>${s.status === "completed" ? `<span class="status-label status-completed">Sale Completed</span>` : statusBadge(s.status)}</td>
                  <td>
                    ${s.status === "accepted" ? `<button type="button" class="btn btn-success btn-sm" data-sale-finalize="${s.id}">Finalize Sale</button>` : "—"}
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="muted-text">No sale requests yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-sale-finalize]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Finalize this sale?", "Ownership will transfer to the buyer and mark Sale Completed.");
        if (!ok) return;
        try {
          await api(`/api/sales/${btn.dataset.saleFinalize}/complete`, { method: "PATCH" });
          ctx.toast("Sale finalized and ownership transferred.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  return {
    renderAdminDashboard,
    renderAdminLibraries,
    renderAdminLibraryBooks,
    renderAdminBorrowing,
    renderAdminCommunityBooks,
    renderAdminExchanges,
    renderAdminSales,
    renderAdminDonations,
    renderAdminMemberships,
    renderAdminMembers,
    renderAdminReports
  };
})();
