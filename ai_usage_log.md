# AI Usage Log

## Project overview

- **Project:** Book Lending Management System
- **Backend:** Node.js, Express.js
- **Frontend:** React, Vite
- **Database:** MySQL
- **Version control:** Git
- **Purpose:** Manage book offers, borrowing, returns, and overdue books using imported group chat messages.

## 2026-12-23 — Frontend/backend configuration check

- **Tool:** ChatGPT (Codex)
- **Prompt:** Check why the frontend/backend configuration appeared incorrect; verify Vite, frontend URL, API port, backend routes, add a health endpoint if needed, test both applications, and record actual changes and test results.
- **What the tool found:** The React/Vite starter was present. The backend already mounted `GET /api/health`, but `GET /` fell through to the not-found handler. The frontend had no API base URL or request to check backend connectivity.
- **Changes made:** Added a small `GET /` API information response; added a frontend API helper using `VITE_API_BASE_URL` (default `http://localhost:3000/api`); made the home page show the result of the health request; set Vite to port 5173 with `strictPort`; added `frontend/.env.example`.
- **What was kept or changed from the suggestion:** Kept the existing React, Vite, Express, and route structure. The health endpoint already existed, so it was retained and tested rather than duplicated. No existing source files were deleted.
- **Verification:** `npm.cmd run build` in `frontend` succeeded. Vite started at `http://localhost:5173/`; an HTTP GET returned 200 and included the React root and `/src/main.jsx` entry. `http://localhost:3000/` returned the API info response, and `http://localhost:3000/api/health` returned `status: ok`. Because port 3000 was occupied, this project's backend was also started temporarily on port 3001; its root and health endpoints both responded successfully. Both temporary dev servers were stopped after checking.
- **Issue observed:** Starting the backend on its default port reported `EADDRINUSE` on port 3000, indicating that another process was already using it. The process on 3000 was left alone.

## 2026-12-23 — Backend database setup inspection

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect whether `mysql2` is installed, whether a database connection is configured, whether `backend/.env.example` has MySQL settings, and whether a schema or tables exist. Do not modify files except append these findings to this log.
- **Inspected:** `backend/package.json`, installed package state using `npm.cmd ls mysql2 --depth=0` from `backend`, `backend/src/config/db.js`, `backend/.env.example`, and project files outside `node_modules` and `.git`.
- **Findings:** `mysql2` is declared and installed (`mysql2@3.27.0`; package range in `package.json` is `^3.12.0`). A MySQL promise connection pool is configured in `src/config/db.js` and reads host, port, username, password, and database name from environment variables with local defaults. `.env.example` contains `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`. No SQL schema file, `CREATE TABLE` statements, or other database table definitions were found in the project files. The connection configuration exists, but this inspection did not attempt a live connection to a MySQL server or confirm that a database exists.
- **Changes made:** Appended this inspection and its findings only; no other project files were changed.

## 2026-12-23 — Lending database schema

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect backend naming conventions, create `backend/database/schema.sql` for members, books, offers, loans, and chat messages with keys, relationships, copy status, loan history, and indexes; preserve existing working files; append actual findings and changes to this log.
- **Inspected:** Existing backend source file names and contents, `backend/src/config/db.js`, `backend/package.json`, and whether `backend/database/schema.sql` already existed.
- **Findings:** The backend uses CommonJS and snake_case database settings/columns (for example `DB_HOST`, `DB_NAME`, `created_at`). The configured database name is `book_lending`. The requested database directory/schema file did not exist. The current backend has a connection pool but no database models or query conventions yet.
- **Changes made:** Created only `backend/database/schema.sql` and appended this entry. The schema creates the `book_lending` database and five InnoDB tables with unsigned integer IDs, foreign keys, named indexes, and utf8mb4. Book titles have a unique 191-character column for MySQL 5.7 index compatibility. Offers are separate per-copy records with `available`, `lent`, and `withdrawn` status. Loans retain their rows on return and include lender, borrower, offer, lent, due, and returned fields. A composite offer/lender foreign key ensures the loan lender is the copy owner. Chat rows retain raw author/body and can be linked to interpreted records.
- **Verification and limits:** Confirmed the new file exists and reviewed it against the existing naming conventions. Did not execute it against a MySQL server, so runtime schema creation was not verified. The application must update offer status together with loan create/return operations; MySQL 5.7 cannot enforce a unique constraint limited to only unreturned loans, so the application should prevent a second current loan for one offer transactionally.

