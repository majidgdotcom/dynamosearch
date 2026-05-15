import { PersonEntity } from '@dynamosearch/shared';
import { PersonDomain }  from '../domain/person.domain';
import { tokenizeQuery } from '../utils/token.utils';
import {
  IPeopleRepository,
  PaginatedResult,
  TextSearchResult,
} from './people.repository.interface';

// ── Errors ────────────────────────────────────────────────────────────────────

export class PersonNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(id: string) {
    super(`Person "${id}" not found`);
    this.name = 'PersonNotFoundError';
  }
}

export class EmailConflictError extends Error {
  readonly statusCode = 409;
  constructor(email: string) {
    super(`A person with email "${email}" already exists`);
    this.name = 'EmailConflictError';
  }
}

export class PersonValidationError extends Error {
  readonly statusCode = 422;
  constructor(message: string) {
    super(message);
    this.name = 'PersonValidationError';
  }
}

// ── Use cases ─────────────────────────────────────────────────────────────────

export class PeopleUseCases {
  constructor(private readonly repo: IPeopleRepository) {}

  async createPerson(
    firstName:    string,
    lastName:     string,
    email:        string,
    phone:        string,
    placeOfBirth: string,
    job:          string,
  ): Promise<PersonEntity> {
    // Guard: email must be unique
    const existing = await this.repo.getPersonByEmail(email);
    if (existing) throw new EmailConflictError(email);

    const person = PersonDomain.create(firstName, lastName, email, phone, placeOfBirth, job);

    // Write person data and build token index in parallel
    await Promise.all([
      this.repo.createPerson(person),
      this.repo.writeTokenIndex(person),
    ]);

    return person;
  }

  async updatePerson(
    id:    string,
    patch: Partial<Omit<PersonEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<PersonEntity> {
    const existing = await this.repo.getPersonById(id);
    if (!existing) throw new PersonNotFoundError(id);

    // Guard: if email changes, new email must not already be taken
    if (patch.email && patch.email !== existing.email) {
      const conflict = await this.repo.getPersonByEmail(patch.email);
      if (conflict) throw new EmailConflictError(patch.email);
    }

    const updated = PersonDomain.update(existing, patch);

    // Update person data and reconcile token index in parallel
    await Promise.all([
      this.repo.updatePerson(updated),
      this.repo.updateTokenIndex(existing, updated),
    ]);

    return updated;
  }

  async deletePerson(id: string): Promise<void> {
    const person = await this.repo.getPersonById(id);
    if (!person) throw new PersonNotFoundError(id);

    // Delete person data and token index in parallel
    await Promise.all([
      this.repo.deletePerson(id),
      this.repo.deleteTokenIndex(person),
    ]);
  }

  async getPersonById(id: string): Promise<PersonEntity> {
    const person = await this.repo.getPersonById(id);
    if (!person) throw new PersonNotFoundError(id);
    return person;
  }

  async listPeople(
    limit:    number,
    lastKey?: string,
  ): Promise<PaginatedResult<PersonEntity>> {
    return this.repo.listPeople(limit, lastKey);
  }

  /**
   * Full-text search across firstName, lastName, job, placeOfBirth.
   *
   * Examples:
   *   "majid gha"   → people whose names/jobs/birthplaces start with "majid" AND "gha"
   *   "eng Tehran"  → engineers born in Tehran (or any combination of those prefixes)
   *
   * Returns empty immediately when the query has no meaningful tokens
   * (all stop words or all tokens shorter than MIN_PREFIX_LEN).
   */
  async searchByText(
    query:     string,
    pageSize:  number  = 20,
    cursorSk?: string,
  ): Promise<TextSearchResult> {
    const tokens = tokenizeQuery(query);
    if (tokens.length === 0) {
      return { items: [], lastCursorSk: undefined };
    }
    return this.repo.textSearch(tokens, Math.min(pageSize, 50), cursorSk);
  }
}
