const pool = require('../config/db');

async function getAllMembers() {
  const [rows] = await pool.query(
    'SELECT id, name, location, created_at FROM members ORDER BY id ASC',
  );
  return rows;
}

async function getMemberById(id) {
  const [rows] = await pool.execute(
    'SELECT id, name, location, created_at FROM members WHERE id = ?',
    [id],
  );
  return rows[0] || null;
}

async function createMember({ name, location }) {
  const [result] = await pool.execute(
    'INSERT INTO members (name, location) VALUES (?, ?)',
    [name, location],
  );
  return getMemberById(result.insertId);
}

async function updateMember(id, { name, location }) {
  const existing = await getMemberById(id);
  if (!existing) return null;
  await pool.execute(
    'UPDATE members SET name = ?, location = ? WHERE id = ?',
    [name, location, id],
  );
  return getMemberById(id);
}

async function deleteMember(id) {
  const [result] = await pool.execute('DELETE FROM members WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = {
  getAllMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember,
};
