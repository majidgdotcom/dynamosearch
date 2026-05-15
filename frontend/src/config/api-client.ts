import { fetchAuthSession } from 'aws-amplify/auth';

const PEOPLE_API = import.meta.env.VITE_API_PEOPLE_URL as string;

// ── Authenticated request (admin write operations) ────────────────────────────

async function request<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const session   = await fetchAuthSession();
  const idToken   = session.tokens?.idToken?.toString();
  const headers   = { 'Content-Type': 'application/json', ...(idToken ? { Authorization: idToken } : {}) };
  const res       = await fetch(`${base}${path}`, { ...init, headers: { ...headers, ...init?.headers } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw Object.assign(new Error(err.error ?? res.statusText), { statusCode: res.status, body: err });
  }
  return res.json();
}

// ── Public request (no auth) ──────────────────────────────────────────────────

async function publicRequest<T>(base: string, path: string): Promise<T> {
  const res = await fetch(`${base}${path}`, { headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw Object.assign(new Error(err.error ?? res.statusText), { statusCode: res.status });
  }
  return res.json();
}

/** Authenticated people-service client — for admin mutations */
export const peopleApi = {
  get:    <T>(path: string)                => request<T>(PEOPLE_API, path),
  post:   <T>(path: string, body: unknown) => request<T>(PEOPLE_API, path, { method: 'POST',   body: JSON.stringify(body) }),
  put:    <T>(path: string, body: unknown) => request<T>(PEOPLE_API, path, { method: 'PUT',    body: JSON.stringify(body) }),
  delete: <T>(path: string)                => request<T>(PEOPLE_API, path, { method: 'DELETE' }),
};

/** Unauthenticated people-service client — for public reads */
export const publicPeopleApi = {
  get: <T>(path: string) => publicRequest<T>(PEOPLE_API, path),
};
