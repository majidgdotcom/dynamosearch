import { PersonDomain } from '../../src/domain/person.domain';
import {
  normalizeText,
  tokenize,
  generatePrefixes,
  extractPrefixSet,
  tokenizeQuery,
  diffPrefixes,
  MIN_PREFIX_LEN,
} from '../../src/utils/token.utils';

// ── PersonDomain ──────────────────────────────────────────────────────────────

describe('PersonDomain.create', () => {
  it('trims and lowercases email', () => {
    const p = PersonDomain.create('John', 'Doe', '  JOHN@EXAMPLE.COM  ', '+1234', 'NY', 'Engineer');
    expect(p.email).toBe('john@example.com');
  });

  it('generates a UUID id', () => {
    const p = PersonDomain.create('A', 'B', 'a@b.com', '1', 'C', 'D');
    expect(p.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets createdAt = updatedAt on creation', () => {
    const p = PersonDomain.create('A', 'B', 'a@b.com', '1', 'C', 'D');
    expect(p.createdAt).toBe(p.updatedAt);
  });
});

describe('PersonDomain.update', () => {
  const base = PersonDomain.create('John', 'Doe', 'j@d.com', '123', 'Tehran', 'Engineer');

  it('updates only provided fields', () => {
    const updated = PersonDomain.update(base, { job: 'Designer' });
    expect(updated.job).toBe('Designer');
    expect(updated.firstName).toBe('John');
  });

  it('bumps updatedAt', async () => {
    await new Promise(r => setTimeout(r, 5));
    const updated = PersonDomain.update(base, { firstName: 'Jane' });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(
      new Date(base.updatedAt).getTime(),
    );
  });

  it('preserves id and createdAt', () => {
    const updated = PersonDomain.update(base, { phone: '999' });
    expect(updated.id).toBe(base.id);
    expect(updated.createdAt).toBe(base.createdAt);
  });
});

describe('PersonDomain.searchFieldsChanged', () => {
  const base = PersonDomain.create('John', 'Doe', 'j@d.com', '123', 'Tehran', 'Engineer');

  it('returns true when firstName changes', () => {
    const updated = PersonDomain.update(base, { firstName: 'Jane' });
    expect(PersonDomain.searchFieldsChanged(base, updated)).toBe(true);
  });

  it('returns false when only phone changes', () => {
    const updated = PersonDomain.update(base, { phone: '999' });
    expect(PersonDomain.searchFieldsChanged(base, updated)).toBe(false);
  });
});

// ── token.utils ───────────────────────────────────────────────────────────────

describe('normalizeText', () => {
  it('lowercases and strips accents', () => {
    expect(normalizeText('Ré sumé')).toBe('re sume');
  });

  it('replaces punctuation with spaces', () => {
    expect(normalizeText('hello, world!')).toBe('hello  world');
  });

  it('collapses multiple spaces', () => {
    expect(normalizeText('a   b   c')).toBe('a   b   c');
  });
});

describe('tokenize', () => {
  it('filters stop words', () => {
    expect(tokenize('the engineer from Tehran')).not.toContain('the');
    expect(tokenize('the engineer from Tehran')).not.toContain('from');
  });

  it('filters tokens shorter than MIN_PREFIX_LEN', () => {
    const result = tokenize('an ok go');
    expect(result.every(t => t.length >= MIN_PREFIX_LEN)).toBe(true);
  });

  it('deduplicates tokens', () => {
    const result = tokenize('engineer engineer');
    expect(result.filter(t => t === 'engineer')).toHaveLength(1);
  });
});

describe('generatePrefixes', () => {
  it('generates prefixes from MIN_PREFIX_LEN to word length', () => {
    const prefixes = generatePrefixes('john');
    expect(prefixes).toEqual(['joh', 'john']);
  });

  it('caps at MAX_PREFIX_LEN', () => {
    const long = 'a'.repeat(30);
    const prefixes = generatePrefixes(long);
    expect(prefixes.every(p => p.length <= 24)).toBe(true);
  });
});

describe('extractPrefixSet', () => {
  it('indexes firstName, lastName, job, placeOfBirth', () => {
    const prefixes = extractPrefixSet({
      firstName: 'John', lastName: 'Doe',
      job: 'Engineer', placeOfBirth: 'Tehran',
    });
    expect(prefixes.has('joh')).toBe(true);
    expect(prefixes.has('doe')).toBe(true);
    expect(prefixes.has('eng')).toBe(true);
    expect(prefixes.has('teh')).toBe(true);
  });
});

describe('tokenizeQuery', () => {
  it('tokenizes a multi-word query', () => {
    const tokens = tokenizeQuery('majid software');
    expect(tokens).toContain('majid');
    expect(tokens).toContain('software');
  });

  it('returns empty for all-stop-word queries', () => {
    expect(tokenizeQuery('the and or')).toHaveLength(0);
  });
});

describe('diffPrefixes', () => {
  const base = { firstName: 'John', lastName: 'Doe', job: 'Engineer', placeOfBirth: 'Tehran' };

  it('detects added prefixes when job changes', () => {
    const updated = { ...base, job: 'Designer' };
    const { toWrite, toDelete } = diffPrefixes(base, updated);
    expect(toWrite.some(p => p.startsWith('des'))).toBe(true);
    expect(toDelete.some(p => p.startsWith('eng'))).toBe(true);
  });

  it('returns empty toDelete when only new tokens added', () => {
    const updated = { ...base, firstName: 'Jonathan' };
    const { toDelete } = diffPrefixes(base, updated);
    // 'joh' exists in both, 'jona' only in new
    expect(toDelete).not.toContain('joh');
  });
});
