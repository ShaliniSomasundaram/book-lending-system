# Book Lending Management System

A local community library prototype for tracking shared physical book copies, requests, loans and returns. It turns selected messages from a WhatsApp text export into searchable catalogue and lending records while keeping uncertain chat evidence visible for people to review.

The application has an admin-style dashboard and workflow. It does not have member accounts or self-service screens.

## Features

- **Dashboard:** Counts members, unique book titles, available physical copies, active loans and overdue loans. Shows recent borrowing/return activity, overdue reminders and the number of request messages. Refresh reloads the data from the API.
- **Find Books:** Search by title and see each matching physical copy, lender, pickup location and status. Copies from different members are separate results. A title with no offer is shown as having no copy offered.
- **Loans:** Filter loan history by All, Active, Overdue and Returned. Create a loan using an available copy, an existing member and lending/due dates. Mark an active loan returned; the loan stays in history and its copy becomes available.
- **Book Requests:** Displays imported seeking messages, requested title, sender, location and possible available copies. A possible match is only a suggestion; the app does not claim that a request was fulfilled.
- **Chat Import:** Preview parsed messages and category counts, inspect messages flagged for manual review, then explicitly import the sample file. It shows an import summary and prevents a second click in the current UI session after a successful import. The API also checks for existing messages on later runs.
- **Demo data:** Optional repeatable seed and cleanup scripts create and remove clearly marked fictional data without changing the assignment chat messages.
- **Accessibility basics:** The interface uses readable text, labelled controls, text status labels, responsive layouts and visible keyboard focus.

Loading, empty and API error states are included on the main data screens. Navigation is implemented inside one React page; it does not use a separate routing package.

## Technology

- **React 18** builds the interactive interface from components and local state.
- **Vite 5** serves the frontend during development and creates its production build.
- **Node.js and Express 4** provide a small JSON API with separate route, controller and service modules.
- **MySQL 5.7-compatible InnoDB schema and mysql2** store related catalogue and loan records and support transactions for loan changes.
- **dotenv and cors** load local backend settings and permit the configured Vite origin to call the API.

The six-hour assignment scope favors a local, easy-to-run prototype: a single React navigation shell, a normalized relational model, and file-based chat import. Keeping offers separate from titles represents copies and owners accurately; transactions keep loan and offer status changes together. Login, deployment and live WhatsApp connectivity were outside the brief. No additional package is used for routing or UI components.

## Project structure

```text
.
├── .gitignore
├── backend/
│   ├── database/
│   │   ├── schema.sql
│   │   └── demoData.js
│   ├── src/
│   │   ├── config/db.js
│   │   ├── controllers/       # book, chatImport, loan, member, offer
│   │   ├── middleware/        # errorHandler, notFound
│   │   ├── routes/            # book, chatImport, health, loan, member, offer
│   │   ├── services/          # book, bookRequest, chatImport, loan, member,
│   │   │                      # offer, whatsappParser
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   ├── package-lock.json
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx            # Dashboard, books, loans, requests and import views
│   │   ├── App.css
│   │   ├── api.js             # Fetch helpers for the Express API
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package-lock.json
│   ├── vite.config.js
│   └── package.json
├── sample-data/
│   └── sample_whatsapp_group_chat.txt
├── ai_usage_log.md
└── ui-e2e-test-report.md
```

`backend/.env`, `frontend/.env`, `node_modules`, frontend build output and the demo-data manifest are ignored by Git. Do not commit credentials.

## Prerequisites

- Node.js 18 or newer and npm.
- MySQL 5.7 or a compatible MySQL server, with the `mysql` command-line client available on `PATH` (or MySQL Workbench).
- Permission to create the `book_lending` database and its tables.

## Local setup

### 1. Create the database and tables

The schema creates the `book_lending` database if needed and creates its five tables if they do not exist. It does not drop tables or insert assignment/sample records. From the project root in PowerShell, run:

```powershell
cmd /c "mysql -u root -p < backend\database\schema.sql"
```

Replace `root` with your local MySQL account if needed. The client prompts for the password; it is not part of the command. Alternatively, open `backend/database/schema.sql` in MySQL Workbench and execute it.

### 2. Configure and run the backend

In a PowerShell terminal at the project root:

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Edit `backend/.env` for your local MySQL account. The variable names read by the backend are:

