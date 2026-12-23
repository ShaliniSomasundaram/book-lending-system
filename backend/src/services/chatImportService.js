const pool = require('../config/db');
const parser = require('./whatsappParserService');

const IMPORT_LOCK = 'book_lending_sample_whatsapp_import';
const monthNumbers = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

function toSqlDateTime(dateText, timeText) {
  let year;
  let month;
  let day;
  let match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(dateText);
  if (match) {
    [, year, month, day] = match;
  } else {
    match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(dateText);
    if (!match) throw new Error(`Unsupported WhatsApp date: ${dateText}`);
    day = match[1];
    month = match[2];
    year = match[3].length === 2 ? (Number(match[3]) < 70 ? `20${match[3]}` : `19${match[3]}`) : match[3];
  }

  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(timeText.trim());
  if (!timeMatch) throw new Error(`Unsupported WhatsApp time: ${timeText}`);
  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] || 0);
  const meridiem = (timeMatch[4] || '').toLowerCase();
  if (meridiem) {
    if (hour < 1 || hour > 12) throw new Error(`Invalid WhatsApp time: ${timeText}`);
    if (meridiem === 'am' && hour === 12) hour = 0;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
  }
  if (hour > 23 || minute > 59 || second > 59) throw new Error(`Invalid WhatsApp time: ${timeText}`);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

