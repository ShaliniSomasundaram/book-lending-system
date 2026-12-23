# Book Lending Management System

A local prototype for a community book sharing group. It keeps track of the physical copies members offer, active and overdue loans, returns, and messages imported from a WhatsApp text export.

## Stack and choices

- **React and Vite** provide a small web interface that can run separately from the API.
- **Node.js and Express** expose a straightforward JSON REST API.
- **MySQL 5.7 and mysql2** store the catalogue and lending history. The schema uses foreign keys and indexes, and loan/return updates run in transactions.
- **dotenv and cors** configure local credentials and allow the Vite development origin to call the API.

This keeps the prototype within the six-hour scope: no authentication, deployment, or WhatsApp API connection is required.

## Project structure

```text
backend/
  database/schema.sql
  src/config/db.js
  src/controllers/     HTTP input and response handling
  src/middleware/      404 and error responses
  src/routes/          Express route registration
  src/services/        SQL operations, parser, and import logic
frontend/
  src/App.jsx          Dashboard, book search, loans, and chat import pages
  src/api.js           API requests
sample-data/
  sample_whatsapp_group_chat.txt
ai_usage_log.md
```

## Run locally

Requirements: Node.js/npm and a running MySQL server. Create the schema (the file selects/creates `book_lending`):

```powershell
Get-Content backend/database/schema.sql | mysql -u root -p
```

Create `backend/.env` from `backend/.env.example`, then set the values for your local MySQL user. Do not commit `.env`.

```env
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your-local-password
DB_NAME=book_lending
```

Install and start the API in one terminal:

```powershell
cd backend
npm install
npm run dev
```

Install and start the frontend in another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend defaults to `http://localhost:3000/api`; set `VITE_API_BASE_URL` in `frontend/.env` to override it. The backend accepts the Vite origin by default; configure `FRONTEND_URL` if using another origin.

## Data structure

- **members** stores group members.
- **books** stores unique book titles.
- **offers** represents one physical copy and links it to its owner and book. Multiple offers can reference the same title.
- **loans** records the offer, lender, borrower, lending date, due date, and optional return date. Rows remain as history after return.
- **chat_messages** preserves imported message text and tracks processing status plus any related member/book/offer/loan.

The offer status records whether a copy is available, lent, or withdrawn. Active loans have no `returned_at`; overdue loans are active loans whose `due_at` is before the current database time. Creating and returning a loan updates the loan and offer together in a transaction.

## API overview

- `GET /api/health`
- `/api/members`: list, read, create, update, and delete members
- `/api/books`: list, read, title search, create, update, and delete books
- `/api/offers`: list, read, filter by member/book, create, update, and delete offers
- `/api/loans`: list, read, filter active/overdue/by member, create, and mark returned
- `GET /api/chat-import/preview`: parse the sample without saving
- `POST /api/chat-import/import`: import the sample idempotently

## Known limitations

- `sample-data/sample_whatsapp_group_chat.txt` is synthetic sample data created for development, not the original group export. Replace it with the supplied assignment data before evaluating import results.
- Chat parsing uses patterns and message context, not a full natural-language model. Some names, book titles, and multi-message references need manual review. Ambiguous messages are preserved for review and are not used to create loans.
- The chat review page displays flagged messages, but does not yet provide admin actions to resolve them or change the resulting records.
- The frontend is a small single-page prototype without authentication or member self-service workflows.
- Member names are not constrained to be unique, so similar names may require manual disambiguation in imported messages.

## With another week

I would replace the synthetic chat with the real provided export, improve and test parsing against that data, add a review/approval workflow for uncertain matches, and add member-facing offer and borrowing flows. I would also add automated regression tests and audit-friendly import reporting.

## Questions for the admins

- Should members be identified by a unique phone number, email, or another stable field?
- What counts as a confirmed handoff and return when members only send chat messages?
- Should members be able to update a copy's availability themselves, or should admins approve changes?
- How should a book with multiple copies and different locations be shown in search?
- What reminder process and overdue policy would feel useful without adding friction to the group?

## Verification

Run the frontend production build with `cd frontend; npm run build`. The backend can be checked at `http://localhost:3000/api/health` after setting up the database.
