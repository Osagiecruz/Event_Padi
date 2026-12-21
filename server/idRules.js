// Rules that check the ID type, ID number and the text found on the document.

export const ID_KINDS = {
  national: {
    label: 'National ID',
    pattern: /^\d{11}$/,
    hint: 'A National ID number (NIN) must have 11 digits.',
    keywords: ['nationalidentity', 'nationalid', 'nin', 'identitycard', 'identification', 'nimc'],
  },
  passport: {
    label: 'Passport',
    pattern: /^[A-Z]{1,2}\d{6,9}$/,
    hint: 'A passport number must start with 1 or 2 letters, then 6 to 9 digits.',
    keywords: ['passport'],
  },
  driver: {
    label: "Driver's licence",
    pattern: /^[A-Z0-9]{6,20}$/,
    hint: "A driver's licence number must have 6 to 20 letters or digits.",
    keywordDigits: 4,
    keywords: ['driverslicence', 'driverslicense', 'driverlicence', 'driverlicense', 'frsc', 'drivinglicence', 'drivinglicense'],
  },
  voter: {
    label: 'Voter card',
    pattern: /^\d{10}$|^\d{19}$/,
    hint: 'A voter card number must have 10 or 19 digits (the VIN).',
    keywords: ['voter', 'electoral', 'inec', 'permanentvoterscard', 'pvc'],
  },
};

export function idKind(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('passport')) return 'passport';
  if (t.includes('driver')) return 'driver';
  if (t.includes('voter') || t.includes('pvc')) return 'voter';
  return 'national';
}

export function cleanIdNumber(type, value) {
  const raw = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // National ID and voter card numbers are digits only. New NIN slips show
  // 11 digits. A leading "NIN" label is not part of the number.
  if (idKind(type) === 'national' && /^NIN\d{11}$/.test(raw)) return raw.slice(3);
  return raw;
}

export function checkIdFormat(type, value) {
  const kind = idKind(type);
  const rule = ID_KINDS[kind];
  const number = cleanIdNumber(type, value);
  if (!rule.pattern.test(number)) return { ok: false, message: rule.hint, number };
  if (rule.keywordDigits && (number.match(/\d/g) || []).length < rule.keywordDigits) {
    return { ok: false, message: rule.hint, number };
  }
  return { ok: true, number };
}

// Common OCR mistakes. Both the printed number and the OCR text go through
// the same map, so a real match still matches.
const OCR_CONFUSION = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };

export function compact(value) {
  return String(value || '').toUpperCase().normalize('NFKD').replace(/[^A-Z0-9]/g, '');
}

function conflate(value) {
  return compact(value).replace(/[OQDILZSBG]/g, (c) => OCR_CONFUSION[c] || c);
}

function editDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    const row = [i];
    for (let j = 1; j <= n; j += 1) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[n];
}

// True when the value shows up as its own number in the text, not as part of a
// longer number.
function standalone(text, value) {
  if (!value) return false;
  let from = 0;
  while (from <= text.length - value.length) {
    const at = text.indexOf(value, from);
    if (at < 0) return false;
    const before = text[at - 1] || '';
    const after = text[at + value.length] || '';
    if (!/[0-9]/.test(before) && !/[0-9]/.test(after)) return true;
    from = at + 1;
  }
  return false;
}

function closeEnough(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  const limit = a.length >= 7 ? 1 : 0;
  return editDistance(a, b) <= limit;
}

// Does the ID number appear in the text read from the document?
// The printed number must match exactly, digit for digit. Only letter and
// digit look-alikes from OCR (such as O and 0) may differ. A wrong digit in a
// typed ID number must fail.
export function numberOnDocument(idNumber, text) {
  const id = cleanIdNumber('', idNumber);
  const flat = compact(text);
  if (!id || !flat) return false;
  if (standalone(flat, id)) return true;
  const want = conflate(id);
  const got = conflate(text);
  return standalone(got, want);
}

// Tokens of the name, such as ["ADA", "OKAFOR"].
export function nameTokens(name) {
  return String(name || '')
    .toUpperCase()
    .normalize('NFKD')
    .replace(/[^A-Z\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length >= 2 && !['MR', 'MRS', 'MS', 'DR', 'MISS'].includes(t));
}

// Name words on the document. Allows one OCR letter mistake in long words.
export function nameOnDocument(name, text) {
  const tokens = nameTokens(name);
  if (!tokens.length) return { ok: false, matched: 0, total: 0 };
  const words = String(text || '').toUpperCase().split(/\s+/).map(compact).filter(Boolean);
  const flat = compact(text);
  let matched = 0;
  for (const token of tokens) {
    const hit = words.some((w) => {
      if (w === token) return true;
      // OCR may join two printed words, such as "OKAFORADA".
      if (token.length >= 3 && w.includes(token)) return true;
      if (token.length >= 5 && closeEnough(token, w)) return true;
      return token.length >= 6 && editDistance(token, w) <= 1;
    }) || (token.length >= 5 && flat.includes(token));
    if (hit) matched += 1;
  }
  const need = tokens.length === 1 ? 1 : Math.max(2, Math.ceil(tokens.length * 0.6));
  return { ok: matched >= need, matched, total: tokens.length };
}

export function documentTypeMatches(type, text) {
  const rule = ID_KINDS[idKind(type)];
  const flat = compact(text);
  return rule.keywords.some((k) => flat.includes(compact(k)));
}
