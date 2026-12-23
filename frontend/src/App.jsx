import { useCallback, useEffect, useState } from 'react';
import {
  getActiveLoans,
  getBooks,
  getHealth,
  getLoans,
  getMembers,
  getOffers,
  getOffersForBook,
  getOverdueLoans,
  importSampleChat,
  previewChatImport,
  returnLoan,
  createLoan,
  searchBooks,
} from './api.js';
import './App.css';

function formatDate(value) {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function StatusBadge({ status }) {
  const labels = { available: 'Available', lent: 'On loan', withdrawn: 'Withdrawn' };
  return <span className={`status-badge status-${status}`}>{labels[status] || status}</span>;
}

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function LoansPage({ onLoanReturned }) {
  const [filter, setFilter] = useState('all');
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [returningId, setReturningId] = useState(null);
  const [notice, setNotice] = useState('');
  const [offers, setOffers] = useState([]);
  const [members, setMembers] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);
  const [loanForm, setLoanForm] = useState(() => {
    const lentDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);
    return { offerId: '', borrowerId: '', lentAt: localDateValue(lentDate), dueAt: localDateValue(dueDate) };
  });

  const loadLoans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = filter === 'active'
        ? await getActiveLoans()
        : filter === 'overdue'
          ? await getOverdueLoans()
          : await getLoans();
      setLoans(data);
    } catch (loadError) {
      setError(loadError.message || 'Could not load loans.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { loadLoans(); }, [loadLoans]);

  const loadCreateOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError('');
    try {
      const [allOffers, allMembers] = await Promise.all([getOffers(), getMembers()]);
      setOffers(allOffers.filter((offer) => offer.status === 'available'));
      setMembers(allMembers);
    } catch (loadError) {
      setOptionsError(loadError.message || 'Could not load members and available offers.');
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => { loadCreateOptions(); }, [loadCreateOptions]);

  async function handleCreateLoan(event) {
    event.preventDefault();
    setFormError('');
    setNotice('');
    if (!loanForm.offerId || !loanForm.borrowerId || !loanForm.lentAt || !loanForm.dueAt) {
      setFormError('Choose an offer and borrower, and enter both dates.');
      return;
    }
    if (loanForm.dueAt <= loanForm.lentAt) {
      setFormError('Expected return date must be after the lending date.');
      return;
    }

    setCreating(true);
    try {
      await createLoan({
        offer_id: Number(loanForm.offerId),
        borrower_id: Number(loanForm.borrowerId),
        lent_at: loanForm.lentAt,
        due_at: loanForm.dueAt,
      });
      setNotice('Loan created. The copy is now marked as on loan.');
      setLoanForm((current) => ({ ...current, offerId: '' }));
      await Promise.all([loadLoans(), loadCreateOptions(), onLoanReturned()]);
    } catch (createError) {
      setFormError(createError.message || 'Could not create this loan.');
    } finally {
      setCreating(false);
    }
  }

  async function handleReturn(loanId) {
    setReturningId(loanId);
    setNotice('');
    setError('');
    try {
      await returnLoan(loanId);
      setNotice('Book marked as returned.');
      await Promise.all([loadLoans(), loadCreateOptions(), onLoanReturned()]);
    } catch (returnError) {
      setError(returnError.message || 'Could not mark this loan as returned.');
    } finally {
      setReturningId(null);
    }
  }

  function getLoanStatus(loan) {
    if (loan.returned_at) return 'returned';
    if (loan.due_at && new Date(loan.due_at).getTime() < Date.now()) return 'overdue';
    return 'active';
  }

  const filters = [['all', 'All loans'], ['active', 'Active'], ['overdue', 'Overdue']];

  return (
    <>
      <section className="page-heading loans-heading">
        <div><p className="eyebrow">ADMINISTRATION</p><h1>Loan records</h1><p className="subheading">Track borrowed copies and record returns.</p></div>
        <button className="quiet-button" type="button" onClick={loadLoans} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh loans'}</button>
      </section>
      <section className="panel loans-panel" aria-labelledby="loans-title">
        <section className="create-loan-section" aria-labelledby="create-loan-title">
          <div className="create-loan-heading"><p className="eyebrow">RECORD A HANDOFF</p><h2 id="create-loan-title">Create a loan</h2></div>
          <p className="create-loan-help">Only available copies can be selected. The chosen copy is marked on loan after submission.</p>
          {formError && <div className="inline-error loan-form-error" role="alert">{formError}</div>}
          {notice && <div className="success-banner" role="status">{notice}</div>}
          {optionsError && <div className="error-banner loan-options-error" role="alert"><div><strong>Loan options unavailable.</strong><span>{optionsError}</span></div><button type="button" onClick={loadCreateOptions}>Try again</button></div>}
          {optionsLoading ? <div className="loading-state compact" role="status"><span className="spinner" />Loading members and available offers…</div> :
            <form className="loan-create-form" onSubmit={handleCreateLoan}>
              <label className="loan-field loan-offer-field" htmlFor="loan-offer">Available book offer
                <select id="loan-offer" value={loanForm.offerId} onChange={(event) => setLoanForm((current) => ({ ...current, offerId: event.target.value }))} required disabled={creating || Boolean(optionsError)}>
                  <option value="">Select an available copy</option>
                  {offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.book_title} — {offer.member_name}{offer.location ? ` · ${offer.location}` : ''}</option>)}
                </select>
              </label>
              {loanForm.offerId && (() => { const selected = offers.find((offer) => String(offer.id) === loanForm.offerId); return selected ? <div className="selected-offer" aria-live="polite"><span>Book <strong>{selected.book_title}</strong></span><span>Lender <strong>{selected.member_name}</strong></span></div> : null; })()}
              <label className="loan-field loan-borrower-field" htmlFor="loan-borrower">Borrower
                <select id="loan-borrower" value={loanForm.borrowerId} onChange={(event) => setLoanForm((current) => ({ ...current, borrowerId: event.target.value }))} required disabled={creating || Boolean(optionsError)}>
                  <option value="">Select a member</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </label>
              <label className="loan-field loan-lent-field" htmlFor="loan-lent-at">Lending date
                <input id="loan-lent-at" type="date" value={loanForm.lentAt} onChange={(event) => setLoanForm((current) => ({ ...current, lentAt: event.target.value }))} required disabled={creating} />
              </label>
              <label className="loan-field loan-due-field" htmlFor="loan-due-at">Expected return date
                <input id="loan-due-at" type="date" value={loanForm.dueAt} onChange={(event) => setLoanForm((current) => ({ ...current, dueAt: event.target.value }))} required disabled={creating} />
              </label>
              <button className="primary-button loan-submit" type="submit" disabled={creating || optionsLoading || Boolean(optionsError) || offers.length === 0 || members.length === 0}>
                {creating ? 'Creating loan…' : 'Create loan'}
              </button>
              {!optionsError && !optionsLoading && offers.length === 0 && <p className="loan-form-empty">There are no available offers to lend right now.</p>}
            </form>}
        </section>
        <div className="loans-toolbar">
          <div><p className="eyebrow">LOAN HISTORY</p><h2 id="loans-title">All loans</h2></div>
          <div className="filter-group" role="group" aria-label="Filter loans">
            {filters.map(([value, label]) => <button key={value} className={filter === value ? 'filter-button selected' : 'filter-button'} type="button" aria-pressed={filter === value} onClick={() => { setNotice(''); setFilter(value); }}>{label}</button>)}
          </div>
        </div>
        {notice && <div className="success-banner" role="status">{notice}</div>}
        {error && <div className="error-banner loans-error" role="alert"><div><strong>Loan request failed.</strong><span>{error}</span></div><button type="button" onClick={loadLoans}>Try again</button></div>}
        {loading ? <div className="loading-state" role="status"><span className="spinner" />Loading loans…</div>
          : loans.length === 0 && !error ? <div className="empty-state loans-empty"><span aria-hidden="true">✓</span><strong>No {filter === 'all' ? '' : `${filter} `}loans found</strong><p>Loan records will appear here when a copy is borrowed.</p></div>
            : loans.length > 0 && <div className="table-scroll loans-table-scroll">
              <table className="loans-table">
                <thead><tr><th>Book title</th><th>Lender</th><th>Borrower</th><th>Lent date</th><th>Due date</th><th>Return date</th><th>Loan status</th><th>Action</th></tr></thead>
                <tbody>{loans.map((loan) => {
                  const status = getLoanStatus(loan);
                  const isActive = !loan.returned_at;
                  return <tr key={loan.id}>
                    <td className="book-cell">{loan.book_title || '—'}</td>
                    <td>{loan.lender_name || '—'}</td>
                    <td>{loan.borrower_name || '—'}</td>
                    <td>{formatDate(loan.lent_at)}</td>
                    <td>{formatDate(loan.due_at)}</td>
                    <td>{loan.returned_at ? formatDate(loan.returned_at) : '—'}</td>
                    <td><span className={`loan-status loan-status-${status}`}>{status === 'returned' ? 'Returned' : status === 'overdue' ? 'Overdue' : 'Active'}</span></td>
                    <td>{isActive ? <button className="return-button" type="button" onClick={() => handleReturn(loan.id)} disabled={returningId === loan.id}>{returningId === loan.id ? 'Returning…' : 'Mark returned'}</button> : <span className="action-dash">—</span>}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>}
      </section>
      <footer className="page-footer">Loan history is kept when a copy is returned.</footer>
    </>
  );
}

const categoryLabels = [
  ['lend post', 'Lend posts'], ['seek post', 'Seek posts'],
  ['informal offer', 'Informal offers'], ['informal seeking', 'Informal seeking'],
  ['borrowing confirmation', 'Borrowing confirmations'], ['return confirmation', 'Return confirmations'],
  ['general message', 'General messages'], ['ambiguous message', 'Ambiguous messages'],
];

function needsManualReview(message) {
  return message.category === 'ambiguous message'
    || message.category === 'return confirmation'
    || Number(message.copyAvailability?.lent || 0) > 0
    || (message.category === 'borrowing confirmation'
      && /has been picked up/i.test(message.body)
      && /agree on the return date/i.test(message.body));
}

function ChatImportPage({ importSummary, onImportComplete }) {
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadPreview() {
    setPreviewLoading(true);
    setError('');
    try {
      setPreview(await previewChatImport());
    } catch (loadError) {
      setError(loadError.message || 'Could not preview the WhatsApp chat.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleImport() {
    if (!preview || importSummary || importLoading) return;
    setImportLoading(true);
    setError('');
    try {
      onImportComplete(await importSampleChat());
    } catch (importError) {
      setError(importError.message || 'Could not import the WhatsApp chat.');
    } finally {
      setImportLoading(false);
    }
  }

  const reviewMessages = (preview?.messages || []).filter(needsManualReview);
  const summaryItems = importSummary ? [
    ['Messages added', importSummary.messagesImported],
    ['Members created', importSummary.membersCreated],
    ['Books created', importSummary.booksCreated],
    ['Offers created', importSummary.offersCreated],
    ['Loans created', importSummary.loansCreated],
    ['Messages for review', importSummary.messagesRequiringReview],
  ] : [];

  return <>
    <section className="page-heading">
      <p className="eyebrow">WHATSAPP CHAT</p>
      <h1>Review and import messages.</h1>
      <p className="subheading">Preview the sample chat before saving messages and clearly identified records.</p>
    </section>
    <section className="panel chat-import-panel" aria-labelledby="chat-import-title">
      <div className="panel-heading">
        <div><p className="eyebrow">SAMPLE CHAT FILE</p><h2 id="chat-import-title">WhatsApp import</h2></div>
        <button className="quiet-button" type="button" onClick={loadPreview} disabled={previewLoading}>
          {previewLoading ? 'Previewing…' : 'Preview WhatsApp chat'}
        </button>
      </div>
      <p className="chat-import-note">Import runs only when you press the button. Ambiguous messages stay available for manual review and do not create loans.</p>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {previewLoading && <div className="loading-state" role="status"><span className="spinner" />Reading chat messages…</div>}
      {!previewLoading && preview && <>
        <div className="preview-meta"><strong>{preview.totalMessages} messages found</strong><span>{preview.source}</span></div>
        <h3 className="section-label">Parsed categories</h3>
        <div className="category-grid">
          {categoryLabels.map(([key, label]) => <div className="category-card" key={key}><span>{label}</span><strong>{preview.categoryCounts?.[key] || 0}</strong></div>)}
        </div>
        <div className="review-heading"><div><h3 className="section-label">Manual review</h3><p>{reviewMessages.length} messages need a person to confirm details.</p></div></div>
        {reviewMessages.length ? <ul className="review-list">{reviewMessages.map((message) => <li className="review-item" key={message.index}>
          <div className="review-meta"><strong>#{message.index} · {message.sender || 'Unknown sender'}</strong><span>{message.date}{message.time ? `, ${message.time}` : ''} · {message.category}</span></div>
          <p>{message.originalText || message.body}</p>
          {message.reviewNote && <small>{message.reviewNote}</small>}
        </li>)}</ul> : <div className="empty-state"><strong>No messages flagged for review</strong></div>}
        {importSummary ? <section className="import-summary" aria-live="polite">
          <h3>Import complete</h3>
          <p>{importSummary.messagesImported === 0 && importSummary.messagesAlreadyPresent > 0
            ? `No new messages were added; ${importSummary.messagesAlreadyPresent} were already imported.`
            : `${importSummary.messagesImported} messages were added to the database.`}</p>
          <div className="summary-grid">{summaryItems.map(([label, value]) => <div key={label}><strong>{value ?? 0}</strong><span>{label}</span></div>)}</div>
          <p className="summary-note">The import endpoint is idempotent. This result is retained while you use the other pages to help prevent accidental repeat imports.</p>
        </section> : <div className="import-actions"><button className="primary-button import-button" type="button" onClick={handleImport} disabled={importLoading || !preview}>
          {importLoading ? 'Importing…' : 'Import chat to database'}
        </button></div>}
      </>}
      {!previewLoading && !preview && !error && <div className="empty-state"><strong>Preview the chat to see message categories and review items.</strong></div>}
    </section>
  </>;
}

export default function App() {
  const [view, setView] = useState('dashboard');
  const [importSummary, setImportSummary] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [query, setQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState([]);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const [health, books, offers, activeLoans, overdueLoans] = await Promise.all([
        getHealth(), getBooks(), getOffers(), getActiveLoans(), getOverdueLoans(),
      ]);
      setDashboard({ health, books, offers, activeLoans, overdueLoans });
    } catch (error) {
      setDashboardError(error.message || 'Could not load dashboard data.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  async function handleSearch(event) {
    event.preventDefault();
    const title = query.trim();
    if (!title) return;
    setSearchLoading(true);
    setSearchError('');
    setHasSearched(true);
    setResults([]);
    try {
      const books = await searchBooks(title);
      const grouped = await Promise.all(books.map(async (book) => ({
        book,
        offers: await getOffersForBook(book.id),
      })));
      setResults(grouped.flatMap(({ book, offers }) => offers.length
        ? offers.map((offer) => ({
          key: `offer-${offer.id}`,
          title: offer.book_title || book.title,
          member: offer.member_name,
          location: offer.location,
          status: offer.status,
        }))
        : [{ key: `book-${book.id}`, title: book.title, member: null, location: null, status: 'unlisted' }]));
    } catch (error) {
      setSearchError(error.message || 'Book search failed.');
    } finally {
      setSearchLoading(false);
    }
  }

  const books = dashboard?.books || [];
  const offers = dashboard?.offers || [];
  const activeLoans = dashboard?.activeLoans || [];
  const overdueLoans = dashboard?.overdueLoans || [];
  const stats = [
    { label: 'Book titles', value: books.length, hint: 'in the catalogue', icon: '▤', kind: 'books' },
    { label: 'Available copies', value: offers.filter((offer) => offer.status === 'available').length, hint: 'ready to borrow', icon: '✓', kind: 'available' },
    { label: 'Active loans', value: activeLoans.length, hint: 'currently with readers', icon: '↗', kind: 'loans' },
    { label: 'Overdue loans', value: overdueLoans.length, hint: 'past the due date', icon: '!', kind: 'overdue' },
  ];

  return (
    <main className="app-shell" id="home">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Bookloop home">
          <span className="brand-mark" aria-hidden="true">B</span><span>Bookloop</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={view === 'dashboard' ? 'nav-button current' : 'nav-button'} type="button" onClick={() => setView('dashboard')}>Dashboard</button>
          <button className={view === 'loans' ? 'nav-button current' : 'nav-button'} type="button" onClick={() => setView('loans')}>Loans</button>
          <button className={view === 'chat-import' ? 'nav-button current' : 'nav-button'} type="button" onClick={() => setView('chat-import')}>Chat import</button>
        </nav>
        <div className="topbar-right">
          <span className={`connection-state ${dashboard?.health ? 'connected' : ''}`}>
            <span className="connection-dot" />
            {dashboard?.health ? 'API connected' : dashboardLoading ? 'Connecting' : 'API unavailable'}
          </span>
          <button className="quiet-button" type="button" onClick={loadDashboard} disabled={dashboardLoading}>
            {dashboardLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      <div className="page-content">
        {view === 'loans' ? <LoansPage onLoanReturned={loadDashboard} /> : view === 'chat-import' ? <ChatImportPage importSummary={importSummary} onImportComplete={setImportSummary} /> : <>
        <section className="page-heading">
          <p className="eyebrow">COMMUNITY LIBRARY</p>
          <h1>Good books, better shared.</h1>
          <p className="subheading">A quick view of shared books and loans that need attention.</p>
        </section>

        {dashboardError && <div className="error-banner" role="alert">
          <div><strong>Couldn’t load the dashboard.</strong><span>{dashboardError}</span></div>
          <button type="button" onClick={loadDashboard}>Try again</button>
        </div>}

        <section className="stats-grid" aria-label="Library overview">
          {stats.map((stat) => (
            <article className={`stat-card ${stat.kind === 'overdue' && stat.value > 0 ? 'stat-card-alert' : ''}`} key={stat.kind}>
              <span className={`stat-icon icon-${stat.kind}`} aria-hidden="true">{stat.icon}</span>
              <p className="stat-label">{stat.label}</p>
              <strong className="stat-value">{dashboardLoading && !dashboard ? '—' : stat.value}</strong>
              <span className="stat-hint">{stat.hint}</span>
            </article>
          ))}
        </section>

        <div className="content-grid">
          <section className="panel search-panel" aria-labelledby="search-title">
            <div className="panel-heading">
              <div><p className="eyebrow">FIND YOUR NEXT READ</p><h2 id="search-title">Search the books</h2></div>
            </div>
            <form className="search-form" onSubmit={handleSearch}>
              <label className="sr-only" htmlFor="book-search">Search by book title</label>
              <input id="book-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “The Namesake”" maxLength="191" required />
              <button className="primary-button" type="submit" disabled={searchLoading}>{searchLoading ? 'Searching…' : 'Search'}</button>
            </form>
            <p className="search-help">Find who has a copy, its pickup area, and whether it’s available.</p>

            {searchError && <div className="inline-error" role="alert">{searchError}</div>}
            {searchLoading && <div className="loading-state" role="status"><span className="spinner" />Looking through the catalogue…</div>}
            {!searchLoading && hasSearched && !searchError && results.length === 0 && (
              <div className="empty-state"><span aria-hidden="true">⌕</span><strong>No matching books found</strong><p>Try another title or a shorter search.</p></div>
            )}
            {!searchLoading && results.length > 0 && <div className="results-wrap">
              <p className="results-count">{results.length} {results.length === 1 ? 'copy' : 'copies'} found</p>
              <div className="table-scroll">
                <table>
                  <thead><tr><th>Book</th><th>Offered by</th><th>Location</th><th>Status</th></tr></thead>
                  <tbody>{results.map((result) => <tr key={result.key}>
                    <td className="book-cell">{result.title}</td>
                    <td>{result.member || '—'}</td>
                    <td>{result.location || '—'}</td>
                    <td>{result.status === 'unlisted'
                      ? <span className="status-badge status-unlisted">No offer listed</span>
                      : <StatusBadge status={result.status} />}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </div>}
          </section>

          <section className="panel attention-panel" aria-labelledby="attention-title">
            <div className="panel-heading attention-heading">
              <div><p className="eyebrow">NEEDS A NUDGE</p><h2 id="attention-title">Overdue loans</h2></div>
              <span className="count-pill">{dashboardLoading && !dashboard ? '—' : overdueLoans.length}</span>
            </div>
            {dashboardLoading && !dashboard ? (
              <div className="loading-state compact" role="status"><span className="spinner" />Loading loans…</div>
            ) : overdueLoans.length === 0 ? (
              <div className="empty-state compact-empty"><span aria-hidden="true">✓</span><strong>All caught up</strong><p>No books are overdue right now.</p></div>
            ) : <ul className="overdue-list">{overdueLoans.map((loan) => <li key={loan.id}>
              <span className="overdue-book-icon" aria-hidden="true">▤</span>
              <div className="overdue-detail"><strong>{loan.book_title}</strong><span>With {loan.borrower_name}</span></div>
              <div className="due-date"><span>Due</span><strong>{formatDate(loan.due_at)}</strong></div>
            </li>)}</ul>}
          </section>
        </div>
        <footer className="page-footer">Made for readers who share. Keep a book moving.</footer>
        </>}
      </div>
    </main>
  );
}
