# Book Lending System UI End-to-End Test Report

**Date:** 2026-12-23  
**Target:** Local React/Vite UI at `http://localhost:5173/`; Express API at `http://localhost:3000/`  
**Method:** Actual Chrome UI interaction using the computer-use interface. The configured browser automation host was unavailable, and Playwright/Puppeteer packages were not installed. No packages were added and no application code, README, or AI usage log was modified.

## Results

### Dashboard and book search — PASS

| Action | Expected | Actual | Result |
|---|---|---|---|
| Open Dashboard | Dashboard and metrics load from the API | Page showed API connected, 10 book titles, 13 available copies, 2 active loans and 1 overdue loan | PASS |
| Refresh | Metrics reload and stay in sync | Refresh button worked. After temporary data was cleaned, dashboard refreshed back to 10, 13, 2 and 1 | PASS |
| Search `The White Tiger` | Matching copy with owner, location and status | `The White Tiger`; Daniel Joseph; Indiranagar; Available | PASS |
| Search `No Such Book 92817` | Empty state | “No matching books found” and “Try another title or a shorter search.” | PASS |

### Loans and create/return flow — follow-up fix verified; date-order case not tested

| Action | Expected | Actual | Result |
|---|---|---|---|
| Navigate to Loans | All records and required columns appear | The table showed book title, lender, borrower, lent date, due date, return date and loan status for the three pre-existing loans | PASS |
| All filter | Include returned and active records | Showed A Fine Balance (Active), The White Tiger (Returned), and Sea of Poppies (Overdue) | PASS |
| Active filter | Include only unreturned loans | Showed A Fine Balance and Sea of Poppies; omitted returned The White Tiger | PASS |
| Overdue filter | Include only unreturned past-due loans | Showed only Sea of Poppies, due 10 Apr 2026 | PASS |
| Available offer picker | Only available copies are selectable; selected book/lender are visible | Picker listed available offers and omitted unavailable copies. Selecting the uniquely named temporary copy showed its title and temporary lender | PASS |
| Submit valid temporary loan | Loan appears with selected details and offer becomes lent | A loan for the temporary book, lender and borrower appeared with 23 Dec 2026 lent date and 6 Jan 2027 due date. After submission the offer selection reset and the lent copy no longer appeared as available | PASS |
| Mark temporary loan returned (initial run) | Return date is set; loan remains in history; available-offer choices refresh | UI displayed “Book marked as returned.” The loan remained in All with return date 23 Dec 2026 and Returned status, but the open form did not reload its choices | FAIL; fixed and retested below |
| Missing required offer | Prevent submission and show validation | Submitting without an offer was blocked by the browser’s required select validation (“Please select an item in the list.”); no loan was created | PASS |
| Due date before lending date | Show validation and prevent submission | **Not tested.** Native date input automation did not apply the attempted date value, so the form kept its default valid dates. The loan that was created used the displayed defaults; no invalid-date result is claimed | NOT TESTED |
| Loading states | Show loading while requests run | Requests completed too quickly to observe a loading state | NOT TESTED |

The created loan was returned only using its own row’s UI button. No pre-existing loan was returned or edited.

### WhatsApp chat import — PASS (preview only)

| Action | Expected | Actual | Result |
|---|---|---|---|
| Navigate to Chat import | Import review page opens | Page opened with preview action and notice that ambiguous messages remain for manual review | PASS |
| Click Preview | 46 messages and category counts display | 46 messages found; counts: lend posts 12, seek posts 6, informal offers 4, informal seeking 7, borrowing confirmations 4, return confirmations 2, general messages 6, ambiguous messages 5 | PASS |
| Review queue | Original message text is shown for manual review | Nine review items appeared with original message text. Ambiguous messages were flagged, including the uncertain question about The God of Small Things and the uncertain availability update for A Fine Balance | PASS |
| Import | No repeated import or uncertain loan creation | Import button was not clicked; existing imported data was left untouched | PASS |

### Navigation, errors and browser behavior

- Dashboard, Loans and Chat import navigation worked in Chrome.
- UI success status appeared after creating and returning the temporary loan.
- Empty search state and missing-offer validation appeared as expected.
- The app displayed `API connected` throughout the observed flows.
- Chrome DevTools console showed one resource error: `GET http://localhost:5173/favicon.ico` returned **404 Not Found**. No JavaScript exception was observed in the displayed console. React DevTools showed only its informational install suggestion.
- Network panel was not captured as a separate artifact. API routes were independently checked for availability (see below).
- A backend/API outage error state was not induced; no service was stopped or modified for testing.

