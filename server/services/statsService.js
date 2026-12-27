const { readCollection } = require("../dataStore");
const { isBorrowingActive, isBorrowingOverdue, getDaysOverdue } = require("../utils/helpers");

function computeDashboardData(currentUser) {
  const now = new Date();
  const schools = readCollection("schools");
  const users = readCollection("users");
  const books = readCollection("books");
  const copies = readCollection("copies");
  const donations = readCollection("donations");
  const borrowings = readCollection("borrowings");
  const exchanges = readCollection("exchanges");
  const sales = readCollection("sales");
  const memberships = readCollection("memberships");
  const activityLogs = readCollection("activityLogs");

  const usersMap = new Map(users.map(u => [u.id, u]));
  const booksMap = new Map(books.map(b => [b.id, b]));
  const copiesMap = new Map(copies.map(c => [c.id, c]));

  const activeBorrowedCopyIds = new Set();
  const overdueCopyIds = new Set();

  borrowings.forEach(br => {
    const cid = br.copyId || br.bookId;
    if (isBorrowingActive(br) && (copiesMap.has(cid) || booksMap.has(br.bookId))) {
      activeBorrowedCopyIds.add(cid);
      if (isBorrowingOverdue(br, now)) overdueCopyIds.add(cid);
    }
  });
  copies.forEach(c => {
    if (c.status === "borrowed") activeBorrowedCopyIds.add(c.id);
  });

  const libraryBooks = books.filter(b => b.sourceType === "school");
  const libraryCopies = copies.filter(c => c.ownerType === "school");
  const communityBooks = books.filter(b => b.sourceType === "community");
  const communityCopies = copies.filter(c => c.ownerType === "community");

  const totalLibraries = schools.length;
  const totalLibraryBooks = libraryBooks.length;
  const totalLibraryCopies = libraryCopies.length;
  const totalCommunityBooks = communityBooks.length;
  const totalCommunityCopies = communityCopies.length;
  const totalBookTitles = books.length;
  const totalPhysicalCopies = copies.length;
  const availableCopies = copies.filter(c => c.status === "available").length;
  const borrowedCopies = activeBorrowedCopyIds.size;
  const exchangePendingCopies = copies.filter(c => c.status === "exchange_pending").length;
  const unavailableCopies = copies.filter(c => c.status === "unavailable").length;

  const totalDonations = donations.length;
  const totalApprovedDonatedBooks = donations.filter(
    d => d.status === "approved" || d.status === "added_to_catalogue"
  ).length;
  const pendingDonationRequests = donations.filter(
    d => d.status === "submitted" || d.status === "pending_approval"
  ).length;

  const pendingBorrowingRequests = borrowings.filter(br => br.status === "requested").length;
  const pendingLibraryBorrowings = borrowings.filter(br => br.sourceType === "school" && br.status === "requested").length;
  const pendingCommunityBorrowings = borrowings.filter(br => br.sourceType === "community" && br.status === "requested").length;
  const pendingReturnRequests = borrowings.filter(br => br.status === "return_requested").length;

  const totalExchanges = exchanges.length;
  const completedExchanges = exchanges.filter(ex => ex.status === "completed").length;
  const pendingExchangeRequests = exchanges.filter(
    ex => ex.status === "requested" || ex.status === "accepted"
  ).length;
  const totalSales = sales.length;
  const pendingSales = sales.filter(s => s.status === "requested" || s.status === "accepted").length;
  const completedSales = sales.filter(s => s.status === "completed").length;
  const overdueBooks = overdueCopyIds.size;

  const totalMemberships = memberships.length;
  const pendingMemberships = memberships.filter(m => m.verificationStatus === "pending_verification").length;
  const activeMemberships = memberships.filter(m => m.membershipStatus === "active").length;

  const totalMembers = users.length;
  const totalCommunityMembers = users.filter(u => u.role === "member").length;
  const adminCount = users.filter(u => u.role === "admin").length;

  // Community Member personal dashboard stats
  const myOwnedCopies = copies.filter(c => c.ownerType === "community" && c.ownerId === currentUser.id);
  const myIncomingBorrowRequests = borrowings.filter(
    br => br.sourceType === "community" && br.ownerId === currentUser.id && (br.status === "requested" || br.status === "return_requested")
  );
  const myMemberships = memberships.filter(m => m.userId === currentUser.id);

  const personal = {
    myListedBooks: myOwnedCopies.length,
    myAvailableBooks: myOwnedCopies.filter(c => c.status === "available").length,
    myBorrowedOutBooks: myOwnedCopies.filter(c => c.status === "borrowed").length,
    myActiveBorrows: borrowings.filter(br => br.borrowerId === currentUser.id && isBorrowingActive(br)).length,
    myOverdueBorrows: borrowings.filter(br => br.borrowerId === currentUser.id && isBorrowingOverdue(br, now)).length,
    myPendingBorrowingRequests: borrowings.filter(
      br => br.borrowerId === currentUser.id && (br.status === "requested" || br.status === "approved")
    ).length,
    myIncomingRequests: myIncomingBorrowRequests.length,
    myDonations: donations.filter(d => d.donorId === currentUser.id).length,
    myApprovedDonations: donations.filter(
      d => d.donorId === currentUser.id && (d.status === "approved" || d.status === "added_to_catalogue")
    ).length,
    myPendingExchanges: exchanges.filter(
      ex => (ex.requesterId === currentUser.id || ex.ownerId === currentUser.id) && (ex.status === "requested" || ex.status === "accepted")
    ).length,
    myCompletedExchanges: exchanges.filter(
      ex => (ex.requesterId === currentUser.id || ex.ownerId === currentUser.id) && ex.status === "completed"
    ).length,
    mySales: sales.filter(s => s.buyerId === currentUser.id || s.sellerId === currentUser.id).length,
    myPendingSales: sales.filter(
      s => (s.buyerId === currentUser.id || s.sellerId === currentUser.id) && (s.status === "requested" || s.status === "accepted")
    ).length,
    myMemberships: myMemberships.length,
    myActiveMemberships: myMemberships.filter(m => m.membershipStatus === "active").length
  };

  // Category breakdown (by physical copies)
  const categoryMap = new Map();
  copies.forEach(copy => {
    const book = booksMap.get(copy.bookId);
    const key = (book?.category || "General").trim() || "General";
    categoryMap.set(key, (categoryMap.get(key) || 0) + 1);
  });
  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const statusBreakdown = [
    { label: "Available", count: availableCopies, color: "#15803D" },
    { label: "Borrowed", count: borrowedCopies, color: "#1D4ED8" },
    { label: "Exchange Pending", count: exchangePendingCopies, color: "#B45309" },
    { label: "Unavailable", count: unavailableCopies, color: "#64748B" }
  ];

  const isAdmin = currentUser?.role === "admin";

  const visibleBorrowings = isAdmin
    ? borrowings
    : borrowings.filter(br => br.borrowerId === currentUser.id || br.ownerId === currentUser.id);

  const recentBorrowings = visibleBorrowings.slice(0, 8).map(br => {
    const book = booksMap.get(br.bookId);
    const borrower = usersMap.get(br.borrowerId);
    const owner = usersMap.get(br.ownerId);
    return {
      id: br.id,
      bookId: br.bookId,
      copyId: br.copyId,
      copyCode: br.copyCode || copiesMap.get(br.copyId)?.copyCode || "",
      bookTitle: book?.title || br.bookTitle || "Book",
      sourceType: br.sourceType || "community",
      borrowerName: borrower?.name || br.borrowerName || "Member",
      ownerName: br.sourceType === "school" ? "Public Library" : (owner?.name || "Community Member"),
      status: br.status,
      borrowedAt: br.borrowedAt,
      dueDate: br.dueDate,
      returnedAt: br.returnedAt,
      isOverdue: isBorrowingOverdue(br, now),
      daysOverdue: getDaysOverdue(br, now)
    };
  });

  const visibleDonations = isAdmin
    ? donations
    : donations.filter(d => d.donorId === currentUser.id);

  const recentDonations = visibleDonations.slice(0, 6).map(d => ({
    id: d.id,
    title: d.title,
    author: d.author,
    category: d.category,
    condition: d.condition,
    donorName: usersMap.get(d.donorId)?.name || d.donorName || "Member",
    targetCollection: d.targetCollection || "community",
    status: d.status,
    createdAt: d.createdAt
  }));

  const visibleExchanges = isAdmin
    ? exchanges
    : exchanges.filter(ex => ex.requesterId === currentUser.id || ex.ownerId === currentUser.id);

  const recentExchanges = visibleExchanges.slice(0, 6).map(ex => ({
    id: ex.id,
    targetBookTitle: booksMap.get(ex.targetBookId)?.title || ex.targetBookTitle || "Book",
    offeredBookTitle: booksMap.get(ex.offeredBookId)?.title || ex.offeredBookTitle || "Book",
    requesterName: usersMap.get(ex.requesterId)?.name || ex.requesterName || "Member",
    ownerName: usersMap.get(ex.ownerId)?.name || ex.ownerName || "Member",
    status: ex.status,
    createdAt: ex.createdAt,
    completedAt: ex.completedAt || null
  }));

  const visibleActivity = isAdmin
    ? activityLogs.slice(0, 12)
    : activityLogs.filter(a => a.actorId === currentUser.id).slice(0, 10);

  return {
    stats: {
      totalLibraries,
      totalLibraryBooks,
      totalLibraryCopies,
      totalCommunityBooks,
      totalCommunityCopies,
      totalBooks: totalBookTitles,
      totalBookTitles,
      totalPhysicalCopies,
      availableCopies,
      borrowedCopies,
      totalDonations,
      totalApprovedDonatedBooks,
      pendingDonationRequests,
      pendingBorrowingRequests,
      pendingLibraryBorrowings,
      pendingCommunityBorrowings,
      pendingReturnRequests,
      totalExchanges,
      completedExchanges,
      pendingExchangeRequests,
      totalSales,
      pendingSales,
      completedSales,
      overdueBooks,
      totalMemberships,
      pendingMemberships,
      activeMemberships,
      totalMembers,
      totalCommunityMembers,
      adminCount
    },
    personal,
    libraries: schools.map(s => ({
      id: s.id,
      name: s.name,
      locality: s.locality,
      city: s.city,
      totalBooks: books.filter(b => b.sourceType === "school" && b.schoolId === s.id).length,
      availableCopies: copies.filter(c => c.ownerType === "school" && c.schoolId === s.id && c.status === "available").length
    })),
    charts: {
      categoryBreakdown,
      statusBreakdown
    },
    recent: {
      borrowings: recentBorrowings,
      donations: recentDonations,
      exchanges: recentExchanges,
      activity: visibleActivity
    }
  };
}

module.exports = { computeDashboardData };
