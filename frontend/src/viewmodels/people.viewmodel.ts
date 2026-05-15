import type { PersonEntity } from '@dynamosearch/shared';
import type { PersonSearchItem } from '@/services/people.service';

export interface PersonViewModel {
  id:           string;
  fullName:     string;
  email:        string;
  phone:        string;
  placeOfBirth: string;
  job:          string;
  createdDate:  string;
  initials:     string;
  avatarColor:  string;
}

// Deterministic avatar colour from the person's id
const AVATAR_COLORS = [
  '#6366f1','#8b5cf6','#ec4899','#f59e0b',
  '#10b981','#3b82f6','#ef4444','#14b8a6',
];

function avatarColor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffffffff;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

export function toPersonViewModel(person: PersonEntity): PersonViewModel {
  return {
    id:           person.id,
    fullName:     `${person.firstName} ${person.lastName}`,
    email:        person.email,
    phone:        person.phone,
    placeOfBirth: person.placeOfBirth,
    job:          person.job,
    createdDate:  formatDate(person.createdAt),
    initials:     (person.firstName[0] ?? '') + (person.lastName[0] ?? ''),
    avatarColor:  avatarColor(person.id),
  };
}

export function searchItemToViewModel(item: PersonSearchItem): PersonViewModel {
  return {
    id:           item.personId,
    fullName:     `${item.firstName} ${item.lastName}`,
    email:        item.email,
    phone:        item.phone,
    placeOfBirth: item.placeOfBirth,
    job:          item.job,
    createdDate:  formatDate(item.createdAt),
    initials:     (item.firstName[0] ?? '') + (item.lastName[0] ?? ''),
    avatarColor:  avatarColor(item.personId),
  };
}
