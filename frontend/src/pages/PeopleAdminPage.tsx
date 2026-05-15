import React, { useState } from 'react';
import { TopBar } from '@/components/layout/TopBar';
import {
  useInfinitePeople,
  useCreatePerson,
  useUpdatePerson,
  useDeletePerson,
} from '@/services/people.service';
import { toPersonViewModel, PersonViewModel } from '@/viewmodels/people.viewmodel';
import type { PersonEntity, CreatePersonInput } from '@dynamosearch/shared';

const INDIGO = '#6366f1';
const SLATE  = '#6b7280';
const BORDER = '#e5e7eb';
const WHITE  = '#fff';
const RED    = '#ef4444';

// ── PersonForm ────────────────────────────────────────────────────────────────

const FIELDS: Array<{ key: keyof CreatePersonInput; label: string; type?: string }> = [
  { key: 'firstName',    label: 'First name' },
  { key: 'lastName',     label: 'Last name' },
  { key: 'email',        label: 'Email',          type: 'email' },
  { key: 'phone',        label: 'Phone' },
  { key: 'placeOfBirth', label: 'Place of birth' },
  { key: 'job',          label: 'Job / title' },
];

type FormData = Record<keyof CreatePersonInput, string>;
const emptyForm = (): FormData => ({
  firstName: '', lastName: '', email: '',
  phone: '', placeOfBirth: '', job: '',
});

function PersonForm({
  initial, onSubmit, onCancel, isLoading,
}: {
  initial?:  Partial<FormData>;
  onSubmit:  (data: FormData) => void;
  onCancel:  () => void;
  isLoading: boolean;
}) {
  const [form, setForm] = useState<FormData>({ ...emptyForm(), ...initial });
  const valid = FIELDS.every(f => form[f.key].trim().length > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {FIELDS.map(({ key, label, type }) => (
        <div key={key}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: SLATE, marginBottom: 4 }}>
            {label} <span style={{ color: RED }}>*</span>
          </label>
          <input
            type={type ?? 'text'}
            value={form[key]}
            onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
            style={{
              width: '100%', padding: '8px 12px', borderRadius: 6,
              border: `1px solid ${BORDER}`, fontSize: 13, outline: 'none',
              boxSizing: 'border-box', background: WHITE,
            }}
          />
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
        <button onClick={onCancel} style={{ padding: '7px 16px', borderRadius: 7, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 13, cursor: 'pointer' }}>
          Cancel
        </button>
        <button
          onClick={() => onSubmit(form)}
          disabled={isLoading || !valid}
          style={{ padding: '7px 16px', borderRadius: 7, border: 'none', background: INDIGO, color: WHITE, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: (isLoading || !valid) ? 0.6 : 1 }}
        >
          {isLoading ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

// ── PeopleAdminPage ───────────────────────────────────────────────────────────

export const PeopleAdminPage: React.FC = () => {
  const [modalMode, setModalMode] = useState<null | 'create' | PersonEntity>(null);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfinitePeople();
  const createPerson = useCreatePerson();
  const updatePerson = useUpdatePerson();
  const deletePerson = useDeletePerson();

  const people = data?.pages.flatMap(p => p.data) ?? [];

  const handleSave = (formData: FormData) => {
    if (modalMode === 'create') {
      createPerson.mutate(formData as CreatePersonInput, {
        onSuccess: () => setModalMode(null),
      });
    } else if (modalMode && typeof modalMode === 'object') {
      updatePerson.mutate({ id: modalMode.id, ...formData } as { id: string } & CreatePersonInput, {
        onSuccess: () => setModalMode(null),
      });
    }
  };

  const handleDelete = (person: PersonEntity) => {
    if (!window.confirm(`Delete ${person.firstName} ${person.lastName}?`)) return;
    deletePerson.mutate(person.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#f9fafb' }}>
      <TopBar />

      <main style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', maxWidth: 900, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, fontFamily: 'monospace', color: '#1a1a1a' }}>👥 People Admin</h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: SLATE }}>{people.length} person{people.length !== 1 ? 's' : ''} loaded</p>
          </div>
          <button
            onClick={() => setModalMode('create')}
            style={{ padding: '9px 20px', borderRadius: 8, border: 'none', background: INDIGO, color: WHITE, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            + Add person
          </button>
        </div>

        {isLoading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#9ca3af' }}>Loading…</div>
        ) : people.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#9ca3af' }}>No people yet. Add your first person above.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {people.map(person => {
              const vm = toPersonViewModel(person);
              return (
                <div key={person.id} style={{ border: `1px solid ${BORDER}`, borderRadius: 10, background: WHITE, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 38, height: 38, borderRadius: '50%', background: vm.avatarColor, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: WHITE, fontWeight: 700, fontSize: 13 }}>
                    {vm.initials.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: '#1a1a1a' }}>{vm.fullName}</div>
                    <div style={{ fontSize: 12, color: SLATE }}>{vm.job} · {vm.placeOfBirth} · {vm.email}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button onClick={() => setModalMode(person)} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 12, cursor: 'pointer' }}>✏️ Edit</button>
                    <button onClick={() => handleDelete(person)} disabled={deletePerson.isPending} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 12, cursor: 'pointer', opacity: deletePerson.isPending ? 0.5 : 1 }}>🗑️ Delete</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {hasNextPage && (
          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}
              style={{ padding: '8px 24px', borderRadius: 8, border: `1px solid ${BORDER}`, background: WHITE, fontSize: 13, color: '#374151', cursor: isFetchingNextPage ? 'not-allowed' : 'pointer', opacity: isFetchingNextPage ? 0.6 : 1 }}>
              {isFetchingNextPage ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </main>

      {/* Create / Edit modal */}
      {modalMode && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: WHITE, borderRadius: 14, padding: '28px 32px', width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 20, color: '#1a1a1a' }}>
              {modalMode === 'create' ? 'Add person' : 'Edit person'}
            </div>
            <PersonForm
              initial={modalMode !== 'create' ? {
                firstName:    modalMode.firstName,
                lastName:     modalMode.lastName,
                email:        modalMode.email,
                phone:        modalMode.phone,
                placeOfBirth: modalMode.placeOfBirth,
                job:          modalMode.job,
              } : undefined}
              onSubmit={handleSave}
              onCancel={() => setModalMode(null)}
              isLoading={createPerson.isPending || updatePerson.isPending}
            />
            {(createPerson.error || updatePerson.error) && (
              <div style={{ marginTop: 12, fontSize: 12, color: RED }}>
                {((createPerson.error || updatePerson.error) as Error).message}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