```env
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your-local-password
DB_NAME=book_lending
```

`FRONTEND_URL` is optional. Express allows `http://localhost:5173` by default; set `FRONTEND_URL` if the Vite origin differs. Then start the backend in the first terminal:

```powershell
cd backend
npm install
npm run dev
```

`npm start` runs the server without nodemon. The default backend port is 3000.

### 3. Configure and run the frontend

Open a second PowerShell terminal at the project root:

```powershell
if (-not (Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
cd frontend
npm install
npm run dev
```

`frontend/.env.example` sets `VITE_API_BASE_URL=http://localhost:3000/api`. Change this value if the backend API uses another address or port, then restart Vite. Open <http://localhost:5173/>.

The frontend and backend run independently in their respective terminals. The API's `GET /api/health` endpoint reports whether the Express process is running; it does not query MySQL. Database-backed endpoints provide the practical connection check.

## Demo data

Demo data is optional and separate from `schema.sql`. From the `backend` directory:

```powershell
npm run demo:seed
npm run demo:cleanup
```

The seed creates 50 fictional members, 40 titles, 65 physical-copy offers, 25 loan-history rows (12 returned, 8 active and 5 overdue) and 20 fictional book-request messages. The seed dates are relative to the day it runs. Every demo member/title/message is marked `[DEMO ONLY]`; demo requests also say they are fictional and are not lending confirmations. The seed does not modify existing records or the original sample chat messages.

An ignored manifest records the exact IDs created by the seed. Running `demo:seed` again while that manifest exists is a no-op. `demo:cleanup` deletes only those manifest-listed IDs in a transaction and removes the manifest. If it detects non-demo loans/chat links pointing at demo records, or marker records without a manifest, it stops rather than guessing. Cleanup is a demo workflow; do not use it to delete hand-created or imported records.

## Data model

The schema is in `backend/database/schema.sql`. It defines five InnoDB tables with foreign keys and indexes:

| Table | Purpose and columns |
|---|---|
| `members` | `id INT UNSIGNED` (primary key), `name VARCHAR(120)`, nullable `location VARCHAR(120)`, and `created_at TIMESTAMP`. Names are indexed but are not unique. |
| `books` | `id INT UNSIGNED` (primary key), unique `title VARCHAR(191)`, and `created_at TIMESTAMP`. The unique title index keeps one catalogue row per title. |
| `offers` | `id INT UNSIGNED` (primary key), `book_id` and `member_id` foreign keys, nullable `location VARCHAR(120)`, `status ENUM('available','lent','withdrawn')` defaulting to available, and `created_at TIMESTAMP`. Multiple rows may refer to the same title. |
| `loans` | `id INT UNSIGNED` (primary key), `offer_id`, `lender_id` and `borrower_id` foreign keys, required `lent_at DATETIME`, nullable `due_at DATETIME`, nullable `returned_at DATETIME`, and `created_at TIMESTAMP`. Loan rows are retained as history. |
| `chat_messages` | `id INT UNSIGNED` (primary key), nullable `sent_at DATETIME`, nullable `author_id` foreign key, nullable `raw_author VARCHAR(120)`, required `body TEXT`, `message_type ENUM('offer','request','loan','return','other','unknown')`, `processing_status ENUM('pending','processed','needs_review','ignored')`, nullable `related_book_id`, `related_offer_id` and `related_loan_id` foreign keys, nullable `processing_notes VARCHAR(500)`, and `created_at TIMESTAMP`. |

Named secondary indexes are `idx_members_name`, `uq_books_title`, `uq_offers_id_member`, `idx_offers_book_status`, `idx_offers_member`, `idx_loans_offer_lender`, `idx_loans_offer_returned`, `idx_loans_borrower`, `idx_loans_lender`, `idx_loans_due_returned`, `idx_chat_sent_at`, `idx_chat_processing`, `idx_chat_author`, `idx_chat_book`, `idx_chat_offer` and `idx_chat_loan`. The composite unique offer index `(id, member_id)` supports the lender/offer foreign key in loan history.

Relationships:

