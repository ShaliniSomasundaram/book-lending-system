const pool = require('../config/db');

async function getAllBooks() {
  const [rows] = await pool.query(
    'SELECT id, title, created_at FROM books ORDER BY title ASC, id ASC',
  );
  return rows;
}

async function getBookById(id) {
  const [rows] = await pool.execute(
    'SELECT id, title, created_at FROM books WHERE id = ?',
    [id],
  );
  return rows[0] || null;
}

async function searchBooksByTitle(title) {
  const [rows] = await pool.execute(
    'SELECT id, title, created_at FROM books WHERE title LIKE ? ORDER BY title ASC, id ASC',
    [`%${title}%`],
  );
  return rows;
}

async function createBook({ title }) {
  const [result] = await pool.execute(
    'INSERT INTO books (title) VALUES (?)',
    [title],
  );
  return getBookById(result.insertId);
}

async function updateBook(id, { title }) {
  const existing = await getBookById(id);
  if (!existing) return null;
  await pool.execute('UPDATE books SET title = ? WHERE id = ?', [title, id]);
  return getBookById(id);
}

async function deleteBook(id) {
  const [result] = await pool.execute('DELETE FROM books WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = {
  getAllBooks,
  getBookById,
  searchBooksByTitle,
  createBook,
  updateBook,
  deleteBook,
};
