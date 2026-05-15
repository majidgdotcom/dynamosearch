import { v4 as uuidv4 } from 'uuid';
import { PersonEntity } from '@dynamosearch/shared';

export class PersonDomain {
  static create(
    firstName:    string,
    lastName:     string,
    email:        string,
    phone:        string,
    placeOfBirth: string,
    job:          string,
  ): PersonEntity {
    const now = new Date().toISOString();
    return {
      id: uuidv4(),
      firstName:    firstName.trim(),
      lastName:     lastName.trim(),
      email:        email.toLowerCase().trim(),
      phone:        phone.trim(),
      placeOfBirth: placeOfBirth.trim(),
      job:          job.trim(),
      createdAt:    now,
      updatedAt:    now,
    };
  }

  static update(
    existing: PersonEntity,
    patch:    Partial<Omit<PersonEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): PersonEntity {
    return {
      ...existing,
      ...patch,
      email:     patch.email     ? patch.email.toLowerCase().trim()  : existing.email,
      firstName: patch.firstName ? patch.firstName.trim()            : existing.firstName,
      lastName:  patch.lastName  ? patch.lastName.trim()             : existing.lastName,
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * True when any of the four indexed fields changed.
   * Used by the repository to decide whether to re-build the token index.
   */
  static searchFieldsChanged(prev: PersonEntity, next: PersonEntity): boolean {
    return (
      prev.firstName    !== next.firstName    ||
      prev.lastName     !== next.lastName     ||
      prev.job          !== next.job          ||
      prev.placeOfBirth !== next.placeOfBirth
    );
  }
}
