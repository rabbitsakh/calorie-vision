/** 401 очереди: запись остаётся, пользователя просим войти снова. */

const listeners = new Set<() => void>();
let expired = false;

function emit(): void {
  for (const listener of listeners) listener();
}

export function markOutboxSessionExpired(): void {
  expired = true;
  emit();
}

export function clearOutboxSessionExpired(): void {
  if (!expired) return;
  expired = false;
  emit();
}

export function readOutboxSessionExpired(): boolean {
  return expired;
}

export function subscribeOutboxSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
