window.OpenShelfAdminViews = (function () {
  const { api, escapeHtml, formatDate, formatDateTime, statusBadge, roleLabel, downloadCsv, kineticText } = window.OpenShelfAPI;
  const { renderDonutChart, renderBarChart } = window.OpenShelfCharts;

  async function renderAdminDashboard(ctx) {
    const data = await api("/api/dashboard/stats");
    const s = data.stats;

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Platform Administration")}</h1>
          <p>Live auto-calculated overview across participating schools, community shelves, physical copies, and transactions.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-secondary" id="admin-reset-demo-btn">Reset Demo Data</button>
          <button type="button" class="btn btn-primary" id="admin-add-book-btn">+ Add Catalogue Book</button>
        </div>
      </div>

      <section class="kpi-strip">
        <div class="kpi-card"><div class="kpi-label">Total Book Titles</div><div class="kpi-value">${s.totalBookTitles}</div><div class="kpi-sub">Shared catalogue</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Physical Copies</div><div class="kpi-value">${s.totalPhysicalCopies}</div><div class="kpi-sub">Tracked individually</div></div>
        <div class="kpi-card"><div class="kpi-label">Available Copies</div><div class="kpi-value">${s.availableCopies}</div><div class="kpi-sub">Ready for borrow/swap</div></div>
        <div class="kpi-card"><div class="kpi-label">Borrowed Copies</div><div class="kpi-value">${s.borrowedCopies}</div><div class="kpi-sub">Currently checked out</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Members</div><div class="kpi-value">${s.totalMembers}</div><div class="kpi-sub">${s.individualMembers} community · ${s.studentMembers} students · ${s.totalSchools} school</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Donations</div><div class="kpi-value">${s.pendingDonationRequests}</div><div class="kpi-sub">${s.totalApprovedDonatedBooks} approved total</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Borrows</div><div class="kpi-value">${s.pendingBorrowingRequests}</div><div class="kpi-sub">Awaiting approval</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Returns</div><div class="kpi-value">${s.pendingReturnRequests}</div><div class="kpi-sub">Awaiting confirmation</div></div>
        <div class="kpi-card"><div class="kpi-label">Completed Exchanges</div><div class="kpi-value">${s.completedExchanges}</div><div class="kpi-sub">${s.pendingExchangeRequests} in progress</div></div>
        <div class="kpi-card ${s.overdueBooks > 0 ? "alert" : ""}"><div class="kpi-label">Overdue Books</div><div class="kpi-value">${s.overdueBooks}</div><div class="kpi-sub">Past due date</div></div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Physical Copy Status</h2></div>
          <div id="admin-status-donut"></div>
        </section>
        <section class="panel">
          <div class="section-header"><h2>Platform Activity Breakdown</h2></div>
          <div id="admin-workflow-bars"></div>
        </section>
      </div>

      <section class="panel">
        <div class="section-header">
          <h2>Recent System Activity</h2>
          <button type="button" class="inline-link" data-admin-jump="admin-reports">Full audit log &amp; CSV reports</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead>
            <tbody>
              ${(data.recent.activity || []).map(log => `
                <tr>
                  <td class="num muted-text">${formatDateTime(log.createdAt)}</td>
                  <td><strong>${escapeHtml(log.actorName)}</strong></td>
                  <td class="mono">${escapeHtml(log.action)}</td>
                  <td>${escapeHtml(log.summary)}</td>
                </tr>
              `).join("") || `<tr><td colspan="4" class="muted-text">No activity logged yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    renderDonutChart(document.getElementById("admin-status-donut"), data.charts.statusBreakdown);
    renderBarChart(document.getElementById("admin-workflow-bars"), data.charts.workflowSummary);

    document.getElementById("admin-add-book-btn").addEventListener("click", () => ctx.openAddBookModal());
    document.getElementById("admin-reset-demo-btn").addEventListener("click", async () => {
      const ok = await ctx.confirm(
        "Reset demonstration data?",
        "This refreshes only clearly marked demo records (school library, demo members, sample transactions). Your real accounts and books will NOT be affected."
      );
      if (!ok) return;
      try {
        await api("/api/demo/reset", { method: "POST", body: JSON.stringify({}) });
        ctx.toast("Demonstration dataset refreshed cleanly.", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    });
    ctx.root.querySelectorAll("[data-admin-jump]").forEach(btn => {
      btn.addEventListener("click", () => ctx.navigate(btn.dataset.adminJump));
    });
  }

  async function renderAdminCopies(ctx) {
    const data = await api("/api/copies");
    const copies = data.copies || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Physical Copy Inventory")}</h1>
          <p>Track every school and community copy independently with Copy ID, shelf/locality, current holder, and availability.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="copies-add-btn">+ Add Book &amp; Copies</button>
        </div>
      </div>

      <section class="panel">
        <div class="toolbar">
          <input type="search" id="admin-copy-q" class="grow" placeholder="Search Copy ID, title, author, shelf, or locality...">
          <select id="admin-copy-source">
            <option value="">All sources</option>
            <option value="school">School Library</option>
            <option value="community">Community Member</option>
          </select>
          <select id="admin-copy-status">
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="borrowed">Borrowed</option>
            <option value="exchange_pending">Exchange Pending</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Copy ID</th><th>Book</th><th>Source</th><th>Location / Shelf</th><th>Holder</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody id="admin-copies-tbody"></tbody>
          </table>
        </div>
      </section>
    `;

    const draw = () => {
      const q = (document.getElementById("admin-copy-q").value || "").toLowerCase();
      const src = document.getElementById("admin-copy-source").value;
      const st = document.getElementById("admin-copy-status").value;
      const filtered = copies.filter(c => {
        if (src && c.ownerType !== src) return false;
        if (st && c.status !== st) return false;
        if (q && !(
          (c.copyCode || "").toLowerCase().includes(q) ||
          (c.bookTitle || "").toLowerCase().includes(q) ||
          (c.bookAuthor || "").toLowerCase().includes(q) ||
          (c.shelfLocation || "").toLowerCase().includes(q) ||
          (c.generalLocation || "").toLowerCase().includes(q)
        )) return false;
        return true;
      });
      document.getElementById("admin-copies-tbody").innerHTML = filtered.map(c => `
        <tr>
          <td class="mono">${escapeHtml(c.copyCode)}</td>
          <td>
            <strong>${escapeHtml(c.bookTitle)}</strong>
            <div class="muted-text">${escapeHtml(c.bookAuthor)} · ${escapeHtml(c.condition)}</div>
          </td>
          <td><span class="source-tag ${c.ownerType === "community" ? "community" : ""}">${c.ownerType === "school" ? "School Library" : "Community"}</span></td>
          <td>${escapeHtml(c.ownerType === "school" ? (c.shelfLocation || c.holdingLibrary) : c.generalLocation)}</td>
          <td>${escapeHtml(c.currentHolderName)}</td>
          <td>${statusBadge(c.status, c.isOverdue)}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-acopy-edit="${c.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-acopy-del="${c.id}">Remove</button>
            </div>
          </td>
        </tr>
      `).join("") || `<tr><td colspan="7" class="muted-text">No matching physical copies.</td></tr>`;

      document.querySelectorAll("[data-acopy-edit]").forEach(btn => {
        btn.addEventListener("click", () => {
          const item = copies.find(x => x.id === btn.dataset.acopyEdit);
          if (item) window.OpenShelfSchoolViews.openEditCopyModal(ctx, item);
        });
      });
      document.querySelectorAll("[data-acopy-del]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const ok = await ctx.confirm("Remove this physical copy?", "Copies with active loans or exchanges cannot be deleted.");
          if (!ok) return;
          try {
            await api(`/api/copies/${btn.dataset.acopyDel}`, { method: "DELETE" });
            ctx.toast("Physical copy removed.", "success");
            ctx.renderCurrentView();
          } catch (err) { ctx.toast(err.message, "error"); }
        });
      });
    };

    draw();
    document.getElementById("admin-copy-q").addEventListener("input", draw);
    document.getElementById("admin-copy-source").addEventListener("change", draw);
    document.getElementById("admin-copy-status").addEventListener("change", draw);
    document.getElementById("copies-add-btn").addEventListener("click", () => ctx.openAddBookModal());
  }

  async function renderAdminDonations(ctx) {
    const data = await api("/api/donations");
    const donations = data.donations || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Donation Approvals")}</h1>
          <p>Review member submissions, confirm physical custody &amp; receiving library, and publish approved copies to the catalogue.</p>
        </div>
      </div>
      <section class="panel">
        ${donations.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Book</th><th>Donor</th><th>Target Collection</th><th>Condition</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${donations.map(d => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(d.title)}</strong>
                      <div class="muted-text">${escapeHtml(d.author)} · ${escapeHtml(d.category)}</div>
                    </td>
                    <td>${escapeHtml(d.donorName)}</td>
                    <td>${escapeHtml(d.libraryName)}</td>
                    <td>${escapeHtml(d.condition)}</td>
                    <td>${statusBadge(d.status)}</td>
                    <td>
                      <div class="table-actions">
                        ${(d.status === "submitted" || d.status === "pending_approval") ? `
                          <button type="button" class="btn btn-primary btn-sm" data-don-cat="${d.id}">Confirm &amp; Catalogue</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-don-app="${d.id}">Approve</button>
                          <button type="button" class="btn btn-danger btn-sm" data-don-rej="${d.id}">Reject</button>
                        ` : ""}
                        ${d.status === "approved" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-don-cat="${d.id}">Confirm Custody &amp; Catalogue</button>
                        ` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No donations submitted yet</h3></div>`}
      </section>
    `;

    ctx.root.querySelectorAll("[data-don-app]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/donations/${btn.dataset.donApp}/review`, { method: "PATCH", body: JSON.stringify({ action: "approve" }) });
          ctx.toast("Donation approved.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
    ctx.root.querySelectorAll("[data-don-cat]").forEach(btn => {
      btn.addEventListener("click", () => ctx.openDonationCatalogueModal(btn.dataset.donCat));
    });
    ctx.root.querySelectorAll("[data-don-rej]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Reject this donation?", "Rejected books are never counted as approved inventory.");
        if (!ok) return;
        try {
          await api(`/api/donations/${btn.dataset.donRej}/review`, { method: "PATCH", body: JSON.stringify({ action: "reject" }) });
          ctx.toast("Donation rejected.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminBorrowing(ctx) {
    const data = await api("/api/borrowings");
    const list = data.borrowings || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Borrowing & Return Management")}</h1>
          <p>Monitor school and community loans, approve pending requests, detect overdue books, and confirm returns.</p>
        </div>
      </div>
      <section class="panel">
        ${list.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Copy ID</th><th>Book</th><th>Owner / Source</th><th>Borrower</th><th>Due Date</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${list.map(br => `
                  <tr>
                    <td class="mono">${escapeHtml(br.copyCode)}</td>
                    <td><strong>${escapeHtml(br.bookTitle)}</strong></td>
                    <td>
                      <span class="source-tag ${br.sourceType === "community" ? "community" : ""}">${br.sourceType === "school" ? "School" : "Community"}</span>
                      <div class="muted-text">${escapeHtml(br.ownerName)}</div>
                    </td>
                    <td>${escapeHtml(br.borrowerName)}</td>
                    <td class="num">${formatDate(br.dueDate)}</td>
                    <td>
                      ${statusBadge(br.status, br.isOverdue)}
                      ${br.isOverdue ? `<div class="muted-text">${br.daysOverdue}d overdue</div>` : ""}
                    </td>
                    <td>
                      <div class="table-actions">
                        ${br.status === "requested" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-ab-issue="${br.id}">Approve &amp; Issue</button>
                          <button type="button" class="btn btn-danger btn-sm" data-ab-reject="${br.id}">Reject</button>
                        ` : ""}
                        ${br.status === "approved" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-ab-handover="${br.id}">Confirm Handover</button>
                        ` : ""}
                        ${(br.status === "borrowed" || br.status === "return_requested") ? `
                          <button type="button" class="btn btn-success btn-sm" data-ab-return="${br.id}">Confirm Return</button>
                        ` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No borrowing records yet</h3></div>`}
      </section>
    `;

    ctx.root.querySelectorAll("[data-ab-issue]").forEach(btn => btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.abIssue, "approve_and_issue")));
    ctx.root.querySelectorAll("[data-ab-handover]").forEach(btn => btn.addEventListener("click", () => ctx.openBorrowIssueModal(btn.dataset.abHandover, "issue")));
    ctx.root.querySelectorAll("[data-ab-return]").forEach(btn => btn.addEventListener("click", () => ctx.openConfirmReturnModal(btn.dataset.abReturn)));
    ctx.root.querySelectorAll("[data-ab-reject]").forEach(btn => btn.addEventListener("click", async () => {
      const ok = await ctx.confirm("Reject borrowing request?", "The borrower will be notified.");
      if (!ok) return;
      try {
        await api(`/api/borrowings/${btn.dataset.abReject}/reject`, { method: "PATCH", body: JSON.stringify({}) });
        ctx.toast("Borrowing request rejected.", "success");
        ctx.renderCurrentView();
      } catch (err) { ctx.toast(err.message, "error"); }
    }));
  }

  async function renderAdminExchanges(ctx) {
    const data = await api("/api/exchanges");
    const list = data.exchanges || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Exchange Monitor")}</h1>
          <p>Oversee member-to-member book swaps, handover confirmations, and ownership transfers.</p>
        </div>
      </div>
      <section class="panel">
        ${list.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Offered Copy</th><th>Requested Copy</th><th>Members</th><th>Handover</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${list.map(ex => `
                  <tr>
                    <td><strong>${escapeHtml(ex.offeredBookTitle)}</strong><div class="mono muted-text">${escapeHtml(ex.offeredCopyCode)}</div></td>
                    <td><strong>${escapeHtml(ex.targetBookTitle)}</strong><div class="mono muted-text">${escapeHtml(ex.targetCopyCode)}</div></td>
                    <td>${escapeHtml(ex.requesterName)} ↔ ${escapeHtml(ex.ownerName)}</td>
                    <td class="muted-text">${ex.requesterConfirmed ? "Requester ✓" : "Requester …"} · ${ex.ownerConfirmed ? "Owner ✓" : "Owner …"}</td>
                    <td>${statusBadge(ex.status)}</td>
                    <td>
                      ${ex.status === "accepted" ? `<button type="button" class="btn btn-primary btn-sm" data-aex-complete="${ex.id}">Finalize Swap</button>` : "—"}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No exchanges recorded yet</h3></div>`}
      </section>
    `;

    ctx.root.querySelectorAll("[data-aex-complete]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await ctx.confirm("Finalize book exchange?", "This swaps copy ownership between both members and restores both copies to Available.");
        if (!ok) return;
        try {
          await api(`/api/exchanges/${btn.dataset.aexComplete}/complete`, { method: "PATCH", body: JSON.stringify({}) });
          ctx.toast("Exchange finalized and ownership swapped.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminMembers(ctx) {
    const [memData, schData] = await Promise.all([api("/api/members"), api("/api/schools")]);
    const members = memData.members || [];
    const schools = schData.schools || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Members & Schools")}</h1>
          <p>Manage participating school libraries, student accounts, community readers, and administrator permissions.</p>
        </div>
      </div>

      <section class="panel">
        <div class="section-header"><h2>Participating Schools (${schools.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>School &amp; Library</th><th>Administrator</th><th>Location</th><th>Copies</th><th>Students</th></tr></thead>
            <tbody>
              ${schools.map(s => `
                <tr>
                  <td><strong>${escapeHtml(s.name)}</strong><div class="muted-text">${escapeHtml(s.libraryName)}${s.isDemo ? " · Demo" : ""}</div></td>
                  <td>${escapeHtml(s.adminName)}</td>
                  <td>${escapeHtml(s.locality)}, ${escapeHtml(s.city)}</td>
                  <td class="num">${s.availableCopies} / ${s.totalCopies} avail</td>
                  <td class="num">${s.studentCount}</td>
                </tr>
              `).join("") || `<tr><td colspan="5" class="muted-text">No schools registered.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="section-header"><h2>Registered Accounts (${members.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Member</th><th>Role</th><th>Location / School</th><th>Activity</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${members.map(m => `
                <tr>
                  <td>
                    <strong>${escapeHtml(m.name)}</strong>${m.isDemo ? ` <span class="muted-text">(Demo)</span>` : ""}
                    <div class="muted-text">${escapeHtml(m.email)}</div>
                  </td>
                  <td>${escapeHtml(roleLabel(m.role))}</td>
                  <td>${escapeHtml(m.schoolName || m.generalLocation || "—")}</td>
                  <td class="num muted-text">${m.stats.booksListed} books · ${m.stats.activeLoans} loans · ${m.stats.completedExchanges} swaps</td>
                  <td>${statusBadge(m.status)}</td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-mem-status="${m.id}" data-next="${m.status === "active" ? "suspended" : "active"}">
                        ${m.status === "active" ? "Suspend" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-mem-status]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/members/${btn.dataset.memStatus}`, { method: "PATCH", body: JSON.stringify({ status: btn.dataset.next }) });
          ctx.toast("Account status updated.", "success");
          ctx.renderCurrentView();
        } catch (err) { ctx.toast(err.message, "error"); }
      });
    });
  }

  async function renderAdminReports(ctx) {
    const activeReport = ctx.state.reportType || "inventory";
    const [repData, actData] = await Promise.all([
      api(`/api/reports/${activeReport}`),
      api("/api/activity?limit=60")
    ]);
    const rows = repData.rows || [];
    const summaryEntries = Object.entries(repData.summary || {});

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Reports & Activity History")}</h1>
          <p>Export accurate inventory, donation, borrowing, return, and exchange records to CSV.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="export-csv-btn">Export CSV</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented-control">
          ${[
            ["inventory", "Physical Inventory"],
            ["donations", "Donations"],
            ["borrowing", "Borrowing"],
            ["returns", "Returns & Overdue"],
            ["exchanges", "Exchanges"]
          ].map(([key, label]) => `
            <button type="button" class="seg-btn ${activeReport === key ? "active" : ""}" data-rep-type="${key}">${label}</button>
          `).join("")}
        </div>
      </div>

      <section class="kpi-strip">
        ${summaryEntries.map(([k, v]) => `
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase()))}</div>
            <div class="kpi-value">${v}</div>
          </div>
        `).join("")}
      </section>

      <section class="panel">
        <div class="section-header"><h2>${escapeHtml(repData.title)} (${rows.length})</h2></div>
        ${rows.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr>${Object.keys(rows[0]).filter(k => k !== "id").map(k => `<th>${escapeHtml(k.replace(/([A-Z])/g, " $1"))}</th>`).join("")}</tr></thead>
              <tbody>
                ${rows.map(r => `<tr>${Object.keys(rows[0]).filter(k => k !== "id").map(k => `<td>${escapeHtml(r[k] ?? "—")}</td>`).join("")}</tr>`).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No records for this report yet</h3></div>`}
      </section>

      <section class="panel">
        <div class="section-header"><h2>Platform Activity Log</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead>
            <tbody>
              ${(actData.logs || []).map(l => `
                <tr>
                  <td class="num muted-text">${formatDateTime(l.createdAt)}</td>
                  <td><strong>${escapeHtml(l.actorName)}</strong></td>
                  <td class="mono">${escapeHtml(l.action)}</td>
                  <td>${escapeHtml(l.summary)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-rep-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        ctx.state.reportType = btn.dataset.repType;
        ctx.renderCurrentView();
      });
    });

    document.getElementById("export-csv-btn").addEventListener("click", () => {
      if (!rows.length) return ctx.toast("No rows to export.", "error");
      const cols = Object.keys(rows[0]).map(k => ({ key: k, label: k }));
      downloadCsv(`openshelf-${activeReport}-report.csv`, rows, cols);
      ctx.toast(`Exported ${rows.length} rows to CSV.`, "success");
    });
  }

  return {
    renderAdminDashboard,
    renderAdminCopies,
    renderAdminDonations,
    renderAdminBorrowing,
    renderAdminExchanges,
    renderAdminMembers,
    renderAdminReports
  };
})();
