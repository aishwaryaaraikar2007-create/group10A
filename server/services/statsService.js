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
  const activityLogs = readCollection("activityLogs");

  const usersMap = new Map(users.map(u => [u.id, u]));
  const booksMap = new Map(books.map(b => [b.id, b]));
  const copiesMap = new Map(copies.map(c => [c.id, c]));
  const schoolsMap = new Map(schools.map(s => [s.id, s]));

  // Deduplicated active borrowed copy IDs & overdue copy IDs
  const activeBorrowedCopyIds = new Set();
  const overdueCopyIds = new Set();

  borrowings.forEach(br => {
    const cid = br.copyId || br.bookId;
    if (isBorrowingActive(br) && (copiesMap.has(cid) || booksMap.has(br.bookId))) {
      activeBorrowedCopyIds.add(cid);
      if (isBorrowingOverdue(br, now)) {
        overdueCopyIds.add(cid);
      }
    }
  });
  copies.forEach(c => {
    if (c.status === "borrowed") activeBorrowedCopyIds.add(c.id);
  });

  // Administrator / Platform-wide stats
  const totalBookTitles = books.length;
  const totalPhysicalCopies = copies.length;
  const availableCopies = copies.filter(c => c.status === "available").length;
  const borrowedCopies = activeBorrowedCopyIds.size;
  const exchangePendingCopies = copies.filter(c => c.status === "exchange_pending").length;
  const unavailableCopies = copies.filter(c => c.status === "unavailable").length;
  const totalApprovedDonatedBooks = donations.filter(
    d => d.status === "approved" || d.status === "added_to_catalogue"
  ).length;
  const pendingDonationRequests = donations.filter(
    d => d.status === "submitted" || d.status === "pending_approval"
  ).length;
  const pendingBorrowingRequests = borrowings.filter(br => br.status === "requested").length;
  const pendingReturnRequests = borrowings.filter(br => br.status === "return_requested").length;
  const completedExchanges = exchanges.filter(ex => ex.status === "completed").length;
  const pendingExchangeRequests = exchanges.filter(
    ex => ex.status === "requested" || ex.status === "accepted"
  ).length;
  const overdueBooks = overdueCopyIds.size;

  const totalMembers = users.length;
  const individualMembers = users.filter(u => u.role === "member").length;
  const studentMembers = users.filter(u => u.role === "student").length;
  const schoolAdminCount = users.filter(u => u.role === "school_admin").length;
  const adminCount = users.filter(u => u.role === "admin").length;
  const totalSchools = schools.length;

  // School-specific dashboard stats (for the user's school or the primary demo school)
  const targetSchoolId = currentUser?.schoolId || schools[0]?.id || null;
  const schoolRecord = targetSchoolId ? schoolsMap.get(targetSchoolId) : null;
  const schoolBooks = targetSchoolId ? books.filter(b => b.sourceType === "school" && b.schoolId === targetSchoolId) : [];
  const schoolCopies = targetSchoolId ? copies.filter(c => c.ownerType === "school" && c.schoolId === targetSchoolId) : [];
  const schoolBorrowings = targetSchoolId ? borrowings.filter(br => br.sourceType === "school" && br.schoolId === targetSchoolId) : [];
  const schoolStudents = targetSchoolId ? users.filter(u => u.role === "student" && u.schoolId === targetSchoolId) : [];
  const schoolDonations = targetSchoolId ? donations.filter(d => d.targetCollection === "school" && d.schoolId === targetSchoolId) : [];

  const schoolStats = {
    schoolId: targetSchoolId,
    schoolName: schoolRecord?.name || "No School Registered",
    libraryName: schoolRecord?.libraryName || "",
    totalSchoolTitles: schoolBooks.length,
    totalSchoolCopies: schoolCopies.length,
    availableCopies: schoolCopies.filter(c => c.status === "available").length,
    borrowedCopies: schoolCopies.filter(c => c.status === "borrowed").length,
    registeredStudents: schoolStudents.length,
    pendingRequests: schoolBorrowings.filter(br => br.status === "requested" || br.status === "approved").length,
    pendingReturns: schoolBorrowings.filter(br => br.status === "return_requested").length,
    pendingDonations: schoolDonations.filter(d => d.status === "submitted" || d.status === "pending_approval").length,
    overdueBooks: schoolBorrowings.filter(br => isBorrowingOverdue(br, now)).length
  };

  // Community Member / Personal Dashboard stats
  const myOwnedCopies = copies.filter(c => c.ownerType === "community" && c.ownerId === currentUser.id);
  const myIncomingBorrowRequests = borrowings.filter(
    br => br.sourceType === "community" && br.ownerId === currentUser.id && (br.status === "requested" || br.status === "return_requested")
  );
  const personal = {
    myListedBooks: myOwnedCopies.length,
    myAvailableBooks: myOwnedCopies.filter(c => c.status === "available").length,
    myBorrowedOutBooks: myOwnedCopies.filter(c => c.status === "borrowed").length,
    myActiveBorrows: borrowings.filter(br => br.borrowerId === currentUser.id && isBorrowingActive(br)).length,
    myOverdueBorrows: borrowings.filter(br => br.borrowerId === currentUser.id && isBorrowingOverdue(br, now)).length,
    myPendingBorrowingRequests: borrowings.filter(
      br => (br.borrowerId === currentUser.id && (br.status === "requested" || br.status === "approved")) ||
            (br.ownerId === currentUser.id && br.sourceType === "community" && br.status === "requested")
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
    ).length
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

  // Top Authors (for the template's right-hand spotlight panel!)
  const authorMap = new Map();
  books.forEach(book => {
    const author = (book.author || "Unknown Author").trim();
    const copyCount = copies.filter(c => c.bookId === book.id).length;
    const entry = authorMap.get(author) || { author, titles: 0, copies: 0 };
    entry.titles += 1;
    entry.copies += copyCount;
    authorMap.set(author, entry);
  });
  const topAuthors = Array.from(authorMap.values())
    .sort((a, b) => b.copies - a.copies || b.titles - a.titles)
    .slice(0, 6);

  // Locality summary for community books
  const localityMap = new Map();
  copies.filter(c => c.ownerType === "community").forEach(c => {
    const key = [c.locality, c.city].filter(Boolean).join(", ") || "Local Community";
    const entry = localityMap.get(key) || { location: key, totalCopies: 0, availableCopies: 0 };
    entry.totalCopies += 1;
    if (c.status === "available") entry.availableCopies += 1;
    localityMap.set(key, entry);
  });
  const communityLocalities = Array.from(localityMap.values())
    .sort((a, b) => b.totalCopies - a.totalCopies);

  const statusBreakdown = [
    { label: "Available", count: availableCopies, color: "#15803D" },
    { label: "Borrowed", count: borrowedCopies, color: "#1D4ED8" },
    { label: "Exchange Pending", count: exchangePendingCopies, color: "#B45309" },
    { label: "Unavailable", count: unavailableCopies, color: "#64748B" }
  ];

  const workflowSummary = [
    { label: "Approved Donations", count: totalApprovedDonatedBooks, color: "#0284C7" },
    { label: "Active Borrows", count: borrowedCopies, color: "#1D4ED8" },
    { label: "Confirmed Returns", count: borrowings.filter(b => b.status === "returned").length, color: "#15803D" },
    { label: "Completed Exchanges", count: completedExchanges, color: "#0F766E" }
  ];

  const isAdmin = currentUser?.role === "admin";
  const isSchoolAdmin = currentUser?.role === "school_admin";

  const visibleBorrowings = isAdmin
    ? borrowings
    : isSchoolAdmin
      ? borrowings.filter(br => br.schoolId === currentUser.schoolId || br.borrowerId === currentUser.id)
      : borrowings.filter(br => br.borrowerId === currentUser.id || br.ownerId === currentUser.id);

  const recentBorrowings = visibleBorrowings.slice(0, 6).map(br => {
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
      ownerName: owner?.name || "Library",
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
    : isSchoolAdmin
      ? donations.filter(d => d.schoolId === currentUser.schoolId || d.donorId === currentUser.id)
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
    : activityLogs.filter(a => a.actorId === currentUser.id || (isSchoolAdmin && a.entityType === "school")).slice(0, 10);

  return {
    stats: {
      totalBooks: totalBookTitles,
      totalBookTitles,
      totalPhysicalCopies,
      availableBooks: availableCopies,
      availableCopies,
      currentlyBorrowedBooks: borrowedCopies,
      borrowedCopies,
      totalApprovedDonatedBooks,
      pendingDonationRequests,
      pendingBorrowingRequests,
      pendingReturnRequests,
      completedExchanges,
      pendingExchangeRequests,
      overdueBooks,
      totalRegisteredMembersAndSchools: totalMembers,
      totalMembers,
      individualMembers,
      studentMembers,
      schoolMembers: studentMembers + schoolAdminCount,
      totalSchools,
      adminCount
    },
    personal,
    schoolStats,
    topAuthors,
    communityLocalities,
    charts: {
      categoryBreakdown,
      statusBreakdown,
      workflowSummary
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