## 2026-12-23 — MySQL connection check

- **Tool:** ChatGPT (Codex)
- **Prompt:** Check for `backend/.env`, validate database settings, connect through the existing `src/config/db.js`, run a read-only verification query, and check access to all five tables without changing schema or data.
- **Checks performed:** Confirmed `backend/.env` does not exist. Reviewed the pool configuration (fallback host `localhost`, port `3306`, user `root`, empty password, database `book_lending`). Attempted `SELECT DATABASE(), 1` and, if connected, would have queried `SHOW TABLES` and checked `members`, `books`, `offers`, `loans`, and `chat_messages`.
- **Actual result:** Connection failed before the verification query with MySQL `ER_ACCESS_DENIED_ERROR` (errno 1045): `Access denied for user 'root'@'localhost' (using password: NO)`. This confirms the fallback credentials were rejected; whether the database exists or the five tables are accessible could not be determined. No schema or data changes were made.
- **Suggested fix:** Create `backend/.env` from `.env.example` and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` to credentials accepted by the local MySQL server, with `DB_NAME=book_lending`. Then rerun the connection/table check. If credentials work but tables are missing, apply `backend/database/schema.sql` separately.

## 2026-12-23 — Follow-up MySQL connection check

- **Tool:** ChatGPT (Codex)
- **Prompt:** Retry using existing `db.js`; select `book_lending`, run `SELECT DATABASE()`, check five tables, query each table, and do not display or log the password or alter data.
- **Actual result:** The expected `backend/.env` was not present in the inspected workspace (confirmed with a hidden-file listing). The check stopped before loading database configuration, so no connection or database queries were made. No password or environment values were printed, and no database data was changed.
- **Next step:** Make the credential file available at `backend/.env` in this workspace, then retry the read-only checks.
- **Retry result:** On the user's request to try again, checked `backend/.env` once more; it is still absent. Did not attempt a connection or read any password.
- **Successful retry:** Confirmed `backend/.env` exists without printing or logging its contents. Loaded the existing `src/config/db.js` pool and ran read-only queries. `SELECT DATABASE()` returned `book_lending`; `SHOW TABLES` returned `books`, `chat_messages`, `loans`, `members`, and `offers`. `SELECT COUNT(*)` succeeded on each table; each currently contains 0 rows. No database data was changed and no password was displayed or logged.

## 2026-12-23 — Members API

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect the live `members` table and backend structure; implement list, get-by-id, create, update, and delete endpoints using the current Express structure and MySQL pool, with parameterized queries and validation; test all endpoints; append actual changes/results without logging credentials.
- **Inspected:** Existing backend `src` files and route registration, `src/config/db.js`, package manifest, and live `DESCRIBE members` plus `COUNT(*)` query.
- **Findings:** Existing table columns are `id INT UNSIGNED AUTO_INCREMENT` primary key, `name VARCHAR(120) NOT NULL`, nullable `location VARCHAR(120)`, and generated `created_at TIMESTAMP`. Existing backend had health routes only; no member controller/service/router existed. Table was empty before API tests.
- **Files changed:** Added `backend/src/controllers/memberController.js`, `backend/src/services/memberService.js`, and `backend/src/routes/memberRoutes.js`; registered `/api/members` in `backend/src/app.js`. The service uses `mysql2` prepared `execute` calls for ID-based reads and all writes. Validation enforces positive integer IDs, a non-empty name up to 120 characters, and an optional string/null location up to 120 characters. Responses use 200, 201, 204, 400, 404, and 409 as appropriate.
- **Actual tests:** Started the backend temporarily on port 3002. `GET /api/members` returned 200 (initial count 0); `POST /api/members` returned 201; `GET /api/members/:id` returned 200; list included the created record; `PUT /api/members/:id` returned 200 both for unchanged values and changed values; `DELETE /api/members/:id` returned 204; GET after deletion returned 404; blank-name create and nonnumeric-ID lookup returned 400. Final list returned 200 with count 0, confirming the temporary test member was removed and the original empty table state was restored. All expected outcomes passed.
- **Data safety:** Tests created, updated, and deleted only a uniquely named temporary member inserted by the test. No pre-existing rows, schema, credentials, or secrets were changed or logged.

## 2026-12-23 — Books API

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect the existing books table and backend structure; implement list, get-by-id, title search, create, update, and delete using the existing MySQL connection and parameterized queries; validate input, prevent duplicate titles, handle database errors, preserve the members API/schema, test against the database, clean up test records, and append results.
- **Inspected:** Existing Express app and member API patterns, `src/config/db.js`, and live `DESCRIBE books` / `COUNT(*)` queries.
- **Findings:** `books` contains `id INT UNSIGNED AUTO_INCREMENT` primary key, `title VARCHAR(191) NOT NULL` with a unique key, and generated `created_at TIMESTAMP`. It was empty before tests. Existing controllers and services use CommonJS and `mysql2` pool parameterized `execute` calls.
- **Files changed:** Added `backend/src/controllers/bookController.js`, `backend/src/services/bookService.js`, and `backend/src/routes/bookRoutes.js`; registered `/api/books` in `backend/src/app.js`. No member API files or schema files were modified. Routes are `GET /api/books`, `GET /api/books/:id`, `GET /api/books/search?title=...`, `POST /api/books`, `PUT /api/books/:id`, and `DELETE /api/books/:id`. Titles are trimmed and required, with a 191-character limit. Duplicate title errors return 409; missing rows return 404; invalid IDs/bodies/search inputs return 400; referenced-book delete conflicts return 409; successful create/update/delete return 201/200/204.
- **Actual tests:** Started backend on port 3002. List returned 200 with 0 rows. Two temporary titles were created (201); direct SQL verified both rows. Get-by-ID returned 200. Title search returned 200 and matched both temporary books. List included both. No-op and changed updates returned 200. Duplicate create and duplicate update returned 409. Deletes returned 204; get after deletion returned 404. Missing search title and blank create title returned 400. Direct database count was 0 before and 0 after. `ALL_EXPECTED=true`; all temporary rows were removed.
- **Data safety:** Only uniquely named temporary books created during this test were updated/deleted. Existing rows, schema, credentials, and secrets were not altered or logged.

## 2026-12-23 — Offers API

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect the live offers table and backend patterns; implement list, get-by-ID, filter-by-member, filter-by-book, create, update, and delete endpoints with input/reference/status validation and parameterized queries; protect loan history, preserve member/books APIs and schema, test with temporary data, clean it up, and append results.
- **Inspected:** Existing Express route/controller/service patterns, app route registration, and live `DESCRIBE offers`, `DESCRIBE loans`, and row-count queries.
- **Findings:** `offers` has `id`, `book_id`, `member_id`, nullable `location`, `status ENUM('available','lent','withdrawn') DEFAULT 'available'`, and `created_at`. `loans` references offers through `offer_id`. Both tables were empty before tests. Existing API uses CommonJS, `mysql2/promise`, and centralized error middleware.
- **Files changed:** Added `backend/src/controllers/offerController.js`, `backend/src/services/offerService.js`, and `backend/src/routes/offerRoutes.js`; added `/api/offers` registration in `backend/src/app.js`. Member and book API files and all schema files were left unchanged. All user values in SQL are parameterized. Missing member/book references return 404, invalid IDs/fields/status return 400, duplicate physical copies are allowed, create defaults status to `available`, loan-history reassignment/deletion returns 409, and success returns 200/201/204.
- **Actual tests:** Started backend temporarily on port 3002. `GET /api/offers` returned 200. Created two offers for the same member/book (both 201, distinct IDs); first status defaulted to `available`. Get-by-ID returned 200; filters by member and book returned 200 with two offers each. Update returned 200 and changed status to `withdrawn`. Invalid status returned 400; nonexistent member reference returned 404; invalid filter ID returned 400. Offer without loan history deleted with 204. Inserted a temporary returned loan, then deleting its offer returned 409 and reassigning the offer returned 409. All temporary loans/offers/books/members were cleaned up. Counts for members, books, offers, and loans were 0 before and after. `ALL_EXPECTED=true`.
- **Data safety:** All test records were temporary and inserted by this test. Cleanup removed only their IDs; no pre-existing data, schema, credentials, or secrets were changed or logged.

## 2026-12-23 — Loans API

- **Tool:** ChatGPT (Codex)
- **Prompt:** Inspect live loans table and current offers API; implement all loans, by-ID, active, overdue, by-member, create, and return endpoints with transactions, offer status changes, validation, parameterized SQL, and history retention; preserve members/books/offers APIs and schema; test with temporary records and clean up; append actual results.
- **Inspected:** Existing offer routes/controller/service and app registration; live `DESCRIBE loans`, `DESCRIBE offers`, and row counts.
- **Findings:** Loans columns are `id`, `offer_id`, `lender_id`, `borrower_id`, `lent_at`, nullable `due_at`, nullable `returned_at`, and `created_at`. Offers use `available`, `lent`, or `withdrawn` status. Both loans and offers were empty before testing. Existing lender is the offer's `member_id`.
- **Files changed:** Added `backend/src/controllers/loanController.js`, `backend/src/services/loanService.js`, and `backend/src/routes/loanRoutes.js`; registered `/api/loans` in `backend/src/app.js`. Existing member, book, and offer controller/service/router files and the schema were not modified. Create locks the offer in a transaction, requires `available`, checks for an open loan, inserts lender/borrower/date data, and marks the offer lent. Return locks the loan, records `returned_at`, marks the offer available, and commits both changes together. Returned loan rows are retained. Queries use placeholders for user values.
- **Actual tests:** Started backend temporarily on port 3002. Initial all/active/overdue GETs returned 200 with zero rows. Created two loans through the API (201): an overdue loan and a future-due active loan; lender and borrower IDs matched expected temporary members. Offer status changed to lent. A second loan attempt for the same offer returned 409. Get-by-ID, get-all, active, overdue, and by-member queries returned 200; before return there were two total/active loans and one overdue loan. Invalid date returned 400; missing offer returned 404. Mark-returned returned 200 with a return date and changed offer status to available; active count then was one and overdue count zero. Repeated return returned 409. The returned loan remained in get-all history. All temporary loans/offers/books/members were cleaned up; counts for all four tables matched baseline zero. `ALL_EXPECTED=true`.
- **Data safety:** Test-only records were inserted under unique names and removed by their captured IDs. No existing rows, schema, credentials, or secrets were modified or logged.


## 2026-12-23 — Synthetic WhatsApp sample data

- **Tool:** ChatGPT
- **Purpose:** Created sample WhatsApp group chat messages to test the future chat import feature because the original sample export was not available.
- **File created:** `sample-data/sample_whatsapp_group_chat.txt`
- **Contents:** Synthetic examples of lending posts, seeking posts, informal messages, borrowing and return confirmations, and ambiguous messages.
- **Limitation:** This is generated test data, not an original WhatsApp group export supplied with the assignment.

## Git history

- Commit 1: Initial project setup and database schema
- Commit 2 (planned): Members, books, offers, and loans APIs
- Date: 2026-12-23
