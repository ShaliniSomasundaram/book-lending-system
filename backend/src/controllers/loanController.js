const loanService = require('../services/loanService');

function parseId(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseDateTime(value, field, useEndOfDay = false) {
  if (typeof value !== 'string') return { error: `${field} is required and must be a date/time string` };
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(value.trim());
  if (!match) return { error: `${field} must use YYYY-MM-DD or YYYY-MM-DD HH:mm:ss format` };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] === undefined ? (useEndOfDay ? 23 : 0) : Number(match[4]);
  const minute = match[5] === undefined ? (useEndOfDay ? 59 : 0) : Number(match[5]);
  const second = match[6] === undefined ? (useEndOfDay && match[4] === undefined ? 59 : 0) : Number(match[6]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
      || hour > 23 || minute > 59 || second > 59) {
    return { error: `${field} is not a valid date/time` };
  }
  const normalized = `${match[1]}-${match[2]}-${match[3]} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  return { value: normalized };
}

function validateLoan(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }
  const offerId = parseId(body.offer_id);
  const borrowerId = parseId(body.borrower_id);
  if (!offerId) return { error: 'offer_id must be a positive integer' };
  if (!borrowerId) return { error: 'borrower_id must be a positive integer' };
  const lentAt = parseDateTime(body.lent_at, 'lent_at');
  if (lentAt.error) return lentAt;
  const dueAt = parseDateTime(body.due_at, 'due_at', true);
  if (dueAt.error) return dueAt;
  if (dueAt.value <= lentAt.value) return { error: 'due_at must be later than lent_at' };
  return { value: { offer_id: offerId, borrower_id: borrowerId, lent_at: lentAt.value, due_at: dueAt.value } };
}

async function getAll(req, res, next) {
  try {
    return res.status(200).json(await loanService.getAllLoans());
  } catch (error) {
    return next(error);
  }
}

async function getOne(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const loan = await loanService.getLoanById(id);
    if (!loan) return res.status(404).json({ error: 'Loan not found' });
    return res.status(200).json(loan);
  } catch (error) {
    return next(error);
  }
}

async function getActive(req, res, next) {
  try {
    return res.status(200).json(await loanService.getActiveLoans());
  } catch (error) {
    return next(error);
  }
}

async function getOverdue(req, res, next) {
  try {
    return res.status(200).json(await loanService.getOverdueLoans());
  } catch (error) {
    return next(error);
  }
}

async function getByMember(req, res, next) {
  const memberId = parseId(req.params.memberId);
  if (!memberId) return res.status(400).json({ error: 'member id must be a positive integer' });
  try {
    if (!await loanService.memberExists(memberId)) {
      return res.status(404).json({ error: 'Member not found' });
    }
    return res.status(200).json(await loanService.getLoansByMemberId(memberId));
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  const validation = validateLoan(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    if (!await loanService.memberExists(validation.value.borrower_id)) {
      return res.status(404).json({ error: 'Borrower not found' });
    }
    const result = await loanService.createLoan(validation.value);
    if (result.notFound) return res.status(404).json({ error: result.notFound });
    if (result.conflict) return res.status(409).json({ error: result.conflict });
    return res.status(201).json(result.loan);
  } catch (error) {
    return next(error);
  }
}

async function markReturned(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const result = await loanService.returnLoan(id);
    if (result.notFound) return res.status(404).json({ error: 'Loan not found' });
    if (result.conflict) return res.status(409).json({ error: result.conflict });
    return res.status(200).json(result.loan);
  } catch (error) {
    return next(error);
  }
}

module.exports = { getAll, getOne, getActive, getOverdue, getByMember, create, markReturned };
