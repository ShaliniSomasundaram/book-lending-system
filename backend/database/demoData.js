require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');

const marker = '[DEMO ONLY]';
const manifestPath = path.join(__dirname, '.demo-data-manifest.json');
const locations = ['Indiranagar', 'Jayanagar', 'Malleshwaram', 'Whitefield', 'Koramangala', 'Basavanagudi', 'Rajajinagar', 'HSR Layout', 'Yelahanka', 'JP Nagar'];
const names = ['Aarav Rao','Asha Nair','Bharat Iyer','Bhavana Shetty','Charan Das','Deepa Menon','Devika Reddy','Farhan Ali','Gautam Bhat','Harini S','Ishaan Kumar','Janani Rao','Kavitha N','Kiran Gowda','Lakshmi Das','Manoj Pillai','Meera Shah','Naveen Hegde','Nandita Roy','Nikhil Jain','Pallavi M','Pranav Bose','Priya Thomas','Rahul Verma','Rashmi B','Rohan Sen','Sanjay K','Sanya Kapoor','Shreya D','Siddharth Rao','Sneha Kulkarni','Sonal Shah','Srinivas R','Tanvi Das','Tarun Nair','Uday Prakash','Uma Iyer','Varun B','Vidya Rao','Vikram S','Yamini K','Zoya Khan','Ananya D','Arvind M','Chitra R','Dinesh N','Esha Thomas','Girish P','Hema K','Jeevan S'];
const titles = ['The Garden of Small Paths','A Map of Monsoon Skies','Letters from Lalbagh','The Last Filter Coffee','Bengaluru by Bicycle','A House Near Ulsoor','The Mango Season Club','Tales from Cubbon Park','Midnight at Majestic','The Quiet Bookshop','Paper Boats on Sankey Tank','A Window in Basavanagudi','The Purple Line Home','Stories Under a Rain Tree','The Orchard of Old Books','A Summer in Jayanagar','The Banyan Library','Seven Days in Shivajinagar','A Walk Through Pete','The Blue Umbrella Tree','The Borrowed Compass','A Cup of Chai at Dawn',"The Auto Driver's Almanac",'Under the Gulmohar','The City That Reads','A Small Light in HSR','The Monsoon Notebook','A Balcony in Indiranagar','The Clockmaker of Avenue Road','The Long Way to Nandi Hills','A Thousand Paper Stars','The Secret of Sankey Lake','The Sunday Reading Room','The House of Jasmine','A Kite Over KR Market','The Green Bus Diaries','The Railway Garden','The Starfruit Mystery','The Library on 12th Cross','A Good Day for Stories'];

