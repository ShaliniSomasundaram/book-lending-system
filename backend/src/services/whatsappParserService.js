const fs = require('fs/promises');
const path = require('path');

const categories = [
  'lend post',
  'seek post',
  'informal offer',
  'informal seeking',
  'borrowing confirmation',
  'return confirmation',
  'general message',
  'ambiguous message',
];

const datePattern = '(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{4}[./-]\\d{1,2}[./-]\\d{1,2})';
const timePattern = '\\d{1,2}:\\d{2}(?::\\d{2})?\\s*(?:am|pm)?';

function parseHeader(line) {
  const androidPattern = new RegExp(`^(${datePattern}),?\\s+(${timePattern})\\s+-\\s+(.*)$`, 'i');
  const iosPattern = new RegExp(`^\\[(${datePattern}),\\s*(${timePattern})\\]\\s+(.*)$`, 'i');
  const android = androidPattern.exec(line);
  const ios = iosPattern.exec(line);
  const match = android || ios;
  if (!match) return null;

  const remainder = match[3];
  const senderMatch = /^([^:]+):\s?([\s\S]*)$/.exec(remainder);
  return {
    date: match[1],
    time: match[2].trim(),
    sender: senderMatch ? senderMatch[1].trim() : null,
    firstBodyLine: senderMatch ? senderMatch[2] : remainder,
  };
}

