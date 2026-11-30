import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { openChest, resetPendingMetaChestsForTests } from "./chest-client.ts";
import { countRewardsDrafts, resetRewardsDraftQueueForTests } from "./rewards-draft-queue.ts";

type Call = { url: string; method: string; body?: unknown };

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function readyList(ready: boolean) {
  return {
    questDayCount: ready ? 3 : 1,
    openedQuestChests: 0,
    nextChestIn: ready ? 0 : 2,
    readyCount: ready ? 1 : 0,
    chest: {
      state: ready ? "ready" : "filling",
      filled: ready ? 3 : 1,
      per: 3,
      nextIn: ready ? 0 : 2,
      readyCount: ready ? 1 : 0,
      label: ready ? "Сундук готов" : "Сундук",
      detail: ready ? "Открой" : "Ещё 2 дня",
      metaLabel: null,
      cta: ready ? "open" : "none",
      queue: ready
        ? [
            {
              source: "quest",
              sourceKey: "quest-chest:next",
              label: "Сундук готов",
              detail: "Открой",
            },
          ]
        : [],
    },
  };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  resetPendingMetaChestsForTests();
  resetRewardsDraftQueueForTests();
  globalThis.fetch = originalFetch;
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { localStorage?: unknown }).localStorage;
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
});

function installStorage() {
  const local = memoryStorage();
  const session = memoryStorage();
  const listeners = new Map<string, Set<EventListener>>();
  const win = {
    localStorage: local,
    sessionStorage: session,
    dispatchEvent(event: Event) {
      const set = listeners.get(event.type);
      if (!set) return true;
      for (const fn of set) fn(event);
      return true;
    },
    addEventListener(type: string, fn: EventListener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      listeners.get(type)?.delete(fn);
    },
  };
  (globalThis as { window?: typeof win }).window = win;
  (globalThis as { localStorage?: Storage }).localStorage = local;
  (globalThis as { sessionStorage?: Storage }).sessionStorage = session;
  return { listeners };
}

describe("открытие сундука не плодит 400", () => {
  test("неготовый сундук не уходит в POST", async () => {
    const calls: Call[] = [];
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET", body: init?.body });
      return jsonResponse(readyList(false));
    };

    const result = await openChest({ source: "next", action: "open", date: "2026-11-30" });
    assert.equal(result?.newlyGranted, false);
    assert.equal(result?.reward, null);
    assert.equal(result?.readyCount, 0);
    assert.equal(result?.chest?.state, "filling");
    assert.equal(calls.filter((call) => call.method === "POST").length, 0);
    assert.equal(calls.length, 1);
  });

  test("готовый сундук открывается одним POST", async () => {
    const calls: Call[] = [];
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({
        url,
        method,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (method === "POST") {
        return jsonResponse({
          newlyGranted: true,
          reward: { key: "sticker_sprout", title: "Росток", description: "Тихое начало" },
          ...readyList(false),
        });
      }
      return jsonResponse(readyList(true));
    };

    const result = await openChest({ source: "next", action: "open", date: "2026-11-30" });
    assert.equal(result?.newlyGranted, true);
    assert.equal(result?.reward?.key, "sticker_sprout");
    const posts = calls.filter((call) => call.method === "POST");
    assert.equal(posts.length, 1);
    assert.deepEqual(posts[0]?.body, { source: "next", action: "open", date: "2026-11-30" });
  });

  test("параллельные открытия делят один POST", async () => {
    let posts = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    globalThis.fetch = async (_input, init) => {
      if ((init?.method ?? "GET") === "POST") {
        posts += 1;
        await gate;
        return jsonResponse({
          newlyGranted: true,
          reward: { key: "sticker_cup", title: "Чашка", description: "Вода" },
          readyCount: 0,
        });
      }
      return jsonResponse(readyList(true));
    };

    const first = openChest({ source: "next", action: "open", date: "2026-11-30" });
    const second = openChest({ source: "next", action: "open", date: "2026-11-30" });
    release();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(posts, 1);
    assert.equal(a?.reward?.key, "sticker_cup");
    assert.equal(b, a);
  });

  test("после 400 список готовых читается заново", async () => {
    const { listeners } = installStorage();
    const calls: string[] = [];
    let gets = 0;
    const streakReady = readyList(true);
    streakReady.chest.queue = [
      {
        source: "streak",
        sourceKey: "streak:7",
        label: "Серия · 7",
        detail: "Открой",
        milestone: 7,
      },
    ];
    globalThis.fetch = async (_input, init) => {
      const method = init?.method ?? "GET";
      calls.push(method);
      if (method === "POST") return jsonResponse({ error: "Серия ещё не достигла этой вехи" }, 400);
      gets += 1;
      return jsonResponse(gets === 1 ? streakReady : readyList(false));
    };

    let refreshed = 0;
    const win = (globalThis as { window: { addEventListener: (t: string, fn: EventListener) => void } }).window;
    win.addEventListener("cv-chest-queue-refresh", () => {
      refreshed += 1;
    });

    const result = await openChest({ source: "streak", milestone: 7 });
    assert.equal(result?.reward, null);
    assert.equal(result?.chest?.state, "filling");
    assert.deepEqual(calls, ["GET", "POST", "GET"]);
    assert.equal(refreshed, 1);
    assert.ok(listeners);
  });

  test("отметка дня не ждёт готовый сундук", async () => {
    const calls: Call[] = [];
    globalThis.fetch = async (_input, init) => {
      calls.push({ url: String(_input), method: init?.method ?? "GET" });
      return jsonResponse({ newlyGranted: false, reward: null, questDayCount: 2 });
    };

    const result = await openChest({ source: "quest", action: "mark", date: "2026-11-30" });
    assert.equal(result?.questDayCount, 2);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method, "POST");
  });

  test("офлайн кладёт открытие в очередь и не шлёт POST", async () => {
    installStorage();
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const result = await openChest({ source: "next", action: "open", date: "2026-11-30" });
    assert.equal(result?.queuedOffline, true);
    assert.equal(countRewardsDrafts(), 1);
  });
});