function dateText(daysFromToday) {
  const value = new Date(); value.setUTCHours(12, 0, 0, 0); value.setUTCDate(value.getUTCDate() + daysFromToday);
  return value.toISOString().slice(0, 19).replace('T', ' ');
}
async function markerRows(connection, table, column) {
  const [rows] = await connection.query(`SELECT id FROM ${table} WHERE ${column} LIKE ?`, [`${marker}%`]);
  return rows;
}
async function seed() {
  if (fs.existsSync(manifestPath)) { console.log('Demo data is already seeded. Run demo:cleanup before reseeding.'); return; }
  const connection = await pool.getConnection();
  try {
    const [membersFound, booksFound, requestsFound] = await Promise.all([
      markerRows(connection, 'members', 'name'), markerRows(connection, 'books', 'title'), markerRows(connection, 'chat_messages', 'body'),
    ]);
    if (membersFound.length || booksFound.length || requestsFound.length) throw new Error('Demo marker rows already exist without a manifest; refusing to guess which records are safe to change.');
    await connection.beginTransaction();
    const ids = { members: [], books: [], offers: [], loans: [], chatMessages: [] };
    for (let i = 0; i < names.length; i += 1) {
      const [result] = await connection.execute('INSERT INTO members (name, location) VALUES (?, ?)', [`${marker} ${names[i]}`, locations[i % locations.length]]);
      ids.members.push(result.insertId);
    }
    for (const title of titles) {
      const [result] = await connection.execute('INSERT INTO books (title) VALUES (?)', [`${marker} ${title}`]);
      ids.books.push(result.insertId);
    }
    for (let i = 0; i < 65; i += 1) {
      const [result] = await connection.execute('INSERT INTO offers (book_id, member_id, location, status) VALUES (?, ?, ?, ?)', [ids.books[i % 40], ids.members[i % 50], locations[(i * 3) % locations.length], i >= 25 && i < 33 ? 'withdrawn' : i >= 12 && i < 25 ? 'lent' : 'available']);
      ids.offers.push(result.insertId);
    }
    for (let i = 0; i < 25; i += 1) {
      const lent = i >= 20 ? dateText(-35) : i >= 12 ? dateText(-2) : dateText(-45 + i);
      const due = i >= 20 ? dateText(-7) : i >= 12 ? dateText(7 + (i % 5)) : dateText(-30 + i);
      const returned = i < 12 ? dateText(-3 + (i % 3)) : null;
      const lenderId = ids.members[i % 50]; const borrowerId = ids.members[(i + 11) % 50];
      const [result] = await connection.execute('INSERT INTO loans (offer_id, lender_id, borrower_id, lent_at, due_at, returned_at) VALUES (?, ?, ?, ?, ?, ?)', [ids.offers[i], lenderId, borrowerId, lent, due, returned]);
      ids.loans.push(result.insertId);
      if (returned) await connection.execute('UPDATE offers SET status = \'available\' WHERE id = ?', [ids.offers[i]]);
    }
    for (let i = 0; i < 20; i += 1) {
      const bookId = ids.books[(i * 7) % 40];
      const body = `${marker} Fictional request: ${titles[(i * 7) % 40]}. Preferred pickup near ${locations[(i * 3) % locations.length]}. This demo message is not a lending confirmation.`;
      const [result] = await connection.execute('INSERT INTO chat_messages (sent_at, author_id, raw_author, body, message_type, processing_status, related_book_id, processing_notes) VALUES (?, ?, ?, ?, \'request\', \'pending\', ?, ?)', [dateText(-i), ids.members[(i * 2) % 50], `${marker} ${names[(i * 2) % 50]}`, body, bookId, 'Synthetic demo request; not part of the assignment chat export.']);
      ids.chatMessages.push(result.insertId);
    }
    await connection.commit();
    fs.writeFileSync(manifestPath, JSON.stringify({ marker, createdAt: new Date().toISOString(), ids }, null, 2), { flag: 'wx' });
    console.log('Seeded demo data: 50 members, 40 book titles, 65 offers, 25 loans (12 returned, 8 active, 5 overdue), 20 fictional requests.');
    console.log('Manifest: backend/database/.demo-data-manifest.json');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
async function cleanup() {
  if (!fs.existsSync(manifestPath)) { console.log('No demo manifest found; nothing was removed.'); return; }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.marker !== marker || !manifest.ids) throw new Error('Demo manifest is not recognized; refusing cleanup.');
  const ids = manifest.ids; const connection = await pool.getConnection();
  try {
    const [externalLoans] = await connection.query('SELECT id FROM loans WHERE offer_id IN (?) AND id NOT IN (?)', [ids.offers, ids.loans]);
    const [externalChat] = await connection.query('SELECT id FROM chat_messages WHERE (author_id IN (?) OR related_book_id IN (?) OR related_offer_id IN (?) OR related_loan_id IN (?)) AND id NOT IN (?)', [ids.members, ids.books, ids.offers, ids.loans, ids.chatMessages]);
    if (externalLoans.length || externalChat.length) throw new Error('Demo records now have non-demo history or chat links. Cleanup stopped to protect those records.');
    const [members] = await connection.query('SELECT id, name FROM members WHERE id IN (?)', [ids.members]);
    const [books] = await connection.query('SELECT id, title FROM books WHERE id IN (?)', [ids.books]);
    if (members.length !== ids.members.length || members.some((row) => !row.name.startsWith(marker)) || books.length !== ids.books.length || books.some((row) => !row.title.startsWith(marker))) throw new Error('Seeded member or book markers do not match the manifest; cleanup stopped.');
    await connection.beginTransaction();
    await connection.query('DELETE FROM chat_messages WHERE id IN (?)', [ids.chatMessages]);
    await connection.query('DELETE FROM loans WHERE id IN (?)', [ids.loans]);
    await connection.query('DELETE FROM offers WHERE id IN (?)', [ids.offers]);
    await connection.query('DELETE FROM books WHERE id IN (?)', [ids.books]);
    await connection.query('DELETE FROM members WHERE id IN (?)', [ids.members]);
    await connection.commit();
    fs.unlinkSync(manifestPath);
    console.log('Removed only the 200 record IDs listed in the demo manifest. Existing chat import and user records were not targeted.');
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

const command = process.argv[2];
(command === 'seed' ? seed() : command === 'cleanup' ? cleanup() : Promise.reject(new Error('Use: node database/demoData.js seed|cleanup')))
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => pool.end());