function splitTitleCandidate(candidate) {
  const value = candidate.trim().replace(/["“”']/g, '').trim();
  if (!value) return [];
  const parts = value.split(/\s+and\s+(?=[A-Z“"'])/).map((part) => part.trim());
  return parts.filter(Boolean);
}

function extractBooks(body, locations) {
  const candidates = [];
  const add = (value) => {
    for (const title of splitTitleCandidate(value)) {
      if (!/^(?:it|this|that|book|copy)(?:\s|$)/i.test(title)) candidates.push(title);
    }
  };

  const fieldPattern = /\b(?:book\s+title|book)\s*:\s*([^\r\n]*?)(?=\s+location\s*:|\r?\n|$)/gi;
  for (const match of body.matchAll(fieldPattern)) add(match[1]);

  for (const match of body.matchAll(/["“]([^"”]+)["”]/g)) add(match[1]);

  const pickedUpSubjectPattern = /\b([A-Z][^.!?\r\n]+?)\s+has been picked up\b/g;
  for (const match of body.matchAll(pickedUpSubjectPattern)) add(match[1]);

  const subjectPattern = /\b([^.!?\r\n]+?)\s+is\s+(?:still\s+available|available\s+again)\b/gi;
  for (const match of body.matchAll(subjectPattern)) {
    add(match[1].replace(/^(?:anyone know if|do you know if|if|whether|and|but)\s+/i, ''));
  }

  const cuePattern = /\b(?:cop(?:y|ies)\s+of|looking\s+for|searching\s+for|need(?!\s+another\s+week)|borrowed|borrowing|borrow|collected|picked\s+up|returned|return(?!\s+(?:date|it|by))|lending|lend|anyone\s+have|anyone\s+has|anyone\s+got|has\s+anyone\s+got|does\s+anyone\s+have|is\s+anyone\s+lending)\s+(?:a\s+)?(?:my\s+)?(?:(?:copy|copies|book)\s+of\s+)?([^.!?\r\n,]+?)(?=\s+(?:from|to|near|around|at|pickup|pick\s+up|i\s+can|i['’]m|please|will|but|is\s+still\s+available|is\s+currently|has\s+been|today|yesterday|this|one\s+is|i\s+lent|it|by|back|next\s+month)\b|[.!?,\r\n]|$)/gi;
  for (const match of body.matchAll(cuePattern)) {
    if (!/["“”]/.test(match[1])) add(match[1]);
  }

  const unique = [];
  const seen = new Set();
  for (const candidate of candidates) {
    const title = candidate.trim().replace(/["“”']/g, '').trim();
    const key = title.toLocaleLowerCase();
    if (title && !seen.has(key)) {
      seen.add(key);
      unique.push(title);
    }
  }
  return unique.map((title) => ({
    title,
    location: unique.length === 1 && locations.length === 1 ? locations[0] : null,
  }));
}

function extractLocations(body) {
  const locations = [];
  const add = (value) => {
    const cleaned = value
      .trim()
      .replace(/\s+(?:would work|would be fine|works for me).*$/i, '')
      .replace(/[.!?;]+$/, '')
      .trim();
    if (cleaned && !locations.some((location) => location.toLowerCase() === cleaned.toLowerCase())) {
      locations.push(cleaned);
    }
  };

  const explicitPattern = /\blocation\s*:\s*([^\r\n]+)/gi;
  for (const match of body.matchAll(explicitPattern)) add(match[1]);

  const phrasePattern = /\b(?:pickup\s+in|pick\s+up\s+in|available\s+in|near|around|anywhere\s+around|i['’]m\s+in|i['’]m\s+near)\s+([^.!?\r\n,;]+)/gi;
  for (const match of body.matchAll(phrasePattern)) add(match[1]);
  const trailingPickupPattern = /\b([A-Z][A-Za-z0-9-]*(?:\s+[A-Z][A-Za-z0-9-]*)*)\s+pickup\b/g;
  for (const match of body.matchAll(trailingPickupPattern)) add(match[1]);
  return locations;
}

function extractCopyDetails(body) {
  const match = /\bone is available in\s+([^.;\r\n]+)[.;]?\s*the other is currently lent out\b/i.exec(body);
  if (!match) return [];
  return [
    { status: 'available', location: match[1].trim() },
    { status: 'lent', location: null },
  ];
}

function classifyMessage(sender, body) {
  const value = body.trim();
  const lower = value.toLowerCase();
  const isAdmin = /admin/i.test(sender || '');
  if (isAdmin || /^(?:reminder:|if you borrow|please avoid|please confirm)/i.test(value)) {
    return { category: 'general message', reason: null };
  }
  if (/#\s*lendpost\b/i.test(value)) return { category: 'lend post', reason: null };
  if (/#\s*seekpost\b/i.test(value)) return { category: 'seek post', reason: null };

  if (/\b(?:I|[A-Z][a-z][\w.-]*)\s+returned\b/.test(value)) {
    return { category: 'return confirmation', reason: null };
  }
  if (/\bhas been returned\b/i.test(value) && !value.includes('?')) {
    return { category: 'return confirmation', reason: null };
  }
  if (/\b(?:haven't borrowed|have not borrowed|didn't borrow|did not borrow)\b/i.test(value)) {
    return { category: 'general message', reason: 'Explicitly says the sender has not borrowed the book.' };
  }
  if (/\b(?:can't remember|cannot remember|not sure|i think .*confirm|currently with someone|available again)\b/i.test(value)
      || (/\b(?:lent|borrowed|returned)\b/i.test(lower) && value.includes('?'))
      || (/^interested\b/i.test(lower) && extractBooks(value, []).length === 0)) {
    return { category: 'ambiguous message', reason: 'Message refers to a possible loan, return, or reply but lacks a safely linkable event or book detail.' };
  }
  if (/\b(?:i\s+)?(?:borrowed|collected|picked\s+up)\b/i.test(value)
      || /\bhas been picked up\b/i.test(value)
      || /\bneed another week\b/i.test(value)
      || /\bbring it back by\b/i.test(value)) {
    return { category: 'borrowing confirmation', reason: null };
  }
  if (/\b(?:i have (?:a copy|two copies)|i can lend|anyone interested in borrowing my copy)\b/i.test(value)) {
    return { category: 'informal offer', reason: null };
  }
  if (/\b(?:looking for|searching for|need|anyone have|anyone has|anyone got|has anyone got|does anyone have|is anyone lending|anyone lending|can i borrow|i can borrow|i can collect|anyone know if)\b/i.test(value)) {
    return { category: 'informal seeking', reason: null };
  }
  if (/\b(?:i can lend|my copy is currently with someone|currently lent out)\b/i.test(value)) {
    return { category: 'ambiguous message', reason: 'Offer is mentioned, but the copy is not available or its current borrower is unknown.' };
  }
  if (/\bstill available\b/i.test(value)) {
    return { category: 'informal offer', reason: 'Availability update; do not create a second offer.' };
  }
  if (/\b(?:lent out|currently lent)\b/i.test(value)) {
    return { category: 'ambiguous message', reason: 'A copy is said to be lent, but the borrower or specific copy is not identified.' };
  }
  return { category: 'general message', reason: null };
}

function parseWhatsAppText(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const messages = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    const body = current.bodyLines.join('\n');
    const classification = classifyMessage(current.sender, body);
    const locations = extractLocations(body);
    const books = extractBooks(body, locations);
  const availabilityMention = /\b(?:still available|available again)\b/i.test(body);
  const availabilityUpdate = availabilityMention && !body.includes('?');
    const multiCopyMatch = /\b(two|three|four|\d+)\s+copies\b/i.exec(body);
    messages.push({
      index: messages.length + 1,
      date: current.date,
      time: current.time,
      sender: current.sender,
      body,
      originalText: [current.headerLine, ...current.continuationLines].join('\n'),
      category: classification.category,
      reviewNote: classification.reason
        || (classification.category === 'borrowing confirmation' && books.length === 0
          ? 'Loan is mentioned but the book title is absent from this message; do not link without context.'
          : null)
        || (classification.category === 'borrowing confirmation' && /\b(?:next month|soon|later)\b/i.test(body)
          ? 'Borrowing is confirmed, but the stated return timing is vague.'
          : null),
      books: books.map((book) => ({ ...book, createsOffer: !availabilityUpdate && (classification.category === 'lend post' || classification.category === 'informal offer') })),
      locations,
      isAvailabilityUpdate: availabilityUpdate,
      isAvailabilityQuery: availabilityMention && body.includes('?'),
      copyCount: multiCopyMatch ? Number.isNaN(Number(multiCopyMatch[1])) ? 2 : Number(multiCopyMatch[1]) : null,
      copyAvailability: /one is available.*other is currently lent out/i.test(body)
        ? { available: 1, lent: 1 }
        : null,
      copyDetails: extractCopyDetails(body),
    });
    current = null;
  };

  for (const line of lines) {
    const header = parseHeader(line);
    if (header) {
      flush();
      current = {
        headerLine: line,
        date: header.date,
        time: header.time,
        sender: header.sender,
        bodyLines: [header.firstBodyLine],
        continuationLines: [],
      };
    } else if (current) {
      current.bodyLines.push(line);
      current.continuationLines.push(line);
    }
  }
  flush();
  return messages;
}

async function parseWhatsAppFile(filePath) {
  const sourcePath = filePath || path.resolve(__dirname, '../../../sample-data/sample_whatsapp_group_chat.txt');
  const text = await fs.readFile(sourcePath, 'utf8');
  return parseWhatsAppText(text);
}

function summarizeMessages(messages) {
  const categoryCounts = Object.fromEntries(categories.map((category) => [category, 0]));
  for (const message of messages) categoryCounts[message.category] += 1;
  return { totalMessages: messages.length, categoryCounts };
}

module.exports = { parseWhatsAppFile, parseWhatsAppText, summarizeMessages, categories };
