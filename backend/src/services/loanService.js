const pool = require('../config/db');

const loanSelect = `
  SELECT l.id, l.offer_id, l.lender_id, l.borrower_id, l.lent_at, l.due_at,
         l.returned_at, l.created_at, o.book_id, b.title AS book_title,
         lender.name AS lender_name, borrower.name AS borrower_name
  FROM loans l
  JOIN offers o ON o.id = l.offer_id
  JOIN books b ON b.id = o.book_id
  JOIN members lender ON lender.id = l.lender_id
  JOIN members borrower ON borrower.id = l.borrower_id`;

async function getLoanById(id) {
  const [rows] = await pool.execute(`${loanSelect} WHERE l.id = ?`, [id]);
  return rows[0] || null;
}

async function getAllLoans() {
  const [rows] = await pool.query(`${loanSelect} ORDER BY l.lent_at DESC, l.id DESC`);
  return rows;
}

async function getActiveLoans() {
  const [rows] = await pool.query(
    `${loanSelect} WHERE l.returned_at IS NULL ORDER BY l.due_at ASC, l.id ASC`,
  );
  return rows;
}

async function getOverdueLoans() {
  const [rows] = await pool.query(
    `${loanSelect} WHERE l.returned_at IS NULL AND l.due_at IS NOT NULL AND l.due_at < NOW() ORDER BY l.due_at ASC`,
  );
  return rows;
}

async function getLoansByMemberId(memberId) {
  const [rows] = await pool.execute(
    `${loanSelect} WHERE l.borrower_id = ? OR l.lender_id = ? ORDER BY l.lent_at DESC, l.id DESC`,
    [memberId, memberId],
  );
  return rows;
}

async function memberExists(id) {
  const [rows] = await pool.execute('SELECT id FROM members WHERE id = ?', [id]);
  return rows.length > 0;
}

async function createLoan({ offer_id, borrower_id, lent_at, due_at }) {
  const connection = await pool.getConnection();
  let newLoanId;
  try {
    await connection.beginTransaction();
    const [offers] = await connection.execute(
      'SELECT id, member_id, status FROM offers WHERE id = ? FOR UPDATE',
      [offer_id],
    );
    if (offers.length === 0) {
      await connection.rollback();
      return { notFound: 'Offer not found' };
    }
    const offer = offers[0];
    if (offer.status !== 'available') {
      await connection.rollback();
      return { conflict: 'Offer is not available' };
    }
    const [activeLoans] = await connection.execute(
      'SELECT id FROM loans WHERE offer_id = ? AND returned_at IS NULL LIMIT 1 FOR UPDATE',
      [offer_id],
    );
    if (activeLoans.length > 0) {
      await connection.rollback();
      return { conflict: 'Offer already has an active loan' };
    }

    const [result] = await connection.execute(
      'INSERT INTO loans (offer_id, lender_id, borrower_id, lent_at, due_at) VALUES (?, ?, ?, ?, ?)',
      [offer_id, offer.member_id, borrower_id, lent_at, due_at],
    );
    newLoanId = result.insertId;
    await connection.execute('UPDATE offers SET status = ? WHERE id = ?', ['lent', offer_id]);
    await connection.commit();
  } catch (error) {
    try { await connection.rollback(); } catch (_) { /* Preserve the original database error. */ }
    if (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_NO_REFERENCED_ROW') {
      return { notFound: 'Offer or borrower not found' };
    }
    throw error;
  } finally {
    connection.release();
  }
  return { loan: await getLoanById(newLoanId) };
}

async function returnLoan(id) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [loans] = await connection.execute(
      'SELECT id, offer_id, returned_at FROM loans WHERE id = ? FOR UPDATE',
      [id],
    );
    if (loans.length === 0) {
      await connection.rollback();
      return { notFound: true };
    }
    const loan = loans[0];
    if (loan.returned_at !== null) {
      await connection.rollback();
      return { conflict: 'Loan has already been returned' };
    }
    await connection.execute('UPDATE loans SET returned_at = NOW() WHERE id = ?', [id]);
    await connection.execute(
      'UPDATE offers SET status = ? WHERE id = ?',
      ['available', loan.offer_id],
    );
    await connection.commit();
  } catch (error) {
    try { await connection.rollback(); } catch (_) { /* Preserve the original database error. */ }
    throw error;
  } finally {
    connection.release();
  }
  return { loan: await getLoanById(id) };
}

module.exports = {
  getAllLoans,
  getLoanById,
  getActiveLoans,
  getOverdueLoans,
  getLoansByMemberId,
  memberExists,
  createLoan,
  returnLoan,
};