function dueDateFromBody(body, sentAt) {
  const match = /\b(?:return(?:\s+it)?|bring\s+it\s+back)\s+by\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+(\d{4}))?\b/i.exec(body);
  if (!match) return null;
  const month = monthNumbers[match[2].toLowerCase()];
  const year = Number(match[3] || sentAt.slice(0, 4));
  const day = Number(match[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} 23:59:59`;
}

function explicitBorrowDetails(message) {
  const match = /\b(?:borrowed|collected)\s+.+?\s+from\s+([^.,!?\r\n]+?)(?=\s+(?:today|yesterday|will|i['’]ll|i\s+will)\b|[.,!?\r\n]|$)/i.exec(message.body);
  if (!match || !message.sender || !message.books[0]) return null;
  return { borrowerName: message.sender, lenderName: match[1].trim(), title: message.books[0].title };
}

function normalizedName(value) {
  return String(value || '').trim().toLocaleLowerCase();
}

function resolveMention(name, memberById) {
  const target = normalizedName(name);
  const exact = [...memberById.values()].filter((member) => normalizedName(member.name) === target);
  if (exact.length === 1) return exact[0];
  const prefixes = [...memberById.values()].filter((member) => {
    const fullName = normalizedName(member.name);
    return fullName.startsWith(`${target} `) || target.startsWith(`${fullName} `);
  });
  return prefixes.length === 1 ? prefixes[0] : null;
}

function findContextualDue(messages, candidateIndex, candidate, borrowerId, lenderId, memberById) {
  for (let index = candidateIndex + 1; index < messages.length - 1; index += 1) {
    const prompt = messages[index];
    const promptSender = memberById.get(prompt.sender);
    const promptTitle = prompt.books.some((book) => normalizedName(book.title) === normalizedName(candidate.title));
    if (!promptSender || promptSender.id !== lenderId || !promptTitle
        || !prompt.body.toLowerCase().includes(candidate.borrowerName.toLowerCase())
        || !/expect\s+to\s+return/i.test(prompt.body)) continue;

    const reply = messages[index + 1];
    const replySender = memberById.get(reply.sender);
    if (!replySender || replySender.id !== borrowerId) continue;
    const dueAt = dueDateFromBody(reply.body, toSqlDateTime(reply.date, reply.time));
    if (dueAt) return { dueAt, replyIndex: index + 1, promptIndex: index };
  }
  return null;
}

async function getOrCreateMember(connection, name, created) {
  if (!name || /^group admin$/i.test(name.trim())) return null;
  const [rows] = await connection.execute(
    'SELECT id, name FROM members WHERE name = ? ORDER BY id ASC LIMIT 1',
    [name.trim()],
  );
  if (rows.length) return rows[0];
  const [result] = await connection.execute('INSERT INTO members (name) VALUES (?)', [name.trim()]);
  created.count += 1;
  return { id: result.insertId, name: name.trim() };
}

async function getOrCreateBook(connection, title, created) {
  const [rows] = await connection.execute(
    'SELECT id, title FROM books WHERE title = ? ORDER BY id ASC LIMIT 1',
    [title.trim()],
  );
  if (rows.length) return rows[0];
  try {
    const [result] = await connection.execute('INSERT INTO books (title) VALUES (?)', [title.trim()]);
    created.count += 1;
    return { id: result.insertId, title: title.trim() };
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    const [existing] = await connection.execute('SELECT id, title FROM books WHERE title = ? LIMIT 1', [title.trim()]);
    if (!existing.length) throw error;
    return existing[0];
  }
}

async function findBook(connection, title) {
  const [rows] = await connection.execute('SELECT id, title FROM books WHERE title = ? ORDER BY id ASC LIMIT 1', [title]);
  return rows[0] || null;
}

async function findOrCreateOffer(connection, { bookId, memberId, location, status }, created) {
  const [rows] = await connection.execute(
    'SELECT id, status FROM offers WHERE book_id = ? AND member_id = ? AND location <=> ? ORDER BY id ASC',
    [bookId, memberId, location],
  );
  const exact = rows.find((row) => row.status === status);
  if (exact) return { id: exact.id, statusMismatch: false };
  if (rows.length) return { id: rows[0].id, statusMismatch: true };
  const [result] = await connection.execute(
    'INSERT INTO offers (book_id, member_id, location, status) VALUES (?, ?, ?, ?)',
    [bookId, memberId, location, status],
  );
  created.count += 1;
  return { id: result.insertId, statusMismatch: false };
}

function messageType(category) {
  if (category === 'lend post' || category === 'informal offer') return 'offer';
  if (category === 'seek post' || category === 'informal seeking') return 'request';
  if (category === 'borrowing confirmation') return 'loan';
  if (category === 'return confirmation') return 'return';
  if (category === 'general message') return 'other';
  return 'unknown';
}

async function findMessageRow(connection, parsed, sentAt) {
  const [rows] = await connection.execute(
    'SELECT id, processing_status, related_book_id, related_offer_id, related_loan_id FROM chat_messages WHERE sent_at = ? AND raw_author <=> ? AND BINARY body = BINARY ? ORDER BY id ASC LIMIT 1',
    [sentAt, parsed.sender, parsed.body],
  );
  return rows[0] || null;
}

async function createMessageRow(connection, parsed, sentAt, authorId) {
  const [result] = await connection.execute(
    'INSERT INTO chat_messages (sent_at, author_id, raw_author, body, message_type, processing_status) VALUES (?, ?, ?, ?, ?, ?)',
    [sentAt, authorId, parsed.sender, parsed.body, messageType(parsed.category), 'pending'],
  );
  return { id: result.insertId, processing_status: 'pending', related_book_id: null, related_offer_id: null, related_loan_id: null };
}

async function findOfferForLoan(connection, bookId, lenderId) {
  const [rows] = await connection.execute(
    'SELECT id, status FROM offers WHERE book_id = ? AND member_id = ? ORDER BY id ASC',
    [bookId, lenderId],
  );
  return rows.find((offer) => offer.status === 'available') || rows[0] || null;
}

async function createLoanSafely(connection, { offerId, lenderId, borrowerId, lentAt, dueAt }) {
  const [existing] = await connection.execute(
    'SELECT id FROM loans WHERE offer_id = ? AND borrower_id = ? AND lent_at = ? LIMIT 1',
    [offerId, borrowerId, lentAt],
  );
  if (existing.length) return { id: existing[0].id, created: false };

  const [offers] = await connection.execute('SELECT status FROM offers WHERE id = ? FOR UPDATE', [offerId]);
  if (!offers.length) return { review: 'Matching offer was not found' };
  if (offers[0].status !== 'available') return { review: 'Matching offer is not available; loan was not imported' };
  const [active] = await connection.execute(
    'SELECT id FROM loans WHERE offer_id = ? AND returned_at IS NULL LIMIT 1 FOR UPDATE',
    [offerId],
  );
  if (active.length) return { review: 'Offer already has an active loan; duplicate loan was not imported' };

  const [result] = await connection.execute(
    'INSERT INTO loans (offer_id, lender_id, borrower_id, lent_at, due_at) VALUES (?, ?, ?, ?, ?)',
    [offerId, lenderId, borrowerId, lentAt, dueAt],
  );
  await connection.execute('UPDATE offers SET status = ? WHERE id = ?', ['lent', offerId]);
  return { id: result.insertId, created: true };
}

async function updateMessageLinks(connection, state, { status, bookId, offerId, loanId, notes }) {
  await connection.execute(
    'UPDATE chat_messages SET processing_status = ?, related_book_id = ?, related_offer_id = ?, related_loan_id = ?, processing_notes = ? WHERE id = ?',
    [status, bookId || null, offerId || null, loanId || null, notes ? notes.slice(0, 500) : null, state.row.id],
  );
  state.row.processing_status = status;
  state.row.related_book_id = bookId || null;
  state.row.related_offer_id = offerId || null;
  state.row.related_loan_id = loanId || null;
}

async function importSampleChat() {
  const parsedMessages = await parser.parseWhatsAppFile();
  const connection = await pool.getConnection();
  const stats = { messagesImported: 0, messagesAlreadyPresent: 0, membersCreated: 0, booksCreated: 0, offersCreated: 0, loansCreated: 0 };
  const states = [];
  const memberCreated = { count: 0 };
  const bookCreated = { count: 0 };
  const offerCreated = { count: 0 };
  let lockHeld = false;

  try {
    const [lockRows] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', [IMPORT_LOCK]);
    if (Number(lockRows[0].acquired) !== 1) {
      const error = new Error('Another sample import is already running');
      error.status = 409;
      throw error;
    }
    lockHeld = true;
    await connection.beginTransaction();

    const membersBySender = new Map();
    const memberById = new Map();
    for (const parsed of parsedMessages) {
      if (!parsed.sender || membersBySender.has(parsed.sender)) continue;
      const member = await getOrCreateMember(connection, parsed.sender, memberCreated);
      membersBySender.set(parsed.sender, member);
      if (member) memberById.set(member.id, member);
    }

    for (const parsed of parsedMessages) {
      const sentAt = toSqlDateTime(parsed.date, parsed.time);
      const existing = await findMessageRow(connection, parsed, sentAt);
      if (existing && ['processed', 'needs_review', 'ignored'].includes(existing.processing_status)) {
        stats.messagesAlreadyPresent += 1;
        states.push({ parsed, sentAt, row: existing, skip: true, author: membersBySender.get(parsed.sender) || null });
        continue;
      }
      const author = membersBySender.get(parsed.sender) || null;
      const row = existing || await createMessageRow(connection, parsed, sentAt, author && author.id);
      if (!existing) stats.messagesImported += 1;
      states.push({ parsed, sentAt, row, skip: false, author });
    }

    const bookIdsByTitle = new Map();
    const offerIdsByMessage = new Map();
    for (const state of states) {
      if (state.skip || !state.author || !state.parsed.books.length) continue;
      const titleData = state.parsed.books[0];
      const titleKey = normalizedName(titleData.title);
      let book = bookIdsByTitle.get(titleKey);
      if (!book) {
        book = await findBook(connection, titleData.title);
        if (book) bookIdsByTitle.set(titleKey, book);
      }

      if (titleData.createsOffer) {
        if (!book) {
          book = await getOrCreateBook(connection, titleData.title, bookCreated);
          bookIdsByTitle.set(titleKey, book);
        }
        const copyDetails = state.parsed.copyDetails.length
          ? state.parsed.copyDetails
          : Array.from({ length: state.parsed.copyCount || 1 }, () => ({
            status: 'available',
            location: titleData.location || state.parsed.locations[0] || null,
          }));
        const relatedOfferIds = [];
        let statusMismatch = false;
        for (const copy of copyDetails) {
          const offer = await findOrCreateOffer(connection, {
            bookId: book.id,
            memberId: state.author.id,
            location: copy.location || null,
            status: copy.status || 'available',
          }, offerCreated);
          relatedOfferIds.push(offer.id);
          statusMismatch = statusMismatch || offer.statusMismatch;
        }
        const uniqueOfferIds = [...new Set(relatedOfferIds)];
        offerIdsByMessage.set(state.parsed.index, uniqueOfferIds);
        let note = state.parsed.reviewNote;
        if (state.parsed.copyAvailability && state.parsed.copyAvailability.lent > 0) {
          note = 'One copy is reported lent, but borrower and lending date are not identified.';
        }
        if (statusMismatch) note = [note, 'Existing offer status differs from the imported post; existing status was preserved.'].filter(Boolean).join(' ');
        state.bookId = book.id;
        state.offerId = uniqueOfferIds[0];
        state.offerReview = Boolean(note);
        state.offerNote = note;
      }
    }

    const loanAssignments = new Map();
    const candidateStates = states.filter((state) => !state.skip && state.parsed.category === 'borrowing confirmation');
    for (const state of candidateStates) {
      const details = explicitBorrowDetails(state.parsed);
      if (!details) continue;
      const borrower = state.author;
      const lender = resolveMention(details.lenderName, memberById);
      const book = await findBook(connection, details.title);
      if (!borrower || !lender || !book) {
        state.loanReview = 'Borrower, lender, or matching book could not be resolved reliably.';
        continue;
      }
      const offer = await findOfferForLoan(connection, book.id, lender.id);
      if (!offer) {
        state.loanReview = 'No offer from the named lender matches this title.';
        continue;
      }
      const lentAt = state.sentAt;
      let dueAt = dueDateFromBody(state.parsed.body, lentAt);
      let context = null;
      if (!dueAt) {
        context = findContextualDue(parsedMessages, state.parsed.index - 1, details, borrower.id, lender.id, membersBySender);
        if (context) dueAt = context.dueAt;
      }
      if (!dueAt) {
        state.loanReview = 'Borrowing is confirmed, but no reliable expected return date was found.';
        continue;
      }
      const loanResult = await createLoanSafely(connection, {
        offerId: offer.id,
        lenderId: lender.id,
        borrowerId: borrower.id,
        lentAt,
        dueAt,
      });
      if (loanResult.review) {
        state.loanReview = loanResult.review;
        continue;
      }
      if (loanResult.created) stats.loansCreated += 1;
      loanAssignments.set(state.parsed.index, loanResult.id);
      state.loanId = loanResult.id;
      state.bookId = book.id;
      state.offerId = offer.id;
      if (context) {
        const replyState = states.find((item) => item.parsed.index === context.replyIndex + 1);
        if (replyState && !replyState.skip) {
          replyState.loanId = loanResult.id;
          replyState.bookId = book.id;
          replyState.offerId = offer.id;
        }
      }

      for (const supporting of candidateStates) {
        if (supporting === state || supporting.skip || !supporting.parsed.books.some((item) => normalizedName(item.title) === normalizedName(details.title))) continue;
        const sender = supporting.author;
        const namesBorrower = supporting.parsed.body.toLowerCase().includes(details.borrowerName.toLowerCase());
        if (sender && sender.id === lender.id && namesBorrower && /picked up|collected|borrowed/i.test(supporting.parsed.body)) {
          supporting.loanId = loanResult.id;
          supporting.bookId = book.id;
          supporting.offerId = offer.id;
          supporting.loanNote = 'Corroborating pickup message; linked to the borrower confirmation for one loan.';
        }
      }
    }

    for (const state of states) {
      if (state.skip) continue;
      let bookId = state.bookId || null;
      if (!bookId && state.parsed.books.length) {
        const book = await findBook(connection, state.parsed.books[0].title);
        bookId = book ? book.id : null;
      }
      let offerId = state.offerId || null;
      if (!offerId && state.parsed.isAvailabilityUpdate && state.author && bookId) {
        const [offers] = await connection.execute(
          'SELECT id FROM offers WHERE book_id = ? AND member_id = ? ORDER BY id ASC LIMIT 1',
          [bookId, state.author.id],
        );
        if (offers.length) offerId = offers[0].id;
      }

      let status;
      let notes = state.loanNote || state.offerNote || state.parsed.reviewNote || null;
      if (state.loanId) {
        status = state.loanNote ? 'needs_review' : 'processed';
      } else if (state.loanReview) {
        status = 'needs_review';
        notes = state.loanReview;
      } else if (state.parsed.category === 'ambiguous message'
          || state.parsed.category === 'return confirmation'
          || state.parsed.category === 'borrowing confirmation'
          || state.offerReview) {
        status = 'needs_review';
        notes = notes || 'Requires manual confirmation before changing loan or copy state.';
      } else if (state.parsed.category === 'general message') {
        status = 'ignored';
      } else {
        status = 'processed';
      }
      if (state.parsed.books.length > 1 && !notes) {
        notes = 'Message contains multiple titles but chat_messages can link only one book directly.';
        status = 'needs_review';
      }
      await updateMessageLinks(connection, state, {
        status,
        bookId,
        offerId,
        loanId: state.loanId || null,
        notes,
      });
    }

    stats.membersCreated = memberCreated.count;
    stats.booksCreated = bookCreated.count;
    stats.offersCreated = offerCreated.count;
    const messageIds = states.map((state) => state.row.id);
    const placeholders = messageIds.map(() => '?').join(',');
    const [reviewRows] = await connection.execute(
      `SELECT COUNT(*) AS count FROM chat_messages WHERE id IN (${placeholders}) AND processing_status = 'needs_review'`,
      messageIds,
    );
    stats.messagesRequiringReview = Number(reviewRows[0].count);
    await connection.commit();
    return stats;
  } catch (error) {
    try { await connection.rollback(); } catch (_) { /* Keep the original failure. */ }
    throw error;
  } finally {
    if (lockHeld) {
      try { await connection.execute('SELECT RELEASE_LOCK(?)', [IMPORT_LOCK]); } catch (_) { /* Connection release also releases the lock. */ }
    }
    connection.release();
  }
}

module.exports = { importSampleChat, toSqlDateTime, dueDateFromBody };
