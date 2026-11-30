import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { deleteOfflinePhoto, loadOfflinePhoto, saveOfflinePhoto } from "./offline-photo-store.ts";

type StoreMap = Map<string, unknown>;

type FakeRequest = {
  result?: unknown;
  error: Error | null;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded?: (() => void) | null;
};

function later(run: () => void): void {
  queueMicrotask(run);
}

/**
 * Минимальный IndexedDB: события после присвоения обработчиков, как в браузере.
 * Хранилище живёт между open, пока тест сам его не сбросит.
 */
function installIndexedDb(options?: { failOpen?: boolean; failRequests?: boolean }) {
  const stores = new Map<string, StoreMap>();
  let database: {
    objectStoreNames: { contains: (name: string) => boolean };
    createObjectStore: (name: string) => void;
    transaction: (name: string, mode: string) => {
      objectStore: () => {
        put: (value: unknown, key: string) => FakeRequest;
        get: (key: string) => FakeRequest;
        delete: (key: string) => FakeRequest;
      };
      oncomplete: (() => void) | null;
      onerror: (() => void) | null;
      error: Error | null;
    };
    close: () => void;
  } | null = null;
  const names = new Set<string>();

  const request = (settle: (req: FakeRequest) => void): FakeRequest => {
    const req: FakeRequest = { error: null, onsuccess: null, onerror: null };
    later(() => settle(req));
    return req;
  };

  const indexedDB = {
    open(_name: string, _version: number) {
      const req: FakeRequest = { error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      later(() => {
        if (options?.failOpen) {
          req.error = new Error("open failed");
          req.onerror?.();
          return;
        }
        if (!database) {
          database = {
            objectStoreNames: { contains: (name: string) => names.has(name) },
            createObjectStore(name: string) {
              names.add(name);
              stores.set(name, new Map());
            },
            transaction(storeName: string) {
              const tx = {
                oncomplete: null as (() => void) | null,
                onerror: null as (() => void) | null,
                error: null as Error | null,
                objectStore() {
                  const store = stores.get(storeName);
                  const fail = (req: FakeRequest, message: string) => {
                    const error = new Error(message);
                    req.error = error;
                    tx.error = error;
                    req.onerror?.();
                    tx.onerror?.();
                  };
                  return {
                    put(value: unknown, key: string) {
                      return request((req) => {
                        if (options?.failRequests || !store) {
                          fail(req, "put failed");
                          return;
                        }
                        store.set(key, value);
                        req.result = key;
                        req.onsuccess?.();
                        later(() => tx.oncomplete?.());
                      });
                    },
                    get(key: string) {
                      return request((req) => {
                        if (options?.failRequests || !store) {
                          fail(req, "get failed");
                          return;
                        }
                        req.result = store.get(key);
                        req.onsuccess?.();
                        later(() => tx.oncomplete?.());
                      });
                    },
                    delete(key: string) {
                      return request((req) => {
                        if (options?.failRequests || !store) {
                          fail(req, "delete failed");
                          return;
                        }
                        store.delete(key);
                        req.result = undefined;
                        req.onsuccess?.();
                        later(() => tx.oncomplete?.());
                      });
                    },
                  };
                },
              };
              return tx;
            },
            close() {},
          };
          req.result = database;
          req.onupgradeneeded?.();
        } else {
          req.result = database;
        }
        req.onsuccess?.();
      });
      return req;
    },
  };

  Object.defineProperty(globalThis, "indexedDB", {
    value: indexedDB,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  delete (globalThis as { indexedDB?: unknown }).indexedDB;
});

test("фото офлайн-очереди пишется, читается и удаляется по тому же id", async () => {
  installIndexedDb();
  const first = new Blob(["борщ"], { type: "image/jpeg" });
  const second = new Blob(["гречка"], { type: "image/webp" });

  await saveOfflinePhoto("meal-1", first);
  await saveOfflinePhoto("meal-2", second);
  await saveOfflinePhoto("meal-1", second);

  const loaded = await loadOfflinePhoto("meal-1");
  assert.ok(loaded);
  assert.equal(loaded?.size, second.size);
  assert.equal(loaded?.type, "image/webp");
  assert.equal((await loadOfflinePhoto("meal-2"))?.size, second.size);
  assert.equal(await loadOfflinePhoto("нет-такого"), null);

  await deleteOfflinePhoto("meal-1");
  assert.equal(await loadOfflinePhoto("meal-1"), null);
  assert.ok(await loadOfflinePhoto("meal-2"));
  await deleteOfflinePhoto("уже-нет");
});

test("без IndexedDB сохранение падает, чтение и удаление молчат", async () => {
  delete (globalThis as { indexedDB?: unknown }).indexedDB;
  const blob = new Blob(["x"], { type: "image/jpeg" });
  await assert.rejects(() => saveOfflinePhoto("meal-1", blob), /IndexedDB unavailable/);
  assert.equal(await loadOfflinePhoto("meal-1"), null);
  await deleteOfflinePhoto("meal-1");
});

test("ошибка открытия или запроса не роняет чтение и удаление", async () => {
  installIndexedDb({ failOpen: true });
  const blob = new Blob(["x"], { type: "image/jpeg" });
  await assert.rejects(() => saveOfflinePhoto("meal-1", blob), /open failed/);
  assert.equal(await loadOfflinePhoto("meal-1"), null);
  await deleteOfflinePhoto("meal-1");

  installIndexedDb({ failRequests: true });
  await assert.rejects(() => saveOfflinePhoto("meal-1", blob), /put failed/);
  assert.equal(await loadOfflinePhoto("meal-1"), null);
  await deleteOfflinePhoto("meal-1");
});
