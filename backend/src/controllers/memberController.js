const memberService = require('../services/memberService');

function parseId(value) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validateMember(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }
  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { error: 'name is required and must be a non-empty string' };
  }
  const name = body.name.trim();
  if (name.length > 120) return { error: 'name must be at most 120 characters' };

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
  return { value: { name, location } };
}

async function getAll(req, res, next) {
  try {
    res.status(200).json(await memberService.getAllMembers());
  } catch (error) {
    next(error);
  }
}

async function getOne(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const member = await memberService.getMemberById(id);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    return res.status(200).json(member);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  const validation = validateMember(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const member = await memberService.createMember(validation.value);
    return res.status(201).json(member);
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  const validation = validateMember(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error });
  try {
    const member = await memberService.updateMember(id, validation.value);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    return res.status(200).json(member);
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
  try {
    const deleted = await memberService.deleteMember(id);
    if (!deleted) return res.status(404).json({ error: 'Member not found' });
    return res.status(204).end();
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
      return res.status(409).json({ error: 'Member is referenced by another record' });
    }
    return next(error);
  }
}

module.exports = { getAll, getOne, create, update, remove };