## API checks (separate from UI evidence)

Read-only requests to the backend’s root, health, members, books, offers, all loans, active loans, overdue loans and chat-import preview endpoints returned HTTP 200 before the temporary test. Vite’s root returned HTTP 200. The actual UI also successfully fetched dashboard, search, loan list, offer/member choices and chat preview data.

## Database verification

Baseline counts before temporary records: `members 17`, `books 10`, `offers 16`, `loans 3`, `chat_messages 46`.

The test created only two uniquely named members, one uniquely named book, one available offer and one loan. The loan was returned through the UI. Cleanup then deleted only those identified temporary IDs: loan 10, offer 24, book 20, members 30 and 31. The initial failed offer-creation request created no offer; the subsequently created offer was ID 24.

Final counts returned to baseline:

| Table | Baseline | Final | Result |
|---|---:|---:|---|
| members | 17 | 17 | PASS |
| books | 10 | 10 | PASS |
| offers | 16 | 16 | PASS |
| loans | 3 | 3 | PASS |
| chat_messages | 46 | 46 | PASS |

The three pre-existing loans remained unchanged:

- Loan 4, Sea of Poppies: offer 5, borrower 8, lent 2026-03-25 13:44 UTC, due 2026-04-10 18:29:59 UTC, not returned.
- Loan 5, The White Tiger: offer 8, borrower 13, lent 2026-03-29 12:10 UTC, due 2026-04-19 18:29:59 UTC, returned 2026-12-23 12:51:11 UTC.
- Loan 9, A Fine Balance: offer 17, borrower 11, lent 2026-12-22 18:30 UTC, due 2027-01-06 18:29:59 UTC, not returned.

## Issues and limitations

1. **Resolved UI bug:** the initial test found that returning a loan did not refresh available-offer choices. The follow-up fix and actual UI retest below passed without remounting Loans.
2. **Observed:** the UI requests `/favicon.ico` and gets 404. This does not prevent the tested screens or actions from working.
3. **Not tested:** due-date-before-lending validation, because the native date picker resisted the automated value change. It needs a manual browser check or a future automation run with a browser driver.
4. **Not tested:** forced API failure handling and a clearly visible loading state.
5. **No screenshot files attached:** the browser tool provided live UI/accessibility evidence, but no persistent screenshot export path was available in this session.
6. The repository’s sample WhatsApp chat is synthetic assignment data, not the original assignment export; this test previewed it and did not re-import it.

No commit or push was performed.

## Follow-up: return-flow fix and retest (2026-12-23)

### Change

- Updated `frontend/src/App.jsx` in the existing `handleReturn` handler to reload loans, create-loan options, and dashboard data together after a successful return.
- Reused the existing `loadCreateOptions` callback and API helpers. No backend API, database schema, or `frontend/src/api.js` changes were needed.

### Verification

| Action | Expected | Actual | Result |
|---|---|---|---|
| Production build (`npm.cmd run build` in `frontend`) | Vite builds successfully | Vite 5.4.21 transformed 32 modules and completed the production build | PASS |
| Open Loans and inspect available offers | The unique temporary offer is selectable | Dropdown showed `UI Fix Temporary Book FIX20261223194205` with its temporary lender and location | PASS |
| Create the temporary loan | Loan appears; the lent offer disappears from available options | UI success message appeared and the temporary loan appeared in history. Reopening the offer dropdown showed the existing available choices but not the temporary lent copy | PASS |
| Mark that temporary loan returned | Loan gets a return date and stays in All history | UI showed “Book marked as returned.” The row displayed return date 23 Dec 2026 and Returned status | PASS |
| Reopen the offer dropdown without leaving Loans | The returned offer immediately reappears | The same temporary book, lender and pickup location appeared in the dropdown immediately after return, with no page navigation or refresh | PASS |
| Check dashboard after return | Active and overdue totals reflect the returned state | Dashboard showed 11 titles, 14 available copies, 2 active loans and 1 overdue loan while temporary catalogue records still existed | PASS |

The temporary records were created only for this follow-up: members 32 and 33, book 21, offer 25, and loan 11. After the UI flow, only those test records were deleted. Final counts matched the follow-up baseline: members 17, books 10, offers 16, loans 3, and chat_messages 46. The three pre-existing loan rows (IDs 4, 5 and 9) retained the same offer, borrower, lending, due and return values captured before the test. After cleanup, the Dashboard Refresh button showed the baseline totals again: 10 titles, 13 available copies, 2 active loans and 1 overdue loan.

No imported offers or pre-existing loans were used or modified. No commit or push was performed.
