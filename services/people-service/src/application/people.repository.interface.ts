import { PersonEntity } from '@dynamosearch/shared';

export interface PaginatedResult<T> {
  items:    T[];
  lastKey?: string;
}

export interface PersonSearchItem {
  personId:     string;
  sk:           string;           // raw SK — used as pagination cursor
  firstName:    string;
  lastName:     string;
  email:        string;
  phone:        string;
  placeOfBirth: string;
  job:          string;
  createdAt:    string;
}

export interface TextSearchResult {
  items:         PersonSearchItem[];
  lastCursorSk?: string;
}

export interface IPeopleRepository {

  // ── CRUD ───────────────────────────────────────────────────────────────────

  createPerson(person: PersonEntity): Promise<void>;

  updatePerson(person: PersonEntity): Promise<void>;

  deletePerson(id: string): Promise<void>;

  getPersonById(id: string): Promise<PersonEntity | null>;

  /** GSI2 lookup — find person by email address. */
  getPersonByEmail(email: string): Promise<PersonEntity | null>;

  /** GSI1 query — paginated list newest first. */
  listPeople(limit: number, lastKey?: string): Promise<PaginatedResult<PersonEntity>>;

  // ── Token index ────────────────────────────────────────────────────────────

  /** Write TOKEN_INDEX items for firstName, lastName, job, placeOfBirth. */
  writeTokenIndex(person: PersonEntity): Promise<void>;

  /**
   * Diff old vs new indexed fields.
   * Re-writes all new prefixes (updates denormalized fields on unchanged ones)
   * and deletes stale prefixes.
   * No-op when none of the four indexed fields changed.
   */
  updateTokenIndex(oldPerson: PersonEntity, newPerson: PersonEntity): Promise<void>;

  /** Delete all TOKEN_INDEX items for this person. */
  deleteTokenIndex(person: PersonEntity): Promise<void>;

  /**
   * Parallel TOKEN# partition queries → rarest-first intersection → page.
   * Results sorted by createdAt descending.
   */
  textSearch(
    tokens:    string[],
    pageSize:  number,
    cursorSk?: string,
  ): Promise<TextSearchResult>;
}
