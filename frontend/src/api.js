const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}`);
  }

  return data;
}

export const getHealth = () => request('/health');
export const getMembers = () => request('/members');
export const getBooks = () => request('/books');
export const getOffers = () => request('/offers');
export const getActiveLoans = () => request('/loans/active');
export const getOverdueLoans = () => request('/loans/overdue');
export const getLoans = () => request('/loans');
export const createLoan = (loan) => request('/loans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(loan) });
export const searchBooks = (title) => request(`/books/search?title=${encodeURIComponent(title)}`);
export const getOffersForBook = (bookId) => request(`/offers/book/${encodeURIComponent(bookId)}`);
export const returnLoan = (loanId) => request(`/loans/${encodeURIComponent(loanId)}/return`, { method: 'POST' });
export const previewChatImport = () => request('/chat-import/preview');
export const importSampleChat = () => request('/chat-import/import', { method: 'POST' });
export const getBookRequests = () => request('/chat-import/requests');
