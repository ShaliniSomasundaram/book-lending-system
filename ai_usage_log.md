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
