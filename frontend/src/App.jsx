import { useCallback, useEffect, useState } from 'react';
import {
  createLoan, getActiveLoans, getBookRequests, getBooks, getHealth, getLoans,
  getMembers, getOffers, getOffersForBook, getOverdueLoans, importSampleChat,
  previewChatImport, returnLoan, searchBooks,
} from './api.js';
import './App.css';

const navItems = [
  ['dashboard', 'Dashboard'], ['find-books', 'Find Books'], ['loans', 'Loans'],
  ['book-requests', 'Book Requests'], ['chat-import', 'Chat Import'],
];
const categories = [
  ['lend post', 'Lend posts'], ['seek post', 'Seek posts'], ['informal offer', 'Informal offers'],
  ['informal seeking', 'Informal seeking'], ['borrowing confirmation', 'Borrowing confirmations'],
  ['return confirmation', 'Return confirmations'], ['general message', 'General messages'],
  ['ambiguous message', 'Ambiguous messages'],
];

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  return `${year}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function StatusBadge({ status }) {
  const labels = { available: 'Available to borrow', lent: 'On loan', withdrawn: 'Withdrawn', unlisted: 'No copy offered' };
  return <span className={`status-badge status-${status}`}>{labels[status] || status}</span>;
}
function PageHeading({ eyebrow, title, description, action }) {
  return <section className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="subheading">{description}</p></div>{action}</section>;
}
function Loading({ children = 'Loading information…' }) { return <p className="loading-state" role="status">{children}</p>; }
function ErrorBox({ error, retry }) { return error ? <div className="error-banner" role="alert"><p>{error}</p>{retry && <button className="secondary-button" onClick={retry} type="button">Try again</button>}</div> : null; }

function FindBooksPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function search(event) {
    event.preventDefault();
    if (!query.trim()) return;
    setLoading(true); setError(''); setSearched(true); setResults([]);
    try {
      const books = await searchBooks(query.trim());
      const groups = await Promise.all(books.map(async (book) => ({ book, offers: await getOffersForBook(book.id) })));
      setResults(groups.flatMap(({ book, offers }) => offers.length
        ? offers.map((offer) => ({ key: `offer-${offer.id}`, title: offer.book_title || book.title, lender: offer.member_name, location: offer.location, status: offer.status }))
        : [{ key: `book-${book.id}`, title: book.title, lender: null, location: null, status: 'unlisted' }]));
    } catch (err) { setError(err.message || 'Book search failed.'); }
    finally { setLoading(false); }
  }
  return <>
    <PageHeading eyebrow="COMMUNITY CATALOGUE" title="Find a book to read" description="Search by title and compare copies shared by different neighbours." />
    <section className="panel" aria-labelledby="find-heading">
      <h2 id="find-heading">Search books</h2>
      <form className="search-form" onSubmit={search}>
        <label htmlFor="book-search">Book title</label>
        <div className="search-controls"><input id="book-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="For example, The White Tiger" required />
          <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Searching…' : 'Search books'}</button></div>
      </form>
      <p className="help-text">Each result is a separate physical copy. Availability can differ between neighbours.</p>
      <ErrorBox error={error} />
      {loading && <Loading>Searching the catalogue…</Loading>}
      {!loading && searched && !error && results.length === 0 && <div className="empty-state"><h3>No matching books found</h3><p>Try another title or a shorter search.</p></div>}
      {!loading && results.length > 0 && <div className="card-list" aria-live="polite">{results.map((item) => <article className="book-result" key={item.key}>
        <div><h3>{item.title}</h3><p><strong>Offered by:</strong> {item.lender || 'No member listed'}</p><p><strong>Pickup area:</strong> {item.location || 'Not specified'}</p></div><StatusBadge status={item.status} />
      </article>)}</div>}
    </section>
  </>;
}

function DashboardPage({ onRefresh, loading, error, data }) {
  const books = data?.books || []; const offers = data?.offers || []; const members = data?.members || [];
  const loans = data?.loans || []; const active = loans.filter((loan) => !loan.returned_at);
  const overdue = active.filter((loan) => loan.due_at && new Date(loan.due_at).getTime() < Date.now());
  const requests = data?.requests || [];
  const stats = [
    ['Members', members.length], ['Book titles', books.length],
    ['Available copies', offers.filter((offer) => offer.status === 'available').length],
    ['Active loans', active.length], ['Overdue loans', overdue.length],
  ];
  const activity = loans.flatMap((loan) => [
    { key: `loan-${loan.id}`, date: loan.lent_at, text: `${loan.borrower_name} borrowed ${loan.book_title}` },
    ...(loan.returned_at ? [{ key: `return-${loan.id}`, date: loan.returned_at, text: `${loan.borrower_name} returned ${loan.book_title}` }] : []),
  ]).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  return <>
    <PageHeading eyebrow="YOUR NEIGHBOURHOOD LIBRARY" title="Good books are better shared" description="A welcoming place to find a read, lend a copy and keep track of returns." action={<button className="secondary-button" type="button" onClick={onRefresh} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh dashboard'}</button>} />
    <ErrorBox error={error} retry={onRefresh} />
    <section className="stats-grid" aria-label="Library overview">{stats.map(([label, value]) => <article className={`stat-card ${label === 'Overdue loans' && value ? 'stat-card-alert' : ''}`} key={label}><h2>{label}</h2><strong>{loading && !data ? '—' : value}</strong></article>)}</section>
    {overdue.length > 0 && <section className="notice-card overdue-notice" aria-labelledby="overdue-heading"><h2 id="overdue-heading">Overdue books need attention</h2><p>{overdue.length} {overdue.length === 1 ? 'copy is' : 'copies are'} past the expected return date. Please contact the borrower kindly.</p><ul>{overdue.slice(0, 5).map((loan) => <li key={loan.id}><strong>{loan.book_title}</strong> — with {loan.borrower_name}; due {formatDate(loan.due_at)}</li>)}</ul></section>}
    <div className="dashboard-columns">
      <section className="panel"><h2>Recent lending and returns</h2>{loading && !data ? <Loading /> : activity.length ? <ul className="activity-list">{activity.map((item) => <li key={item.key}><span>{item.text}</span><time>{formatDate(item.date)}</time></li>)}</ul> : <p className="empty-state">No lending activity has been recorded yet.</p>}</section>
      <section className="panel"><h2>Book requests</h2><p className="help-text">Requests stay open until members confirm what happened.</p>{loading && !data ? <Loading /> : <><p className="request-count">{requests.length} open requests</p><button className="secondary-button" type="button" onClick={() => window.dispatchEvent(new CustomEvent('bookloop:navigate', { detail: 'book-requests' }))}>View book requests</button></>}</section>
    </div>
  </>;
}

function LoansPage({ onLoanChanged }) {
  const [filter, setFilter] = useState('all'); const [loans, setLoans] = useState([]); const [offers, setOffers] = useState([]); const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true); const [optionsLoading, setOptionsLoading] = useState(true);
  const [error, setError] = useState(''); const [optionsError, setOptionsError] = useState(''); const [formError, setFormError] = useState(''); const [notice, setNotice] = useState('');
  const [returning, setReturning] = useState(null); const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(() => { const due = new Date(); due.setDate(due.getDate() + 14); return { offerId: '', borrowerId: '', lentAt: localDateValue(), dueAt: localDateValue(due) }; });
  const loadLoans = useCallback(async () => { setLoading(true); setError(''); try { setLoans(await getLoans()); } catch (err) { setError(err.message || 'Could not load loans.'); } finally { setLoading(false); } }, []);
  const loadOptions = useCallback(async () => { setOptionsLoading(true); setOptionsError(''); try { const [allOffers, allMembers] = await Promise.all([getOffers(), getMembers()]); setOffers(allOffers.filter((offer) => offer.status === 'available')); setMembers(allMembers); } catch (err) { setOptionsError(err.message || 'Could not load available copies and members.'); } finally { setOptionsLoading(false); } }, []);
  useEffect(() => { loadLoans(); loadOptions(); }, [loadLoans, loadOptions]);
  const visible = loans.filter((loan) => filter === 'returned' ? Boolean(loan.returned_at) : filter === 'active' ? !loan.returned_at : filter === 'overdue' ? !loan.returned_at && loan.due_at && new Date(loan.due_at).getTime() < Date.now() : true);
  function status(loan) { if (loan.returned_at) return 'Returned'; return loan.due_at && new Date(loan.due_at).getTime() < Date.now() ? 'Overdue' : 'Active'; }
  async function submit(event) { event.preventDefault(); setFormError(''); setNotice(''); if (!form.offerId || !form.borrowerId || !form.lentAt || !form.dueAt) { setFormError('Choose an available copy and borrower, then enter both dates.'); return; } if (form.dueAt <= form.lentAt) { setFormError('Expected return date must be after the lending date.'); return; } setCreating(true); try { await createLoan({ offer_id: Number(form.offerId), borrower_id: Number(form.borrowerId), lent_at: form.lentAt, due_at: form.dueAt }); setNotice('Loan created. This copy is now on loan.'); setForm((old) => ({ ...old, offerId: '' })); await Promise.all([loadLoans(), loadOptions(), onLoanChanged()]); } catch (err) { setFormError(err.message || 'Could not create this loan.'); } finally { setCreating(false); } }
  async function markReturned(id) { setReturning(id); setNotice(''); setError(''); try { await returnLoan(id); setNotice('Book marked as returned. The copy is available again.'); await Promise.all([loadLoans(), loadOptions(), onLoanChanged()]); } catch (err) { setError(err.message || 'Could not mark this loan as returned.'); } finally { setReturning(null); } }
  const filters = [['all', 'All'], ['active', 'Active'], ['overdue', 'Overdue'], ['returned', 'Returned']];
  return <>
    <PageHeading eyebrow="LENDING DESK" title="Loans and returns" description="Record a lending handoff, see what is due and keep the return history." action={<button className="secondary-button" type="button" onClick={loadLoans} disabled={loading}>Refresh loans</button>} />
    <section className="panel create-loan-panel"><h2>Create a loan</h2><p className="help-text">Only copies marked available can be selected.</p>
      {formError && <p className="inline-error" role="alert">{formError}</p>}{notice && <p className="success-banner" role="status">{notice}</p>}{optionsError && <ErrorBox error={optionsError} retry={loadOptions} />}
      {optionsLoading ? <Loading>Loading members and available copies…</Loading> : <form className="loan-form" onSubmit={submit}>
        <label htmlFor="loan-offer">Available book copy<select id="loan-offer" value={form.offerId} onChange={(event) => setForm({ ...form, offerId: event.target.value })} disabled={creating || Boolean(optionsError)} required><option value="">Choose a book and lender</option>{offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.book_title} — {offer.member_name}{offer.location ? ` · ${offer.location}` : ''}</option>)}</select></label>
        {form.offerId && (() => { const offer = offers.find((item) => String(item.id) === form.offerId); return offer ? <p className="selected-offer" aria-live="polite"><strong>Book:</strong> {offer.book_title} <span aria-hidden="true"> | </span><strong>Lender:</strong> {offer.member_name}</p> : null; })()}
        <label htmlFor="loan-borrower">Borrower<select id="loan-borrower" value={form.borrowerId} onChange={(event) => setForm({ ...form, borrowerId: event.target.value })} disabled={creating || Boolean(optionsError)} required><option value="">Choose a member</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
        <label htmlFor="loan-lent">Lending date<input id="loan-lent" type="date" value={form.lentAt} onChange={(event) => setForm({ ...form, lentAt: event.target.value })} required /></label>
        <label htmlFor="loan-due">Expected return date<input id="loan-due" type="date" value={form.dueAt} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} required /></label>
        <button className="primary-button" type="submit" disabled={creating || optionsLoading || !offers.length || !members.length}>{creating ? 'Creating loan…' : 'Create loan'}</button>
        {!optionsLoading && !offers.length && <p className="empty-state">There are no available copies to lend right now.</p>}
      </form>}
    </section>
    <section className="panel"><div className="section-title-row"><h2>Loan history</h2><div className="filter-group" role="group" aria-label="Filter loans">{filters.map(([value, label]) => <button key={value} className={`filter-button ${filter === value ? 'selected' : ''}`} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div></div>
      <ErrorBox error={error} retry={loadLoans} />{loading ? <Loading>Loading loan records…</Loading> : visible.length === 0 ? <div className="empty-state"><h3>No {filter === 'all' ? '' : `${filter} `}loans</h3><p>Records will appear here as copies are borrowed.</p></div> : <div className="card-list">{visible.map((loan) => <article className={`loan-card loan-${status(loan).toLowerCase()}`} key={loan.id}><div className="loan-card-head"><h3>{loan.book_title || 'Book title unavailable'}</h3><span className={`loan-status loan-status-${status(loan).toLowerCase()}`}>{status(loan)}</span></div><dl><div><dt>Borrower</dt><dd>{loan.borrower_name || 'Not recorded'}</dd></div><div><dt>Lender</dt><dd>{loan.lender_name || 'Not recorded'}</dd></div><div><dt>Lent</dt><dd>{formatDate(loan.lent_at)}</dd></div><div><dt>Due</dt><dd>{formatDate(loan.due_at)}</dd></div><div><dt>Returned</dt><dd>{formatDate(loan.returned_at)}</dd></div></dl>{!loan.returned_at && <button className="primary-button" type="button" onClick={() => markReturned(loan.id)} disabled={returning === loan.id}>{returning === loan.id ? 'Recording return…' : 'Mark returned'}</button>}</article>)}</div>}
    </section>
  </>;
}

function BookRequestsPage() {
  const [requests, setRequests] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async () => { setLoading(true); setError(''); try { setRequests(await getBookRequests()); } catch (err) { setError(err.message || 'Could not load book requests.'); } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);
  return <><PageHeading eyebrow="NEIGHBOUR REQUESTS" title="Books people are looking for" description="Requests come from chat messages. A possible match is a suggestion, not proof that a book was lent." action={<button className="secondary-button" onClick={load} type="button" disabled={loading}>Refresh requests</button>} />
    <ErrorBox error={error} retry={load} />{loading ? <Loading>Loading requests…</Loading> : requests.length === 0 ? <section className="panel empty-state"><h2>No requests found</h2><p>Book requests from chat messages will be shown here.</p></section> : <div className="request-list">{requests.map((request) => <article className="panel request-card" key={request.id}><div className="request-card-title"><div><p className="eyebrow">REQUEST FROM CHAT</p><h2>{request.title || 'Book title needs review'}</h2></div><span className="open-label">Open request</span></div><p><strong>Requested by:</strong> {request.member}</p><p><strong>Preferred area:</strong> {request.location}</p><blockquote>{request.message}</blockquote><p className="help-text">Message date: {formatDate(request.sent_at)}</p>{request.possibleMatches.length ? <div className="possible-matches"><h3>Possible available copies</h3><ul>{request.possibleMatches.map((offer) => <li key={offer.id}><strong>{offer.member_name}</strong>{offer.location ? ` — ${offer.location}` : ''} <StatusBadge status="available" /></li>)}</ul><p className="help-text">Please confirm with both members. A possible match does not mean the request was fulfilled.</p></div> : <p className="help-text">No matching available copy is listed at the moment. This request is not marked fulfilled.</p>}</article>)}</div>}</>;
}

function needsManualReview(message) {
  return message.category === 'ambiguous message' || message.category === 'return confirmation' || Number(message.copyAvailability?.lent || 0) > 0 || (message.category === 'borrowing confirmation' && /has been picked up/i.test(message.body) && /agree on the return date/i.test(message.body));
}
function ChatImportPage({ importSummary, onImportComplete }) {
  const [preview, setPreview] = useState(null); const [previewLoading, setPreviewLoading] = useState(false); const [importLoading, setImportLoading] = useState(false); const [error, setError] = useState('');
  async function loadPreview() { setPreviewLoading(true); setError(''); try { setPreview(await previewChatImport()); } catch (err) { setError(err.message || 'Could not preview chat.'); } finally { setPreviewLoading(false); } }
  async function importChat() { if (!preview || importSummary || importLoading) return; setImportLoading(true); setError(''); try { onImportComplete(await importSampleChat()); } catch (err) { setError(err.message || 'Could not import chat.'); } finally { setImportLoading(false); } }
  const review = (preview?.messages || []).filter(needsManualReview);
  return <><PageHeading eyebrow="WHATSAPP ARCHIVE" title="Preview and import chat" description="Read the messages and review uncertain details before importing. Ambiguous chat does not create a loan." />
    <section className="panel"><div className="section-title-row"><h2>Chat file</h2><button className="primary-button" type="button" onClick={loadPreview} disabled={previewLoading}>{previewLoading ? 'Previewing…' : 'Preview WhatsApp chat'}</button></div><p className="help-text">Import happens only after you press the import button. Existing messages are protected from duplicate imports.</p><ErrorBox error={error} />{previewLoading && <Loading>Reading chat messages…</Loading>}
      {!previewLoading && preview && <><div className="preview-meta"><strong>{preview.totalMessages} messages found</strong><span>{preview.source}</span></div><h3>Message categories</h3><div className="category-grid">{categories.map(([key, label]) => <article className="category-card" key={key}><span>{label}</span><strong>{preview.categoryCounts?.[key] || 0}</strong></article>)}</div><section className="review-section"><h3>Messages for manual review ({review.length})</h3><p className="help-text">Original message text is shown so a person can decide what it means.</p>{review.length ? <div className="review-list">{review.map((message) => <article className="review-item" key={message.index}><div className="review-meta"><strong>Message {message.index}: {message.sender || 'Unknown sender'}</strong><span>{message.date}{message.time ? `, ${message.time}` : ''} · {message.category}</span></div><p>{message.originalText || message.body}</p>{message.reviewNote && <p className="help-text">{message.reviewNote}</p>}</article>)}</div> : <p>No messages need manual review.</p>}</section>
        {importSummary ? <section className="import-summary" aria-live="polite"><h3>Import result</h3><p>{importSummary.messagesImported === 0 && importSummary.messagesAlreadyPresent > 0 ? `No new messages were added. ${importSummary.messagesAlreadyPresent} were already present.` : `${importSummary.messagesImported} messages were added.`}</p><div className="summary-grid">{[['Messages added', importSummary.messagesImported], ['Members created', importSummary.membersCreated], ['Books created', importSummary.booksCreated], ['Offers created', importSummary.offersCreated], ['Loans created', importSummary.loansCreated], ['For review', importSummary.messagesRequiringReview]].map(([label, value]) => <div key={label}><strong>{value ?? 0}</strong><span>{label}</span></div>)}</div><p>This result stays visible while you move between pages.</p></section> : <button className="primary-button" type="button" onClick={importChat} disabled={importLoading}>{importLoading ? 'Importing…' : 'Import chat to database'}</button>}</>}
      {!previewLoading && !preview && !error && <p className="empty-state">Choose Preview WhatsApp chat to see messages and review items.</p>}
    </section></>;
}

export default function App() {
  const [view, setView] = useState('dashboard'); const [importSummary, setImportSummary] = useState(null);
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const loadDashboard = useCallback(async () => { setLoading(true); setError(''); try { const [health, members, books, offers, loans, requests] = await Promise.all([getHealth(), getMembers(), getBooks(), getOffers(), getLoans(), getBookRequests()]); setData({ health, members, books, offers, loans, requests }); } catch (err) { setError(err.message || 'Could not load dashboard information.'); } finally { setLoading(false); } }, []);
  useEffect(() => { loadDashboard(); }, [loadDashboard]);
  useEffect(() => { const onNavigate = (event) => setView(event.detail); window.addEventListener('bookloop:navigate', onNavigate); return () => window.removeEventListener('bookloop:navigate', onNavigate); }, []);
  return <div className="app-shell"><header className="topbar"><a className="brand" href="#main" onClick={(event) => { event.preventDefault(); setView('dashboard'); }}><span className="brand-mark" aria-hidden="true">B</span><span>Neighbourhood Bookshare</span></a><nav className="main-nav" aria-label="Main navigation">{navItems.map(([key, label]) => <button key={key} className={`nav-button ${view === key ? 'current' : ''}`} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => setView(key)}>{label}</button>)}</nav><span className={`connection-state ${data?.health ? 'connected' : ''}`} role="status">{data?.health ? 'Service connected' : loading ? 'Connecting…' : 'Service unavailable'}</span></header>
    <main className="page-content" id="main">{view === 'dashboard' ? <DashboardPage onRefresh={loadDashboard} loading={loading} error={error} data={data} /> : view === 'find-books' ? <FindBooksPage /> : view === 'loans' ? <LoansPage onLoanChanged={loadDashboard} /> : view === 'book-requests' ? <BookRequestsPage /> : <ChatImportPage importSummary={importSummary} onImportComplete={setImportSummary} />}</main>
    <footer className="site-footer">A community library works when we share books with care.</footer></div>;
}
