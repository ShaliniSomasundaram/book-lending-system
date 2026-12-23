const bookService = require('../services/bookService');

function parseId(value) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validateTitle(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }
  if (typeof body.title !== 'string' || !body.title.trim()) {
    return { error: 'title is required and must be a non-empty string' };
  }
  const title = body.title.trim();
  if (title.length > 191) return { error: 'title must be at most 191 characters' };
  return { value: { title } };
}

function handleDatabaseError(error, res, next) {
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A book with this title already exists' });
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return res.status(409).json({ error: 'Book is referenced by another record' });
  }
  return next(error);
}

async function getAll(req, res, next) {
  try {
    return res.status(200).json(await bookService.getAllBooks());
  } catch (error) {
    return next(error);
  }
}

async function getOne(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const book = await bookService.getBookById(id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    return res.status(200).json(book);
  } catch (error) {
    return next(error);
  }
}

async function search(req, res, next) {
  const title = req.query.title;
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title query parameter is required' });
  }
  if (title.trim().length > 191) {
    return res.status(400).json({ error: 'title must be at most 191 characters' });
  }
  try {
    return res.status(200).json(await bookService.searchBooksByTitle(title.trim()));
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  const validation = validateTitle(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const book = await bookService.createBook(validation.value);
    return res.status(201).json(book);
  } catch (error) {
    return handleDatabaseError(error, res, next);
  }
}

async function update(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  const validation = validateTitle(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const book = await bookService.updateBook(id, validation.value);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    return res.status(200).json(book);
  } catch (error) {
    return handleDatabaseError(error, res, next);
  }
}

async function remove(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const deleted = await bookService.deleteBook(id);
    if (!deleted) return res.status(404).json({ error: 'Book not found' });
    return res.status(204).end();
  } catch (error) {
    return handleDatabaseError(error, res, next);
  }
}

module.exports = { getAll, getOne, search, create, update, remove };
