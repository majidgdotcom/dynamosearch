import React, { useMemo, useState } from 'react';
import { TopBar } from '@/components/layout/TopBar';
import {
  useInfinitePeople,
  useSearchPeople,
  PersonSearchItem,
} from '@/services/people.service';
import {
  toPersonViewModel,
  searchItemToViewModel,
  PersonViewModel,
} from '@/viewmodels/people.viewmodel';
import type { PersonEntity } from '@dynamosearch/shared';

const MIN_QUERY = 3;
const INDIGO    = '#6366f1';
const SLATE     = '#6b7280';
const BORDER    = '#e5e7eb';
const BG        = '#f9fafb';
const WHITE     = '#fff';

// ── PersonCard ────────────────────────────────────────────────────────────────

function highlight(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return <>
    {text.slice(0, idx)}
    <mark style={{ background: '#fef08a', borderRadius: 2, padding: 0 }}>
      {text.slice(idx, idx + query.length)}
    </mark>
    {text.slice(idx + query.length)}
  </>;
}

function PersonCard({ vm, query }: { vm: PersonViewModel; query: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      onClick={() => setExpanded(e => !e)}
      style={{
        border: `1.5px solid ${expanded ? INDIGO : BORDER}`, borderRadius: 10,
        background: WHITE, cursor: 'pointer', overflow: 'hidden',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
        {/* Avatar */}
        <div style={{
          width: 42, height: 42, borderRadius: '50%',
          background: vm.avatarColor, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 700, fontSize: 15,
        }}>
          {vm.initials.toUpperCase()}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#1a1a1a', marginBottom: 3 }}>
            {highlight(vm.fullName, query)}
          </div>
          <div style={{ fontSize: 12, color: SLATE }}>
            {highlight(vm.job, query)} · {highlight(vm.placeOfBirth, query)}
          </div>
        </div>

        <span style={{ fontSize: 11, color: '#9ca3af', flexShrink: 0 }}>{expanded ? '▲' : '▼'}</span>
      </div>

      {expanded && (
        <div style={{ padding: '0 18px 16px', borderTop: `1px solid ${BORDER}` }}>
          <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              ['Email',          vm.email],
              ['Phone',          vm.phone],
              ['Place of birth', vm.placeOfBirth],
              ['Job',            vm.job],
              ['Added',          vm.createdDate],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 10, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>
                  {label}
                </div>
                <div style={{ fontSize: 13, color: '#374151' }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── PeoplePage ────────────────────────────────────────────────────────────────

export const PeoplePage: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const searchActive = searchQuery.trim().length >= MIN_QUERY;

  // Paginated browse
  const {
    data: browseData, fetchNextPage, hasNextPage,
    isFetchingNextPage, isLoading: browseLoading,
  } = useInfinitePeople();

  // Server-side full-text search
  const {
    data: searchData, fetchNextPage: fetchNextSearch,
    hasNextPage: hasNextSearch, isFetchingNextPage: fetchingNextSearch,
    isLoading: searchLoading,
  } = useSearchPeople(searchQuery);

  // Derive ViewModels
  const browseVMs: PersonViewModel[] = useMemo(
    () => (browseData?.pages.flatMap(p => p.data) ?? []).map(toPersonViewModel),
    [browseData],
  );

  const searchVMs: PersonViewModel[] = useMemo(
    () => (searchData?.pages.flatMap(p => p.data) ?? []).map(searchItemToViewModel),
    [searchData],
  );

  const displayVMs  = searchActive ? searchVMs : browseVMs;
  const isLoading   = searchActive ? searchLoading : browseLoading;

  const countLabel = isLoading
    ? 'Loading…'
    : searchActive
    ? `${searchVMs.length} result${searchVMs.length !== 1 ? 's' : ''} for "${searchQuery}"`
    : `${browseVMs.length} ${browseVMs.length !== 1 ? 'people' : 'person'}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: BG }}>
      <TopBar />

      <main style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', maxWidth: 760, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>

        {/* Search bar */}
        <div style={{ position: 'relative', marginBottom: 24 }}>
          <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: '#9ca3af', pointerEvents: 'none' }}>🔍</span>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name, job, place of birth…"
            style={{
              width: '100%', padding: '11px 40px 11px 40px',
              borderRadius: 10, fontSize: 14, outline: 'none',
              border: `1.5px solid ${searchActive ? INDIGO : BORDER}`,
              background: WHITE, boxSizing: 'border-box', color: '#374151',
              transition: 'border-color 0.2s',
              boxShadow: searchActive ? '0 0 0 3px #eef2ff' : 'none',
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, color: '#9ca3af', padding: 0 }}
            >
              ✕
            </button>
          )}
          {searchQuery.length > 0 && searchQuery.length < MIN_QUERY && (
            <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 4, fontSize: 11, color: '#9ca3af' }}>
              {MIN_QUERY - searchQuery.length} more character{MIN_QUERY - searchQuery.length !== 1 ? 's' : ''} to search
            </div>
          )}
        </div>

        {/* Count */}
        <div style={{ marginBottom: 16, fontSize: 13, color: SLATE }}>{countLabel}</div>

        {/* Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#9ca3af' }}>Loading…</div>
          ) : displayVMs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#9ca3af', fontSize: 14 }}>
              {searchActive ? `No people match "${searchQuery}".` : 'No people yet.'}
            </div>
          ) : displayVMs.map(vm => (
            <PersonCard key={vm.id} vm={vm} query={searchQuery} />
          ))}
        </div>

        {/* Load more */}
        {!searchActive && hasNextPage && (
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}
              style={{ padding: '8px 24px', borderRadius: 8, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 13, color: '#374151', cursor: isFetchingNextPage ? 'not-allowed' : 'pointer', opacity: isFetchingNextPage ? 0.6 : 1 }}>
              {isFetchingNextPage ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}

        {searchActive && hasNextSearch && (
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <button onClick={() => fetchNextSearch()} disabled={fetchingNextSearch}
              style={{ padding: '8px 24px', borderRadius: 8, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 13, color: '#374151', cursor: fetchingNextSearch ? 'not-allowed' : 'pointer', opacity: fetchingNextSearch ? 0.6 : 1 }}>
              {fetchingNextSearch ? 'Loading…' : 'Load more results'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
