// Public Libraries & Library Membership views (Member side)
window.OpenShelfSchoolViews = (function () {
  const { api, escapeHtml, formatDate, statusBadge, renderBookCover, ageGroupLabel, paymentMethodLabel, libraryPhoto } = window.OpenShelfAPI;

  async function renderPublicLibraries(ctx) {
    const selectedLib = ctx.state.libraryFilterId || "";
    const searchVal = ctx.state.librarySearch || "";
    const catVal = ctx.state.libraryCategory || "";

    const [libData, booksData] = await Promise.all([
      api("/api/libraries"),
      api(`/api/books?source=public_library${selectedLib ? `&schoolId=${encodeURIComponent(selectedLib)}` : ""}${catVal ? `&category=${encodeURIComponent(catVal)}` : ""}${searchVal ? `&search=${encodeURIComponent(searchVal)}` : ""}`)
    ]);

    const libraries = libData.libraries || [];
    const books = booksData.books || [];
    const categories = booksData.categories || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Public Libraries</h1>
          <p>Browse sample books and availability across the two selected public libraries in Shivamogga.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-secondary" data-nav-jump="membership">Library Membership (Demo)</button>
        </div>
      </div>

      <div class="demo-banner">
        <strong>DEMONSTRATION DATA</strong> – Sample books and availability are for project demonstration only. These are not actual collections or official partnerships with either library.
      </div>

      <section class="grid-2" style="margin-bottom:20px;">
        ${libraries.map(lib => `
          <div class="library-card ${selectedLib === lib.id ? "active-filter" : ""}">
            <img class="library-card-photo" src="${escapeHtml(libraryPhoto(lib))}" alt="${escapeHtml(lib.name)} reading room" referrerpolicy="no-referrer">
            <div class="library-card-body">
              <h3>${escapeHtml(lib.name)}</h3>
              <div class="muted-text">${escapeHtml(lib.address || `${lib.locality}, ${lib.city}`)}</div>
              <div class="muted-text"><strong>Timings:</strong> ${escapeHtml(lib.timings || "Tue–Sun (Sample)")}</div>
              <div class="meta-line">
                <span><strong>${lib.totalTitles}</strong> sample titles</span> ·
                <span><strong>${lib.availableCopies}</strong> available / ${lib.totalCopies} copies</span> ·
                <span>Max loan: <strong>${lib.borrowingRules?.maxLoanDays || 14} days</strong></span>
              </div>
              <p class="muted-text" style="margin-top:4px;">${escapeHtml(lib.description || "")}</p>
              <div style="margin-top:6px;">
                <button type="button" class="btn ${selectedLib === lib.id ? "btn-primary" : "btn-secondary"} btn-sm" data-filter-lib="${escapeHtml(lib.id)}">
                  ${selectedLib === lib.id ? "Showing Books (Clear Filter)" : "Show Books from This Library"}
                </button>
              </div>
            </div>
          </div>
        `).join("")}
      </section>

      <section class="panel">
        <div class="section-header">
          <h2>Public Library Sample Catalogue (${books.length})</h2>
          <span class="muted-text">Borrowing requests are reviewed by Admin.</span>
        </div>

        <form id="lib-filter-form" class="toolbar">
          <input type="search" id="lib-search-input" class="grow" value="${escapeHtml(searchVal)}" placeholder="Search by title, author, or category...">
          <select id="lib-select-filter">
            <option value="">All Public Libraries</option>
            ${libraries.map(lib => `<option value="${escapeHtml(lib.id)}" ${selectedLib === lib.id ? "selected" : ""}>${escapeHtml(lib.name)}</option>`).join("")}
          </select>
          <select id="lib-cat-filter">
            <option value="">All Categories</option>
            ${categories.map(cat => `<option value="${escapeHtml(cat)}" ${catVal === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`).join("")}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Search</button>
          ${(selectedLib || searchVal || catVal) ? `<button type="button" class="btn btn-ghost btn-sm" id="lib-clear-btn">Clear</button>` : ""}
        </form>

        ${books.length ? `
          <div class="catalogue-grid">
            ${books.map(book => `
              <article class="catalogue-card">
                <div class="catalogue-card-top">
                  ${renderBookCover(book, "sm")}
                  <div class="catalogue-card-body">
                    <div class="source-tag">${escapeHtml(book.libraryName || "Public Library")}</div>
                    <h3>${escapeHtml(book.title)}</h3>
                    <div class="muted-text">${escapeHtml(book.author)}</div>
                    <div class="meta-line">
                      <span>${escapeHtml(book.category)}</span> ·
                      ${statusBadge(book.availableCopies > 0 ? "available" : "borrowed")}
                    </div>
                    <div class="muted-text" style="margin-top:4px;">
                      ${book.availableCopies} of ${book.totalCopies} copies available · ${escapeHtml(book.shelfLocation || "Counter")}
                    </div>
                  </div>
                </div>
                <div class="catalogue-card-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-view-book="${escapeHtml(book.id)}">View Details</button>
                  ${book.availableCopies > 0 ? `
                    <button type="button" class="btn btn-primary btn-sm" data-borrow-book="${escapeHtml(book.id)}">Request Borrow</button>
                  ` : `<button type="button" class="btn btn-secondary btn-sm" disabled>Currently Borrowed</button>`}
                </div>
              </article>
            `).join("")}
          </div>
        ` : `<div class="empty-state"><h3>${(selectedLib || searchVal || catVal) ? "No matching public library books." : "No books listed yet."}</h3><p>${(selectedLib || searchVal || catVal) ? "Try clearing your search or selecting another library." : "Books added by Admin will appear here."}</p></div>`}
      </section>
    `;

    ctx.root.querySelectorAll("[data-nav-jump]").forEach(btn => {
      btn.addEventListener("click", () => ctx.navigate(btn.dataset.navJump));
    });
    ctx.root.querySelectorAll("[data-filter-lib]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.filterLib;
        ctx.state.libraryFilterId = ctx.state.libraryFilterId === id ? "" : id;
        ctx.renderCurrentView();
      });
    });
    document.getElementById("lib-filter-form").addEventListener("submit", e => {
      e.preventDefault();
      ctx.state.librarySearch = document.getElementById("lib-search-input").value.trim();
      ctx.state.libraryFilterId = document.getElementById("lib-select-filter").value;
      ctx.state.libraryCategory = document.getElementById("lib-cat-filter").value;
      ctx.renderCurrentView();
    });
    document.getElementById("lib-select-filter").addEventListener("change", e => {
      ctx.state.libraryFilterId = e.target.value;
      ctx.renderCurrentView();
    });
    document.getElementById("lib-cat-filter").addEventListener("change", e => {
      ctx.state.libraryCategory = e.target.value;
      ctx.renderCurrentView();
    });
    document.getElementById("lib-clear-btn")?.addEventListener("click", () => {
      ctx.state.librarySearch = "";
      ctx.state.libraryFilterId = "";
      ctx.state.libraryCategory = "";
      ctx.renderCurrentView();
    });
    ctx.root.querySelectorAll("[data-view-book]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBookDetailModal(btn.dataset.viewBook));
    });
    ctx.root.querySelectorAll("[data-borrow-book]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBorrowRequestModal(btn.dataset.borrowBook));
    });
  }

  async function renderMemberships(ctx) {
    const [libData, memData] = await Promise.all([
      api("/api/libraries"),
      api("/api/memberships")
    ]);
    const libraries = libData.libraries || [];
    const memberships = memData.memberships || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Library Membership</h1>
          <p>Separate from your OpenShelf account registration. Record a demonstration membership application for a public library.</p>
        </div>
      </div>

      <div class="notice-box">
        <strong>DEMO PAYMENT ONLY:</strong> No real money, UPI, card, or banking details are collected on OpenShelf. Selecting a payment method does <strong>not</strong> activate membership automatically — only <strong>Admin</strong> can verify and activate a membership record.
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header">
            <h2>Apply for Library Membership (Demo)</h2>
            <span class="demo-payment-tag">DEMO PAYMENT</span>
          </div>
          <div class="info-box" style="margin-bottom:14px;">
            <strong>Membership Fee:</strong> Fee as per library rules.<br>
            <strong>Payment Methods Shown:</strong><br>
            1. Online payment through Seva Sindhu, where supported by the particular library.<br>
            2. In-person payment at the library counter.
          </div>

          <form id="membership-apply-form">
            <div class="field">
              <label for="mem-library">Select Public Library</label>
              <select id="mem-library" name="libraryId" required>
                ${libraries.map(lib => `<option value="${escapeHtml(lib.id)}">${escapeHtml(lib.name)} (${escapeHtml(lib.locality)})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="mem-applicant-name">Applicant Name</label>
              <input id="mem-applicant-name" name="memberName" required maxlength="80" value="${escapeHtml(ctx.state.user?.name || "")}">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label for="mem-age-group">Age Group</label>
                <select id="mem-age-group" name="ageGroup" required>
                  <option value="adult">Adult</option>
                  <option value="college_student">College Student</option>
                  <option value="school_student">School Student (Minor)</option>
                </select>
              </div>
              <div class="field">
                <label for="mem-age">Age (optional)</label>
                <input id="mem-age" name="applicantAge" type="number" min="5" max="120" placeholder="e.g. 20">
              </div>
            </div>

            <div id="guardian-fields" class="hidden" style="background:#eef5f0;border:1px solid #dcebe1;border-radius:12px;padding:12px;margin-bottom:13px;">
              <p class="muted-text" style="margin-bottom:8px;"><strong>Guardian Verification Required:</strong> Minors must provide guardian details for library verification.</p>
              <div class="field-row-2">
                <div class="field" style="margin-bottom:0;">
                  <label for="mem-guardian-name">Guardian Name *</label>
                  <input id="mem-guardian-name" name="guardianName" maxlength="80" placeholder="Parent / Guardian name">
                </div>
                <div class="field" style="margin-bottom:0;">
                  <label for="mem-guardian-contact">Guardian Contact (optional)</label>
                  <input id="mem-guardian-contact" name="guardianContact" maxlength="40" placeholder="Demo contact only">
                </div>
              </div>
            </div>

            <div class="field">
              <label for="mem-payment-method">Payment Method (Demonstration Record Only)</label>
              <select id="mem-payment-method" name="paymentMethod" required>
                <option value="seva_sindhu">Online payment through Seva Sindhu (where supported)</option>
                <option value="library_counter">In-person payment at the library counter</option>
              </select>
              <span class="field-help">Fee as per library rules. No real payment is charged here.</span>
            </div>
            <div class="field">
              <label for="mem-notes">Notes (optional)</label>
              <textarea id="mem-notes" name="notes" maxlength="250" placeholder="e.g. Will visit library counter with ID card."></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Submit Demo Membership Record</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header">
            <h2>My Membership Records (${memberships.length})</h2>
          </div>
          ${memberships.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Reference &amp; Library</th><th>Applicant &amp; Group</th><th>Payment</th><th>Status</th></tr>
                </thead>
                <tbody>
                  ${memberships.map(m => `
                    <tr>
                      <td>
                        <div class="mono">${escapeHtml(m.demoReference)}</div>
                        <strong>${escapeHtml(m.libraryName)}</strong>
                        <div class="muted-text">${formatDate(m.createdAt)}</div>
                      </td>
                      <td>
                        <div>${escapeHtml(m.memberName)}</div>
                        <div class="muted-text">${escapeHtml(ageGroupLabel(m.ageGroup))}${m.guardianName ? ` · Guardian: ${escapeHtml(m.guardianName)} (${m.guardianVerified ? "Verified" : "Pending"})` : ""}</div>
                      </td>
                      <td>
                        <span class="demo-payment-tag">DEMO PAYMENT</span>
                        <div class="muted-text" style="margin-top:3px;">${escapeHtml(paymentMethodLabel(m.paymentMethod))}</div>
                        <div class="muted-text">Fee as per library rules.</div>
                      </td>
                      <td>
                        <div>${statusBadge(m.verificationStatus)}</div>
                        <div class="muted-text">Membership: ${statusBadge(m.membershipStatus)}</div>
                        ${m.adminNotes ? `<div class="muted-text" style="margin-top:3px;">Note: ${escapeHtml(m.adminNotes)}</div>` : ""}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="empty-state"><h3>No membership records yet</h3><p>Submit the form on the left to create a DEMO PAYMENT membership record.</p></div>`}
        </section>
      </div>
    `;

    const ageGroupEl = document.getElementById("mem-age-group");
    const ageEl = document.getElementById("mem-age");
    const guardianBox = document.getElementById("guardian-fields");
    const toggleGuardian = () => {
      const ageVal = ageEl.value ? Number(ageEl.value) : null;
      const show = ageGroupEl.value === "school_student" || (ageVal !== null && ageVal < 18);
      guardianBox.classList.toggle("hidden", !show);
    };
    ageGroupEl.addEventListener("change", toggleGuardian);
    ageEl.addEventListener("input", toggleGuardian);

    document.getElementById("membership-apply-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/memberships", {
          method: "POST",
          body: JSON.stringify({
            libraryId: fd.get("libraryId"),
            memberName: fd.get("memberName"),
            ageGroup: fd.get("ageGroup"),
            applicantAge: fd.get("applicantAge"),
            guardianName: fd.get("guardianName"),
            guardianContact: fd.get("guardianContact"),
            paymentMethod: fd.get("paymentMethod"),
            notes: fd.get("notes")
          })
        });
        ctx.toast(res.message || "Demo membership record submitted (Pending Verification).", "success");
        ctx.renderCurrentView();
      } catch (err) {
        ctx.toast(err.message, "error");
      }
    });
  }

  return {
    renderPublicLibraries,
    renderMemberships
  };
})();