- One member can own many offers; one book title can have many offers.
- One offer can have multiple historical loan rows over time. The loan service locks the offer and checks for an existing active loan before creating another; the schema itself has no unique constraint for “one active loan.” A composite foreign key from `(loans.offer_id, loans.lender_id)` to `(offers.id, offers.member_id)` ensures the recorded lender owns that offered copy.
- The borrower is a member reference. Foreign keys restrict deleting members or offers used by loan history; offers also restrict deleting a book title that still has copies.
- Chat message links to a member, book, offer or loan are optional; deleting one of those linked parents sets that chat link to `NULL` so the original message body can remain.

In the business workflow, a **Book** is a unique title, an **Offer** is an individual physical copy, a **Request** is a message that someone wants a title, and a **Loan** records an actual handoff. A request with a matching available copy remains only a possible match until people confirm a handoff. A **Returned** loan keeps its dates and history; its offer changes back to available.

Availability comes from each offer's status, updated in the same transaction as loan creation or return. A loan is active when `returned_at` is `NULL`. The backend overdue endpoint compares non-null `due_at` with MySQL `NOW()`; the frontend loan filters and status badges compare against the browser clock. Returning does not delete the loan. The API requires a due date when creating a loan even though the schema allows `due_at` to be null for other/imported records.

## API

The API is JSON and is prefixed with `/api`, except the informational root route. Request validation returns 400 for invalid input, 404 for missing records/routes, 409 for conflicts such as duplicate titles or unavailable/history-linked offers, and a generic 500 response for unhandled server errors.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | API information and health path. |
| `GET` | `/api/health` | Express process health response. |
| `GET` | `/api/members` | List members. |
| `GET` | `/api/members/:id` | Read one member. |
| `POST` | `/api/members` | Create a member. |
| `PUT` | `/api/members/:id` | Update a member. |
| `DELETE` | `/api/members/:id` | Delete an unreferenced member; foreign-key conflicts return 409. |
| `GET` | `/api/books` | List unique titles. |
| `GET` | `/api/books/search?title=...` | Find titles containing the search text. |
| `GET` | `/api/books/:id` | Read one title. |
| `POST` | `/api/books` | Create a title; duplicate title returns 409. |
| `PUT` | `/api/books/:id` | Update a title. |
| `DELETE` | `/api/books/:id` | Delete an unreferenced title; foreign-key conflict returns 409. |
| `GET` | `/api/offers` | List physical-copy offers. |
| `GET` | `/api/offers/member/:memberId` | List offers owned by a member. |
| `GET` | `/api/offers/book/:bookId` | List offers for a title. |
| `GET` | `/api/offers/:id` | Read one offer. |
| `POST` | `/api/offers` | Create an offer; status defaults to available. |
| `PUT` | `/api/offers/:id` | Update an offer; cannot reassign a copy with loan history or mark an actively loaned copy available. |
| `DELETE` | `/api/offers/:id` | Delete an offer with no loan history. |
| `GET` | `/api/loans` | List loan history. |
| `GET` | `/api/loans/active` | List loans with no return date. |
| `GET` | `/api/loans/overdue` | List active loans with a due date before database time. |
| `GET` | `/api/loans/member/:memberId` | List loans where the member is lender or borrower. |
| `GET` | `/api/loans/:id` | Read one loan. |
| `POST` | `/api/loans` | Create a loan from an available offer, borrower and dates. |
| `POST` | `/api/loans/:id/return` | Record a return and make its offer available. |
| `GET` | `/api/chat-import/preview` | Parse the sample file and return messages/category counts without writing to MySQL. |
| `GET` | `/api/chat-import/requests` | Return request-type chat messages with possible available title matches. |
| `POST` | `/api/chat-import/import` | Import the sample file using duplicate checks and a transaction. |

The member, book and offer routes are available to API clients; the current frontend does not include their CRUD screens. There is no loan update/delete route. Loan creation and return are the only loan mutation operations.

## WhatsApp parsing and import

The parser reads `sample-data/sample_whatsapp_group_chat.txt`, supports common Android and iOS export header shapes and multiline message bodies, extracts sender/date/time and keeps the original text. It classifies messages as lend post, seek post, informal offer, informal seeking, borrowing confirmation, return confirmation, general message or ambiguous message. It also extracts title/location candidates and recognizes some multiple-copy descriptions. This is local file parsing, not a connection to WhatsApp.

