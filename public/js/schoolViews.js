window.OpenShelfSchoolViews = (function () {
  const { api, escapeHtml, formatDate, statusBadge, kineticText } = window.OpenShelfAPI;
  const { renderDonutChart, renderBarChart } = window.OpenShelfCharts;

  async function renderSchoolDashboard(ctx) {
    const [dashData, manageData] = await Promise.all([
      api("/api/dashboard/stats"),
      api("/api/school/manage")
    ]);
    const ss = dashData.schoolStats;
    const school = manageData.school;

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText(school.libraryName)}</h1>
          <p>${escapeHtml(school.name)} · ${escapeHtml(school.locality)}, ${escapeHtml(school.city)}${school.isDemo ? " · Fictional Demo School" : ""}</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-secondary" data-nav-jump="school-students">Students &amp; Rules</button>
          <button type="button" class="btn btn-primary" id="school-quick-add-book">+ Catalogue School Book</button>
        </div>
      </div>

      <section class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-label">Total School Books</div>
          <div class="kpi-value">${ss.totalSchoolTitles}</div>
          <div class="kpi-sub">${ss.totalSchoolCopies} physical copies</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Available Copies</div>
          <div class="kpi-value">${ss.availableCopies}</div>
          <div class="kpi-sub">Ready on shelves</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Borrowed Copies</div>
          <div class="kpi-value">${ss.borrowedCopies}</div>
          <div class="kpi-sub">Active student &amp; community loans</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Registered Students</div>
          <div class="kpi-value">${ss.registeredStudents}</div>
          <div class="kpi-sub">Max ${school.borrowingRules?.maxActiveLoansPerStudent || 3} loans each</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Pending Requests</div>
          <div class="kpi-value">${ss.pendingRequests + ss.pendingReturns + ss.pendingDonations}</div>
          <div class="kpi-sub">${ss.pendingRequests} loans · ${ss.pendingReturns} returns · ${ss.pendingDonations} donations</div>
        </div>
        <div class="kpi-card ${ss.overdueBooks > 0 ? "alert" : ""}">
          <div class="kpi-label">Overdue Books</div>
          <div class="kpi-value">${ss.overdueBooks}</div>
          <div class="kpi-sub">Past due date</div>
        </div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header">
            <h2>School Borrowing Rules</h2>
            <button type="button" class="inline-link" data-nav-jump="school-students">Edit rules</button>
          </div>
          <div class="info-box">
            <strong>Standard Loan Period:</strong> ${school.borrowingRules?.maxLoanDays || 14} days<br>
            <strong>Student Loan Limit:</strong> Up to ${school.borrowingRules?.maxActiveLoansPerStudent || 3} active copies per student<br>
            <strong>Community Access:</strong> ${school.borrowingRules?.allowCommunityBorrowing ? "Open to verified community readers" : "Restricted to school students only"}<br>
            <strong>Circulation Note:</strong> ${escapeHtml(school.borrowingRules?.lateNote || "")}
          </div>
        </section>

        <section class="panel">
          <div class="section-header">
            <h2>School Copy Status</h2>
            <button type="button" class="inline-link" data-nav-jump="school-desk">Open desk</button>
          </div>
          <div id="school-status-chart"></div>
        </section>
      </div>

      <section class="panel">
        <div class="section-header">
          <h2>Recent School Circulation</h2>
          <button type="button" class="inline-link" data-nav-jump="school-desk">Manage all requests</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Copy ID</th><th>Book</th><th>Borrower</th><th>Due Date</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${(dashData.recent.borrowings || []).filter(b => b.sourceType === "school").map(br => `
                <tr>
                  <td class="mono">${escapeHtml(br.copyCode)}</td>
                  <td><strong>${escapeHtml(br.bookTitle)}</strong></td>
                  <td>${escapeHtml(br.borrowerName)}</td>
                  <td class="num">${formatDate(br.dueDate)}</td>
                  <td>${statusBadge(br.status, br.isOverdue)}</td>
                </tr>
              `).join("") || `<tr><td colspan="5" class="muted-text">No school borrowing activity yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    renderDonutChart(document.getElementById("school-status-chart"), [
      { label: "Available Copies", count: ss.availableCopies, color: "#15803D" },
      { label: "Borrowed Copies", count: ss.borrowedCopies, color: "#1D4ED8" },
      { label: "Unavailable", count: Math.max(0, ss.totalSchoolCopies - ss.availableCopies - ss.borrowedCopies), color: "#64748B" }
    ]);

    document.getElementById("school-quick-add-book")?.addEventListener("click", () => {
      ctx.openAddBookModal({ forceSchool: true, schoolId: school.id });
    });
    ctx.root.querySelectorAll("[data-nav-jump]").forEach(btn => {
      btn.addEventListener("click", () => ctx.navigate(btn.dataset.navJump));
    });
  }

  async function renderSchoolDesk(ctx) {
    const activeTab = ctx.state.schoolDeskTab || "circulation";
    const manageData = await api("/api/school/manage");
    const school = manageData.school;

    const [borData, donData, copyData] = await Promise.all([
      api("/api/borrowings?scope=school"),
      api("/api/donations"),
      api(`/api/copies?ownerType=school&schoolId=${encodeURIComponent(school.id)}`)
    ]);

    const schoolDonations = (donData.donations || []).filter(d => d.schoolId === school.id);
    const schoolBorrowings = (borData.borrowings || []).filter(b => b.schoolId === school.id);
    const schoolCopies = copyData.copies || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("School Desk & Physical Copies")}</h1>
          <p>${escapeHtml(school.libraryName)} · Approve loans, confirm physical returns, review donations, and manage every physical copy.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="desk-add-school-book">+ Add School Book &amp; Copies</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented-control">
          <button type="button" class="seg-btn ${activeTab === "circulation" ? "active" : ""}" data-desk-tab="circulation">Circulation (${schoolBorrowings.length})</button>
          <button type="button" class="seg-btn ${activeTab === "donations" ? "active" : ""}" data-desk-tab="donations">School Donations (${schoolDonations.length})</button>
          <button type="button" class="seg-btn ${activeTab === "copies" ? "active" : ""}" data-desk-tab="copies">Physical Copies (${schoolCopies.length})</button>
        </div>
      </div>

      <section class="panel" id="school-desk-body"></section>
    `;

    const body = document.getElementById("school-desk-body");

    if (activeTab === "circulation") {
      body.innerHTML = schoolBorrowings.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Copy ID</th><th>Book</th><th>Borrower</th><th>Dates</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${schoolBorrowings.map(br => `
                <tr>
                  <td class="mono">${escapeHtml(br.copyCode)}</td>
                  <td>
                    <strong>${escapeHtml(br.bookTitle)}</strong>
                    <div class="muted-text">${escapeHtml(br.shelfLocation || "School Shelf")}</div>
                  </td>
                  <td>
                    <strong>${escapeHtml(br.borrowerName)}</strong>
                    <div class="muted-text">${escapeHtml(br.borrowerStudentCode || br.borrowerLocation || br.borrowerRole)}</div>
                  </td>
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
                        <button type="button" class="btn btn-primary btn-sm" data-sbor-issue="${br.id}">Approve &amp; Issue</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-sbor-approve="${br.id}">Approve Only</button>
                        <button type="button" class="btn btn-danger btn-sm" data-sbor-reject="${br.id}">Reject</button>
                      ` : ""}
                      ${br.status === "approved" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-sbor-handover="${br.id}">Confirm Handover</button>
                        <button type="button" class="btn btn-danger btn-sm" data-sbor-reject="${br.id}">Cancel</button>
                      ` : ""}
                      ${(br.status === "borrowed" || br.status === "return_requested") ? `
                        <button type="button" class="btn btn-success btn-sm" data-sbor-return="${br.id}">Confirm Return</button>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No school loans yet</h3><p>Student and community borrow requests for ${escapeHtml(school.libraryName)} will appear here.</p></div>`;
    } else if (activeTab === "donations") {
      body.innerHTML = schoolDonations.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Book</th><th>Donor</th><th>Condition</th><th>Custody / Shelf</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${schoolDonations.map(d => `
                <tr>
                  <td>
                    <strong>${escapeHtml(d.title)}</strong>
                    <div class="muted-text">${escapeHtml(d.author)} · ${escapeHtml(d.category)}</div>
                  </td>
                  <td>${escapeHtml(d.donorName)}</td>
                  <td>${escapeHtml(d.condition)}</td>
                  <td>${d.custodyConfirmed ? `Confirmed · ${escapeHtml(d.shelfLocation || "Catalogued")}` : "Awaiting drop-off"}</td>
                  <td>${statusBadge(d.status)}</td>
                  <td>
                    <div class="table-actions">
                      ${(d.status === "submitted" || d.status === "pending_approval") ? `
                        <button type="button" class="btn btn-primary btn-sm" data-sdon-add="${d.id}">Confirm Custody &amp; Catalogue</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-sdon-approve="${d.id}">Approve</button>
                        <button type="button" class="btn btn-danger btn-sm" data-sdon-reject="${d.id}">Reject</button>
                      ` : ""}
                      ${d.status === "approved" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-sdon-add="${d.id}">Confirm Custody &amp; Catalogue</button>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No donations submitted to this school yet</h3></div>`;
    } else {
      body.innerHTML = `
        <div class="toolbar">
          <input type="search" id="school-copy-search" class="grow" placeholder="Filter copies by Copy ID, title, author, or shelf...">
          <select id="school-copy-status">
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="borrowed">Borrowed</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Copy ID</th><th>Title &amp; Author</th><th>Shelf / Section</th><th>Condition</th><th>Current Holder</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody id="school-copy-rows"></tbody>
          </table>
        </div>
      `;

      const renderCopyRows = () => {
        const q = (document.getElementById("school-copy-search").value || "").toLowerCase();
        const st = document.getElementById("school-copy-status").value;
        const filtered = schoolCopies.filter(c => {
          if (st && c.status !== st) return false;
          if (q && !(
            (c.copyCode || "").toLowerCase().includes(q) ||
            (c.bookTitle || "").toLowerCase().includes(q) ||
            (c.bookAuthor || "").toLowerCase().includes(q) ||
            (c.shelfLocation || "").toLowerCase().includes(q)
          )) return false;
          return true;
        });
        document.getElementById("school-copy-rows").innerHTML = filtered.map(c => `
          <tr>
            <td class="mono">${escapeHtml(c.copyCode)}</td>
            <td>
              <strong>${escapeHtml(c.bookTitle)}</strong>
              <div class="muted-text">${escapeHtml(c.bookAuthor)} · ${escapeHtml(c.bookCategory)}</div>
            </td>
            <td>${escapeHtml(c.shelfLocation || "General Shelf")}</td>
            <td>${escapeHtml(c.condition)}</td>
            <td>${escapeHtml(c.currentHolderName)}</td>
            <td>${statusBadge(c.status, c.isOverdue)}</td>
            <td>
              <div class="table-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-copy-add-sibling="${c.bookId}" data-copy-title="${escapeHtml(c.bookTitle)}">+ Copy</button>
                <button type="button" class="btn btn-ghost btn-sm" data-copy-edit="${c.id}">Edit</button>
              </div>
            </td>
          </tr>
        `).join("") || `<tr><td colspan="7" class="muted-text">No matching physical copies.</td></tr>`;

        body.querySelectorAll("[data-copy-add-sibling]").forEach(btn => {
          btn.addEventListener("click", () => openAddCopyModal(ctx, btn.dataset.copyAddSibling, btn.dataset.copyTitle));
        });
        body.querySelectorAll("[data-copy-edit]").forEach(btn => {
          btn.addEventListener("click", () => {
            const target = schoolCopies.find(x => x.id === btn.dataset.copyEdit);
            if (target) openEditCopyModal(ctx, target);
          });
        });
      };
      renderCopyRows();
      document.getElementById("school-copy-search").addEventListener("input", renderCopyRows);
      document.getElementById("school-copy-status").addEventListener("change", renderCopyRows);
    }

    document.getElementById("desk-add-school-book")?.addEventListener("click", () => {
      ctx.openAddBookModal({ forceSchool: true, schoolId: school.id });
    });
    ctx.root.querySelectorAll("[data-desk-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        ctx.state.schoolDeskTab = btn.dataset.deskTab;
        ctx.renderCurrentView();
      });
    });

    // Circulation & Donation handlers
    body.querySelectorAll("[data-sbor-issue]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.sborIssue, "approve_and_issue"));
    });
    body.querySelectorAll("[data-sbor-handover]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.sborHandover, "issue"));
    });
    body.querySelectorAll("[data-sbor-approve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/borrowings/${btn.dataset.sborApprove}/approve`, {
            method: "PATCH",
            body: JSON.stringify({ action: "approve" })
          });
          ctx.toast("Borrow request approved—handover details unlocked for borrower.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    body.querySelectorAll("[data-sbor-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Decline borrow request?", "The copy will remain available for other readers.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.sborReject}/reject`, { method: "PATCH", body: JSON.stringify({}) });
          ctx.toast("Borrow request declined.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    body.querySelectorAll("[data-sbor-return]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openConfirmReturnModal(btn.dataset.sborReturn));
    });
    body.querySelectorAll("[data-sdon-approve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/donations/${btn.dataset.sdonApprove}/review`, {
            method: "PATCH",
            body: JSON.stringify({ action: "approve" })
          });
          ctx.toast("Donation approved—awaiting physical drop-off.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    body.querySelectorAll("[data-sdon-add]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openDonationCatalogueModal(btn.dataset.sdonAdd));
    });
    body.querySelectorAll("[data-sdon-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Reject donation submission?", "Rejected donations are not added to library inventory.");
        if (!ok) return;
        try {
          await api(`/api/donations/${btn.dataset.sdonReject}/review`, {
            method: "PATCH",
            body: JSON.stringify({ action: "reject" })
          });
          ctx.toast("Donation rejected.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  function openAddCopyModal(ctx, bookId, bookTitle) {
    ctx.openModal(`Add Physical Copy — ${bookTitle}`, `
      <form id="add-copy-form">
        <div class="field">
          <label>Unique Copy ID (optional — auto-generated if blank)</label>
          <input name="copyCode" maxlength="40" placeholder="e.g. GVHS-FIC-01-C3">
        </div>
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
            <label>Shelf / Section Location</label>
            <input name="shelfLocation" maxlength="80" placeholder="e.g. Section A · Shelf 2">
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Register Copy</button>
        </div>
      </form>
    `);
    document.getElementById("add-copy-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/books/${bookId}/copies`, {
          method: "POST",
          body: JSON.stringify({
            copyCode: fd.get("copyCode"),
            condition: fd.get("condition"),
            shelfLocation: fd.get("shelfLocation")
          })
        });
        ctx.closeModal();
        ctx.toast("New independent physical copy registered!", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    });
  }

  function openEditCopyModal(ctx, copy) {
    ctx.openModal(`Edit Physical Copy ${copy.copyCode}`, `
      <form id="edit-copy-form">
        <div class="field-row-2">
          <div class="field">
            <label>Condition</label>
            <select name="condition">
              ${["New", "Like New", "Good", "Fair"].map(c => `<option value="${c}" ${copy.condition === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Availability</label>
            <select name="status" ${copy.status === "borrowed" || copy.status === "exchange_pending" ? "disabled" : ""}>
              <option value="available" ${copy.status === "available" ? "selected" : ""}>Available</option>
              <option value="unavailable" ${copy.status === "unavailable" ? "selected" : ""}>Unavailable / Maintenance</option>
            </select>
          </div>
        </div>
        ${copy.ownerType === "school" ? `
          <div class="field">
            <label>Shelf / Section Location</label>
            <input name="shelfLocation" value="${escapeHtml(copy.shelfLocation || "")}" maxlength="80">
          </div>
        ` : `
          <div class="field">
            <label>Preferred Public Handover Location</label>
            <input name="preferredHandoverLocation" value="${escapeHtml(copy.preferredHandoverLocation || "")}" maxlength="120">
          </div>
        `}
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Copy</button>
        </div>
      </form>
    `);
    document.getElementById("edit-copy-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = { condition: fd.get("condition") };
      if (copy.status !== "borrowed" && copy.status !== "exchange_pending") payload.status = fd.get("status");
      if (copy.ownerType === "school") payload.shelfLocation = fd.get("shelfLocation");
      else payload.preferredHandoverLocation = fd.get("preferredHandoverLocation");
      try {
        await api(`/api/copies/${copy.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        ctx.closeModal();
        ctx.toast("Physical copy updated.", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    });
  }

  async function renderSchoolStudents(ctx) {
    const data = await api("/api/school/manage");
    const { school, students } = data;
    const rules = school.borrowingRules || {};

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Students & Borrowing Rules")}</h1>
          <p>Manage ${escapeHtml(school.name)} library settings, student accounts, and circulation policies.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="open-add-student-btn">+ Register Student</button>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>School Profile &amp; Borrowing Rules</h2></div>
          <form id="school-rules-form">
            <div class="field">
              <label>School Name</label>
              <input name="name" value="${escapeHtml(school.name)}" required maxlength="100">
            </div>
            <div class="field">
              <label>Library Name</label>
              <input name="libraryName" value="${escapeHtml(school.libraryName)}" required maxlength="100">
            </div>
            <div class="field">
              <label>Campus Address</label>
              <input name="address" value="${escapeHtml(school.address)}" maxlength="180">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>Max Loan Days</label>
                <input name="maxLoanDays" type="number" min="3" max="60" value="${rules.maxLoanDays || 14}">
              </div>
              <div class="field">
                <label>Max Active Loans / Student</label>
                <input name="maxActiveLoansPerStudent" type="number" min="1" max="10" value="${rules.maxActiveLoansPerStudent || 3}">
              </div>
            </div>
            <div class="field">
              <label class="checkbox-item">
                <input type="checkbox" name="allowCommunityBorrowing" ${rules.allowCommunityBorrowing ? "checked" : ""}>
                Allow verified community members to borrow school books
              </label>
            </div>
            <div class="field">
              <label>Circulation / Return Policy Note</label>
              <textarea name="lateNote" maxlength="240">${escapeHtml(rules.lateNote || "")}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Save School Settings</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header">
            <h2>Registered Students (${students.length})</h2>
          </div>
          ${students.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Student</th><th>ID &amp; Grade</th><th>Active Loans</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  ${students.map(st => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(st.name)}</strong>
                        <div class="muted-text">${escapeHtml(st.email)}</div>
                      </td>
                      <td>
                        <span class="mono">${escapeHtml(st.studentCode || "—")}</span>
                        <div class="muted-text">${escapeHtml(st.grade || "—")}</div>
                      </td>
                      <td class="num">${st.activeBorrows}${st.overdueBorrows ? ` (${st.overdueBorrows} overdue)` : ""}</td>
                      <td>${statusBadge(st.status)}</td>
                      <td>
                        <button type="button" class="btn btn-secondary btn-sm" data-toggle-student="${st.id}" data-next-status="${st.status === "active" ? "suspended" : "active"}">
                          ${st.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="empty-state"><h3>No students registered yet</h3><p>Add student accounts so they can request and borrow school library copies.</p></div>`}
        </section>
      </div>
    `;

    document.getElementById("school-rules-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api("/api/school/profile", {
          method: "PATCH",
          body: JSON.stringify({
            schoolId: school.id,
            name: fd.get("name"),
            libraryName: fd.get("libraryName"),
            address: fd.get("address"),
            borrowingRules: {
              maxLoanDays: Number(fd.get("maxLoanDays")),
              maxActiveLoansPerStudent: Number(fd.get("maxActiveLoansPerStudent")),
              allowCommunityBorrowing: e.target.querySelector('[name="allowCommunityBorrowing"]').checked,
              lateNote: fd.get("lateNote")
            }
          })
        });
        ctx.toast("School library settings & borrowing rules updated.", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    });

    document.getElementById("open-add-student-btn").addEventListener("click", () => {
      ctx.openModal("Register School Student Account", `
        <form id="add-student-form">
          <div class="field">
            <label>Student Full Name</label>
            <input name="name" required maxlength="60" placeholder="e.g. Aarohi Joshi">
          </div>
          <div class="field-row-2">
            <div class="field">
              <label>Grade / Class</label>
              <input name="grade" maxlength="40" placeholder="e.g. Grade 10-B">
            </div>
            <div class="field">
              <label>Student ID Code (optional)</label>
              <input name="studentCode" maxlength="40" placeholder="e.g. GVHS-2026-05">
            </div>
          </div>
          <div class="field">
            <label>Student Email</label>
            <input name="email" type="email" required placeholder="student@school.edu">
          </div>
          <div class="field">
            <label>Initial Password (6+ chars)</label>
            <input name="password" type="password" minlength="6" required placeholder="Set initial password">
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Create Student</button>
          </div>
        </form>
      `);
      document.getElementById("add-student-form").addEventListener("submit", async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/school/students", {
            method: "POST",
            body: JSON.stringify({
              schoolId: school.id,
              name: fd.get("name"),
              grade: fd.get("grade"),
              studentCode: fd.get("studentCode"),
              email: fd.get("email"),
              password: fd.get("password")
            })
          });
          ctx.closeModal();
          ctx.toast("Student account registered!", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });

    ctx.root.querySelectorAll("[data-toggle-student]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/school/students/${btn.dataset.toggleStudent}`, {
            method: "PATCH",
            body: JSON.stringify({ status: btn.dataset.nextStatus })
          });
          ctx.toast("Student account status updated.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  return {
    renderSchoolDashboard,
    renderSchoolDesk,
    renderSchoolStudents,
    openAddCopyModal,
    openEditCopyModal
  };
})();
