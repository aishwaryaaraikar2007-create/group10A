(function () {
  const {
    api,
    setSessionToken,
    escapeHtml,
    formatDate,
    formatDateTime,
    statusBadge,
    renderBookCover,
    renderSkeletonView,
    initials,
    roleLabel,
    sharingLabel,
    SHIVAMOGGA_LOCALITIES,
    formatRupees,
    deliveryMethodLabel,
    deliveryStatusLabel,
    deliveryOptionsLabel,
    returnPayerLabel,
    exchangeSplitLabel,
    libraryPhoto
  } = window.OpenShelfAPI;
  const SchoolViews = window.OpenShelfSchoolViews;
  const AdminViews = window.OpenShelfAdminViews;

  const CATEGORIES = [
    "Fiction",
    "Science & Technology",
    "Biography",
    "History",
    "Self-Development",
    "Education & Reference",
    "Kannada Literature"
  ];

  const state = {
    user: null,
    view: "member-dashboard",
    demoAccounts: [],
    communitySearch: "",
    communityCategory: "",
    libraryFilterId: "",
    librarySearch: "",
    libraryCategory: "",
    adminLibFilter: "",
    adminLibBookSearch: "",
    adminBorrowScope: "all"
  };

  const els = {
    authShell: document.getElementById("auth-shell"),
    appShell: document.getElementById("app-shell"),
    loginForm: document.getElementById("login-form"),
    registerForm: document.getElementById("register-form"),
    authMessage: document.getElementById("auth-message"),
    demoAccountList: document.getElementById("demo-account-list"),
    memberNavGroup: document.getElementById("member-nav-group"),
    adminNavGroup: document.getElementById("admin-nav-group"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    viewRoot: document.getElementById("view-root"),
    userNameLabel: document.getElementById("user-name-label"),
    userRoleLabel: document.getElementById("user-role-label"),
    userAvatar: document.getElementById("user-avatar"),
    demoModeStrip: document.getElementById("demo-mode-strip"),
    notifBtn: document.getElementById("notif-btn"),
    notifCount: document.getElementById("notif-count"),
    notifPopover: document.getElementById("notif-popover"),
    notifList: document.getElementById("notif-list"),
    modalOverlay: document.getElementById("modal-overlay"),
    modalTitle: document.getElementById("modal-title"),
    modalBody: document.getElementById("modal-body"),
    confirmOverlay: document.getElementById("confirm-overlay"),
    confirmTitle: document.getElementById("confirm-title"),
    confirmMessage: document.getElementById("confirm-message"),
    confirmOk: document.getElementById("confirm-ok"),
    confirmCancel: document.getElementById("confirm-cancel"),
    toastRegion: document.getElementById("toast-region")
  };

  function toast(message, type = "info") {
    const div = document.createElement("div");
    div.className = `toast ${type}`;
    div.textContent = message;
    els.toastRegion.appendChild(div);
    setTimeout(() => div.remove(), 3800);
  }

  function openModal(title, html) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = html;
    els.modalOverlay.classList.remove("hidden");
    els.modalBody.querySelectorAll("[data-close-modal]").forEach(btn => {
      btn.addEventListener("click", closeModal);
    });
  }

  function closeModal() {
    els.modalOverlay.classList.add("hidden");
    els.modalBody.innerHTML = "";
  }

  function confirmDialog(title, message) {
    return new Promise(resolve => {
      els.confirmTitle.textContent = title;
      els.confirmMessage.textContent = message;
      els.confirmOverlay.classList.remove("hidden");
      const cleanup = result => {
        els.confirmOverlay.classList.add("hidden");
        els.confirmOk.removeEventListener("click", onOk);
        els.confirmCancel.removeEventListener("click", onCancel);
        resolve(result);
      };
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      els.confirmOk.addEventListener("click", onOk);
      els.confirmCancel.addEventListener("click", onCancel);
    });
  }

  function setAuthMessage(msg, type = "error") {
    els.authMessage.textContent = msg || "";
    els.authMessage.className = `form-feedback ${msg ? type : ""}`;
  }

  function switchAuthTab(tab) {
    const active = tab === "register" || tab === "demo" ? tab : "login";
    document.getElementById("tab-login").classList.toggle("active", active === "login");
    document.getElementById("tab-register").classList.toggle("active", active === "register");
    document.getElementById("tab-demo")?.classList.toggle("active", active === "demo");
    els.loginForm.classList.toggle("hidden", active !== "login");
    els.registerForm.classList.toggle("hidden", active !== "register");
    document.getElementById("demo-access-panel")?.classList.toggle("hidden", active !== "demo");
    setAuthMessage("");
  }

  async function loadDemoAccounts() {
    try {
      const data = await api("/api/auth/demo-accounts");
      state.demoAccounts = data.demoAccounts || [];
      renderDemoAccountsList();
    } catch {
      els.demoAccountList.innerHTML = `<p class="muted-text">Could not load demo accounts. Check server connection.</p>`;
      const inlineBox = document.getElementById("demo-login-inline");
      if (inlineBox) inlineBox.innerHTML = `<p class="muted-text">Could not load demo credentials.</p>`;
    }
  }

  function renderDemoAccountsList() {
    const inlineBox = document.getElementById("demo-login-inline");
    if (!state.demoAccounts.length) {
      els.demoAccountList.innerHTML = `<p class="muted-text">No demo accounts available.</p>`;
      if (inlineBox) inlineBox.innerHTML = `<p class="muted-text">No demo accounts available.</p>`;
      return;
    }

    if (inlineBox) {
      inlineBox.innerHTML = state.demoAccounts.map(acc => `
        <div class="demo-inline-row">
          <span><strong>${escapeHtml(acc.demoLabel)}</strong>:</span>
          <button type="button" class="demo-inline-btn" data-demo-fill="${escapeHtml(acc.id)}" title="Click to fill credentials">${escapeHtml(acc.email)} · ${escapeHtml(acc.password)}</button>
        </div>
      `).join("");
      inlineBox.querySelectorAll("[data-demo-fill]").forEach(btn => {
        btn.addEventListener("click", () => {
          const acc = state.demoAccounts.find(a => a.id === btn.dataset.demoFill);
          if (!acc) return;
          document.getElementById("login-email").value = acc.email;
          document.getElementById("login-password").value = acc.password;
          setAuthMessage(`Filled credentials for ${acc.demoLabel} (${acc.name}). Click Sign in.`, "success");
        });
      });
    }

    els.demoAccountList.innerHTML = state.demoAccounts.map(acc => `
      <div class="demo-account-row">
        <div class="demo-account-info">
          <div class="demo-account-title">
            <strong>${escapeHtml(acc.demoLabel)}: ${escapeHtml(acc.name)}</strong>
            <span class="demo-role-tag ${acc.role === "admin" ? "admin" : ""}">${escapeHtml(roleLabel(acc.role))}</span>
          </div>
          <div class="demo-cred-pair">
            <span>Email: <code>${escapeHtml(acc.email)}</code></span>
            <span>Password: <code>${escapeHtml(acc.password)}</code></span>
          </div>
          <div class="muted-text" style="margin-top:3px;">${escapeHtml(acc.description)}</div>
        </div>
        <div class="demo-account-actions">
          <button type="button" class="btn btn-secondary btn-xs" data-demo-fill="${escapeHtml(acc.id)}">Fill</button>
          <button type="button" class="btn btn-primary btn-xs" data-demo-enter="${escapeHtml(acc.id)}">Quick Sign In</button>
        </div>
      </div>
    `).join("");

    els.demoAccountList.querySelectorAll("[data-demo-fill]").forEach(btn => {
      btn.addEventListener("click", () => {
        const acc = state.demoAccounts.find(a => a.id === btn.dataset.demoFill);
        if (!acc) return;
        switchAuthTab("login");
        document.getElementById("login-email").value = acc.email;
        document.getElementById("login-password").value = acc.password;
        setAuthMessage(`Filled credentials for ${acc.demoLabel} (${acc.name}). Click Sign in.`, "success");
      });
    });

    els.demoAccountList.querySelectorAll("[data-demo-enter]").forEach(btn => {
      btn.addEventListener("click", () => quickDemoLogin(btn.dataset.demoEnter));
    });
  }

  async function quickDemoLogin(userId) {
    try {
      const data = await api("/api/auth/demo-login", {
        method: "POST",
        body: JSON.stringify({ userId })
      });
      if (data.sessionToken) setSessionToken(data.sessionToken);
      enterApp(data.user);
      toast(`Signed in as ${data.user.name} (${roleLabel(data.user.role)}).`, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function openSwitchAccountModal() {
    const accounts = state.demoAccounts || [];
    openModal("Switch Demo Account", `
      <p class="muted-text" style="margin-bottom:12px;">Quickly switch between Admin, Member 1 (Asha Rao), and Member 2 (Karthik Gowda) to demonstrate live shared data updates.</p>
      <div class="demo-account-list">
        ${accounts.map(acc => `
          <div class="demo-account-row">
            <div class="demo-account-info">
              <div class="demo-account-title">
                <strong>${escapeHtml(acc.demoLabel)}: ${escapeHtml(acc.name)}</strong>
                <span class="demo-role-tag ${acc.role === "admin" ? "admin" : ""}">${escapeHtml(roleLabel(acc.role))}</span>
              </div>
              <div class="demo-cred-pair">
                <span><code>${escapeHtml(acc.email)}</code></span>
                <span><code>${escapeHtml(acc.password)}</code></span>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-switch-acc="${escapeHtml(acc.id)}" ${state.user?.id === acc.id ? "disabled" : ""}>
              ${state.user?.id === acc.id ? "Current" : "Switch"}
            </button>
          </div>
        `).join("")}
      </div>
    `);
    els.modalBody.querySelectorAll("[data-switch-acc]").forEach(btn => {
      btn.addEventListener("click", async () => {
        closeModal();
        await quickDemoLogin(btn.dataset.switchAcc);
      });
    });
  }

  function updateHeaderAndNav() {
    const isAdmin = state.user?.role === "admin";
    els.userNameLabel.textContent = state.user?.name || "Member";
    els.userRoleLabel.textContent = roleLabel(state.user?.role);
    els.userAvatar.textContent = initials(state.user?.name);
    els.memberNavGroup.classList.toggle("hidden", isAdmin);
    els.adminNavGroup.classList.toggle("hidden", !isAdmin);
    els.demoModeStrip.classList.toggle("hidden", !state.user?.isDemo);

    const quickAddBtn = document.getElementById("topbar-quick-add");
    if (quickAddBtn) {
      quickAddBtn.textContent = isAdmin ? "+ Add Library Book" : "+ List My Book";
    }

    document.querySelectorAll(".nav-item[data-nav]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.nav === state.view);
    });
  }

  function enterApp(user) {
    state.user = user;
    state.view = user.role === "admin" ? "admin-dashboard" : "member-dashboard";
    els.authShell.classList.add("hidden");
    els.appShell.classList.remove("hidden");
    updateHeaderAndNav();
    loadNotifications();
    renderCurrentView();
  }

  function showAuthScreen() {
    state.user = null;
    setSessionToken(null);
    els.appShell.classList.add("hidden");
    els.authShell.classList.remove("hidden");
    switchAuthTab("login");
    loadDemoAccounts();
  }

  async function logout() {
    try {
      await api("/api/logout", { method: "POST" });
    } catch {
      // clear client state regardless
    }
    toast("Logged out.", "info");
    showAuthScreen();
  }

  function navigate(view) {
    const isAdmin = state.user?.role === "admin";
    if (!isAdmin && view.startsWith("admin-")) {
      toast("Access denied: Admin permission required.", "error");
      return;
    }
    state.view = view;
    closeMobileSidebar();
    updateHeaderAndNav();
    renderCurrentView();
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove("open");
    els.sidebarBackdrop.classList.add("hidden");
  }

  async function loadNotifications() {
    try {
      const data = await api("/api/notifications");
      const count = data.unreadCount || 0;
      els.notifCount.textContent = String(count);
      els.notifCount.classList.toggle("hidden", count === 0);
      const list = data.notifications || [];
      els.notifList.innerHTML = list.length ? list.map(n => `
        <div class="notif-item ${n.read ? "" : "unread"}" data-notif-link="${escapeHtml(n.linkView || "")}">
          <strong>${escapeHtml(n.title)}</strong>
          <p>${escapeHtml(n.message)}</p>
          <time>${formatDateTime(n.createdAt)}</time>
        </div>
      `).join("") : `<div class="empty-state" style="padding:20px;"><p>No notifications yet.</p></div>`;
      els.notifList.querySelectorAll("[data-notif-link]").forEach(item => {
        item.addEventListener("click", () => {
          els.notifPopover.classList.add("hidden");
          const target = item.dataset.notifLink;
          if (target) navigate(target);
        });
      });
    } catch {
      // ignore quietly
    }
  }

  const ctx = {
    state,
    root: els.viewRoot,
    api,
    toast,
    openModal,
    closeModal,
    confirm: confirmDialog,
    navigate,
    renderCurrentView,
    openBookDetailModal,
    openBorrowRequestModal,
    openAddBookModal,
    openEditBookModal,
    openBorrowIssueModal,
    openConfirmReturnModal,
    openDonationCatalogueModal,
    openProposeExchangeModal
  };

  async function renderCurrentView() {
    els.viewRoot.innerHTML = renderSkeletonView();
    try {
      switch (state.view) {
        case "member-dashboard": await renderMemberDashboard(); break;
        case "browse-libraries": await SchoolViews.renderPublicLibraries(ctx); break;
        case "community-books": await renderCommunityBooks(); break;
        case "my-books": await renderMyListedBooks(); break;
        case "my-borrowings": await renderMyBorrowings(); break;
        case "incoming-requests": await renderIncomingRequests(); break;
        case "exchanges": await renderExchanges(); break;
        case "sales": await renderSales(); break;
        case "donations": await renderDonations(); break;
        case "membership": await SchoolViews.renderMemberships(ctx); break;
        case "my-activity": await renderMyActivityProfile(); break;

        case "admin-dashboard": await AdminViews.renderAdminDashboard(ctx); break;
        case "admin-libraries": await AdminViews.renderAdminLibraries(ctx); break;
        case "admin-library-books": await AdminViews.renderAdminLibraryBooks(ctx); break;
        case "admin-borrowing": await AdminViews.renderAdminBorrowing(ctx); break;
        case "admin-community-books": await AdminViews.renderAdminCommunityBooks(ctx); break;
        case "admin-exchanges": await AdminViews.renderAdminExchanges(ctx); break;
        case "admin-sales": await AdminViews.renderAdminSales(ctx); break;
        case "admin-donations": await AdminViews.renderAdminDonations(ctx); break;
        case "admin-memberships": await AdminViews.renderAdminMemberships(ctx); break;
        case "admin-members": await AdminViews.renderAdminMembers(ctx); break;
        case "admin-reports": await AdminViews.renderAdminReports(ctx); break;
        default:
          if (state.user?.role === "admin") await AdminViews.renderAdminDashboard(ctx);
          else await renderMemberDashboard();
      }
      els.viewRoot.classList.remove("view-animate");
      void els.viewRoot.offsetWidth;
      els.viewRoot.classList.add("view-animate");
      loadNotifications();
    } catch (err) {
      els.viewRoot.innerHTML = `<div class="panel"><h3>Could not load view</h3><p class="muted-text">${escapeHtml(err.message)}</p></div>`;
    }
  }

  // =========================================================================
  // COMMUNITY MEMBER VIEWS
  // =========================================================================
  async function renderMemberDashboard() {
    const [data, libBooksRes, commBooksRes, libsRes] = await Promise.all([
      api("/api/dashboard/stats"),
      api("/api/books?source=public_library"),
      api("/api/books?source=community"),
      api("/api/libraries")
    ]);
    const p = data.personal;
    const libBooks = libBooksRes.books || [];
    const commBooks = (commBooksRes.books || []).filter(b => b.ownerId !== state.user.id);
    const libraries = libsRes.libraries || [];
    const shelfBooks = libBooks.slice(0, 6);

    els.viewRoot.innerHTML = `
      <section class="dashboard-hero-banner">
        <img src="/assets/ui/library_forest_hero.jpg" alt="Sunlit forest-green library reading hall" referrerpolicy="no-referrer">
        <div class="dashboard-hero-scrim">
          <div>
            <h1>Welcome, ${escapeHtml(state.user.name)}</h1>
            <p>${state.user.demoLabel ? `${escapeHtml(state.user.demoLabel)} · ` : ""}Community Member · ${escapeHtml(state.user.generalLocation || "Shivamogga")}</p>
          </div>
          <div class="dashboard-hero-actions">
            <button type="button" class="btn btn-secondary" data-nav-jump="browse-libraries">Browse Public Libraries</button>
            <button type="button" class="btn btn-primary" id="dash-list-book">+ List My Book</button>
          </div>
        </div>
      </section>

      <div class="demo-banner">
        <strong>DEMONSTRATION DATA</strong> – Public library books and availability are sample records for college project demonstration only. Community sharing happens directly between members.
      </div>

      <section class="kpi-strip">
        <div class="kpi-card clickable" data-nav-jump="my-books">
          <div class="kpi-label">My Listed Books</div>
          <div class="kpi-value">${p.myListedBooks}</div>
          <div class="kpi-sub">${p.myAvailableBooks} available</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="my-borrowings">
          <div class="kpi-label">My Active Borrows</div>
          <div class="kpi-value">${p.myActiveBorrows}</div>
          <div class="kpi-sub">${p.myPendingBorrowingRequests} pending requests</div>
        </div>
        <div class="kpi-card clickable ${p.myIncomingRequests > 0 ? "alert" : ""}" data-nav-jump="incoming-requests">
          <div class="kpi-label">Incoming Requests</div>
          <div class="kpi-value">${p.myIncomingRequests}</div>
          <div class="kpi-sub">For your listed books</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="exchanges">
          <div class="kpi-label">Exchange Requests</div>
          <div class="kpi-value">${p.myPendingExchanges}</div>
          <div class="kpi-sub">${p.myCompletedExchanges} completed swaps</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="donations">
          <div class="kpi-label">My Donations</div>
          <div class="kpi-value">${p.myDonations}</div>
          <div class="kpi-sub">${p.myApprovedDonations} approved</div>
        </div>
        <div class="kpi-card clickable" data-nav-jump="membership">
          <div class="kpi-label">My Memberships</div>
          <div class="kpi-value">${p.myMemberships}</div>
          <div class="kpi-sub">${p.myActiveMemberships} active</div>
        </div>
      </section>

      <div class="dashboard-split">
        <section class="panel" style="margin-bottom:0;">
          <div class="section-header">
            <h2>Public Library Picks</h2>
            <button type="button" class="inline-link" data-nav-jump="browse-libraries">Browse all (${libBooks.length}) →</button>
          </div>
          ${shelfBooks.length ? `
            <div class="shelf-row-grid">
              ${shelfBooks.map(book => `
                <button type="button" class="shelf-book-item" data-open-book="${escapeHtml(book.id)}">
                  ${renderBookCover(book, "md")}
                  <div>
                    <h4>${escapeHtml(book.title)}</h4>
                    <p>${escapeHtml(book.author)}</p>
                    <p>${escapeHtml(book.category)}</p>
                  </div>
                </button>
              `).join("")}
            </div>
          ` : `<div class="empty-state"><p>No books listed yet.</p></div>`}
        </section>

        <aside class="panel" style="margin-bottom:0;">
          <div class="section-header">
            <h2>Public Libraries</h2>
          </div>
          <div class="lib-mini-list">
            ${libraries.map(lib => `
              <button type="button" class="lib-mini-card" data-jump-lib="${escapeHtml(lib.id)}">
                <img src="${escapeHtml(libraryPhoto(lib))}" alt="${escapeHtml(lib.name)}" referrerpolicy="no-referrer">
                <span class="lib-mini-meta">
                  <strong>${escapeHtml(lib.name)}</strong>
                  <span>${lib.totalTitles} sample books · ${lib.availableCopies} available</span>
                </span>
              </button>
            `).join("")}
            <button type="button" class="lib-mini-card" data-nav-jump="community-books">
              <img src="/assets/ui/community_book_exchange.jpg" alt="Community book-sharing shelf" referrerpolicy="no-referrer">
              <span class="lib-mini-meta">
                <strong>Community Shelf</strong>
                <span>${commBooks.length} books from other members</span>
              </span>
            </button>
            <button type="button" class="lib-mini-card" data-nav-jump="membership">
              <img src="/assets/ui/hero_library_reading.jpg" alt="Public library reading desk" referrerpolicy="no-referrer">
              <span class="lib-mini-meta">
                <strong>Library Membership</strong>
                <span>Seva Sindhu / Counter (Demo)</span>
              </span>
            </button>
          </div>
        </aside>
      </div>

      <section class="panel" style="margin-top:20px;">
        <div class="section-header">
          <h2>Recent Borrowing Activity</h2>
          <button type="button" class="inline-link" data-nav-jump="my-borrowings">View all →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Book</th><th>Type</th><th>Borrower</th><th>Due Date</th><th>Status</th></tr></thead>
            <tbody>
              ${(data.recent.borrowings || []).map(br => `
                <tr>
                  <td><strong>${escapeHtml(br.bookTitle)}</strong></td>
                  <td><span class="source-tag ${br.sourceType === "community" ? "community" : ""}">${br.sourceType === "school" ? "Public Library" : "Community"}</span></td>
                  <td>${escapeHtml(br.borrowerName)}</td>
                  <td class="num">${formatDate(br.dueDate)}</td>
                  <td>${statusBadge(br.status, br.isOverdue)}</td>
                </tr>
              `).join("") || `<tr><td colspan="5" class="muted-text">No borrowing requests yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;

    els.viewRoot.querySelectorAll("[data-nav-jump]").forEach(el => {
      el.addEventListener("click", () => navigate(el.dataset.navJump));
    });
    els.viewRoot.querySelectorAll("[data-open-book]").forEach(el => {
      el.addEventListener("click", () => openBookDetailModal(el.dataset.openBook));
    });
    els.viewRoot.querySelectorAll("[data-jump-lib]").forEach(el => {
      el.addEventListener("click", () => {
        state.libraryFilterId = el.dataset.jumpLib;
        navigate("browse-libraries");
      });
    });
    document.getElementById("dash-list-book").addEventListener("click", () => openAddBookModal({}));
  }

  async function renderCommunityBooks() {
    const q = state.communitySearch || "";
    const cat = state.communityCategory || "";
    const data = await api(`/api/books?source=community${cat ? `&category=${encodeURIComponent(cat)}` : ""}${q ? `&search=${encodeURIComponent(q)}` : ""}`);
    const allBooks = data.books || [];
    const categories = data.categories || CATEGORIES;
    const otherBooks = allBooks.filter(b => b.ownerId !== state.user.id);

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Community Books</h1>
          <p>Books personally owned and shared by other community members. Exact home addresses are never shown publicly.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="com-add-book-btn">+ List My Book</button>
        </div>
      </div>

      <section class="section-photo-banner">
        <img src="/assets/ui/community_book_exchange.jpg" alt="Community member book exchange table" referrerpolicy="no-referrer">
        <div class="section-photo-body">
          <h2>Community Book-Sharing Shelf</h2>
          <p>Separate from public libraries. Borrow, lend, or propose book exchanges strictly with other registered community members. Exact home addresses are never shown publicly.</p>
        </div>
      </section>

      <section class="panel">
        <form id="com-filter-form" class="toolbar">
          <input type="search" id="com-search-input" class="grow" value="${escapeHtml(q)}" placeholder="Search community books by title, author, or category...">
          <select id="com-cat-select">
            <option value="">All Categories</option>
            ${categories.map(c => `<option value="${escapeHtml(c)}" ${cat === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Search</button>
        </form>

        ${otherBooks.length ? `
          <div class="catalogue-grid">
            ${otherBooks.map(book => `
              <article class="catalogue-card">
                <div class="catalogue-card-top">
                  ${renderBookCover(book, "sm")}
                  <div class="catalogue-card-body">
                    <div class="source-tag community">Listed by ${escapeHtml(book.ownerName)}</div>
                    <h3>${escapeHtml(book.title)}</h3>
                    <div class="muted-text">${escapeHtml(book.author)}</div>
                    <div class="meta-line">
                      <span>${escapeHtml(book.category)}</span> ·
                      ${statusBadge(book.status)}
                    </div>
                    <div class="muted-text" style="margin-top:4px;">
                      ${escapeHtml(book.generalLocation || "Shivamogga")} · ${escapeHtml(sharingLabel(book.sharingOptions))}
                    </div>
                    <div class="muted-text" style="margin-top:2px;">
                      ${escapeHtml(deliveryOptionsLabel(book.deliveryOptions))}
                      ${book.sharingOptions.includes("sale") && book.askingPrice > 0 ? ` · <strong>Price: ${formatRupees(book.askingPrice)}</strong> (excl. delivery)` : ""}
                    </div>
                  </div>
                </div>
                <div class="catalogue-card-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-view-book="${escapeHtml(book.id)}">Details</button>
                  ${book.status === "available" && book.sharingOptions.includes("borrow") ? `
                    <button type="button" class="btn btn-primary btn-sm" data-borrow-book="${escapeHtml(book.id)}">Request Borrow</button>
                  ` : ""}
                  ${book.status === "available" && book.sharingOptions.includes("exchange") ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-exchange-copy="${escapeHtml(book.primaryCopyId)}" data-exchange-title="${escapeHtml(book.title)}">Propose Exchange</button>
                  ` : ""}
                  ${book.status === "available" && book.sharingOptions.includes("sale") ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-buy-copy="${escapeHtml(book.primaryCopyId)}" data-buy-title="${escapeHtml(book.title)}" data-buy-price="${book.askingPrice || 0}">Request to Buy</button>
                  ` : ""}
                </div>
              </article>
            `).join("")}
          </div>
        ` : `<div class="empty-state"><h3>No books listed yet.</h3><p>When other community members list their books, they will appear here.</p></div>`}
      </section>
    `;

    document.getElementById("com-add-book-btn").addEventListener("click", () => openAddBookModal({}));
    document.getElementById("com-filter-form").addEventListener("submit", e => {
      e.preventDefault();
      state.communitySearch = document.getElementById("com-search-input").value.trim();
      state.communityCategory = document.getElementById("com-cat-select").value;
      renderCurrentView();
    });
    document.getElementById("com-cat-select").addEventListener("change", e => {
      state.communityCategory = e.target.value;
      renderCurrentView();
    });
    els.viewRoot.querySelectorAll("[data-view-book]").forEach(btn => {
      btn.addEventListener("click", () => openBookDetailModal(btn.dataset.viewBook));
    });
    els.viewRoot.querySelectorAll("[data-borrow-book]").forEach(btn => {
      btn.addEventListener("click", () => openBorrowRequestModal(btn.dataset.borrowBook));
    });
    els.viewRoot.querySelectorAll("[data-exchange-copy]").forEach(btn => {
      btn.addEventListener("click", () => openProposeExchangeModal(btn.dataset.exchangeCopy, btn.dataset.exchangeTitle));
    });
    els.viewRoot.querySelectorAll("[data-buy-copy]").forEach(btn => {
      btn.addEventListener("click", () => openRequestSaleModal(btn.dataset.buyCopy, btn.dataset.buyTitle, Number(btn.dataset.buyPrice) || 0));
    });
  }

  async function renderMyListedBooks() {
    const data = await api("/api/books?mine=true");
    const books = data.books || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>My Listed Books</h1>
          <p>Add, edit, or remove your personally owned physical books shared in the community section.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="my-add-book-btn">+ Add My Book</button>
        </div>
      </div>

      <section class="panel">
        ${books.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Book</th><th>Category &amp; Condition</th><th>Sharing Options</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${books.map(b => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(b.title)}</strong>
                      <div class="muted-text">${escapeHtml(b.author)}</div>
                    </td>
                    <td>${escapeHtml(b.category)} · ${escapeHtml(b.condition)}</td>
                    <td>
                      ${escapeHtml(sharingLabel(b.sharingOptions))}
                      ${b.askingPrice > 0 && b.sharingOptions.includes("sale") ? `<div class="muted-text">Price: ${formatRupees(b.askingPrice)}</div>` : ""}
                      <div class="muted-text">${escapeHtml(b.generalLocation || "Shivamogga")} · ${escapeHtml(deliveryOptionsLabel(b.deliveryOptions))}</div>
                    </td>
                    <td>${statusBadge(b.status)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-my-book="${escapeHtml(b.id)}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-my-book="${escapeHtml(b.id)}" data-title="${escapeHtml(b.title)}">Remove</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No books listed yet.</h3><p>List a book you own so other community members can borrow or exchange it.</p><button type="button" class="btn btn-primary" id="empty-add-book">+ Add My First Book</button></div>`}
      </section>
    `;

    document.getElementById("my-add-book-btn").addEventListener("click", () => openAddBookModal({}));
    document.getElementById("empty-add-book")?.addEventListener("click", () => openAddBookModal({}));
    els.viewRoot.querySelectorAll("[data-edit-my-book]").forEach(btn => {
      const b = books.find(x => x.id === btn.dataset.editMyBook);
      btn.addEventListener("click", () => { if (b) openEditBookModal(b); });
    });
    els.viewRoot.querySelectorAll("[data-del-my-book]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Remove your listed book?", `Remove "${btn.dataset.title}" from the community shelf?`);
        if (!ok) return;
        try {
          await api(`/api/books/${btn.dataset.delMyBook}`, { method: "DELETE" });
          toast("Book listing removed.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
  }

  async function renderMyBorrowings() {
    const data = await api("/api/borrowings?scope=mine");
    const list = data.borrowings || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>My Borrowing Requests</h1>
          <p>Track requests you sent to public libraries and other community members.</p>
        </div>
      </div>

      <section class="panel">
        ${list.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Book &amp; Source</th><th>Owner / Library</th><th>Dates</th><th>Status &amp; Handover</th><th>Actions</th></tr></thead>
              <tbody>
                ${list.map(br => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(br.bookTitle)}</strong>
                      <div class="muted-text"><span class="source-tag ${br.sourceType === "community" ? "community" : ""}">${br.sourceType === "school" ? "Public Library" : "Community"}</span> · ${escapeHtml(br.copyCode)}</div>
                    </td>
                    <td>${escapeHtml(br.ownerName)}</td>
                    <td class="num">
                      <div>${br.borrowedAt ? `Issued ${formatDate(br.borrowedAt)}` : `Requested ${formatDate(br.createdAt)}`}</div>
                      <div class="muted-text">${br.dueDate ? `Due ${formatDate(br.dueDate)}` : `${br.requestedDays}d requested`}</div>
                    </td>
                    <td>
                      ${statusBadge(br.status, br.isOverdue)}
                      ${br.handoverInstructions ? `<div class="privacy-box"><strong>Handover:</strong> ${escapeHtml(br.handoverInstructions)}</div>` : ""}
                      ${br.sourceType === "community" && ["approved", "borrowed", "return_requested", "returned"].includes(br.status) ? `
                        <div class="muted-text" style="margin-top:4px;">
                          ${escapeHtml(deliveryMethodLabel(br.deliveryMethod))} · ${escapeHtml(deliveryStatusLabel(br.deliveryStatus))}
                          ${br.courierCharge > 0 ? ` · Courier: ${formatRupees(br.courierCharge)}` : ""}
                          ${br.deliveryMethod === "courier" ? ` · ${escapeHtml(returnPayerLabel(br.returnCourierPaidBy))}` : ""}
                        </div>
                        ${br.deliveryAddressPrivate ? `<div class="privacy-box"><strong>Private Address:</strong> ${escapeHtml(br.deliveryAddressPrivate)}</div>` : ""}
                      ` : ""}
                    </td>
                    <td>
                      <div class="table-actions">
                        ${(br.status === "requested" || br.status === "approved") ? `
                          <button type="button" class="btn btn-danger btn-sm" data-cancel-bor="${br.id}">Cancel</button>
                        ` : ""}
                        ${br.sourceType === "community" && ["approved", "borrowed", "return_requested"].includes(br.status) ? `
                          <button type="button" class="btn btn-secondary btn-sm" data-bor-delivery="${br.id}">Delivery / Courier</button>
                        ` : ""}
                        ${br.status === "borrowed" ? `
                          <button type="button" class="btn btn-secondary btn-sm" data-ret-req="${br.id}">Request Return</button>
                        ` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No borrowing requests yet.</h3><p>Browse Public Libraries or Community Books to request a book.</p></div>`}
      </section>
    `;

    els.viewRoot.querySelectorAll("[data-bor-delivery]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = list.find(x => x.id === btn.dataset.borDelivery);
        if (item) openDeliveryModal("borrowing", item);
      });
    });
    els.viewRoot.querySelectorAll("[data-cancel-bor]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Cancel borrowing request?", "This will withdraw your request.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.cancelBor}/cancel`, { method: "PATCH" });
          toast("Borrowing request cancelled.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-ret-req]").forEach(btn => {
      btn.addEventListener("click", async () => {
        openModal("Record Book Return", `
          <form id="ret-req-form">
            <div class="field">
              <label>Return Note (optional)</label>
              <textarea name="returnNotes" placeholder="e.g. Ready to return at handover spot tomorrow."></textarea>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
              <button type="submit" class="btn btn-primary">Send Return Notice</button>
            </div>
          </form>
        `);
        document.getElementById("ret-req-form").addEventListener("submit", async e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            await api(`/api/borrowings/${btn.dataset.retReq}/return-request`, {
              method: "POST",
              body: JSON.stringify({ returnNotes: fd.get("returnNotes") })
            });
            closeModal();
            toast("Return request sent! Waiting for owner/Admin confirmation.", "success");
            renderCurrentView();
          } catch (err) { toast(err.message, "error"); }
        });
      });
    });
  }

  async function renderIncomingRequests() {
    const data = await api("/api/borrowings?scope=incoming");
    const list = data.borrowings || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Incoming Requests</h1>
          <p>Approve, issue, reject, or confirm returns for borrowing requests sent by other members for your books.</p>
        </div>
      </div>

      <section class="panel">
        ${list.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Book</th><th>Requested By</th><th>Duration / Dates</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${list.map(br => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(br.bookTitle)}</strong>
                      <div class="muted-text mono">${escapeHtml(br.copyCode)}</div>
                    </td>
                    <td>
                      <strong>${escapeHtml(br.borrowerName)}</strong>
                      <div class="muted-text">${escapeHtml(br.borrowerLocation || "Shivamogga")}</div>
                      ${br.notes ? `<div class="muted-text">"${escapeHtml(br.notes)}"</div>` : ""}
                    </td>
                    <td class="num">${br.dueDate ? `Due ${formatDate(br.dueDate)}` : `${br.requestedDays} days`}</td>
                    <td>
                      ${statusBadge(br.status, br.isOverdue)}
                      ${br.sourceType === "community" && ["approved", "borrowed", "return_requested", "returned"].includes(br.status) ? `
                        <div class="muted-text" style="margin-top:4px;">
                          ${escapeHtml(deliveryMethodLabel(br.deliveryMethod))} · ${escapeHtml(deliveryStatusLabel(br.deliveryStatus))}
                          ${br.courierCharge > 0 ? ` · ${formatRupees(br.courierCharge)}` : ""}
                          ${br.deliveryMethod === "courier" ? ` · ${escapeHtml(returnPayerLabel(br.returnCourierPaidBy))}` : ""}
                        </div>
                        ${br.deliveryAddressPrivate ? `<div class="privacy-box"><strong>Private Address:</strong> ${escapeHtml(br.deliveryAddressPrivate)}</div>` : ""}
                      ` : ""}
                    </td>
                    <td>
                      <div class="table-actions">
                        ${br.status === "requested" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-in-issue="${br.id}">Accept &amp; Issue</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-in-approve="${br.id}">Accept Only</button>
                          <button type="button" class="btn btn-danger btn-sm" data-in-reject="${br.id}">Reject</button>
                        ` : ""}
                        ${br.status === "approved" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-in-handover="${br.id}">Confirm Handover</button>
                        ` : ""}
                        ${br.sourceType === "community" && ["approved", "borrowed", "return_requested"].includes(br.status) ? `
                          <button type="button" class="btn btn-secondary btn-sm" data-in-delivery="${br.id}">Delivery / Courier</button>
                        ` : ""}
                        ${(br.status === "borrowed" || br.status === "return_requested") ? `
                          <button type="button" class="btn btn-success btn-sm" data-in-return="${br.id}">Confirm Return</button>
                        ` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No incoming requests yet</h3><p>When another member requests to borrow one of your listed books, it appears here.</p></div>`}
      </section>
    `;

    els.viewRoot.querySelectorAll("[data-in-delivery]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = list.find(x => x.id === btn.dataset.inDelivery);
        if (item) openDeliveryModal("borrowing", item);
      });
    });
    els.viewRoot.querySelectorAll("[data-in-issue]").forEach(btn => {
      btn.addEventListener("click", () => openBorrowIssueModal(btn.dataset.inIssue, "approve_and_issue"));
    });
    els.viewRoot.querySelectorAll("[data-in-handover]").forEach(btn => {
      btn.addEventListener("click", () => openBorrowIssueModal(btn.dataset.inHandover, "issue"));
    });
    els.viewRoot.querySelectorAll("[data-in-approve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/borrowings/${btn.dataset.inApprove}/approve`, {
            method: "PATCH",
            body: JSON.stringify({ action: "approve" })
          });
          toast("Request accepted! Handover details are now shared with the borrower.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-in-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Reject request?", "The book will remain available.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.inReject}/reject`, { method: "PATCH", body: JSON.stringify({}) });
          toast("Borrowing request rejected.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-in-return]").forEach(btn => {
      btn.addEventListener("click", () => openConfirmReturnModal(btn.dataset.inReturn));
    });
  }

  async function renderExchanges() {
    const [exData, listingsData] = await Promise.all([
      api("/api/exchanges"),
      api("/api/exchanges/listings")
    ]);
    const exchanges = exData.exchanges || [];
    const otherListings = listingsData.otherListings || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Exchange Requests</h1>
          <p>Member-to-member book exchanges only. Both parties confirm handover to complete the swap.</p>
        </div>
      </div>

      <section class="panel">
        <div class="section-header"><h2>My Exchange Proposals (${exchanges.length})</h2></div>
        ${exchanges.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Swap Pair</th><th>With</th><th>Confirmations</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${exchanges.map(ex => {
                  const iAmRequester = ex.requesterId === state.user.id;
                  const iConfirmed = iAmRequester ? ex.requesterConfirmed : ex.ownerConfirmed;
                  const otherName = iAmRequester ? ex.ownerName : ex.requesterName;
                  return `
                    <tr>
                      <td>
                        <strong>${escapeHtml(ex.offeredBookTitle)}</strong> ↔ <strong>${escapeHtml(ex.targetBookTitle)}</strong>
                        ${ex.message ? `<div class="muted-text">"${escapeHtml(ex.message)}"</div>` : ""}
                        ${ex.handoverInstructions ? `<div class="privacy-box"><strong>Handover:</strong> ${escapeHtml(ex.handoverInstructions)}</div>` : ""}
                        ${["accepted", "completed"].includes(ex.status) ? `
                          <div class="muted-text" style="margin-top:4px;">
                            ${escapeHtml(deliveryMethodLabel(ex.deliveryMethod))} · ${escapeHtml(deliveryStatusLabel(ex.deliveryStatus))}
                            ${ex.exchangeDeliverySplit ? ` · ${escapeHtml(exchangeSplitLabel(ex.exchangeDeliverySplit))}` : ""}
                            ${ex.courierCharge > 0 ? ` · ${formatRupees(ex.courierCharge)}` : ""}
                          </div>
                          ${ex.deliveryAddressPrivate ? `<div class="privacy-box"><strong>Private Address:</strong> ${escapeHtml(ex.deliveryAddressPrivate)}</div>` : ""}
                        ` : ""}
                      </td>
                      <td>${escapeHtml(otherName)}<div class="muted-text">${ex.direction === "incoming" ? "Incoming" : "Outgoing"}</div></td>
                      <td class="muted-text">
                        ${escapeHtml(ex.requesterName)}: ${ex.requesterConfirmed ? "Confirmed" : "Pending"}<br>
                        ${escapeHtml(ex.ownerName)}: ${ex.ownerConfirmed ? "Confirmed" : "Pending"}
                      </td>
                      <td>${ex.status === "completed" ? `<span class="status-label status-completed">Exchange Completed</span>` : statusBadge(ex.status)}</td>
                      <td>
                        <div class="table-actions">
                          ${ex.status === "requested" && ex.direction === "incoming" ? `
                            <button type="button" class="btn btn-primary btn-sm" data-ex-accept="${ex.id}">Accept</button>
                            <button type="button" class="btn btn-danger btn-sm" data-ex-reject="${ex.id}">Reject</button>
                          ` : ""}
                          ${ex.status === "requested" && ex.direction === "outgoing" ? `
                            <button type="button" class="btn btn-danger btn-sm" data-ex-cancel="${ex.id}">Cancel</button>
                          ` : ""}
                          ${ex.status === "accepted" ? `
                            <button type="button" class="btn btn-secondary btn-sm" data-ex-delivery="${ex.id}">Delivery / Courier</button>
                          ` : ""}
                          ${ex.status === "accepted" && !iConfirmed ? `
                            <button type="button" class="btn btn-success btn-sm" data-ex-confirm="${ex.id}">Confirm Handover</button>
                          ` : ""}
                          ${ex.status === "accepted" && iConfirmed ? `<span class="muted-text">Waiting for partner</span>` : ""}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No exchange requests yet.</h3><p>Propose a swap below using one of your available community books.</p></div>`}
      </section>

      <section class="panel">
        <div class="section-header"><h2>Available Books for Exchange (${otherListings.length})</h2></div>
        ${otherListings.length ? `
          <div class="catalogue-grid">
            ${otherListings.map(c => `
              <article class="catalogue-card">
                <div class="catalogue-card-top">
                  ${renderBookCover(c, "sm")}
                  <div class="catalogue-card-body">
                    <div class="source-tag community">${escapeHtml(c.ownerName)}</div>
                    <h3>${escapeHtml(c.bookTitle)}</h3>
                    <div class="muted-text">${escapeHtml(c.bookAuthor)}</div>
                    <div class="muted-text">${escapeHtml(c.condition)} · ${escapeHtml(c.generalLocation)}</div>
                  </div>
                </div>
                <div class="catalogue-card-actions">
                  <button type="button" class="btn btn-primary btn-sm" data-propose-ex="${escapeHtml(c.id)}" data-propose-title="${escapeHtml(c.bookTitle)}">Propose Exchange</button>
                </div>
              </article>
            `).join("")}
          </div>
        ` : `<div class="empty-state"><h3>No other member books open for exchange right now</h3></div>`}
      </section>
    `;

    els.viewRoot.querySelectorAll("[data-ex-accept]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/exchanges/${btn.dataset.exAccept}/respond`, {
            method: "PATCH",
            body: JSON.stringify({ action: "accept" })
          });
          toast("Exchange accepted! Confirm handover once both books are swapped.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-ex-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Reject exchange proposal?", "Both books will stay available.");
        if (!ok) return;
        try {
          await api(`/api/exchanges/${btn.dataset.exReject}/respond`, {
            method: "PATCH",
            body: JSON.stringify({ action: "reject" })
          });
          toast("Exchange proposal rejected.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-ex-cancel]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/exchanges/${btn.dataset.exCancel}/cancel`, { method: "PATCH" });
          toast("Exchange proposal cancelled.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-ex-confirm]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const res = await api(`/api/exchanges/${btn.dataset.exConfirm}/complete`, { method: "PATCH" });
          toast(res.message || "Handover confirmed!", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-ex-delivery]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = exchanges.find(x => x.id === btn.dataset.exDelivery);
        if (item) openDeliveryModal("exchange", item);
      });
    });
    els.viewRoot.querySelectorAll("[data-propose-ex]").forEach(btn => {
      btn.addEventListener("click", () => openProposeExchangeModal(btn.dataset.proposeEx, btn.dataset.proposeTitle));
    });
  }

  async function renderSales() {
    const data = await api("/api/sales");
    const list = data.sales || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Sale Requests</h1>
          <p>Optional community book sales (demo records only). Book price and courier delivery charge are tracked separately; both buyer and seller confirm before Sale Completed.</p>
        </div>
      </div>

      <section class="panel">
        <div class="section-header"><h2>My Buy &amp; Sell Requests (${list.length})</h2></div>
        ${list.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Book</th><th>Role &amp; Partner</th><th>Price &amp; Courier</th><th>Confirmations</th><th>Status &amp; Delivery</th><th>Actions</th></tr></thead>
              <tbody>
                ${list.map(s => {
                  const iAmBuyer = s.buyerId === state.user.id;
                  const iConfirmed = iAmBuyer ? s.buyerConfirmed : s.sellerConfirmed;
                  const otherName = iAmBuyer ? s.sellerName : s.buyerName;
                  return `
                    <tr>
                      <td>
                        <strong>${escapeHtml(s.bookTitle)}</strong>
                        <div class="mono muted-text">${escapeHtml(s.copyCode)}</div>
                        ${s.message ? `<div class="muted-text">"${escapeHtml(s.message)}"</div>` : ""}
                      </td>
                      <td>
                        <strong>${escapeHtml(otherName)}</strong>
                        <div class="muted-text">${iAmBuyer ? "Buying from seller" : "Selling to buyer"}</div>
                      </td>
                      <td class="num">
                        <div>Book: <strong>${formatRupees(s.askingPrice)}</strong></div>
                        <div class="muted-text">Courier: ${formatRupees(s.courierCharge)}</div>
                      </td>
                      <td class="muted-text">
                        Buyer: ${s.buyerConfirmed ? "Confirmed" : "Pending"}<br>
                        Seller: ${s.sellerConfirmed ? "Confirmed" : "Pending"}
                      </td>
                      <td>
                        ${s.status === "completed" ? `<span class="status-label status-completed">Sale Completed</span>` : statusBadge(s.status)}
                        ${["accepted", "completed"].includes(s.status) ? `
                          <div class="muted-text" style="margin-top:4px;">${escapeHtml(deliveryMethodLabel(s.deliveryMethod))} · ${escapeHtml(deliveryStatusLabel(s.deliveryStatus))}</div>
                          ${s.deliveryAddressPrivate ? `<div class="privacy-box"><strong>Private Address:</strong> ${escapeHtml(s.deliveryAddressPrivate)}</div>` : ""}
                        ` : ""}
                      </td>
                      <td>
                        <div class="table-actions">
                          ${s.status === "requested" && !iAmBuyer ? `
                            <button type="button" class="btn btn-primary btn-sm" data-sale-accept="${s.id}">Accept</button>
                            <button type="button" class="btn btn-danger btn-sm" data-sale-reject="${s.id}">Reject</button>
                          ` : ""}
                          ${s.status === "requested" && iAmBuyer ? `
                            <button type="button" class="btn btn-danger btn-sm" data-sale-cancel="${s.id}">Cancel</button>
                          ` : ""}
                          ${s.status === "accepted" ? `
                            <button type="button" class="btn btn-secondary btn-sm" data-sale-delivery="${s.id}">Delivery / Courier</button>
                          ` : ""}
                          ${s.status === "accepted" && !iConfirmed ? `
                            <button type="button" class="btn btn-success btn-sm" data-sale-confirm="${s.id}">Confirm Agreement</button>
                          ` : ""}
                          ${s.status === "accepted" && iConfirmed ? `<span class="muted-text">Waiting for partner</span>` : ""}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state"><h3>No sale requests yet.</h3><p>List a book with "Available for Sale" or browse Community Books to send a buy request.</p></div>`}
      </section>
    `;

    els.viewRoot.querySelectorAll("[data-sale-accept]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/sales/${btn.dataset.saleAccept}/respond`, {
            method: "PATCH",
            body: JSON.stringify({ action: "accept" })
          });
          toast("Sale request accepted! Arrange Mutual Pickup or Courier Delivery.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-sale-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Reject sale request?", "The book will stay available.");
        if (!ok) return;
        try {
          await api(`/api/sales/${btn.dataset.saleReject}/respond`, {
            method: "PATCH",
            body: JSON.stringify({ action: "reject" })
          });
          toast("Sale request rejected.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-sale-cancel]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/sales/${btn.dataset.saleCancel}/cancel`, { method: "PATCH" });
          toast("Sale request cancelled.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    els.viewRoot.querySelectorAll("[data-sale-delivery]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = list.find(x => x.id === btn.dataset.saleDelivery);
        if (item) openDeliveryModal("sale", item);
      });
    });
    els.viewRoot.querySelectorAll("[data-sale-confirm]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const res = await api(`/api/sales/${btn.dataset.saleConfirm}/complete`, { method: "PATCH" });
          toast(res.message || "Sale agreement saved!", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
  }

  async function renderDonations() {
    const [donData, libData] = await Promise.all([
      api("/api/donations"),
      api("/api/libraries")
    ]);
    const list = donData.donations || [];
    const libraries = libData.libraries || [];

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>My Donations</h1>
          <p>Donate your own books to a public library sample collection or the community shelf.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Submit a Book Donation</h2></div>
          <form id="donation-form">
            <div class="field">
              <label>Book Title *</label>
              <input name="title" required maxlength="120" placeholder="e.g. Malgudi Days">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>Author *</label>
                <input name="author" required maxlength="100" placeholder="Author name">
              </div>
              <div class="field">
                <label>Category *</label>
                <select name="category">${CATEGORIES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}</select>
              </div>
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
                <label>Donate To</label>
                <select name="schoolId" id="don-target-select">
                  ${libraries.map(l => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join("")}
                  <option value="community">Community Shelf</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label>Notes (optional)</label>
              <textarea name="notes" maxlength="250" placeholder="When or where you can drop off the book."></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Submit Donation Record</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header"><h2>My Donation History (${list.length})</h2></div>
          ${list.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Book</th><th>Target</th><th>Condition</th><th>Status</th></tr></thead>
                <tbody>
                  ${list.map(d => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(d.title)}</strong>
                        <div class="muted-text">${escapeHtml(d.author)}</div>
                      </td>
                      <td>${escapeHtml(d.holdingLibrary || "Public Library")}</td>
                      <td>${escapeHtml(d.condition)}</td>
                      <td>
                        ${statusBadge(d.status)}
                        ${d.reviewNotes ? `<div class="muted-text">${escapeHtml(d.reviewNotes)}</div>` : ""}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="empty-state"><h3>No donations recorded yet.</h3></div>`}
        </section>
      </div>
    `;

    document.getElementById("donation-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const target = fd.get("schoolId");
      try {
        await api("/api/donations", {
          method: "POST",
          body: JSON.stringify({
            title: fd.get("title"),
            author: fd.get("author"),
            category: fd.get("category"),
            condition: fd.get("condition"),
            targetCollection: target === "community" ? "community" : "school",
            schoolId: target === "community" ? "" : target,
            notes: fd.get("notes")
          })
        });
        toast("Donation submitted for Admin review!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  async function renderMyActivityProfile() {
    const data = await api("/api/profile");
    const u = data.user;
    const h = data.history;

    els.viewRoot.innerHTML = `
      <div class="page-head">
        <div>
          <h1>My Activity &amp; Profile</h1>
          <p>Update your general area (never exact street address) and view your complete history.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Profile Settings</h2></div>
          <form id="profile-form">
            <div class="field">
              <label>Full Name</label>
              <input name="name" required value="${escapeHtml(u.name)}">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>City</label>
                <input name="city" value="${escapeHtml(u.city || "")}">
              </div>
              <div class="field">
                <label>General Area / Locality</label>
                <input name="locality" value="${escapeHtml(u.locality || "")}">
              </div>
            </div>
            <div class="field">
              <label>Preferred Public Handover Spot</label>
              <input name="preferredHandoverLocation" value="${escapeHtml(u.preferredHandoverLocation || "")}">
            </div>
            <div class="field">
              <label>Short Bio</label>
              <textarea name="bio">${escapeHtml(u.bio || "")}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Save Profile</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header"><h2>My Recent Activity (${(h.activity || []).length})</h2></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>When</th><th>Summary</th></tr></thead>
              <tbody>
                ${(h.activity || []).map(a => `
                  <tr>
                    <td class="num muted-text" style="white-space:nowrap;">${formatDateTime(a.createdAt)}</td>
                    <td>${escapeHtml(a.summary)}</td>
                  </tr>
                `).join("") || `<tr><td colspan="2" class="muted-text">No activity yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Borrowing History (${(h.borrowings || []).length})</h2></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Book</th><th>Role</th><th>Status</th></tr></thead>
              <tbody>
                ${(h.borrowings || []).map(br => `
                  <tr>
                    <td><strong>${escapeHtml(br.bookTitle)}</strong></td>
                    <td>${escapeHtml(br.role)}</td>
                    <td>${statusBadge(br.status)}</td>
                  </tr>
                `).join("") || `<tr><td colspan="3" class="muted-text">No borrowing history yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel">
          <div class="section-header"><h2>Exchange &amp; Donation History</h2></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Type</th><th>Item</th><th>Status</th></tr></thead>
              <tbody>
                ${(h.exchanges || []).map(ex => `
                  <tr>
                    <td>Exchange</td>
                    <td>${escapeHtml(ex.offeredBookTitle)} ↔ ${escapeHtml(ex.targetBookTitle)}</td>
                    <td>${statusBadge(ex.status)}</td>
                  </tr>
                `).join("")}
                ${(h.donations || []).map(d => `
                  <tr>
                    <td>Donation</td>
                    <td>${escapeHtml(d.title)}</td>
                    <td>${statusBadge(d.status)}</td>
                  </tr>
                `).join("")}
                ${!(h.exchanges || []).length && !(h.donations || []).length ? `<tr><td colspan="3" class="muted-text">No exchanges or donations yet.</td></tr>` : ""}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    document.getElementById("profile-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/profile", {
          method: "PATCH",
          body: JSON.stringify({
            name: fd.get("name"),
            city: fd.get("city"),
            locality: fd.get("locality"),
            preferredHandoverLocation: fd.get("preferredHandoverLocation"),
            bio: fd.get("bio")
          })
        });
        state.user = res.user;
        updateHeaderAndNav();
        toast("Profile updated.", "success");
      } catch (err) { toast(err.message, "error"); }
    });
  }

  // =========================================================================
  // SHARED MODALS (Book Details, Add/Edit Book, Borrow, Return, Exchange, Donation)
  // =========================================================================
  async function openBookDetailModal(bookId) {
    try {
      const data = await api(`/api/books/${bookId}`);
      const b = data.book;
      const isLibrary = b.sourceType === "school";
      openModal(b.title, `
        <div class="book-detail-hero">
          ${renderBookCover(b, "lg")}
          <div class="book-detail-meta">
            <div class="source-tag ${isLibrary ? "" : "community"}">${isLibrary ? escapeHtml(b.libraryName || "Public Library") : `Community Listing · ${escapeHtml(b.ownerName)}`}</div>
            <h3>${escapeHtml(b.title)}</h3>
            <div class="muted-text">by <strong>${escapeHtml(b.author)}</strong> · ${escapeHtml(b.category)}</div>
            <div class="meta-line" style="margin-top:8px;">
              ${statusBadge(b.availableCopies > 0 ? "available" : b.status)} ·
              <span>${b.availableCopies} available / ${b.totalCopies} copies</span>
            </div>
            <p class="book-detail-desc">${escapeHtml(b.description || "No description provided.")}</p>
          </div>
        </div>
        <h4 style="margin-bottom:8px;">Copies &amp; Availability</h4>
        <div class="copy-row-list">
          ${(b.copies || []).map(c => `
            <div class="copy-row-card">
              <div>
                <div class="mono"><strong>${escapeHtml(c.copyCode)}</strong> · ${escapeHtml(c.condition)}</div>
                <div class="muted-text">${escapeHtml(c.shelfLocation || c.generalLocation)}</div>
              </div>
              <div class="table-actions">
                ${statusBadge(c.status, c.isOverdue)}
                ${c.status === "available" && state.user.role !== "admin" && c.ownerId !== state.user.id ? `
                  <button type="button" class="btn btn-primary btn-sm" data-modal-borrow="${escapeHtml(b.id)}" data-modal-copy="${escapeHtml(c.id)}">Request Borrow</button>
                ` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      `);
      els.modalBody.querySelectorAll("[data-modal-borrow]").forEach(btn => {
        btn.addEventListener("click", () => openBorrowRequestModal(btn.dataset.modalBorrow, btn.dataset.modalCopy));
      });
    } catch (err) { toast(err.message, "error"); }
  }

  function openBorrowRequestModal(bookId, copyId = "") {
    openModal("Request to Borrow Book", `
      <form id="borrow-req-form">
        <div class="field">
          <label>Requested Borrowing Days (3–30)</label>
          <input name="requestedDays" type="number" min="3" max="30" value="14" required>
        </div>
        <div class="field">
          <label>Message / Note (optional)</label>
          <textarea name="notes" maxlength="250" placeholder="e.g. Will pick up this weekend."></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Send Borrowing Request</button>
        </div>
      </form>
    `);
    document.getElementById("borrow-req-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api("/api/borrowings", {
          method: "POST",
          body: JSON.stringify({
            bookId,
            copyId,
            requestedDays: Number(fd.get("requestedDays")) || 14,
            notes: fd.get("notes")
          })
        });
        closeModal();
        toast("Borrowing request sent!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function localityFieldHtml(selectedLocality = "") {
    const isPreset = SHIVAMOGGA_LOCALITIES.includes(selectedLocality);
    const selectVal = isPreset ? selectedLocality : (selectedLocality ? "__other__" : SHIVAMOGGA_LOCALITIES[0]);
    const customVal = isPreset ? "" : selectedLocality;
    return `
      <div class="field-row-2">
        <div class="field">
          <label>City</label>
          <input name="city" maxlength="60" value="Shivamogga">
        </div>
        <div class="field">
          <label>Locality (No exact home address)</label>
          <select name="localitySelect" id="modal-locality-select">
            ${SHIVAMOGGA_LOCALITIES.map(loc => `<option value="${escapeHtml(loc)}" ${selectVal === loc ? "selected" : ""}>${escapeHtml(loc)}</option>`).join("")}
            <option value="__other__" ${selectVal === "__other__" ? "selected" : ""}>Other locality...</option>
          </select>
        </div>
      </div>
      <div class="field ${selectVal === "__other__" ? "" : "hidden"}" id="modal-locality-custom-wrap">
        <label>Enter Locality Name</label>
        <input name="localityCustom" id="modal-locality-custom" maxlength="80" value="${escapeHtml(customVal)}" placeholder="e.g. Tilak Nagar">
      </div>
    `;
  }

  function wireListingFormHelpers(form) {
    const locSelect = form.querySelector("#modal-locality-select");
    const locCustomWrap = form.querySelector("#modal-locality-custom-wrap");
    if (locSelect && locCustomWrap) {
      locSelect.addEventListener("change", () => {
        locCustomWrap.classList.toggle("hidden", locSelect.value !== "__other__");
      });
    }
    const saleCheck = form.querySelector('[name="opt_sale"]');
    const priceWrap = form.querySelector("#modal-sale-price-wrap");
    if (saleCheck && priceWrap) {
      saleCheck.addEventListener("change", () => {
        priceWrap.classList.toggle("hidden", !saleCheck.checked);
      });
    }
  }

  function getSelectedLocality(form, fallback = "") {
    const sel = form.querySelector("#modal-locality-select");
    if (!sel) return fallback;
    if (sel.value === "__other__") {
      return (form.querySelector("#modal-locality-custom")?.value || "").trim() || fallback;
    }
    return sel.value || fallback;
  }

  async function openAddBookModal({ forceLibrary = false, libraryId = "" } = {}) {
    const isAdmin = state.user?.role === "admin";
    const asLibrary = isAdmin && forceLibrary;
    let libraries = [];
    if (asLibrary) {
      const libData = await api("/api/libraries");
      libraries = libData.libraries || [];
    }

    openModal(asLibrary ? "Add Public Library Book" : "Add My Community Book", `
      <form id="add-book-form">
        ${asLibrary ? `
          <div class="field">
            <label>Public Library *</label>
            <select name="schoolId" required>
              ${libraries.map(l => `<option value="${escapeHtml(l.id)}" ${l.id === libraryId ? "selected" : ""}>${escapeHtml(l.name)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        <div class="field">
          <label>Book Title *</label>
          <input name="title" required maxlength="120" placeholder="e.g. Atomic Habits">
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Author *</label>
            <input name="author" required maxlength="100" placeholder="Author name">
          </div>
          <div class="field">
            <label>Category *</label>
            <select name="category">${CATEGORIES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}</select>
          </div>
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
          ${asLibrary ? `
            <div class="field">
              <label>Number of Copies</label>
              <input name="copyCount" type="number" min="1" max="10" value="1">
            </div>
          ` : `
            <div class="field">
              <label>Preferred Public Handover Spot</label>
              <input name="preferredHandoverLocation" maxlength="120" value="${escapeHtml(state.user?.preferredHandoverLocation || "")}" placeholder="e.g. Vidya Nagar Bus Stop">
            </div>
          `}
        </div>
        ${asLibrary ? `
          <div class="field">
            <label>Shelf / Section Location</label>
            <input name="shelfLocation" maxlength="80" placeholder="e.g. Fiction · Rack A2">
          </div>
        ` : `
          ${localityFieldHtml(state.user?.locality || "Vidya Nagar")}
          <div class="field">
            <label>Sharing Options</label>
            <div class="checkbox-row">
              <label class="checkbox-item"><input type="checkbox" name="opt_borrow" checked> Available for Borrowing</label>
              <label class="checkbox-item"><input type="checkbox" name="opt_exchange" checked> Available for Exchange</label>
              <label class="checkbox-item"><input type="checkbox" name="opt_sale"> Available for Sale</label>
            </div>
          </div>
          <div class="field hidden" id="modal-sale-price-wrap">
            <label>Asking Price (₹) — shown separately from delivery charge</label>
            <input name="askingPrice" type="number" min="0" max="50000" step="1" placeholder="e.g. 250">
          </div>
          <div class="field">
            <label>Delivery Options</label>
            <div class="checkbox-row">
              <label class="checkbox-item"><input type="checkbox" name="del_pickup" checked> Mutual Pickup</label>
              <label class="checkbox-item"><input type="checkbox" name="del_courier" checked> Courier Delivery</label>
            </div>
            <span class="field-help">Exact delivery address is only shared privately after a request is accepted.</span>
          </div>
        `}
        <div class="field">
          <label>Short Description</label>
          <textarea name="description" maxlength="500"></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Book</button>
        </div>
      </form>
    `);

    const form = document.getElementById("add-book-form");
    wireListingFormHelpers(form);

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sharingOptions = [];
      const deliveryOptions = [];
      let askingPrice = 0;
      if (!asLibrary) {
        if (form.querySelector('[name="opt_borrow"]').checked) sharingOptions.push("borrow");
        if (form.querySelector('[name="opt_exchange"]').checked) sharingOptions.push("exchange");
        if (form.querySelector('[name="opt_sale"]').checked) {
          sharingOptions.push("sale");
          askingPrice = Math.max(0, Math.round(Number(fd.get("askingPrice")) || 0));
        }
        if (form.querySelector('[name="del_pickup"]').checked) deliveryOptions.push("mutual_pickup");
        if (form.querySelector('[name="del_courier"]').checked) deliveryOptions.push("courier");
      }
      try {
        await api("/api/books", {
          method: "POST",
          body: JSON.stringify({
            title: fd.get("title"),
            author: fd.get("author"),
            category: fd.get("category"),
            condition: fd.get("condition"),
            description: fd.get("description"),
            sourceType: asLibrary ? "school" : "community",
            schoolId: fd.get("schoolId") || "",
            copyCount: Number(fd.get("copyCount")) || 1,
            shelfLocation: fd.get("shelfLocation") || "",
            city: asLibrary ? "Shivamogga" : (fd.get("city") || "Shivamogga"),
            locality: asLibrary ? "" : getSelectedLocality(form, state.user?.locality || "Vidya Nagar"),
            preferredHandoverLocation: fd.get("preferredHandoverLocation") || "",
            sharingOptions: sharingOptions.length ? sharingOptions : ["borrow"],
            askingPrice,
            deliveryOptions: deliveryOptions.length ? deliveryOptions : ["mutual_pickup"]
          })
        });
        closeModal();
        toast("Book added successfully!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openEditBookModal(book) {
    const isCommunity = book.sourceType === "community";
    const opts = Array.isArray(book.sharingOptions) ? book.sharingOptions : ["borrow"];
    const dOpts = Array.isArray(book.deliveryOptions) && book.deliveryOptions.length ? book.deliveryOptions : ["mutual_pickup"];

    openModal(`Edit Book — ${book.title}`, `
      <form id="edit-book-form">
        <div class="field">
          <label>Book Title *</label>
          <input name="title" required maxlength="120" value="${escapeHtml(book.title)}">
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Author *</label>
            <input name="author" required maxlength="100" value="${escapeHtml(book.author)}">
          </div>
          <div class="field">
            <label>Category *</label>
            <select name="category">
              ${CATEGORIES.map(c => `<option value="${escapeHtml(c)}" ${book.category === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
            </select>
          </div>
        </div>
        ${isCommunity ? `
          <div class="field-row-2">
            <div class="field">
              <label>Condition</label>
              <select name="condition">
                ${["New", "Like New", "Good", "Fair"].map(c => `<option value="${c}" ${book.condition === c ? "selected" : ""}>${c}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Preferred Public Handover Spot</label>
              <input name="preferredHandoverLocation" maxlength="120" value="${escapeHtml(book.preferredHandoverLocation || "")}">
            </div>
          </div>
          ${localityFieldHtml(book.locality || state.user?.locality || "Vidya Nagar")}
          <div class="field">
            <label>Sharing Options</label>
            <div class="checkbox-row">
              <label class="checkbox-item"><input type="checkbox" name="opt_borrow" ${opts.includes("borrow") ? "checked" : ""}> Available for Borrowing</label>
              <label class="checkbox-item"><input type="checkbox" name="opt_exchange" ${opts.includes("exchange") ? "checked" : ""}> Available for Exchange</label>
              <label class="checkbox-item"><input type="checkbox" name="opt_sale" ${opts.includes("sale") ? "checked" : ""}> Available for Sale</label>
            </div>
          </div>
          <div class="field ${opts.includes("sale") ? "" : "hidden"}" id="modal-sale-price-wrap">
            <label>Asking Price (₹)</label>
            <input name="askingPrice" type="number" min="0" max="50000" step="1" value="${book.askingPrice || 0}">
          </div>
          <div class="field">
            <label>Delivery Options</label>
            <div class="checkbox-row">
              <label class="checkbox-item"><input type="checkbox" name="del_pickup" ${dOpts.includes("mutual_pickup") ? "checked" : ""}> Mutual Pickup</label>
              <label class="checkbox-item"><input type="checkbox" name="del_courier" ${dOpts.includes("courier") ? "checked" : ""}> Courier Delivery</label>
            </div>
          </div>
        ` : ""}
        <div class="field">
          <label>Description</label>
          <textarea name="description" maxlength="500">${escapeHtml(book.description || "")}</textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `);

    const form = document.getElementById("edit-book-form");
    wireListingFormHelpers(form);

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get("title"),
        author: fd.get("author"),
        category: fd.get("category"),
        description: fd.get("description")
      };
      if (isCommunity) {
        const sharingOptions = [];
        const deliveryOptions = [];
        if (form.querySelector('[name="opt_borrow"]').checked) sharingOptions.push("borrow");
        if (form.querySelector('[name="opt_exchange"]').checked) sharingOptions.push("exchange");
        if (form.querySelector('[name="opt_sale"]').checked) sharingOptions.push("sale");
        if (form.querySelector('[name="del_pickup"]').checked) deliveryOptions.push("mutual_pickup");
        if (form.querySelector('[name="del_courier"]').checked) deliveryOptions.push("courier");
        payload.condition = fd.get("condition");
        payload.city = fd.get("city") || "Shivamogga";
        payload.locality = getSelectedLocality(form, book.locality || "");
        payload.preferredHandoverLocation = fd.get("preferredHandoverLocation") || "";
        payload.sharingOptions = sharingOptions.length ? sharingOptions : ["borrow"];
        payload.askingPrice = sharingOptions.includes("sale") ? Math.max(0, Math.round(Number(fd.get("askingPrice")) || 0)) : 0;
        payload.deliveryOptions = deliveryOptions.length ? deliveryOptions : ["mutual_pickup"];
      }
      try {
        await api(`/api/books/${book.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        closeModal();
        toast("Book updated.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openRequestSaleModal(copyId, bookTitle, askingPrice) {
    openModal(`Request to Buy "${bookTitle}"`, `
      <form id="sale-req-form">
        <div class="info-box" style="margin-bottom:14px;">
          <strong>Book Asking Price:</strong> ${formatRupees(askingPrice)}<br>
          <span class="muted-text">Optional courier delivery charge is agreed separately after the seller accepts. No real online payment is made in this demo.</span>
        </div>
        <div class="field">
          <label>Message to Seller (optional)</label>
          <textarea name="message" maxlength="250" placeholder="e.g. Interested to buy via Mutual Pickup or Courier Delivery."></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Send Buy Request</button>
        </div>
      </form>
    `);
    document.getElementById("sale-req-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api("/api/sales", {
          method: "POST",
          body: JSON.stringify({ copyId, message: fd.get("message") })
        });
        closeModal();
        toast("Buy request sent!", "success");
        navigate("sales");
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openDeliveryModal(kind, item) {
    const endpoint = kind === "borrowing"
      ? `/api/borrowings/${item.id}/delivery`
      : kind === "exchange"
        ? `/api/exchanges/${item.id}/delivery`
        : `/api/sales/${item.id}/delivery`;
    const titleLabel = kind === "borrowing"
      ? `Delivery / Courier — ${item.bookTitle}`
      : kind === "exchange"
        ? `Delivery / Courier — ${item.offeredBookTitle} ↔ ${item.targetBookTitle}`
        : `Delivery / Courier — ${item.bookTitle}`;

    openModal(titleLabel, `
      <form id="delivery-form">
        <div class="info-box" style="margin-bottom:14px;">
          <strong>Privacy Notice:</strong> Exact delivery addresses entered below are visible <em>only</em> to the participants of this transaction and Admin—never on public listings.
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Handover / Delivery Option</label>
            <select name="deliveryMethod">
              <option value="mutual_pickup" ${item.deliveryMethod === "mutual_pickup" || !item.deliveryMethod ? "selected" : ""}>Mutual Pickup</option>
              <option value="courier" ${item.deliveryMethod === "courier" ? "selected" : ""}>Courier Delivery</option>
            </select>
          </div>
          <div class="field">
            <label>Delivery Status</label>
            <select name="deliveryStatus">
              <option value="arrangement_pending" ${item.deliveryStatus === "arrangement_pending" ? "selected" : ""}>Delivery Arrangement Pending</option>
              <option value="ready_for_dispatch" ${item.deliveryStatus === "ready_for_dispatch" ? "selected" : ""}>Ready for Dispatch</option>
              <option value="dispatched" ${item.deliveryStatus === "dispatched" ? "selected" : ""}>Dispatched</option>
              <option value="delivered" ${item.deliveryStatus === "delivered" ? "selected" : ""}>Delivered</option>
            </select>
          </div>
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Agreed Courier Charge (₹ demo record)</label>
            <input name="courierCharge" type="number" min="0" max="50000" step="1" value="${item.courierCharge || 0}">
          </div>
          <div class="field" style="display:flex; align-items:flex-end; padding-bottom:8px;">
            <label class="checkbox-item">
              <input type="checkbox" name="courierChargeAgreed" ${item.courierChargeAgreed ? "checked" : ""}>
              Courier charge agreed by both sides
            </label>
          </div>
        </div>
        ${kind === "borrowing" ? `
          <div class="field-row-2">
            <div class="field">
              <label>Who Pays Return Courier?</label>
              <select name="returnCourierPaidBy">
                <option value="borrower" ${item.returnCourierPaidBy === "borrower" ? "selected" : ""}>Borrower pays return courier</option>
                <option value="owner" ${item.returnCourierPaidBy === "owner" ? "selected" : ""}>Owner pays return courier</option>
                <option value="split" ${item.returnCourierPaidBy === "split" ? "selected" : ""}>Split 50/50</option>
              </select>
            </div>
            <div class="field">
              <label>Return Arrangement Note</label>
              <input name="returnArrangement" maxlength="200" value="${escapeHtml(item.returnArrangement || "")}" placeholder="e.g. Return via local courier or pickup">
            </div>
          </div>
        ` : ""}
        ${kind === "exchange" ? `
          <div class="field">
            <label>Exchange Delivery Charge Split</label>
            <select name="exchangeDeliverySplit">
              <option value="each_pays_own" ${item.exchangeDeliverySplit === "each_pays_own" ? "selected" : ""}>Each pays their own shipment</option>
              <option value="requester_pays_both" ${item.exchangeDeliverySplit === "requester_pays_both" ? "selected" : ""}>Requester pays both ways</option>
              <option value="owner_pays_both" ${item.exchangeDeliverySplit === "owner_pays_both" ? "selected" : ""}>Owner pays both ways</option>
              <option value="split" ${item.exchangeDeliverySplit === "split" ? "selected" : ""}>Split 50/50</option>
            </select>
          </div>
        ` : ""}
        <div class="field">
          <label>Private Delivery Address (only for participants &amp; Admin)</label>
          <textarea name="deliveryAddressPrivate" maxlength="260" placeholder="Enter exact address only if using Courier Delivery.">${escapeHtml(item.deliveryAddressPrivate || "")}</textarea>
        </div>
        <div class="field">
          <label>Delivery / Pickup Notes (optional)</label>
          <input name="deliveryNotes" maxlength="260" value="${escapeHtml(item.deliveryNotes || "")}" placeholder="e.g. Dispatch scheduled for tomorrow morning">
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Delivery Details</button>
        </div>
      </form>
    `);

    document.getElementById("delivery-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        deliveryMethod: fd.get("deliveryMethod"),
        deliveryStatus: fd.get("deliveryStatus"),
        courierCharge: Math.max(0, Math.round(Number(fd.get("courierCharge")) || 0)),
        courierChargeAgreed: e.target.querySelector('[name="courierChargeAgreed"]').checked,
        deliveryAddressPrivate: fd.get("deliveryAddressPrivate"),
        deliveryNotes: fd.get("deliveryNotes")
      };
      if (kind === "borrowing") {
        payload.returnCourierPaidBy = fd.get("returnCourierPaidBy");
        payload.returnArrangement = fd.get("returnArrangement");
      }
      if (kind === "exchange") {
        payload.exchangeDeliverySplit = fd.get("exchangeDeliverySplit");
      }
      try {
        await api(endpoint, { method: "PATCH", body: JSON.stringify(payload) });
        closeModal();
        toast("Delivery details updated!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openBorrowIssueModal(borrowingId, action = "approve_and_issue") {
    const defaultDue = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    openModal(action === "issue" ? "Confirm Book Handover" : "Accept & Issue Book", `
      <form id="issue-bor-form">
        <div class="field">
          <label>Due Date</label>
          <input name="dueDate" type="date" required value="${defaultDue}">
        </div>
        <div class="field">
          <label>Handover Instructions (shared with borrower)</label>
          <input name="handoverInstructions" maxlength="250" placeholder="e.g. Meet at Vidyanagar Circle at 5 PM or library counter">
        </div>
        <div class="field">
          <label>Notes (optional)</label>
          <textarea name="adminNotes" maxlength="250"></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Confirm &amp; Issue</button>
        </div>
      </form>
    `);
    document.getElementById("issue-bor-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/borrowings/${borrowingId}/approve`, {
          method: "PATCH",
          body: JSON.stringify({
            action,
            dueDate: fd.get("dueDate"),
            handoverInstructions: fd.get("handoverInstructions"),
            adminNotes: fd.get("adminNotes")
          })
        });
        closeModal();
        toast("Book issued successfully!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openConfirmReturnModal(borrowingId) {
    openModal("Confirm Book Return", `
      <form id="confirm-ret-form">
        <div class="field">
          <label>Returned Book Condition</label>
          <select name="returnCondition">
            <option value="New">New</option>
            <option value="Like New">Like New</option>
            <option value="Good" selected>Good</option>
            <option value="Fair">Fair</option>
          </select>
        </div>
        <div class="field">
          <label>Notes (optional)</label>
          <textarea name="adminNotes" maxlength="250"></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-success">Confirm Return &amp; Mark Available</button>
        </div>
      </form>
    `);
    document.getElementById("confirm-ret-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/borrowings/${borrowingId}/confirm-return`, {
          method: "PATCH",
          body: JSON.stringify({
            returnCondition: fd.get("returnCondition"),
            adminNotes: fd.get("adminNotes")
          })
        });
        closeModal();
        toast("Return confirmed! The book is now available again.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openDonationCatalogueModal(donationId) {
    openModal("Confirm Custody & Catalogue Donation", `
      <form id="don-cat-form">
        <div class="field">
          <label>Shelf / Section Location</label>
          <input name="shelfLocation" maxlength="80" placeholder="e.g. Donated Shelf · Rack A1">
        </div>
        <div class="field">
          <label>Admin Notes (optional)</label>
          <textarea name="reviewNotes" maxlength="250"></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Confirm &amp; Add to Catalogue</button>
        </div>
      </form>
    `);
    document.getElementById("don-cat-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api(`/api/donations/${donationId}/review`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "approve_and_add",
            custodyConfirmed: true,
            shelfLocation: fd.get("shelfLocation"),
            reviewNotes: fd.get("reviewNotes")
          })
        });
        closeModal();
        toast("Donation approved and added to catalogue!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  async function openProposeExchangeModal(targetCopyId, targetTitle) {
    try {
      const data = await api("/api/exchanges/listings");
      const myAvailable = (data.myListings || []).filter(c => c.status === "available");
      if (!myAvailable.length) {
        toast("List an available personal book first before proposing an exchange.", "error");
        navigate("my-books");
        return;
      }
      openModal(`Propose Exchange for "${targetTitle}"`, `
        <form id="propose-ex-form">
          <div class="field">
            <label>Select Your Book to Offer in Return *</label>
            <select name="offeredCopyId" required>
              ${myAvailable.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.bookTitle)} (${escapeHtml(c.condition)})</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Message (optional)</label>
            <textarea name="message" maxlength="250" placeholder="Suggest a public meeting spot to swap books."></textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Send Exchange Proposal</button>
          </div>
        </form>
      `);
      document.getElementById("propose-ex-form").addEventListener("submit", async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/exchanges", {
            method: "POST",
            body: JSON.stringify({
              targetCopyId,
              offeredCopyId: fd.get("offeredCopyId"),
              message: fd.get("message")
            })
          });
          closeModal();
          toast("Exchange proposal sent!", "success");
          navigate("exchanges");
        } catch (err) { toast(err.message, "error"); }
      });
    } catch (err) { toast(err.message, "error"); }
  }

  // =========================================================================
  // EVENT WIRING & BOOTSTRAP
  // =========================================================================
  document.querySelectorAll("[data-auth-switch]").forEach(btn => {
    btn.addEventListener("click", () => switchAuthTab(btn.dataset.authSwitch));
  });

  document.querySelectorAll("[data-toggle-pw]").forEach(btn => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.togglePw);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
    });
  });

  els.loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    setAuthMessage("");
    const fd = new FormData(e.target);
    try {
      const data = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") })
      });
      if (data.sessionToken) setSessionToken(data.sessionToken);
      enterApp(data.user);
      toast(`Welcome back, ${data.user.name}!`, "success");
    } catch (err) {
      setAuthMessage(err.message, "error");
    }
  });

  els.registerForm.addEventListener("submit", async e => {
    e.preventDefault();
    setAuthMessage("");
    const fd = new FormData(e.target);
    try {
      const data = await api("/api/register", {
        method: "POST",
        body: JSON.stringify({
          name: fd.get("name"),
          city: fd.get("city"),
          locality: fd.get("locality"),
          preferredHandoverLocation: fd.get("preferredHandoverLocation"),
          email: fd.get("email"),
          password: fd.get("password")
        })
      });
      if (data.sessionToken) setSessionToken(data.sessionToken);
      enterApp(data.user);
      toast("Account created with Community Member role!", "success");
    } catch (err) {
      setAuthMessage(err.message, "error");
    }
  });

  document.querySelectorAll(".nav-item[data-nav]").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });
  document.querySelectorAll(".collection-link[data-quick-cat]").forEach(btn => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.quickCat || "";
      if (state.user?.role === "admin") {
        state.adminLibBookSearch = cat;
        navigate("admin-library-books");
      } else {
        state.libraryCategory = cat;
        navigate("browse-libraries");
      }
    });
  });
  document.getElementById("sidebar-brand-link").addEventListener("click", e => {
    e.preventDefault();
    navigate(state.user?.role === "admin" ? "admin-dashboard" : "member-dashboard");
  });
  document.getElementById("topbar-profile-chip").addEventListener("click", () => {
    navigate(state.user?.role === "admin" ? "admin-dashboard" : "my-activity");
  });
  document.getElementById("topbar-quick-add").addEventListener("click", () => {
    openAddBookModal({ forceLibrary: state.user?.role === "admin" });
  });
  document.getElementById("logout-btn").addEventListener("click", logout);
  document.getElementById("switch-demo-btn").addEventListener("click", logout);
  document.getElementById("quick-switch-demo-btn").addEventListener("click", openSwitchAccountModal);
  document.getElementById("quick-switch-sidebar-btn").addEventListener("click", openSwitchAccountModal);

  document.getElementById("sidebar-open").addEventListener("click", () => {
    els.sidebar.classList.add("open");
    els.sidebarBackdrop.classList.remove("hidden");
  });
  document.getElementById("sidebar-close").addEventListener("click", closeMobileSidebar);
  els.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

  document.getElementById("global-search-form").addEventListener("submit", e => {
    e.preventDefault();
    const q = document.getElementById("global-search-input").value.trim();
    if (state.user?.role === "admin") {
      state.adminLibBookSearch = q;
      navigate("admin-library-books");
    } else {
      state.librarySearch = q;
      navigate("browse-libraries");
    }
  });

  els.notifBtn.addEventListener("click", () => {
    els.notifPopover.classList.toggle("hidden");
  });
  document.getElementById("mark-notifs-read").addEventListener("click", async () => {
    await api("/api/notifications/read-all", { method: "PATCH" }).catch(() => {});
    loadNotifications();
  });
  document.getElementById("modal-close").addEventListener("click", closeModal);
  els.modalOverlay.addEventListener("click", e => {
    if (e.target === els.modalOverlay) closeModal();
  });

  async function init() {
    loadDemoAccounts();
    try {
      const data = await api("/api/me");
      if (data.user) enterApp(data.user);
      else showAuthScreen();
    } catch {
      showAuthScreen();
    }
  }

  init();
})();
