/** Открыть лист очереди из значка или баннера, не держа fetch в интерфейсе. */

type Listener = () => void;

const listeners = new Set<Listener>();

export function openOfflineQueueSheet(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

export function subscribeOpenOfflineQueueSheet(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
