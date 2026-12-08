import type { UserRole } from '../types/platform';

let currentActor = {
  name: 'Hendra Wijaya',
  role: 'OWNER' as UserRole,
};

export function setApiActor(name: string, role: UserRole) {
  currentActor = { name, role };
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  headers.set('x-actor-name', currentActor.name);
  headers.set('x-actor-role', currentActor.role);

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMessage = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) errMessage = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}
