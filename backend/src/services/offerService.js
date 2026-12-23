const pool = require('../config/db');

const offerSelect = `
  SELECT o.id, o.book_id, o.member_id, o.location, o.status, o.created_at,
         b.title AS book_title, m.name AS member_name
  FROM offers o
  JOIN books b ON b.id = o.book_id
  JOIN members m ON m.id = o.member_id`;

async function getAllOffers() {
  const [rows] = await pool.query(`${offerSelect} ORDER BY o.id ASC`);
  return rows;
}

async function getOfferById(id) {
  const [rows] = await pool.execute(`${offerSelect} WHERE o.id = ?`, [id]);
  return rows[0] || null;
}

async function getOffersByMemberId(memberId) {
  const [rows] = await pool.execute(
    `${offerSelect} WHERE o.member_id = ? ORDER BY o.id ASC`,
    [memberId],
  );
  return rows;
}

async function getOffersByBookId(bookId) {
  const [rows] = await pool.execute(
    `${offerSelect} WHERE o.book_id = ? ORDER BY o.id ASC`,
    [bookId],
  );
  return rows;
}

async function memberExists(id) {
  const [rows] = await pool.execute('SELECT id FROM members WHERE id = ?', [id]);
  return rows.length > 0;
}

async function bookExists(id) {
  const [rows] = await pool.execute('SELECT id FROM books WHERE id = ?', [id]);
  return rows.length > 0;
}

async function hasLoanHistory(id) {
  const [rows] = await pool.execute(
    'SELECT id FROM loans WHERE offer_id = ? LIMIT 1',
    [id],
  );
  return rows.length > 0;
}

async function hasActiveLoan(id) {
  const [rows] = await pool.execute(
    'SELECT id FROM loans WHERE offer_id = ? AND returned_at IS NULL LIMIT 1',
    [id],
  );
  return rows.length > 0;
}

async function createOffer({ book_id, member_id, location, status }) {
  const [result] = await pool.execute(
    'INSERT INTO offers (book_id, member_id, location, status) VALUES (?, ?, ?, ?)',
    [book_id, member_id, location, status],
  );
  return getOfferById(result.insertId);
}

async function updateOffer(id, { book_id, member_id, location, status }) {
  const existing = await getOfferById(id);
  if (!existing) return { offer: null };

  const hasHistory = await hasLoanHistory(id);
  if (hasHistory && (existing.book_id !== book_id || existing.member_id !== member_id)) {
    return { conflict: 'An offer with loan history cannot be reassigned to another book or member' };
  }
  if (status === 'available' && await hasActiveLoan(id)) {
    return { conflict: 'An offer with an active loan cannot be marked available' };
  }

  await pool.execute(
    'UPDATE offers SET book_id = ?, member_id = ?, location = ?, status = ? WHERE id = ?',
    [book_id, member_id, location, status || existing.status, id],
  );
  return { offer: await getOfferById(id) };
}

async function deleteOffer(id) {
  const existing = await getOfferById(id);
  if (!existing) return { deleted: false };
  if (await hasLoanHistory(id)) {
    return { deleted: false, conflict: 'An offer with loan history cannot be deleted' };
  }
  const [result] = await pool.execute('DELETE FROM offers WHERE id = ?', [id]);
  return { deleted: result.affectedRows > 0 };
}

module.exports = {
  getAllOffers,
  getOfferById,
  getOffersByMemberId,
  getOffersByBookId,
  memberExists,
  bookExists,
  createOffer,
  updateOffer,
  deleteOffer,
};
