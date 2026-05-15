import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { peopleApi, publicPeopleApi } from '@/config/api-client';
import type { PersonEntity, CreatePersonInput, UpdatePersonInput } from '@dynamosearch/shared';

// Must match MIN_PREFIX_LEN in services/people-service/src/utils/token.utils.ts
const MIN_PREFIX_LEN = 3;

// ── Response envelopes ────────────────────────────────────────────────────────

interface PeopleEnvelope {
  success: boolean;
  data:    PersonEntity[];
  count:   number;
  lastKey?: string;
}

interface PersonEnvelope {
  success: boolean;
  data:    PersonEntity;
}

export interface PersonSearchItem {
  personId:     string;
  firstName:    string;
  lastName:     string;
  email:        string;
  phone:        string;
  placeOfBirth: string;
  job:          string;
  createdAt:    string;
}

interface SearchEnvelope {
  success:    boolean;
  data:       PersonSearchItem[];
  count:      number;
  query:      string;
  cursor?:    string;
  searchable: boolean;
}

// ── Query keys ────────────────────────────────────────────────────────────────

export const peopleKeys = {
  all:        ['people'] as const,
  list:       ()               => [...peopleKeys.all, 'list'] as const,
  detail:     (id: string)     => [...peopleKeys.all, 'detail', id] as const,
  search:     (q: string)      => [...peopleKeys.all, 'search', q] as const,
};

const PAGE_SIZE = 20;

// ── Public queries ─────────────────────────────────────────────────────────────

/** Paginated person list, newest first. */
export function useInfinitePeople() {
  return useInfiniteQuery<PeopleEnvelope, Error>({
    queryKey:         peopleKeys.list(),
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (typeof pageParam === 'string') p.set('lastKey', pageParam);
      return publicPeopleApi.get<PeopleEnvelope>(`/people?${p}`);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: last => last.lastKey ?? undefined,
  });
}

/** Single person by ID. */
export function usePerson(id: string | null) {
  return useQuery<PersonEntity>({
    queryKey: peopleKeys.detail(id ?? ''),
    queryFn:  () =>
      publicPeopleApi.get<PersonEnvelope>(`/people/${id}`).then(r => r.data),
    enabled:   !!id,
  });
}

/**
 * Full-text search via the DynamoDB inverted token index.
 * Only fires when query.length >= MIN_PREFIX_LEN (3).
 * Cached for 30 s — rapid keystrokes reuse cached results.
 * Searches: firstName, lastName, job, placeOfBirth.
 */
export function useSearchPeople(query: string) {
  const trimmed = query.trim();
  return useInfiniteQuery<SearchEnvelope, Error>({
    queryKey:         peopleKeys.search(trimmed),
    enabled:          trimmed.length >= MIN_PREFIX_LEN,
    staleTime:        30_000,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ q: trimmed, limit: String(PAGE_SIZE) });
      if (typeof pageParam === 'string') p.set('cursor', pageParam);
      return publicPeopleApi.get<SearchEnvelope>(`/people/search?${p}`);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: last => last.cursor ?? undefined,
  });
}

// ── Admin mutations ───────────────────────────────────────────────────────────

export function useCreatePerson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePersonInput) =>
      peopleApi.post<PersonEntity>('/people', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: peopleKeys.all }),
  });
}

export function useUpdatePerson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & UpdatePersonInput) =>
      peopleApi.put<PersonEntity>(`/people/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: peopleKeys.all }),
  });
}

export function useDeletePerson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => peopleApi.delete(`/people/${id}`),
    onSuccess:  () => qc.invalidateQueries({ queryKey: peopleKeys.all }),
  });
}
