/**
 * token.utils.ts
 *
 * Tokenisation and prefix-generation for the DynamoDB inverted text index.
 * Indexes: firstName, lastName, job, placeOfBirth
 * NOT indexed: email (exact GSI lookup), phone (exact match)
 *
 * Both the write path (repository) and search path (use-case) MUST use the
 * same pipeline so indexed tokens always match queried tokens.
 */

// ── Stop words ────────────────────────────────────────────────────────────────

const STOP_WORDS = new Set([
  'a','an','the','is','it','in','on','at','to','for','of',
  'and','or','but','not','be','as','by','was','are','from',
  'with','that','this','have','has','he','she','they','we',
  'you','i','do','did','will','would','could','should',
  'its','our','their','my','your','his','her','what','which',
  'who','when','where','how','all','been','being','had','may',
  'also','than','then','them','these','those','me','him',
  'so','up','out','about','into','over','after','before',
  'between','can','just','very','more','most',
]);

// ── Constants ─────────────────────────────────────────────────────────────────

export const MIN_PREFIX_LEN = 3;
export const MAX_PREFIX_LEN = 24;

// ── Normalisation ─────────────────────────────────────────────────────────────

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // strip accents: é→e, ñ→n
    .replace(/[^a-z0-9\s]/g, ' ')      // punctuation → space
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Tokenisation ──────────────────────────────────────────────────────────────

export function tokenize(text: string): string[] {
  const seen   = new Set<string>();
  const tokens: string[] = [];
  for (const raw of normalizeText(text).split(' ')) {
    if (raw.length < MIN_PREFIX_LEN) continue;
    if (STOP_WORDS.has(raw))          continue;
    if (seen.has(raw))                continue;
    seen.add(raw);
    tokens.push(raw);
  }
  return tokens;
}

// ── Prefix generation ─────────────────────────────────────────────────────────

export function generatePrefixes(token: string): string[] {
  const max      = Math.min(token.length, MAX_PREFIX_LEN);
  const prefixes: string[] = [];
  for (let len = MIN_PREFIX_LEN; len <= max; len++) {
    prefixes.push(token.slice(0, len));
  }
  return prefixes;
}

// ── Compound helpers ──────────────────────────────────────────────────────────

/**
 * Build the complete prefix set for a person's searchable fields.
 * Indexed: firstName + lastName + job + placeOfBirth
 */
export function extractPrefixSet(person: {
  firstName:    string;
  lastName:     string;
  job:          string;
  placeOfBirth: string;
}): Set<string> {
  const combined = [
    person.firstName,
    person.lastName,
    person.job,
    person.placeOfBirth,
  ].join(' ');

  const prefixes = new Set<string>();
  for (const token of tokenize(combined)) {
    for (const prefix of generatePrefixes(token)) {
      prefixes.add(prefix);
    }
  }
  return prefixes;
}

/** Tokenise a search query. Same pipeline as indexing — no prefix expansion. */
export function tokenizeQuery(query: string): string[] {
  return tokenize(query);
}

// ── Diff helper ───────────────────────────────────────────────────────────────

export interface PrefixDiff {
  toDelete: string[];
  toWrite:  string[];
}

export function diffPrefixes(
  oldPerson: { firstName: string; lastName: string; job: string; placeOfBirth: string },
  newPerson: { firstName: string; lastName: string; job: string; placeOfBirth: string },
): PrefixDiff {
  const oldSet = extractPrefixSet(oldPerson);
  const newSet = extractPrefixSet(newPerson);
  return {
    toDelete: [...oldSet].filter(p => !newSet.has(p)),
    toWrite:  [...newSet],
  };
}
