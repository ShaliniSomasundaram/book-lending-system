const offerService = require('../services/offerService');

const allowedStatuses = new Set(['available', 'lent', 'withdrawn']);

function parseId(value) {
  if (!/^\d+$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validateOffer(body, isUpdate = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }
  const bookId = parseId(body.book_id);
  const memberId = parseId(body.member_id);
  if (!bookId) return { error: 'book_id must be a positive integer' };
  if (!memberId) return { error: 'member_id must be a positive integer' };

  let location = body.location;
  if (location === undefined || location === '') location = null;
  if (location !== null && typeof location !== 'string') {
    return { error: 'location must be a string or null' };
  }
  if (typeof location === 'string') {
    location = location.trim() || null;
    if (location && location.length > 120) {
      return { error: 'location must be at most 120 characters' };
    }
  }

  let status = body.status;
  if (status === undefined && !isUpdate) status = 'available';
  if (status !== undefined && !allowedStatuses.has(status)) {
    return { error: 'status must be available, lent, or withdrawn' };
  }
  return { value: { book_id: bookId, member_id: memberId, location, status } };
}

async function validateReferences({ book_id, member_id }) {
  const [bookExists, memberExists] = await Promise.all([
    offerService.bookExists(book_id),
    offerService.memberExists(member_id),
  ]);
  if (!bookExists) return { error: 'Book not found' };
  if (!memberExists) return { error: 'Member not found' };
  return {};
}

async function getAll(req, res, next) {
  try {
    return res.status(200).json(await offerService.getAllOffers());
  } catch (error) {
    return next(error);
  }
}

async function getOne(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const offer = await offerService.getOfferById(id);
    if (!offer) return res.status(404).json({ error: 'Offer not found' });
    return res.status(200).json(offer);
  } catch (error) {
    return next(error);
  }
}

async function getByMember(req, res, next) {
  const memberId = parseId(req.params.memberId);
  if (!memberId) return res.status(400).json({ error: 'member id must be a positive integer' });
  try {
    if (!await offerService.memberExists(memberId)) {
      return res.status(404).json({ error: 'Member not found' });
    }
    return res.status(200).json(await offerService.getOffersByMemberId(memberId));
  } catch (error) {
    return next(error);
  }
}

async function getByBook(req, res, next) {
  const bookId = parseId(req.params.bookId);
  if (!bookId) return res.status(400).json({ error: 'book id must be a positive integer' });
  try {
    if (!await offerService.bookExists(bookId)) {
      return res.status(404).json({ error: 'Book not found' });
    }
    return res.status(200).json(await offerService.getOffersByBookId(bookId));
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  const validation = validateOffer(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const referenceError = await validateReferences(validation.value);
    if (referenceError.error) return res.status(404).json({ error: referenceError.error });
    const offer = await offerService.createOffer(validation.value);
    return res.status(201).json(offer);
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  const validation = validateOffer(req.body, true);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const referenceError = await validateReferences(validation.value);
    if (referenceError.error) return res.status(404).json({ error: referenceError.error });
    const result = await offerService.updateOffer(id, validation.value);
    if (result.conflict) return res.status(409).json({ error: result.conflict });
    if (!result.offer) return res.status(404).json({ error: 'Offer not found' });
    return res.status(200).json(result.offer);
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const result = await offerService.deleteOffer(id);
    if (result.conflict) return res.status(409).json({ error: result.conflict });
    if (!result.deleted) return res.status(404).json({ error: 'Offer not found' });
    return res.status(204).end();
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
      return res.status(409).json({ error: 'Offer has loan history and cannot be deleted' });
    }
    return next(error);
  }
}

module.exports = { getAll, getOne, getByMember, getByBook, create, update, remove };