The preview endpoint and page do not save messages. Import is explicit and processes the same sample file. It creates/reuses members, unique titles and offers where the message clearly identifies an offer, then saves original message rows and processing status. Duplicate messages are found using timestamp, author and exact body; a MySQL named lock prevents concurrent copies of this sample import. Existing offer status is preserved when it conflicts with a new post.

Loan creation from chat is deliberately more restrictive than message classification. The importer needs a resolvable borrower, lender, title, matching offer, lending timestamp and reliable expected return date. It can obtain the return date from an explicit message or an adjacent prompt/reply context. If the relevant details cannot be linked safely, the chat row is marked `needs_review` and no loan is made. Chat return confirmations are also left for review; the import does not mark a database loan returned from a return claim. Availability updates do not create new offers, and ambiguous messages do not create loans.

The chat review interface displays original text, category and review notes, but it has no workflow to edit, resolve or approve messages. The parser can identify multiple title candidates, but the importer's automatic offer/link processing currently uses the first extracted title from a message. One `chat_messages` row has a direct relation slot for only one book/offer/loan, so multi-title messages need review and are not fully represented as multiple message-to-book links.

### Sample data disclosure

`sample-data/sample_whatsapp_group_chat.txt` is a **synthetic test dataset** created for this assignment following the assignment contact's instruction to create a dataset. It contains 46 messages and is not an original WhatsApp group export. The current parser preview classifies them as 12 lend posts, 6 seek posts, 4 informal offers, 7 informal seeking messages, 4 borrowing confirmations, 2 return confirmations, 6 general messages and 5 ambiguous messages. The parser and import behavior documented here applies to this fixture; it should not be presented as evidence about any real group's chat history. This sample file is imported only when the explicit import action is used.

## Verification

The project has no configured automated test script. Available package scripts are:

- Backend: `npm start`, `npm run dev`, `npm run demo:seed`, `npm run demo:cleanup`.
- Frontend: `npm run dev`, `npm run build`, `npm run preview`.

Build the frontend from its directory:

```powershell
cd frontend
npm run build
```

With the backend running and configured, a read-only health check is:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

For manual checks, open the frontend and try a known title, a no-match title, each loan filter, a demo-only create/return flow (after running the seed), a book-request card, and chat preview. To verify repeat-safe demo seeding, run `npm run demo:seed` twice and compare counts; then run `npm run demo:cleanup` and check the original data remains. Do not click chat import merely to preview the fixture.

`ui-e2e-test-report.md` records the documented browser checks, temporary-record cleanup and their limitations. `ai_usage_log.md` records earlier implementation prompts and checks. There is no claim of a comprehensive automated regression suite.

## Known limitations

- No login, authentication or authorization is implemented. The interface is an unauthenticated local admin-style prototype; login/deployment were outside the assignment scope.
- No live WhatsApp API integration is implemented or claimed. Only the checked-in synthetic text file is parsed/imported.
- Member, book and offer management have APIs but no corresponding frontend pages.
- Book Requests are derived from chat message rows. The page calls requests open and shows possible matches, but there is no workflow to confirm, close or mark a request fulfilled.
- Manual chat review is display-only. An administrator cannot resolve a `needs_review` message in the UI.
- Parser matching is heuristic. Names are not unique in the schema, multiple messages may need context, and only a single book link is stored directly per chat row. Import is intentionally conservative when borrower, lender, offer or due date evidence is incomplete.
- There is no automated test suite, deployment setup, notification/reminder service, pagination or production monitoring.
- The UI test report notes a non-blocking `GET /favicon.ico` 404 in the local browser; the app has no configured favicon.

## If another week were available

I would first test and refine the parser against additional authorized fixtures, add a review queue that lets an admin resolve a message with an audit trail, and add automated API/database regression tests. I would then add member identity and self-service flows, a request lifecycle with explicit confirmation, pagination and search indexes for larger datasets, and deployment/monitoring documentation. Any real chat import would remain file-based and permissioned unless the assignment requirements explicitly changed.

## Questions for the group admins

- What stable identifier should distinguish members with the same or similar names?
- What exact evidence should be required before a chat message is treated as a completed handoff or return?
- Should admins confirm every imported offer and request, or only messages marked uncertain?
- When a member offers multiple copies, should availability and location be tracked separately for each copy?
- What lending period, reminder timing and overdue policy should the system use?
- Who may close a request, and what confirmation should be recorded when a requested book is found?
