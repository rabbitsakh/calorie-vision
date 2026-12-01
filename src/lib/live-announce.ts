type Listener = (message: string) => void;

const listeners = new Set<Listener>();

export function announce(message: string): void {
  const text = message.replace(/\s+/g, " ").trim();
  if (!text) return;
  for (const listener of listeners) listener(text);
}

export function subscribeAnnounce(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function savedFoodMessage(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim();
  return clean ? `Сохранено: ${clean}` : "Сохранено";
}

export function addedWaterMessage(ml: number): string {
  const amount = Number.isFinite(ml) ? Math.max(0, Math.round(ml)) : 0;
  return `Добавлено ${amount} мл`;
}

export function saveErrorMessage(detail?: string | null): string {
  const clean = detail?.replace(/\s+/g, " ").trim();
  return clean || "Не удалось сохранить";
}

export function cancelledMessage(): string {
  return "Отменено";
}
