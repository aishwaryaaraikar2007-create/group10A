(function () {
  const {
    api,
    setSessionToken,
    escapeHtml,
    formatDate,
    formatDateTime,
    statusBadge,
    avatarTone,
    renderBookCover,
    renderSkeletonView,
    kineticText,
    initials,
    roleLabel,
    sharingLabel
  } = window.OpenShelfAPI;

  const state = {
    user: null,
    view: "home",
    needsAdminSetup: false,
    discoverSource: "all",
    discoverPage: 1,
    catalogueFilters: {
      search: "",
      source: "",
      category: "",
      availability: "",
      sharing: "",
      condition: "",
      sort: "newest",
      layout: "cards"
    },
    borrowingTab: "mine",
    exchangeTab: "available",
    schoolDeskTab: "circulation",
    reportType: "inventory",
    schoolsCache: []
  };

  const els = {
    authShell: document.getElementById("auth-shell"),
    appShell: document.getElementById("app-shell"),
    viewRoot: document.getElementById("view-root"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    schoolNavGroup: document.getElementById("school-nav-group"),
    adminNavGroup: document.getElementById("admin-nav-group"),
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
    toastRegion: document.getElementById("toast-region"),
    authMessage: document.getElementById("auth-message"),
    adminSetupBanner: document.getElementById("admin-setup-banner"),
    tabAdminSetup: document.getElementById("tab-admin-setup")
  };

  // Hydrate big kinetic movable letters on brand wordmarks and hero headline
  function hydrateStaticKineticText() {
    document.querySelectorAll("[data-kinetic]").forEach(el => {
      el.innerHTML = kineticText(el.dataset.kinetic, true);
    });
    document.querySelectorAll("[data-kinetic-words]").forEach(el => {
      el.innerHTML = kineticText(el.dataset.kineticWords, true);
    });
  }

  function toast(message, type = "info") {
    const node = document.createElement("div");
    node.className = `toast ${type}`;
    node.textContent = message;
    els.toastRegion.appendChild(node);
    setTimeout(() => node.remove(), 3800);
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

      const cleanup = val => {
        els.confirmOverlay.classList.add("hidden");
        els.confirmOk.onclick = null;
        els.confirmCancel.onclick = null;
        resolve(val);
      };
      els.confirmOk.onclick = () => cleanup(true);
      els.confirmCancel.onclick = () => cleanup(false);
    });
  }

  function closeSidebarMobile() {
    els.sidebar.classList.remove("open");
    els.sidebarBackdrop.classList.add("hidden");
  }

  function setAuthMessage(text, type = "error") {
    els.authMessage.textContent = text || "";
    els.authMessage.className = `form-feedback ${text ? type : ""}`;
  }

  function switchAuthTab(tab) {
    setAuthMessage("");
    document.querySelectorAll(".auth-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.authSwitch === tab);
    });
    document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
    document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
    document.getElementById("demo-access-panel").classList.toggle("hidden", tab !== "demo");
    document.getElementById("admin-setup-form").classList.toggle("hidden", tab !== "admin-setup");
  }

  async function loadDemoAccountsPanel() {
    const container = document.getElementById("demo-account-list");
    const loginHint = document.getElementById("login-demo-hint");
    try {
      const data = await api("/api/auth/demo-accounts");
      const list = data.demoAccounts || [];
      const demoPassword = data.demoPassword || "";
      const demoNote = data.demoNote || "For demonstration only — fictional test credentials.";

      if (!list.length) {
        container.innerHTML = `<p class="muted-text">No demonstration accounts are currently configured.</p>`;
        if (loginHint) loginHint.classList.add("hidden");
        return;
      }

      const schoolAdmins = list.filter(a => a.role === "school_admin");
      const members = list.filter(a => a.role === "member");
      const students = list.filter(a => a.role === "student");

      if (loginHint && demoPassword) {
        const sampleEmail = (schoolAdmins[0] || members[0] || list[0]).email;
        loginHint.classList.remove("hidden");
        loginHint.innerHTML = `
          <div class="demo-creds-head">
            <span class="demo-creds-badge">Demo Test Login</span>
            <button type="button" class="inline-link" data-copy-demo-pw="${escapeHtml(demoPassword)}">Copy password</button>
          </div>
          <div class="demo-creds-line">
            <span>Demo password (all sample accounts):</span>
            <code>${escapeHtml(demoPassword)}</code>
          </div>
          <div class="demo-creds-line">
            <span>Example email:</span>
            <code>${escapeHtml(sampleEmail)}</code>
          </div>
          <p class="demo-creds-disclaimer">For demonstration only — never used for real accounts or Platform Admin.</p>
        `;
        loginHint.querySelector("[data-copy-demo-pw]")?.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(demoPassword);
            toast("Demo test password copied.", "success");
          } catch {
            toast(`Demo password: ${demoPassword}`, "info");
          }
        });
      }

      const credsBanner = demoPassword ? `
        <div class="demo-creds-box">
          <div class="demo-creds-head">
            <span class="demo-creds-badge">Demo-Only Test Credentials</span>
            <button type="button" class="btn btn-secondary btn-xs" id="copy-demo-password-btn">Copy Password</button>
          </div>
          <div class="demo-creds-row">
            <span>Password for all fictional demo accounts:</span>
            <code class="demo-password-code">${escapeHtml(demoPassword)}</code>
          </div>
          <p class="demo-creds-disclaimer">${escapeHtml(demoNote)}</p>
        </div>
      ` : "";

      const renderGroup = (heading, items) => items.length ? `
        <div class="demo-group-label">${heading}</div>
        ${items.map(acc => `
          <div class="demo-account-row">
            <button type="button" class="demo-account-main" data-demo-login-id="${escapeHtml(acc.id)}">
              <span class="author-avatar ${avatarTone(acc.name)}" style="width:34px;height:34px;font-size:12px;flex-shrink:0;">${initials(acc.name)}</span>
              <div style="min-width:0;">
                <strong>${escapeHtml(acc.name)}</strong>
                <span>${escapeHtml(acc.label)}</span>
                <code class="demo-email-chip">${escapeHtml(acc.email)}</code>
              </div>
            </button>
            <div class="demo-account-actions">
              ${demoPassword ? `<button type="button" class="demo-fill-btn" data-fill-email="${escapeHtml(acc.email)}" title="Fill email &amp; demo password into Login form">Fill</button>` : ""}
              <button type="button" class="demo-enter-btn" data-demo-login-id="${escapeHtml(acc.id)}">Enter →</button>
            </div>
          </div>
        `).join("")}
      ` : "";

      container.innerHTML =
        credsBanner +
        renderGroup("Participating School Library (50 Copies)", schoolAdmins) +
        renderGroup("Community Members (5 Fictional Accounts)", members) +
        renderGroup("School Students (Managed Accounts)", students);

      container.querySelector("#copy-demo-password-btn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(demoPassword);
          toast("Demo test password copied.", "success");
        } catch {
          toast(`Demo password: ${demoPassword}`, "info");
        }
      });

      container.querySelectorAll("[data-fill-email]").forEach(btn => {
        btn.addEventListener("click", () => {
          const emailInput = document.getElementById("login-email");
          const passInput = document.getElementById("login-password");
          if (emailInput) emailInput.value = btn.dataset.fillEmail || "";
          if (passInput) passInput.value = demoPassword;
          switchAuthTab("login");
          setAuthMessage("Demo test credentials filled. Click Sign in to test manual login.", "success");
        });
      });

      container.querySelectorAll("[data-demo-login-id]").forEach(btn => {
        btn.addEventListener("click", async () => {
          try {
            const res = await api("/api/auth/demo-login", {
              method: "POST",
              body: JSON.stringify({ userId: btn.dataset.demoLoginId })
            });
            setSessionToken(res.sessionToken);
            enterApp(res.user);
            toast(`Signed into fictional demo account: ${res.user.name}`, "success");
          } catch (err) {
            setAuthMessage(err.message, "error");
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<p class="muted-text">Unable to load demo accounts right now.</p>`;
    }
  }

  function showAuthShell() {
    els.appShell.classList.add("hidden");
    els.authShell.classList.remove("hidden");
    els.adminSetupBanner.classList.toggle("hidden", !state.needsAdminSetup);
    els.tabAdminSetup.classList.toggle("hidden", !state.needsAdminSetup);
    loadDemoAccountsPanel();
  }

  function enterApp(user) {
    state.user = user;
    els.authShell.classList.add("hidden");
    els.appShell.classList.remove("hidden");

    els.userNameLabel.textContent = user.name;
    els.userRoleLabel.textContent = user.role === "member" && user.generalLocation
      ? `${roleLabel(user.role)} · ${user.locality || user.generalLocation}`
      : roleLabel(user.role);
    els.userAvatar.textContent = initials(user.name);

    els.demoModeStrip.classList.toggle("hidden", !user.isDemo);
    els.schoolNavGroup.classList.toggle("hidden", !(user.role === "school_admin" || user.role === "admin"));
    els.adminNavGroup.classList.toggle("hidden", user.role !== "admin");

    if (user.role === "admin") state.view = "admin-dashboard";
    else if (user.role === "school_admin") state.view = "school-dashboard";
    else state.view = "home";

    refreshNotifications();
    renderCurrentView();
  }

  async function refreshNotifications() {
    if (!state.user) return;
    try {
      const data = await api("/api/notifications");
      const count = data.unreadCount || 0;
      els.notifCount.textContent = String(count);
      els.notifCount.classList.toggle("hidden", count === 0);

      const list = data.notifications || [];
      els.notifList.innerHTML = list.length
        ? list.map(n => `
          <div class="notif-item ${n.read ? "" : "unread"}" data-notif-view="${escapeHtml(n.linkView || "home")}">
            <strong>${escapeHtml(n.title)}</strong>
            <p>${escapeHtml(n.message)}</p>
            <time>${formatDateTime(n.createdAt)}</time>
          </div>
        `).join("")
        : `<div class="empty-state"><p>You are all caught up.</p></div>`;

      els.notifList.querySelectorAll("[data-notif-view]").forEach(item => {
        item.addEventListener("click", () => {
          els.notifPopover.classList.add("hidden");
          const target = item.dataset.notifView;
          if (target === "dashboard") navigate("home");
          else navigate(target);
        });
      });
    } catch {
      // ignore background poll errors
    }
  }

  function updateActiveNav() {
    document.querySelectorAll(".nav-item[data-nav]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.nav === state.view);
    });
  }

  function navigate(view) {
    state.view = view;
    closeSidebarMobile();
    updateActiveNav();
    renderCurrentView();
  }

  // Context object passed to modular views
  function getViewContext() {
    return {
      root: els.viewRoot,
      state,
      user: state.user,
      navigate,
      renderCurrentView,
      openModal,
      closeModal,
      confirm: confirmDialog,
      toast,
      openBookDetailModal,
      openAddBookModal,
      openBorrowRequestModal,
      openBorrowIssueModal,
      openConfirmReturnModal,
      openDonationCatalogueModal,
      openProposeExchangeModal
    };
  }

  async function renderCurrentView() {
    updateActiveNav();
    els.viewRoot.classList.remove("view-animate");
    els.viewRoot.innerHTML = renderSkeletonView();
    const ctx = getViewContext();
    try {
      switch (state.view) {
        case "home":
          await renderHomeDiscover(ctx);
          break;
        case "catalogue":
          await renderCatalogueView(ctx);
          break;
        case "locations":
          await renderLocationsView(ctx);
          break;
        case "my-books":
          await renderMyBooksView(ctx);
          break;
        case "borrowing":
          await renderBorrowingView(ctx);
          break;
        case "donations":
          await renderDonationsView(ctx);
          break;
        case "exchanges":
          await renderExchangesView(ctx);
          break;
        case "profile":
          await renderProfileView(ctx);
          break;
        case "school-dashboard":
          await window.OpenShelfSchoolViews.renderSchoolDashboard(ctx);
          break;
        case "school-desk":
          await window.OpenShelfSchoolViews.renderSchoolDesk(ctx);
          break;
        case "school-students":
          await window.OpenShelfSchoolViews.renderSchoolStudents(ctx);
          break;
        case "admin-dashboard":
          await window.OpenShelfAdminViews.renderAdminDashboard(ctx);
          break;
        case "admin-copies":
          await window.OpenShelfAdminViews.renderAdminCopies(ctx);
          break;
        case "admin-donations":
          await window.OpenShelfAdminViews.renderAdminDonations(ctx);
          break;
        case "admin-borrowing":
          await window.OpenShelfAdminViews.renderAdminBorrowing(ctx);
          break;
        case "admin-exchanges":
          await window.OpenShelfAdminViews.renderAdminExchanges(ctx);
          break;
        case "admin-members":
          await window.OpenShelfAdminViews.renderAdminMembers(ctx);
          break;
        case "admin-reports":
          await window.OpenShelfAdminViews.renderAdminReports(ctx);
          break;
        default:
          await renderHomeDiscover(ctx);
      }
      els.viewRoot.classList.add("view-animate");
      refreshNotifications();
    } catch (err) {
      els.viewRoot.innerHTML = `
        <div class="panel empty-state">
          <h3>Could not load this view</h3>
          <p>${escapeHtml(err.message)}</p>
          <button type="button" class="btn btn-primary" id="retry-view-btn">Try again</button>
        </div>
      `;
      document.getElementById("retry-view-btn")?.addEventListener("click", renderCurrentView);
    }
  }

  // =========================================================================
  // 1. DISCOVER / HOME VIEW (Directly inspired by your attached Booker template)
  // =========================================================================
  async function renderHomeDiscover(ctx) {
    const [dashData, booksData, schoolData] = await Promise.all([
      api("/api/dashboard/stats"),
      api("/api/books"),
      api("/api/schools")
    ]);

    const p = dashData.personal;
    const s = dashData.stats;
    const allBooks = booksData.books || [];
    const schools = schoolData.schools || [];
    state.schoolsCache = schools;

    // Filter collection shelf according to active discover tab
    const collectionFiltered = allBooks.filter(b => {
      if (state.discoverSource === "school") return b.sourceType === "school";
      if (state.discoverSource === "community") return b.sourceType === "community";
      if (state.discoverSource === "exchange") return b.exchangeable;
      return true;
    });

    const pageSize = 4;
    const totalPages = Math.max(1, Math.min(6, Math.ceil(collectionFiltered.length / pageSize)));
    if (state.discoverPage > totalPages) state.discoverPage = 1;
    const pageBooks = collectionFiltered.slice((state.discoverPage - 1) * pageSize, state.discoverPage * pageSize);

    // Featured top rail (mix of community + school highlights)
    const featuredBooks = [
      ...allBooks.filter(b => b.sourceType === "community").slice(0, 4),
      ...allBooks.filter(b => b.sourceType === "school").slice(0, 4)
    ].slice(0, 7);

    // Exchange & Newly Added bottom strip
    const exchangeBooks = allBooks.filter(b => b.exchangeable || b.sharingOptions?.includes("donate")).slice(0, 6);

    const firstName = (state.user.name || "Reader").split(" ")[0];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText(`Welcome back, ${firstName}`, true)}</h1>
          <p>Explore ${s.totalPhysicalCopies} physical copies across ${schools[0]?.libraryName || "participating libraries"} and neighborhood community shelves.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-secondary" data-home-nav="donations">Donate a Book</button>
          <button type="button" class="btn btn-primary" id="home-list-book-btn">+ Share a Book</button>
        </div>
      </div>

      <!-- Sleek Clickable Personal Summary Ribbon (keeps Booker shelves above the fold) -->
      <section class="summary-ribbon" aria-label="Library overview metrics">
        <button type="button" class="summary-metric" data-home-nav="my-books">
          <span class="summary-metric-label">My Listed Books</span>
          <span class="summary-metric-value">${p.myListedBooks}</span>
          <span class="summary-metric-sub">${p.myAvailableBooks} available now</span>
        </button>
        <button type="button" class="summary-metric" data-home-nav="catalogue">
          <span class="summary-metric-label">Catalogue Copies</span>
          <span class="summary-metric-value">${s.availableCopies}</span>
          <span class="summary-metric-sub">of ${s.totalPhysicalCopies} physical copies</span>
        </button>
        <button type="button" class="summary-metric ${p.myOverdueBorrows > 0 ? "alert" : ""}" data-home-nav="borrowing">
          <span class="summary-metric-label">My Borrowed</span>
          <span class="summary-metric-value">${p.myActiveBorrows}</span>
          <span class="summary-metric-sub">${p.myOverdueBorrows ? `${p.myOverdueBorrows} overdue` : "Active loans"}</span>
        </button>
        <button type="button" class="summary-metric" data-home-nav="borrowing">
          <span class="summary-metric-label">Borrow Requests</span>
          <span class="summary-metric-value">${p.myPendingBorrowingRequests}</span>
          <span class="summary-metric-sub">${p.myIncomingRequests} awaiting you</span>
        </button>
        <button type="button" class="summary-metric" data-home-nav="exchanges">
          <span class="summary-metric-label">Book Exchanges</span>
          <span class="summary-metric-value">${p.myCompletedExchanges}</span>
          <span class="summary-metric-sub">${p.myPendingExchanges} pending swaps</span>
        </button>
        <button type="button" class="summary-metric" data-home-nav="donations">
          <span class="summary-metric-label">My Donations</span>
          <span class="summary-metric-value">${p.myDonations}</span>
          <span class="summary-metric-sub">${p.myApprovedDonations} approved</span>
        </button>
      </section>

      <!-- Booker Top Shelf: Recently Shared & Featured with Pop-Out Covers -->
      <div class="section-header">
        <h2>${kineticText("Recently Shared")}</h2>
        <div class="shelf-arrows">
          <button type="button" class="shelf-arrow-btn" id="rail-prev" aria-label="Scroll left">‹</button>
          <button type="button" class="shelf-arrow-btn" id="rail-next" aria-label="Scroll right">›</button>
        </div>
      </div>
      <div class="featured-rail" id="featured-rail">
        ${featuredBooks.map(b => `
          <article class="featured-card" data-open-book="${b.id}">
            ${renderBookCover(b, "sm")}
            <div class="featured-card-info">
              <h3>${escapeHtml(b.title)}</h3>
              <div class="featured-card-meta">
                <span>${escapeHtml(b.author)}</span>
                <span class="source-tag ${b.sourceType === "community" ? "community" : ""}">
                  ${b.sourceType === "school" ? "School Library" : "Community"} · ${escapeHtml(b.generalLocation)}
                </span>
                <span>${statusBadge(b.status)} · ${b.availableCopies}/${b.totalCopies} avail</span>
              </div>
            </div>
          </article>
        `).join("")}
      </div>

      <!-- Booker Signature 2-Column Split: Shared Collections + Famous Authors -->
      <div class="discover-split">
        <section class="panel" style="margin-bottom:0;">
          <div class="section-header" style="flex-wrap:wrap;">
            <h2>${kineticText("Shared Collections")}</h2>
            <div class="segmented-control">
              <button type="button" class="seg-btn ${state.discoverSource === "all" ? "active" : ""}" data-disc-src="all">All (${allBooks.length})</button>
              <button type="button" class="seg-btn ${state.discoverSource === "school" ? "active" : ""}" data-disc-src="school">School Library</button>
              <button type="button" class="seg-btn ${state.discoverSource === "community" ? "active" : ""}" data-disc-src="community">Community</button>
              <button type="button" class="seg-btn ${state.discoverSource === "exchange" ? "active" : ""}" data-disc-src="exchange">Exchangeable</button>
            </div>
          </div>

          <div class="collection-grid-4">
            ${pageBooks.map(b => `
              <article class="shelf-book-card" data-open-book="${b.id}">
                ${renderBookCover(b, "md")}
                <h3 title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</h3>
                <div class="shelf-book-author">${escapeHtml(b.author)}</div>
                <div class="shelf-book-sub">
                  ${b.sourceType === "school" ? escapeHtml(b.shelfLocation || "School Shelf") : escapeHtml(b.generalLocation)}
                </div>
                <div class="shelf-book-sub">
                  ${statusBadge(b.status)} · ${b.availableCopies} of ${b.totalCopies} ${b.totalCopies === 1 ? "copy" : "copies"}
                </div>
              </article>
            `).join("") || `<p class="muted-text">No books in this collection filter.</p>`}
          </div>

          <div class="shelf-paginator">
            <div class="shelf-progress-track">
              <div class="shelf-progress-fill" style="width:${Math.round((state.discoverPage / totalPages) * 100)}%;"></div>
            </div>
            <div class="shelf-page-nums">
              ${Array.from({ length: totalPages }, (_, i) => i + 1).map(n => `
                <button type="button" class="page-num-btn ${n === state.discoverPage ? "active" : ""}" data-disc-page="${n}">${n}</button>
              `).join("")}
            </div>
            <button type="button" class="inline-link" data-home-nav="catalogue">View all ${collectionFiltered.length} →</button>
          </div>
        </section>

        <!-- Right Spotlight Column (Matching "Famous Authors" in Booker + School Library Highlight) -->
        <aside class="panel spotlight-panel" style="margin-bottom:0;">
          <div>
            <div class="section-header">
              <h2>${kineticText("Famous Authors")}</h2>
            </div>
            <div class="spotlight-list">
              ${(dashData.topAuthors || []).map(a => `
                <button type="button" class="spotlight-row" data-author-jump="${escapeHtml(a.author)}">
                  <span class="author-avatar ${avatarTone(a.author)}">${initials(a.author)}</span>
                  <div>
                    <strong>${escapeHtml(a.author)}</strong>
                    <span>${a.copies} ${a.copies === 1 ? "copy" : "copies"} · ${a.titles} ${a.titles === 1 ? "title" : "titles"}</span>
                  </div>
                </button>
              `).join("")}
            </div>
          </div>

          ${schools[0] ? `
            <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);">
              <div class="section-header" style="margin-bottom:8px;">
                <h2 style="font-size:16px;">Participating School</h2>
                <button type="button" class="inline-link" data-home-nav="locations">All locations</button>
              </div>
              <div class="info-box">
                <strong>${escapeHtml(schools[0].libraryName)}</strong><br>
                ${escapeHtml(schools[0].name)}<br>
                <span class="num">${schools[0].availableCopies} available / ${schools[0].totalCopies} physical copies</span>
              </div>
            </div>
          ` : ""}
        </aside>
      </div>

      <!-- Bottom Row: Booker "New Release" / Community Exchange Shelf -->
      <section class="panel">
        <div class="section-header">
          <h2>${kineticText("New Arrivals & Exchange Shelf")}</h2>
          <button type="button" class="inline-link" data-home-nav="exchanges">Open Book Exchange →</button>
        </div>
        <div class="new-release-grid">
          ${exchangeBooks.slice(0, 4).map(b => `
            <article class="shelf-book-card" data-open-book="${b.id}">
              ${renderBookCover(b, "md")}
              <h3 title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</h3>
              <div class="shelf-book-author">${escapeHtml(b.ownerName)} · ${escapeHtml(b.generalLocation)}</div>
              <div class="shelf-book-sub">${escapeHtml(sharingLabel(b.sharingOptions))} · ${statusBadge(b.status)}</div>
            </article>
          `).join("")}
        </div>
      </section>
    `;

    // Wire Home interactive controls
    document.getElementById("home-list-book-btn")?.addEventListener("click", () => openAddBookModal());
    document.getElementById("rail-prev")?.addEventListener("click", () => {
      document.getElementById("featured-rail").scrollBy({ left: -340, behavior: "smooth" });
    });
    document.getElementById("rail-next")?.addEventListener("click", () => {
      document.getElementById("featured-rail").scrollBy({ left: 340, behavior: "smooth" });
    });

    ctx.root.querySelectorAll("[data-disc-src]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.discoverSource = btn.dataset.discSrc;
        state.discoverPage = 1;
        renderCurrentView();
      });
    });
    ctx.root.querySelectorAll("[data-disc-page]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.discoverPage = Number(btn.dataset.discPage);
        renderCurrentView();
      });
    });
    ctx.root.querySelectorAll("[data-open-book]").forEach(card => {
      card.addEventListener("click", () => openBookDetailModal(card.dataset.openBook));
    });
    ctx.root.querySelectorAll("[data-author-jump]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.catalogueFilters.search = btn.dataset.authorJump;
        state.catalogueFilters.category = "";
        navigate("catalogue");
      });
    });
    ctx.root.querySelectorAll("[data-home-nav]").forEach(btn => {
      btn.addEventListener("click", () => navigate(btn.dataset.homeNav));
    });
  }

  // =========================================================================
  // 2. EXPLORE BOOKS (SHARED SCHOOL + COMMUNITY CATALOGUE)
  // =========================================================================
  async function renderCatalogueView(ctx) {
    const f = state.catalogueFilters;
    const params = new URLSearchParams();
    if (f.search) params.set("search", f.search);
    if (f.source) params.set("source", f.source);
    if (f.category) params.set("category", f.category);
    if (f.availability) params.set("availability", f.availability);
    if (f.sharing) params.set("sharing", f.sharing);
    if (f.condition) params.set("condition", f.condition);
    if (f.sort) params.set("sort", f.sort);

    const data = await api(`/api/books?${params.toString()}`);
    const books = data.books || [];
    const categories = data.categories || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Explore Shared Catalogue")}</h1>
          <p>Showing ${books.length} matching titles from participating school libraries and neighborhood community members.</p>
        </div>
        <div class="page-head-actions">
          <div class="segmented-control">
            <button type="button" class="seg-btn ${f.layout === "cards" ? "active" : ""}" data-cat-layout="cards">Cards</button>
            <button type="button" class="seg-btn ${f.layout === "table" ? "active" : ""}" data-cat-layout="table">Table</button>
          </div>
          <button type="button" class="btn btn-primary" id="cat-add-book-btn">+ Add Book</button>
        </div>
      </div>

      <section class="panel" style="padding:16px 18px;">
        <div class="toolbar" style="margin-bottom:0;">
          <input type="search" id="cat-search" class="grow" value="${escapeHtml(f.search)}" placeholder="Search title, author, ISBN, shelf, locality, or Copy ID...">
          <select id="cat-source">
            <option value="">All Sources</option>
            <option value="school" ${f.source === "school" ? "selected" : ""}>School Library</option>
            <option value="community" ${f.source === "community" ? "selected" : ""}>Community Member</option>
          </select>
          <select id="cat-category">
            <option value="">All Categories</option>
            ${categories.map(c => `<option value="${escapeHtml(c)}" ${f.category === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
          </select>
          <select id="cat-availability">
            <option value="">Any Availability</option>
            <option value="available" ${f.availability === "available" ? "selected" : ""}>Available</option>
            <option value="borrowed" ${f.availability === "borrowed" ? "selected" : ""}>Borrowed</option>
            <option value="exchange_pending" ${f.availability === "exchange_pending" ? "selected" : ""}>Exchange Pending</option>
          </select>
          <select id="cat-sharing">
            <option value="">Any Sharing Option</option>
            <option value="borrow" ${f.sharing === "borrow" ? "selected" : ""}>Borrowing</option>
            <option value="exchange" ${f.sharing === "exchange" ? "selected" : ""}>Exchange</option>
            <option value="donate" ${f.sharing === "donate" ? "selected" : ""}>Permanent Donation</option>
          </select>
          <button type="button" class="btn btn-secondary btn-sm" id="cat-reset-btn">Clear</button>
        </div>
      </section>

      ${books.length ? (f.layout === "table" ? `
        <section class="panel">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Title &amp; Author</th><th>Category</th><th>Source</th><th>Location / Shelf</th><th>Copies</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${books.map(b => `
                  <tr>
                    <td><strong>${escapeHtml(b.title)}</strong><div class="muted-text">${escapeHtml(b.author)}${b.isbn ? ` · ISBN ${escapeHtml(b.isbn)}` : ""}</div></td>
                    <td>${escapeHtml(b.category)}</td>
                    <td><span class="source-tag ${b.sourceType === "community" ? "community" : ""}">${b.sourceType === "school" ? "School Library" : "Community"}</span></td>
                    <td>${escapeHtml(b.sourceType === "school" ? (b.shelfLocation || b.libraryName) : b.generalLocation)}</td>
                    <td class="num">${b.availableCopies} / ${b.totalCopies}</td>
                    <td>${statusBadge(b.status)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-open-book="${b.id}">Details &amp; Copies</button>
                        ${b.availableCopies > 0 && !(b.sourceType === "community" && b.ownerId === state.user.id) && b.sharingOptions?.includes("borrow") ? `
                          <button type="button" class="btn btn-primary btn-sm" data-quick-borrow="${b.id}">Borrow</button>
                        ` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </section>
      ` : `
        <div class="catalogue-grid">
          ${books.map(b => `
            <article class="catalogue-card">
              <div class="catalogue-card-top">
                ${renderBookCover(b, "sm")}
                <div class="catalogue-card-body">
                  <div class="meta-line" style="margin-bottom:4px;">
                    <span class="source-tag ${b.sourceType === "community" ? "community" : ""}">${b.sourceType === "school" ? "School Library" : "Community Member"}</span>
                    <span>·</span>
                    <span>${escapeHtml(b.category)}</span>
                  </div>
                  <h3>${escapeHtml(b.title)}</h3>
                  <div class="muted-text" style="margin-bottom:6px;">${escapeHtml(b.author)}</div>
                  <div class="meta-line">
                    <span>${b.sourceType === "school" ? escapeHtml(b.holdingLibrary) : `Owner: ${escapeHtml(b.ownerName)}`}</span>
                  </div>
                  <div class="meta-line" style="margin-top:3px;">
                    <span>${b.sourceType === "school" ? escapeHtml(b.shelfLocation || "Library Shelf") : escapeHtml(b.generalLocation)}</span>
                  </div>
                  <div class="meta-line" style="margin-top:5px;">
                    ${statusBadge(b.status)}
                    <span>·</span>
                    <span class="num">${b.availableCopies} of ${b.totalCopies} ${b.totalCopies === 1 ? "copy" : "copies"} available</span>
                  </div>
                  ${b.sourceType === "community" ? `<div class="muted-text" style="font-size:12px;margin-top:3px;">Options: ${escapeHtml(sharingLabel(b.sharingOptions))}</div>` : ""}
                </div>
              </div>
              <div class="catalogue-card-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-open-book="${b.id}">View Copies</button>
                ${b.availableCopies > 0 && !(b.sourceType === "community" && b.ownerId === state.user.id) && b.sharingOptions?.includes("borrow") ? `
                  <button type="button" class="btn btn-primary btn-sm" data-quick-borrow="${b.id}">Request Borrow</button>
                ` : ""}
                ${b.sourceType === "community" && b.exchangeable && b.availableCopies > 0 && b.ownerId !== state.user.id ? `
                  <button type="button" class="btn btn-ghost btn-sm" data-quick-exchange="${b.primaryCopyId}">Propose Swap</button>
                ` : ""}
              </div>
            </article>
          `).join("")}
        </div>
      `) : `
        <section class="panel empty-state">
          <h3>No books match your filters</h3>
          <p>Try clearing one of the filters or search by a different title, author, or ISBN.</p>
          <button type="button" class="btn btn-secondary" id="cat-empty-reset">Reset filters</button>
        </section>
      `}
    `;

    let debounceTimer;
    document.getElementById("cat-search").addEventListener("input", e => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        state.catalogueFilters.search = e.target.value;
        renderCurrentView();
      }, 280);
    });
    const bindSelect = (id, key) => {
      document.getElementById(id).addEventListener("change", e => {
        state.catalogueFilters[key] = e.target.value;
        renderCurrentView();
      });
    };
    bindSelect("cat-source", "source");
    bindSelect("cat-category", "category");
    bindSelect("cat-availability", "availability");
    bindSelect("cat-sharing", "sharing");

    const resetFilters = () => {
      state.catalogueFilters = { search: "", source: "", category: "", availability: "", sharing: "", condition: "", sort: "newest", layout: f.layout };
      document.getElementById("global-search-input").value = "";
      renderCurrentView();
    };
    document.getElementById("cat-reset-btn")?.addEventListener("click", resetFilters);
    document.getElementById("cat-empty-reset")?.addEventListener("click", resetFilters);
    document.getElementById("cat-add-book-btn")?.addEventListener("click", () => openAddBookModal());

    ctx.root.querySelectorAll("[data-cat-layout]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.catalogueFilters.layout = btn.dataset.catLayout;
        renderCurrentView();
      });
    });
    ctx.root.querySelectorAll("[data-open-book]").forEach(btn => {
      btn.addEventListener("click", () => openBookDetailModal(btn.dataset.openBook));
    });
    ctx.root.querySelectorAll("[data-quick-borrow]").forEach(btn => {
      btn.addEventListener("click", () => {
        const book = books.find(x => x.id === btn.dataset.quickBorrow);
        if (book) openBorrowRequestModal(book);
      });
    });
    ctx.root.querySelectorAll("[data-quick-exchange]").forEach(btn => {
      btn.addEventListener("click", () => openProposeExchangeModal(btn.dataset.quickExchange));
    });
  }

  // =========================================================================
  // 3. LIBRARIES & BOOK LOCATIONS (Privacy-Conscious Directory)
  // =========================================================================
  async function renderLocationsView(ctx) {
    const data = await api("/api/schools");
    const schools = data.schools || [];
    const hubs = data.communityHubs || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Libraries & Book Locations")}</h1>
          <p>Explore participating school libraries and neighborhood community shelves. Community members' exact street addresses are never displayed.</p>
        </div>
      </div>

      <section class="panel">
        <div class="section-header"><h2>Participating School Libraries (${schools.length})</h2></div>
        <div class="grid-2">
          ${schools.map(s => `
            <div class="catalogue-card">
              <div>
                <span class="source-tag">Participating School Library${s.isDemo ? " · Demo" : ""}</span>
                <h3 style="font-size:18px;margin-top:4px;">${escapeHtml(s.libraryName)}</h3>
                <div class="muted-text">${escapeHtml(s.name)}</div>
              </div>
              <div class="meta-line">
                <span><strong>Address:</strong> ${escapeHtml(s.address)}</span>
              </div>
              <div class="meta-line">
                <span><strong>Librarian:</strong> ${escapeHtml(s.adminName)}</span>
                <span>·</span>
                <span><strong>Contact:</strong> ${escapeHtml(s.contactEmail)}</span>
              </div>
              <div class="info-box">
                <strong class="num">${s.availableCopies} available / ${s.totalCopies} physical copies</strong> (${s.totalTitles} titles · ${s.studentCount} students)<br>
                Borrowing Rule: Up to ${s.borrowingRules?.maxLoanDays || 14} days · ${s.borrowingRules?.allowCommunityBorrowing ? "Open to community borrowing" : "Students only"}
              </div>
              <div class="catalogue-card-actions">
                <button type="button" class="btn btn-primary btn-sm" data-loc-school="${s.id}">Browse School Catalogue</button>
              </div>
            </div>
          `).join("") || `<p class="muted-text">No schools registered yet.</p>`}
        </div>
      </section>

      <section class="panel">
        <div class="section-header"><h2>Neighborhood Community Shelves (${hubs.length} Localities)</h2></div>
        <div class="grid-3">
          ${hubs.map(h => `
            <div class="catalogue-card">
              <div>
                <span class="source-tag community">Community Locality</span>
                <h3 style="margin-top:4px;">${escapeHtml(h.location)}</h3>
                <div class="muted-text num">${h.availableCopies} available / ${h.totalCopies} copies · ${h.memberCount} ${h.memberCount === 1 ? "member" : "members"}</div>
              </div>
              <div class="muted-text" style="font-size:12.5px;">
                <strong>Public Handover Spots:</strong><br>
                ${h.handoverSpots.length ? h.handoverSpots.map(escapeHtml).join(" · ") : "Agreed after request approval"}
              </div>
              <div class="catalogue-card-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-loc-area="${escapeHtml(h.locality || h.location)}">Browse Local Books</button>
              </div>
            </div>
          `).join("") || `<p class="muted-text">No community localities listed yet.</p>`}
        </div>
      </section>
    `;

    ctx.root.querySelectorAll("[data-loc-school]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.catalogueFilters.source = "school";
        state.catalogueFilters.search = "";
        navigate("catalogue");
      });
    });
    ctx.root.querySelectorAll("[data-loc-area]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.catalogueFilters.source = "community";
        state.catalogueFilters.search = btn.dataset.locArea;
        navigate("catalogue");
      });
    });
  }

  // =========================================================================
  // 4. MY BOOKS (Personal Community Shelf)
  // =========================================================================
  async function renderMyBooksView(ctx) {
    const data = await api("/api/copies?mine=true");
    const myCopies = data.copies || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("My Listed Books")}</h1>
          <p>Manage the physical books you own and share with neighbors. Books remain with you until an agreed handover takes place.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="mybooks-add-btn">+ List a Personal Book</button>
        </div>
      </div>

      <section class="panel">
        ${myCopies.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Copy ID</th><th>Book</th><th>Sharing Options</th><th>Location &amp; Handover</th><th>Current Holder</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${myCopies.map(c => `
                  <tr>
                    <td class="mono">${escapeHtml(c.copyCode)}</td>
                    <td><strong>${escapeHtml(c.bookTitle)}</strong><div class="muted-text">${escapeHtml(c.bookAuthor)} · ${escapeHtml(c.condition)}</div></td>
                    <td>${escapeHtml(sharingLabel(c.sharingOptions))}</td>
                    <td>${escapeHtml(c.generalLocation)}<div class="muted-text">${escapeHtml(c.preferredHandoverLocation)}</div></td>
                    <td>${escapeHtml(c.currentHolderName)}</td>
                    <td>${statusBadge(c.status, c.isOverdue)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-mycopy-edit="${c.id}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-mycopy-del="${c.id}">Remove</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">
            <h3>You haven't listed any personal books yet</h3>
            <p>Share books from your home shelf for borrowing, member-to-member exchange, or permanent donation.</p>
            <button type="button" class="btn btn-primary" id="mybooks-empty-add">+ List Your First Book</button>
          </div>
        `}
      </section>
    `;

    document.getElementById("mybooks-add-btn")?.addEventListener("click", () => openAddBookModal({ forceCommunity: true }));
    document.getElementById("mybooks-empty-add")?.addEventListener("click", () => openAddBookModal({ forceCommunity: true }));

    ctx.root.querySelectorAll("[data-mycopy-edit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const copy = myCopies.find(x => x.id === btn.dataset.mycopyEdit);
        if (copy) openEditCommunityCopyModal(copy);
      });
    });
    ctx.root.querySelectorAll("[data-mycopy-del]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Remove this book from your shelf?", "Books currently borrowed or in an active exchange cannot be removed.");
        if (!ok) return;
        try {
          await api(`/api/copies/${btn.dataset.mycopyDel}`, { method: "DELETE" });
          toast("Book removed from your listed shelf.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
  }

  function openEditCommunityCopyModal(copy) {
    const opts = copy.sharingOptions || ["borrow"];
    openModal(`Edit "${copy.bookTitle}"`, `
      <form id="edit-com-copy-form">
        <div class="field">
          <label>Condition</label>
          <select name="condition">
            ${["New", "Like New", "Good", "Fair"].map(c => `<option value="${c}" ${copy.condition === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Sharing Options</label>
          <div class="checkbox-row">
            <label class="checkbox-item"><input type="checkbox" name="share_borrow" ${opts.includes("borrow") ? "checked" : ""}> Borrowing</label>
            <label class="checkbox-item"><input type="checkbox" name="share_exchange" ${opts.includes("exchange") ? "checked" : ""}> Book Exchange</label>
            <label class="checkbox-item"><input type="checkbox" name="share_donate" ${opts.includes("donate") ? "checked" : ""}> Permanent Donation</label>
          </div>
        </div>
        <div class="field">
          <label>Preferred Public Handover Spot</label>
          <input name="preferredHandoverLocation" value="${escapeHtml(copy.preferredHandoverLocation || "")}" maxlength="120">
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `);
    document.getElementById("edit-com-copy-form").addEventListener("submit", async e => {
      e.preventDefault();
      const sharingOptions = [];
      if (e.target.querySelector('[name="share_borrow"]').checked) sharingOptions.push("borrow");
      if (e.target.querySelector('[name="share_exchange"]').checked) sharingOptions.push("exchange");
      if (e.target.querySelector('[name="share_donate"]').checked) sharingOptions.push("donate");
      try {
        await api(`/api/copies/${copy.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            condition: e.target.querySelector('[name="condition"]').value,
            sharingOptions: sharingOptions.length ? sharingOptions : ["borrow"],
            preferredHandoverLocation: e.target.querySelector('[name="preferredHandoverLocation"]').value
          })
        });
        closeModal();
        toast("Book listing updated.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  // =========================================================================
  // 5. BORROWING & RETURNS (My Loans + Incoming Requests on My Community Books)
  // =========================================================================
  async function renderBorrowingView(ctx) {
    const [myData, incData] = await Promise.all([
      api("/api/borrowings?scope=mine"),
      api("/api/borrowings?scope=incoming")
    ]);
    const myBorrows = myData.borrowings || [];
    const incoming = incData.borrowings || [];
    const tab = state.borrowingTab;

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Borrowing & Returns")}</h1>
          <p>Track books you borrowed, unlock private handover details after approval, and manage requests on books you own.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" data-bnav="catalogue">Browse Available Books</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented-control">
          <button type="button" class="seg-btn ${tab === "mine" ? "active" : ""}" data-btab="mine">My Borrowed &amp; Requested (${myBorrows.length})</button>
          <button type="button" class="seg-btn ${tab === "incoming" ? "active" : ""}" data-btab="incoming">Incoming Requests on My Books (${incoming.length})</button>
        </div>
      </div>

      <section class="panel" id="borrowing-panel"></section>
    `;

    const panel = document.getElementById("borrowing-panel");

    if (tab === "mine") {
      panel.innerHTML = myBorrows.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Book &amp; Copy</th><th>Owner / Library</th><th>Dates</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${myBorrows.map(br => `
                <tr>
                  <td>
                    <strong>${escapeHtml(br.bookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(br.copyCode)} · ${escapeHtml(br.generalLocation)}</div>
                    ${br.handoverInstructions ? `<div class="privacy-box"><strong>Handover Details Unlocked:</strong> ${escapeHtml(br.handoverInstructions)}${br.ownerContactHint ? ` · Contact: ${escapeHtml(br.ownerContactHint)}` : ""}</div>` : ""}
                  </td>
                  <td>
                    <span class="source-tag ${br.sourceType === "community" ? "community" : ""}">${br.sourceType === "school" ? "School Library" : "Community"}</span>
                    <div class="muted-text">${escapeHtml(br.ownerName)}</div>
                  </td>
                  <td class="num">
                    <div>${br.borrowedAt ? `Borrowed ${formatDate(br.borrowedAt)}` : `Requested ${formatDate(br.createdAt)}`}</div>
                    <div class="muted-text">${br.dueDate ? `Due ${formatDate(br.dueDate)}` : `${br.requestedDays}d requested`}</div>
                    ${br.returnedAt ? `<div class="muted-text">Returned ${formatDate(br.returnedAt)}</div>` : ""}
                  </td>
                  <td>
                    ${statusBadge(br.status, br.isOverdue)}
                    ${br.isOverdue ? `<div class="muted-text">${br.daysOverdue}d overdue</div>` : ""}
                  </td>
                  <td>
                    <div class="table-actions">
                      ${(br.status === "requested" || br.status === "approved") ? `<button type="button" class="btn btn-secondary btn-sm" data-cancel-bor="${br.id}">Cancel</button>` : ""}
                      ${br.status === "borrowed" ? `<button type="button" class="btn btn-primary btn-sm" data-init-return="${br.id}">Initiate Return</button>` : ""}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No borrowing requests yet</h3><p>Find an available book in the shared catalogue to request a loan.</p></div>`;
    } else {
      panel.innerHTML = incoming.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Copy &amp; Book</th><th>Borrower</th><th>Request / Dates</th><th>Status</th><th>Owner Actions</th></tr>
            </thead>
            <tbody>
              ${incoming.map(br => `
                <tr>
                  <td>
                    <strong>${escapeHtml(br.bookTitle)}</strong>
                    <div class="mono muted-text">${escapeHtml(br.copyCode)}</div>
                  </td>
                  <td>
                    <strong>${escapeHtml(br.borrowerName)}</strong>
                    <div class="muted-text">${escapeHtml(br.borrowerLocation || br.borrowerOrganization || "")}</div>
                    ${br.notes ? `<div class="muted-text">"${escapeHtml(br.notes)}"</div>` : ""}
                  </td>
                  <td class="num">
                    <div>${br.borrowedAt ? `Issued ${formatDate(br.borrowedAt)}` : `Requested ${formatDate(br.createdAt)}`}</div>
                    <div class="muted-text">${br.dueDate ? `Due ${formatDate(br.dueDate)}` : `${br.requestedDays} days`}</div>
                  </td>
                  <td>${statusBadge(br.status, br.isOverdue)}</td>
                  <td>
                    <div class="table-actions">
                      ${br.status === "requested" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-inc-issue="${br.id}">Approve &amp; Handover</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-inc-approve="${br.id}">Approve Only</button>
                        <button type="button" class="btn btn-danger btn-sm" data-inc-reject="${br.id}">Decline</button>
                      ` : ""}
                      ${br.status === "approved" ? `
                        <button type="button" class="btn btn-primary btn-sm" data-inc-handover="${br.id}">Confirm Handover</button>
                      ` : ""}
                      ${(br.status === "borrowed" || br.status === "return_requested") ? `
                        <button type="button" class="btn btn-success btn-sm" data-inc-return="${br.id}">Confirm Physical Return</button>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No incoming borrow requests</h3><p>When another member requests to borrow one of your listed books, you can approve it and confirm handover here.</p></div>`;
    }

    ctx.root.querySelectorAll("[data-btab]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.borrowingTab = btn.dataset.btab;
        renderCurrentView();
      });
    });
    ctx.root.querySelectorAll("[data-bnav]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.bnav)));

    panel.querySelectorAll("[data-cancel-bor]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Cancel this borrow request?", "You can request again later if the copy is available.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.cancelBor}/cancel`, { method: "PATCH", body: JSON.stringify({}) });
          toast("Borrowing request cancelled.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    panel.querySelectorAll("[data-init-return]").forEach(btn => {
      btn.addEventListener("click", () => {
        openModal("Initiate Book Return", `
          <form id="init-return-form">
            <div class="field">
              <label>Return Handover Note</label>
              <textarea name="returnNotes" placeholder="e.g. Ready to drop off at Vidya Jyoti Library Desk or meet at public handover spot tomorrow at 5 PM."></textarea>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
              <button type="submit" class="btn btn-primary">Send Return Request</button>
            </div>
          </form>
        `);
        document.getElementById("init-return-form").addEventListener("submit", async e => {
          e.preventDefault();
          try {
            await api(`/api/borrowings/${btn.dataset.initReturn}/return-request`, {
              method: "POST",
              body: JSON.stringify({ returnNotes: new FormData(e.target).get("returnNotes") })
            });
            closeModal();
            toast("Return request sent! Book becomes available once the owner/librarian confirms physical receipt.", "success");
            renderCurrentView();
          } catch (err) { toast(err.message, "error"); }
        });
      });
    });

    // Owner approval / handover / return confirmation handlers
    panel.querySelectorAll("[data-inc-issue]").forEach(btn => btn.addEventListener("click", () => openBorrowIssueModal(btn.dataset.incIssue, "approve_and_issue")));
    panel.querySelectorAll("[data-inc-handover]").forEach(btn => btn.addEventListener("click", () => openBorrowIssueModal(btn.dataset.incHandover, "issue")));
    panel.querySelectorAll("[data-inc-return]").forEach(btn => btn.addEventListener("click", () => openConfirmReturnModal(btn.dataset.incReturn)));
    panel.querySelectorAll("[data-inc-approve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/borrowings/${btn.dataset.incApprove}/approve`, { method: "PATCH", body: JSON.stringify({ action: "approve" }) });
          toast("Borrow request approved! Your handover details are now shared with the borrower.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
    panel.querySelectorAll("[data-inc-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Decline this borrow request?", "Your book copy will remain available.");
        if (!ok) return;
        try {
          await api(`/api/borrowings/${btn.dataset.incReject}/reject`, { method: "PATCH", body: JSON.stringify({}) });
          toast("Request declined.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
  }

  // =========================================================================
  // 6. DONATE A BOOK
  // =========================================================================
  async function renderDonationsView(ctx) {
    const [donData, schData] = await Promise.all([api("/api/donations"), api("/api/schools")]);
    const myDonations = (donData.donations || []).filter(d => d.donorId === state.user.id || state.user.role === "admin");
    const schools = schData.schools || [];

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Donate a Book")}</h1>
          <p>Give physical books a second home at a participating school library or within the community collection.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Submit a Book Donation</h2></div>
          <form id="donate-form">
            <div class="field">
              <label>Receiving Collection</label>
              <select name="targetCollection" id="don-target">
                <option value="school">${schools[0] ? `${escapeHtml(schools[0].libraryName)} (${escapeHtml(schools[0].name)})` : "Participating School Library"}</option>
                <option value="community">OpenShelf Community Collection</option>
              </select>
            </div>
            <div class="field">
              <label>Book Title</label>
              <input name="title" required maxlength="120" placeholder="e.g. The Design of Everyday Things">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>Author</label>
                <input name="author" required maxlength="100" placeholder="e.g. Don Norman">
              </div>
              <div class="field">
                <label>Category</label>
                <select name="category">
                  <option value="Fiction">Fiction</option>
                  <option value="Science & Technology">Science &amp; Technology</option>
                  <option value="Biography">Biography</option>
                  <option value="History">History</option>
                  <option value="Self-Development">Self-Development</option>
                  <option value="Education & Reference">Education &amp; Reference</option>
                </select>
              </div>
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>ISBN (optional)</label>
                <input name="isbn" maxlength="32" placeholder="10 or 13 digits">
              </div>
              <div class="field">
                <label>Physical Condition</label>
                <select name="condition">
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good" selected>Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label>Description</label>
              <textarea name="description" maxlength="600" placeholder="Brief summary or edition details..."></textarea>
            </div>
            <div class="field">
              <label>Drop-off / Handover Note</label>
              <input name="notes" maxlength="300" placeholder="e.g. Ready to drop off at the school desk this week">
            </div>
            <button type="submit" class="btn btn-primary">Submit Donation for Approval</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header"><h2>My Submitted Donations (${myDonations.length})</h2></div>
          ${myDonations.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Book</th><th>Collection</th><th>Status</th><th>Submitted</th></tr></thead>
                <tbody>
                  ${myDonations.map(d => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(d.title)}</strong>
                        <div class="muted-text">${escapeHtml(d.author)} · ${escapeHtml(d.condition)}</div>
                        ${d.reviewNotes ? `<div class="muted-text" style="font-size:12px;">Note: ${escapeHtml(d.reviewNotes)}</div>` : ""}
                      </td>
                      <td>${escapeHtml(d.libraryName)}</td>
                      <td>${statusBadge(d.status)}</td>
                      <td class="num muted-text">${formatDate(d.createdAt)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="empty-state"><h3>No donations submitted yet</h3><p>Approved donations are added to the catalogue only after physical custody is confirmed.</p></div>`}
        </section>
      </div>
    `;

    document.getElementById("donate-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api("/api/donations", {
          method: "POST",
          body: JSON.stringify({
            targetCollection: fd.get("targetCollection"),
            schoolId: schools[0]?.id || "",
            title: fd.get("title"),
            author: fd.get("author"),
            category: fd.get("category"),
            isbn: fd.get("isbn"),
            condition: fd.get("condition"),
            description: fd.get("description"),
            notes: fd.get("notes")
          })
        });
        toast("Donation submitted for administrator review!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  // =========================================================================
  // 7. MEMBER-TO-MEMBER BOOK EXCHANGE
  // =========================================================================
  async function renderExchangesView(ctx) {
    const [listData, exData] = await Promise.all([
      api("/api/exchanges/listings"),
      api("/api/exchanges")
    ]);
    const otherListings = listData.otherListings || [];
    const myListings = listData.myListings || [];
    const exchanges = exData.exchanges || [];
    const incoming = exchanges.filter(x => x.direction === "incoming");
    const outgoing = exchanges.filter(x => x.direction === "outgoing");
    const tab = state.exchangeTab;

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Member Book Exchange")}</h1>
          <p>Swap physical books directly with other community readers. Ownership updates automatically once both members confirm handover.</p>
        </div>
        <div class="page-head-actions">
          <button type="button" class="btn btn-primary" id="ex-list-book-btn">+ Offer a Book for Exchange</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented-control">
          <button type="button" class="seg-btn ${tab === "available" ? "active" : ""}" data-extab="available">Available to Swap (${otherListings.length})</button>
          <button type="button" class="seg-btn ${tab === "incoming" ? "active" : ""}" data-extab="incoming">Incoming Offers (${incoming.length})</button>
          <button type="button" class="seg-btn ${tab === "outgoing" ? "active" : ""}" data-extab="outgoing">Outgoing Proposals (${outgoing.length})</button>
          <button type="button" class="seg-btn ${tab === "mine" ? "active" : ""}" data-extab="mine">My Shelf (${myListings.length})</button>
        </div>
      </div>

      <section class="panel" id="exchange-body"></section>
    `;

    const body = document.getElementById("exchange-body");

    if (tab === "available") {
      body.innerHTML = otherListings.length ? `
        <div class="catalogue-grid">
          ${otherListings.map(c => `
            <article class="catalogue-card">
              <div class="catalogue-card-top">
                ${renderBookCover({ title: c.bookTitle, author: c.bookAuthor, category: c.bookCategory, coverTone: c.bookCoverTone }, "sm")}
                <div class="catalogue-card-body">
                  <span class="source-tag community">Community Swap</span>
                  <h3>${escapeHtml(c.bookTitle)}</h3>
                  <div class="muted-text">${escapeHtml(c.bookAuthor)} · ${escapeHtml(c.condition)}</div>
                  <div class="muted-text" style="margin-top:4px;">Owner: ${escapeHtml(c.ownerName)}</div>
                  <div class="muted-text">Location: ${escapeHtml(c.generalLocation)}</div>
                </div>
              </div>
              <div class="catalogue-card-actions">
                <button type="button" class="btn btn-primary btn-sm" data-propose-swap="${c.id}">Propose Exchange</button>
                <button type="button" class="btn btn-secondary btn-sm" data-open-book="${c.bookId}">Details</button>
              </div>
            </article>
          `).join("")}
        </div>
      ` : `<div class="empty-state"><h3>No community books available for swap right now</h3></div>`;
    } else if (tab === "incoming" || tab === "outgoing") {
      const rows = tab === "incoming" ? incoming : outgoing;
      body.innerHTML = rows.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Swap Pair</th><th>Members &amp; Location</th><th>Status &amp; Handover</th><th>Actions</th></tr></thead>
            <tbody>
              ${rows.map(ex => {
                const iConfirmed = ex.direction === "outgoing" ? ex.requesterConfirmed : ex.ownerConfirmed;
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(ex.offeredBookTitle)}</strong> <span class="muted-text">↔</span> <strong>${escapeHtml(ex.targetBookTitle)}</strong>
                      <div class="mono muted-text">${escapeHtml(ex.offeredCopyCode)} ↔ ${escapeHtml(ex.targetCopyCode)}</div>
                      ${ex.message ? `<div class="muted-text">"${escapeHtml(ex.message)}"</div>` : ""}
                      ${ex.handoverInstructions ? `<div class="privacy-box"><strong>Handover Details Unlocked:</strong> ${escapeHtml(ex.handoverInstructions)}${ex.counterpartyContact ? ` · Contact: ${escapeHtml(ex.counterpartyContact)}` : ""}</div>` : ""}
                    </td>
                    <td>
                      <div>${escapeHtml(ex.requesterName)} (${escapeHtml(ex.requesterLocation)})</div>
                      <div class="muted-text">↔ ${escapeHtml(ex.ownerName)} (${escapeHtml(ex.ownerLocation)})</div>
                    </td>
                    <td>
                      ${statusBadge(ex.status)}
                      ${ex.status === "accepted" ? `<div class="muted-text" style="font-size:12px;">${ex.requesterConfirmed ? "Requester ✓" : "Requester pending"} · ${ex.ownerConfirmed ? "Owner ✓" : "Owner pending"}</div>` : ""}
                    </td>
                    <td>
                      <div class="table-actions">
                        ${ex.status === "requested" && ex.direction === "incoming" ? `
                          <button type="button" class="btn btn-primary btn-sm" data-ex-accept="${ex.id}">Accept</button>
                          <button type="button" class="btn btn-danger btn-sm" data-ex-reject="${ex.id}">Decline</button>
                        ` : ""}
                        ${ex.status === "requested" && ex.direction === "outgoing" ? `
                          <button type="button" class="btn btn-secondary btn-sm" data-ex-cancel="${ex.id}">Cancel</button>
                        ` : ""}
                        ${ex.status === "accepted" && !iConfirmed ? `
                          <button type="button" class="btn btn-success btn-sm" data-ex-complete="${ex.id}">Confirm Handover</button>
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
      ` : `<div class="empty-state"><h3>No ${tab} exchange proposals yet</h3></div>`;
    } else {
      body.innerHTML = myListings.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Copy ID</th><th>Book</th><th>Condition</th><th>Exchange Status</th><th>Availability</th><th>Action</th></tr></thead>
            <tbody>
              ${myListings.map(c => `
                <tr>
                  <td class="mono">${escapeHtml(c.copyCode)}</td>
                  <td><strong>${escapeHtml(c.bookTitle)}</strong><div class="muted-text">${escapeHtml(c.bookAuthor)}</div></td>
                  <td>${escapeHtml(c.condition)}</td>
                  <td>${c.exchangeable ? "Listed for Swap" : "Borrow Only"}</td>
                  <td>${statusBadge(c.status)}</td>
                  <td>
                    <button type="button" class="btn btn-secondary btn-sm" data-toggle-ex="${c.id}" data-next-ex="${!c.exchangeable}">
                      ${c.exchangeable ? "Disable Swap" : "Enable Swap"}
                    </button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>You have no personal books listed yet</h3><p>Add a book you own so you can propose swaps with other readers.</p></div>`;
    }

    document.getElementById("ex-list-book-btn").addEventListener("click", () => openAddBookModal({ forceCommunity: true, defaultExchange: true }));
    ctx.root.querySelectorAll("[data-extab]").forEach(btn => {
      btn.addEventListener("click", () => { state.exchangeTab = btn.dataset.extab; renderCurrentView(); });
    });
    body.querySelectorAll("[data-open-book]").forEach(btn => btn.addEventListener("click", () => openBookDetailModal(btn.dataset.openBook)));
    body.querySelectorAll("[data-propose-swap]").forEach(btn => btn.addEventListener("click", () => openProposeExchangeModal(btn.dataset.proposeSwap)));

    body.querySelectorAll("[data-ex-accept]").forEach(btn => {
      btn.addEventListener("click", () => {
        openModal("Accept Book Exchange & Share Handover Plan", `
          <form id="accept-ex-form">
            <div class="field">
              <label>Public Handover Instructions (shared privately with swap partner)</label>
              <textarea name="handoverInstructions" required placeholder="e.g. Meet at ${escapeHtml(state.user.preferredHandoverLocation || "local public park or library courtyard")} on Saturday at 11 AM."></textarea>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
              <button type="submit" class="btn btn-primary">Accept Exchange</button>
            </div>
          </form>
        `);
        document.getElementById("accept-ex-form").addEventListener("submit", async e => {
          e.preventDefault();
          try {
            await api(`/api/exchanges/${btn.dataset.exAccept}/respond`, {
              method: "PATCH",
              body: JSON.stringify({
                action: "accept",
                handoverInstructions: new FormData(e.target).get("handoverInstructions")
              })
            });
            closeModal();
            toast("Exchange accepted! Both copies are locked pending physical handover.", "success");
            renderCurrentView();
          } catch (err) { toast(err.message, "error"); }
        });
      });
    });

    body.querySelectorAll("[data-ex-reject]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Decline this exchange proposal?", "Both books will remain available.");
        if (!ok) return;
        try {
          await api(`/api/exchanges/${btn.dataset.exReject}/respond`, { method: "PATCH", body: JSON.stringify({ action: "reject" }) });
          toast("Exchange proposal declined.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });

    body.querySelectorAll("[data-ex-cancel]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Cancel your exchange proposal?", "Your book will remain available on your shelf.");
        if (!ok) return;
        try {
          await api(`/api/exchanges/${btn.dataset.exCancel}/cancel`, { method: "PATCH", body: JSON.stringify({}) });
          toast("Exchange proposal cancelled.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });

    body.querySelectorAll("[data-ex-complete]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ok = await confirmDialog("Confirm physical book handover?", "Once both members confirm handover, ownership of both copies swaps automatically.");
        if (!ok) return;
        try {
          const res = await api(`/api/exchanges/${btn.dataset.exComplete}/complete`, { method: "PATCH", body: JSON.stringify({}) });
          toast(res.message || "Handover confirmed!", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });

    body.querySelectorAll("[data-toggle-ex]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/copies/${btn.dataset.toggleEx}`, {
            method: "PATCH",
            body: JSON.stringify({ exchangeable: btn.dataset.nextEx === "true" })
          });
          toast("Book exchange preference updated.", "success");
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    });
  }

  // =========================================================================
  // 8. PROFILE, PRIVACY SETTINGS & PERSONAL ACTIVITY
  // =========================================================================
  async function renderProfileView(ctx) {
    const data = await api("/api/profile");
    const u = data.user;
    const sum = data.summary;
    const hist = data.history;

    ctx.root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>${kineticText("Profile & Activity")}</h1>
          <p>${escapeHtml(roleLabel(u.role))}${u.studentCode ? ` · Student ID ${escapeHtml(u.studentCode)}` : ""}${u.isDemo ? " · Fictional Demo Account" : ""}</p>
        </div>
      </div>

      <section class="kpi-strip">
        <div class="kpi-card"><div class="kpi-label">Books Listed</div><div class="kpi-value">${sum.booksListed}</div></div>
        <div class="kpi-card"><div class="kpi-label">Active Loans</div><div class="kpi-value">${sum.activeLoans}</div></div>
        <div class="kpi-card"><div class="kpi-label">Approved Donations</div><div class="kpi-value">${sum.approvedDonations}</div></div>
        <div class="kpi-card"><div class="kpi-label">Completed Swaps</div><div class="kpi-value">${sum.completedExchanges}</div></div>
      </section>

      <div class="grid-2">
        <section class="panel">
          <div class="section-header"><h2>Location &amp; Handover Privacy Settings</h2></div>
          <form id="profile-form">
            <div class="field">
              <label>Full Name</label>
              <input name="name" value="${escapeHtml(u.name)}" required maxlength="60">
            </div>
            <div class="field-row-2">
              <div class="field">
                <label>City / Town</label>
                <input name="city" value="${escapeHtml(u.city || "")}" maxlength="60" placeholder="e.g. Bengaluru">
              </div>
              <div class="field">
                <label>General Locality / Area</label>
                <input name="locality" value="${escapeHtml(u.locality || "")}" maxlength="80" placeholder="e.g. Vidyanagar">
              </div>
            </div>
            <div class="field">
              <label>Preferred Public Handover Location</label>
              <input name="preferredHandoverLocation" value="${escapeHtml(u.preferredHandoverLocation || "")}" maxlength="120" placeholder="e.g. Neighborhood park gate or library entrance">
              <span class="field-help">Exact residential addresses are never requested or shown publicly.</span>
            </div>
            <div class="field">
              <label>Optional Contact Hint (shared only after request approval)</label>
              <input name="phone" value="${escapeHtml(u.phone || "")}" maxlength="30" placeholder="Optional phone or contact note">
            </div>
            <div class="field">
              <label>Reader Bio</label>
              <textarea name="bio" maxlength="260">${escapeHtml(u.bio || "")}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Save Profile</button>
          </form>
        </section>

        <section class="panel">
          <div class="section-header"><h2>My Activity Timeline</h2></div>
          ${hist.activity.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>When</th><th>Activity</th></tr></thead>
                <tbody>
                  ${hist.activity.map(a => `
                    <tr>
                      <td class="num muted-text" style="white-space:nowrap;">${formatDate(a.createdAt)}</td>
                      <td>${escapeHtml(a.summary)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="empty-state"><p>Your recent library actions will appear here.</p></div>`}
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
            phone: fd.get("phone"),
            bio: fd.get("bio")
          })
        });
        state.user = res.user;
        els.userNameLabel.textContent = res.user.name;
        els.userAvatar.textContent = initials(res.user.name);
        toast("Profile and locality preferences saved.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  // =========================================================================
  // SHARED MODALS (Book Details + Physical Copies, Add Book, Borrow, Return, Exchange)
  // =========================================================================
  async function openBookDetailModal(bookId) {
    try {
      const data = await api(`/api/books/${bookId}`);
      const b = data.book;
      const copies = b.copies || [];
      const canAddSchoolCopy = b.sourceType === "school" && (state.user.role === "admin" || (state.user.role === "school_admin" && state.user.schoolId === b.schoolId));

      openModal(b.title, `
        <div class="book-detail-hero">
          ${renderBookCover(b, "lg")}
          <div class="book-detail-meta">
            <span class="source-tag ${b.sourceType === "community" ? "community" : ""}">${b.sourceType === "school" ? "School Library Book" : "Community Member Book"}</span>
            <h3>${escapeHtml(b.title)}</h3>
            <p class="muted-text">by <strong>${escapeHtml(b.author)}</strong> · ${escapeHtml(b.category)}${b.publishedYear ? ` · ${b.publishedYear}` : ""}${b.pages ? ` · ${b.pages} pages` : ""}</p>
            ${b.isbn ? `<p class="mono muted-text" style="margin-top:4px;">ISBN ${escapeHtml(b.isbn)}</p>` : ""}
            <p class="book-detail-desc">${escapeHtml(b.description || "No description provided.")}</p>
            <div class="info-box" style="margin-top:12px;">
              <strong>${b.sourceType === "school" ? "Holding Library:" : "General Location:"}</strong> ${escapeHtml(b.sourceType === "school" ? b.holdingLibrary : b.generalLocation)}<br>
              ${b.sourceType === "community" ? `<strong>Preferred Public Handover:</strong> ${escapeHtml(b.preferredHandoverLocation)}<br><strong>Sharing Options:</strong> ${escapeHtml(sharingLabel(b.sharingOptions))}` : `<strong>Borrowing Policy:</strong> Up to ${data.schoolRules?.maxLoanDays || 14} days · Collect at library desk`}
            </div>
          </div>
        </div>

        <div class="section-header" style="margin-bottom:10px;">
          <h3 style="font-size:15.5px;">Physical Copies (${b.availableCopies} available of ${b.totalCopies})</h3>
          ${canAddSchoolCopy ? `<button type="button" class="btn btn-secondary btn-sm" id="detail-add-copy-btn">+ Add Copy</button>` : ""}
        </div>

        <div class="copy-row-list">
          ${copies.map(c => {
            const isOwnCommunity = c.ownerType === "community" && c.ownerId === state.user.id;
            const canBorrow = c.status === "available" && !isOwnCommunity && c.sharingOptions?.includes("borrow");
            const canSwap = c.status === "available" && !isOwnCommunity && c.ownerType === "community" && c.exchangeable;
            return `
              <div class="copy-row-card">
                <div>
                  <div class="meta-line">
                    <span class="mono"><strong>${escapeHtml(c.copyCode)}</strong></span>
                    <span>·</span>
                    ${statusBadge(c.status, c.isOverdue)}
                    <span>·</span>
                    <span>${escapeHtml(c.condition)}</span>
                  </div>
                  <div class="muted-text" style="margin-top:3px;">
                    ${escapeHtml(c.ownerType === "school" ? (c.shelfLocation || "Library Shelf") : c.generalLocation)} · Holder: ${escapeHtml(c.currentHolderName)}
                  </div>
                </div>
                <div class="table-actions">
                  ${canBorrow ? `<button type="button" class="btn btn-primary btn-sm" data-modal-borrow-copy="${c.id}">Borrow Copy</button>` : ""}
                  ${canSwap ? `<button type="button" class="btn btn-secondary btn-sm" data-modal-swap-copy="${c.id}">Propose Swap</button>` : ""}
                  ${isOwnCommunity ? `<span class="muted-text">Your copy</span>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `);

      document.getElementById("detail-add-copy-btn")?.addEventListener("click", () => {
        window.OpenShelfSchoolViews.openAddCopyModal(getViewContext(), b.id, b.title);
      });
      els.modalBody.querySelectorAll("[data-modal-borrow-copy]").forEach(btn => {
        btn.addEventListener("click", () => {
          const copy = copies.find(x => x.id === btn.dataset.modalBorrowCopy);
          openBorrowRequestModal(b, copy);
        });
      });
      els.modalBody.querySelectorAll("[data-modal-swap-copy]").forEach(btn => {
        btn.addEventListener("click", () => openProposeExchangeModal(btn.dataset.modalSwapCopy));
      });
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function openAddBookModal(opts = {}) {
    const canAddSchool = (state.user.role === "school_admin" || state.user.role === "admin") && !opts.forceCommunity;
    const isSchoolDefault = Boolean(opts.forceSchool || state.user.role === "school_admin");
    const schools = state.schoolsCache.length ? state.schoolsCache : ((await api("/api/schools")).schools || []);
    state.schoolsCache = schools;

    openModal(isSchoolDefault ? "Catalogue School Library Book" : "List a Book on OpenShelf", `
      <form id="add-book-form">
        ${canAddSchool ? `
          <div class="field">
            <label>Book Source</label>
            <select name="sourceType" id="add-book-source">
              <option value="school" ${isSchoolDefault ? "selected" : ""}>School Library (${escapeHtml(schools[0]?.libraryName || "School")})</option>
              <option value="community" ${!isSchoolDefault ? "selected" : ""}>Personal Community Shelf</option>
            </select>
          </div>
        ` : `<input type="hidden" name="sourceType" value="community">`}

        <div class="field">
          <label>Book Title</label>
          <input name="title" required maxlength="120" placeholder="e.g. Wings of Fire">
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>Author</label>
            <input name="author" required maxlength="100" placeholder="Author name">
          </div>
          <div class="field">
            <label>Category</label>
            <select name="category">
              <option value="Fiction">Fiction</option>
              <option value="Science & Technology">Science &amp; Technology</option>
              <option value="Biography">Biography</option>
              <option value="History">History</option>
              <option value="Self-Development">Self-Development</option>
              <option value="Education & Reference">Education &amp; Reference</option>
            </select>
          </div>
        </div>
        <div class="field-row-2">
          <div class="field">
            <label>ISBN (optional)</label>
            <input name="isbn" maxlength="32" placeholder="10 or 13 digits">
          </div>
          <div class="field">
            <label>Condition</label>
            <select name="condition">
              <option value="New">New</option>
              <option value="Like New">Like New</option>
              <option value="Good" selected>Good</option>
              <option value="Fair">Fair</option>
            </select>
          </div>
        </div>

        <div id="school-book-extra" class="${isSchoolDefault ? "" : "hidden"}">
          <div class="field-row-2">
            <div class="field">
              <label>Number of Physical Copies</label>
              <input name="copyCount" type="number" min="1" max="10" value="2">
            </div>
            <div class="field">
              <label>Shelf / Section Location</label>
              <input name="shelfLocation" maxlength="80" placeholder="e.g. Section A · Shelf 2">
            </div>
          </div>
        </div>

        <div id="community-book-extra" class="${isSchoolDefault ? "hidden" : ""}">
          <div class="field">
            <label>Sharing Preferences</label>
            <div class="checkbox-row">
              <label class="checkbox-item"><input type="checkbox" name="share_borrow" checked> Borrowing</label>
              <label class="checkbox-item"><input type="checkbox" name="share_exchange" ${opts.defaultExchange ? "checked" : ""}> Book Exchange</label>
              <label class="checkbox-item"><input type="checkbox" name="share_donate"> Permanent Donation</label>
            </div>
          </div>
          <div class="field">
            <label>Preferred Public Handover Spot</label>
            <input name="preferredHandoverLocation" value="${escapeHtml(state.user.preferredHandoverLocation || "")}" maxlength="120" placeholder="e.g. Local park gate or metro plaza">
          </div>
        </div>

        <div class="field">
          <label>Short Description</label>
          <textarea name="description" maxlength="600" placeholder="What makes this book worth reading?"></textarea>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Book</button>
        </div>
      </form>
    `);

    const sourceSelect = document.getElementById("add-book-source");
    if (sourceSelect) {
      sourceSelect.addEventListener("change", () => {
        const isSch = sourceSelect.value === "school";
        document.getElementById("school-book-extra").classList.toggle("hidden", !isSch);
        document.getElementById("community-book-extra").classList.toggle("hidden", isSch);
      });
    }

    document.getElementById("add-book-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const src = fd.get("sourceType");
      const sharingOptions = [];
      if (e.target.querySelector('[name="share_borrow"]')?.checked) sharingOptions.push("borrow");
      if (e.target.querySelector('[name="share_exchange"]')?.checked) sharingOptions.push("exchange");
      if (e.target.querySelector('[name="share_donate"]')?.checked) sharingOptions.push("donate");

      try {
        await api("/api/books", {
          method: "POST",
          body: JSON.stringify({
            sourceType: src,
            schoolId: opts.schoolId || schools[0]?.id || "",
            title: fd.get("title"),
            author: fd.get("author"),
            category: fd.get("category"),
            isbn: fd.get("isbn"),
            condition: fd.get("condition"),
            copyCount: Number(fd.get("copyCount") || 1),
            shelfLocation: fd.get("shelfLocation"),
            sharingOptions: sharingOptions.length ? sharingOptions : ["borrow"],
            preferredHandoverLocation: fd.get("preferredHandoverLocation"),
            description: fd.get("description")
          })
        });
        closeModal();
        toast("Book added to the OpenShelf catalogue!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openBorrowRequestModal(book, specificCopy = null) {
    const targetCopy = specificCopy || (book.copies || []).find(c => c.status === "available");
    openModal(`Request to Borrow — ${book.title}`, `
      <form id="borrow-req-form">
        <div class="info-box" style="margin-bottom:14px;">
          <strong>Copy ID:</strong> <span class="mono">${escapeHtml(targetCopy?.copyCode || book.primaryCopyCode || "Available Copy")}</span><br>
          <strong>Location:</strong> ${escapeHtml(book.sourceType === "school" ? book.holdingLibrary : book.generalLocation)}<br>
          Exact public handover instructions will unlock once ${book.sourceType === "school" ? "the school librarian" : "the book owner"} approves your request.
        </div>
        <div class="field">
          <label>Requested Loan Duration (days)</label>
          <input name="requestedDays" type="number" min="3" max="30" value="14">
        </div>
        <div class="field">
          <label>Message to ${book.sourceType === "school" ? "School Librarian" : "Book Owner"} (optional)</label>
          <textarea name="notes" maxlength="300" placeholder="Share when you can pick up the book..."></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Submit Borrow Request</button>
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
            bookId: book.id,
            copyId: targetCopy?.id || "",
            requestedDays: Number(fd.get("requestedDays") || 14),
            notes: fd.get("notes")
          })
        });
        closeModal();
        toast("Borrowing request submitted!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openBorrowIssueModal(borrowingId, action = "approve_and_issue") {
    const today = new Date().toISOString().slice(0, 10);
    const dueDefault = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    openModal(action === "issue" ? "Confirm Physical Handover" : "Approve & Confirm Handover", `
      <form id="issue-bor-form">
        <div class="field-row-2">
          <div class="field">
            <label>Borrow / Handover Date</label>
            <input name="borrowDate" type="date" value="${today}" required>
          </div>
          <div class="field">
            <label>Due Date</label>
            <input name="dueDate" type="date" value="${dueDefault}" required>
          </div>
        </div>
        <div class="field">
          <label>Handover Instructions / Note (shared with borrower)</label>
          <textarea name="handoverInstructions" placeholder="e.g. Handed over at Vidya Jyoti Desk or public handover location."></textarea>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Confirm Handover &amp; Issue</button>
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
            borrowDate: fd.get("borrowDate"),
            dueDate: fd.get("dueDate"),
            handoverInstructions: fd.get("handoverInstructions")
          })
        });
        closeModal();
        toast("Physical handover confirmed! Copy marked as Borrowed.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openConfirmReturnModal(borrowingId) {
    openModal("Confirm Physical Book Return", `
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
          <label>Confirmation Notes (optional)</label>
          <input name="adminNotes" maxlength="300" placeholder="e.g. Received in great shape at circulation desk">
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-success">Confirm Return &amp; Restore Availability</button>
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
        toast("Return confirmed! Physical copy is available again.", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function openDonationCatalogueModal(donationId) {
    openModal("Confirm Custody & Add Donation to Catalogue", `
      <form id="don-cat-form">
        <div class="field">
          <label class="checkbox-item">
            <input type="checkbox" name="custodyConfirmed" checked required>
            I confirm physical custody / holding location of this donated book.
          </label>
        </div>
        <div class="field">
          <label>Assigned Shelf / Section Location</label>
          <input name="shelfLocation" maxlength="80" placeholder="e.g. Section B · Shelf 3" required>
        </div>
        <div class="field">
          <label>Review Note (optional)</label>
          <input name="reviewNotes" maxlength="300" placeholder="e.g. Received in Like New condition and barcoded.">
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Add to Catalogue</button>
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
            custodyConfirmed: e.target.querySelector('[name="custodyConfirmed"]').checked,
            shelfLocation: fd.get("shelfLocation"),
            reviewNotes: fd.get("reviewNotes")
          })
        });
        closeModal();
        toast("Donation verified and added as a new physical copy!", "success");
        renderCurrentView();
      } catch (err) { toast(err.message, "error"); }
    });
  }

  async function openProposeExchangeModal(targetCopyId) {
    try {
      const data = await api("/api/exchanges/listings");
      const myAvailable = (data.myListings || []).filter(c => c.status === "available");
      if (!myAvailable.length) {
        toast("List at least one available personal book in My Books before proposing an exchange.", "error");
        return;
      }

      openModal("Propose Member Book Exchange", `
        <form id="propose-ex-form">
          <div class="field">
            <label>Select Your Book to Offer in Return</label>
            <select name="offeredCopyId" required>
              ${myAvailable.map(c => `<option value="${c.id}">${escapeHtml(c.bookTitle)} (${escapeHtml(c.copyCode)} · ${escapeHtml(c.condition)})</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Message to Book Owner (optional)</label>
            <textarea name="message" maxlength="300" placeholder="Suggest a convenient public handover area or weekend time..."></textarea>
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
          renderCurrentView();
        } catch (err) { toast(err.message, "error"); }
      });
    } catch (err) {
      toast(err.message, "error");
    }
  }

  // =========================================================================
  // GLOBAL EVENT BINDING & BOOTSTRAP
  // =========================================================================
  function bindGlobalEvents() {
    document.querySelectorAll("[data-auth-switch]").forEach(btn => {
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authSwitch));
    });

    // 1-click Launch Live Demo button straight into the Booker-style OpenShelf Discover workspace
    document.getElementById("hero-instant-demo-btn")?.addEventListener("click", async () => {
      try {
        const data = await api("/api/auth/demo-accounts");
        const accounts = data.demoAccounts || [];
        const starter = accounts.find(a => a.role === "member") || accounts[0];
        if (!starter) {
          switchAuthTab("demo");
          return;
        }
        const res = await api("/api/auth/demo-login", {
          method: "POST",
          body: JSON.stringify({ userId: starter.id })
        });
        setSessionToken(res.sessionToken);
        enterApp(res.user);
        toast(`Entered Live Demo as ${res.user.name}. Use "Switch Demo Role" anytime!`, "success");
      } catch (err) {
        switchAuthTab("demo");
        setAuthMessage(err.message, "error");
      }
    });

    const regType = document.getElementById("reg-type");
    regType.addEventListener("change", () => {
      const isSchool = regType.value === "school";
      document.getElementById("reg-school-fields").classList.toggle("hidden", !isSchool);
      document.getElementById("reg-handover-field").classList.toggle("hidden", isSchool);
    });

    document.getElementById("login-form").addEventListener("submit", async e => {
      e.preventDefault();
      setAuthMessage("");
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/login", {
          method: "POST",
          body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") })
        });
        setSessionToken(res.sessionToken);
        enterApp(res.user);
      } catch (err) { setAuthMessage(err.message, "error"); }
    });

    document.getElementById("register-form").addEventListener("submit", async e => {
      e.preventDefault();
      setAuthMessage("");
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/register", {
          method: "POST",
          body: JSON.stringify({
            membershipType: fd.get("membershipType"),
            name: fd.get("name"),
            organizationName: fd.get("organizationName"),
            libraryName: fd.get("libraryName"),
            schoolAddress: fd.get("schoolAddress"),
            city: fd.get("city"),
            locality: fd.get("locality"),
            preferredHandoverLocation: fd.get("preferredHandoverLocation"),
            email: fd.get("email"),
            password: fd.get("password")
          })
        });
        setSessionToken(res.sessionToken);
        enterApp(res.user);
        toast("Welcome to OpenShelf!", "success");
      } catch (err) { setAuthMessage(err.message, "error"); }
    });

    document.getElementById("admin-setup-form").addEventListener("submit", async e => {
      e.preventDefault();
      setAuthMessage("");
      const fd = new FormData(e.target);
      try {
        const res = await api("/api/auth/setup-admin", {
          method: "POST",
          body: JSON.stringify({
            name: fd.get("name"),
            organizationName: fd.get("organizationName"),
            email: fd.get("email"),
            password: fd.get("password")
          })
        });
        state.needsAdminSetup = false;
        setSessionToken(res.sessionToken);
        enterApp(res.user);
        toast("Platform Administrator account initialized!", "success");
      } catch (err) { setAuthMessage(err.message, "error"); }
    });

    document.querySelectorAll("[data-nav]").forEach(btn => {
      btn.addEventListener("click", e => {
        e.preventDefault();
        navigate(btn.dataset.nav);
      });
    });

    // Sidebar "Book Collections" quick category shortcuts (just like the mockup!)
    document.querySelectorAll("[data-category-jump]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.catalogueFilters.category = btn.dataset.categoryJump;
        state.catalogueFilters.search = "";
        navigate("catalogue");
      });
    });

    // Global rounded top search bar
    document.getElementById("global-search-form").addEventListener("submit", e => {
      e.preventDefault();
      state.catalogueFilters.search = document.getElementById("global-search-input").value.trim();
      navigate("catalogue");
    });

    document.getElementById("topbar-quick-add").addEventListener("click", () => openAddBookModal());

    // Notifications popover
    els.notifBtn.addEventListener("click", e => {
      e.stopPropagation();
      els.notifPopover.classList.toggle("hidden");
    });
    document.getElementById("mark-notifs-read").addEventListener("click", async () => {
      try {
        await api("/api/notifications/read-all", { method: "PATCH", body: JSON.stringify({}) });
        refreshNotifications();
      } catch { /* ignore */ }
    });
    document.addEventListener("click", e => {
      if (!els.notifPopover.contains(e.target) && !els.notifBtn.contains(e.target)) {
        els.notifPopover.classList.add("hidden");
      }
    });

    // Mobile sidebar controls
    document.getElementById("sidebar-open").addEventListener("click", () => {
      els.sidebar.classList.add("open");
      els.sidebarBackdrop.classList.remove("hidden");
    });
    document.getElementById("sidebar-close").addEventListener("click", closeSidebarMobile);
    els.sidebarBackdrop.addEventListener("click", closeSidebarMobile);

    // Modal closing
    document.getElementById("modal-close").addEventListener("click", closeModal);
    els.modalOverlay.addEventListener("click", e => {
      if (e.target === els.modalOverlay) closeModal();
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") closeModal();
      if (e.key === "/" && state.user && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        document.getElementById("global-search-input")?.focus();
      }
    });

    // Quick Demo Role Switcher Modal (1-click switching during live demonstrations)
    async function openQuickDemoSwitcherModal() {
      try {
        const data = await api("/api/auth/demo-accounts");
        const list = data.demoAccounts || [];
        const demoPassword = data.demoPassword || "";
        const demoNote = data.demoNote || "For demonstration only — fictional test credentials.";

        const credsHtml = demoPassword ? `
          <div class="demo-creds-box" style="margin-bottom:12px;">
            <div class="demo-creds-head">
              <span class="demo-creds-badge">Demo-Only Test Password</span>
              <code class="demo-password-code">${escapeHtml(demoPassword)}</code>
            </div>
            <p class="demo-creds-disclaimer">${escapeHtml(demoNote)}</p>
          </div>
        ` : "";

        const renderGroup = (title, items) => items.length ? `
          <div class="demo-group-label">${title}</div>
          ${items.map(acc => `
            <button type="button" class="demo-account-btn" data-quick-demo-id="${escapeHtml(acc.id)}">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="author-avatar ${avatarTone(acc.name)}" style="width:34px;height:34px;font-size:12px;flex-shrink:0;">${initials(acc.name)}</span>
                <div style="min-width:0;">
                  <strong>${escapeHtml(acc.name)}${state.user?.id === acc.id ? " (Current)" : ""}</strong>
                  <span>${escapeHtml(acc.label)}</span>
                  <code class="demo-email-chip">${escapeHtml(acc.email)}</code>
                </div>
              </div>
              <span class="demo-account-action">${state.user?.id === acc.id ? "Active" : "Switch →"}</span>
            </button>
          `).join("")}
        ` : "";

        openModal("Switch Demonstration Account", `
          <p class="muted-text" style="margin-bottom:10px;">Jump instantly between the School Librarian, 5 Community Members, and Student accounts without signing out.</p>
          ${credsHtml}
          <div class="demo-account-list">
            ${renderGroup("School Librarian (50 Copies)", list.filter(a => a.role === "school_admin"))}
            ${renderGroup("Community Members", list.filter(a => a.role === "member"))}
            ${renderGroup("School Students", list.filter(a => a.role === "student"))}
          </div>
        `);

        els.modalBody.querySelectorAll("[data-quick-demo-id]").forEach(btn => {
          btn.addEventListener("click", async () => {
            try {
              const res = await api("/api/auth/demo-login", {
                method: "POST",
                body: JSON.stringify({ userId: btn.dataset.quickDemoId })
              });
              closeModal();
              setSessionToken(res.sessionToken);
              enterApp(res.user);
              toast(`Switched to demo account: ${res.user.name}`, "success");
            } catch (err) { toast(err.message, "error"); }
          });
        });
      } catch (err) {
        toast(err.message, "error");
      }
    }

    // Logout & Switch Demo Account
    const performLogout = async (openDemoAfter = false) => {
      try { await api("/api/logout", { method: "POST", body: JSON.stringify({}) }); } catch { /* ignore */ }
      setSessionToken(null);
      state.user = null;
      showAuthShell();
      if (openDemoAfter) switchAuthTab("demo");
    };
    document.getElementById("logout-btn").addEventListener("click", () => performLogout(false));
    document.getElementById("switch-demo-btn").addEventListener("click", () => performLogout(true));
    document.getElementById("quick-switch-demo-btn")?.addEventListener("click", openQuickDemoSwitcherModal);
  }

  async function bootstrap() {
    hydrateStaticKineticText();
    bindGlobalEvents();
    try {
      const me = await api("/api/me");
      state.needsAdminSetup = Boolean(me.needsAdminSetup);
      if (me.user) {
        enterApp(me.user);
      } else {
        showAuthShell();
      }
    } catch {
      showAuthShell();
    }
  }

  bootstrap();
})();
