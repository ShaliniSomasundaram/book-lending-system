const pool = require('../config/db');

async function getBookRequests() {
  const [rows] = await pool.query(`
    SELECT cm.id, cm.sent_at, cm.author_id, cm.raw_author, cm.body, cm.related_book_id,
      m.name AS member_name, m.location AS member_location, b.title AS linked_title
    FROM chat_messages cm
    LEFT JOIN members m ON m.id = cm.author_id
    LEFT JOIN books b ON b.id = cm.related_book_id
    WHERE cm.message_type = 'request'
    ORDER BY cm.sent_at DESC, cm.id DESC
  `);
  const [available] = await pool.query(`
    SELECT o.id, o.book_id, b.title, m.name AS member_name, o.location
    FROM offers o
    JOIN books b ON b.id = o.book_id
    JOIN members m ON m.id = o.member_id
    WHERE o.status = 'available'
    ORDER BY b.title, m.name
  `);
  const titles = await pool.query('SELECT id, title FROM books ORDER BY CHAR_LENGTH(title) DESC');
  const bookTitles = titles[0];

  return rows.map((row) => {
    const title = row.linked_title || bookTitles.find((book) => row.body.toLowerCase().includes(book.title.toLowerCase()))?.title || null;
    const locationMatch = row.body.match(/(?:location|near|around)\s*:?\s*([^\n.!?]+)/i);
    const matches = title ? available.filter((offer) => offer.title.toLowerCase() === title.toLowerCase()) : [];
    return {
      id: row.id,
      title,
      member: row.member_name || row.raw_author || 'Unknown member',
      location: locationMatch?.[1]?.trim() || row.member_location || 'Not specified',
      message: row.body,
      sent_at: row.sent_at,
      possibleMatches: matches,
    };
  });
}

module.exports = { getBookRequests };
