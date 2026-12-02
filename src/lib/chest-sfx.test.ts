import assert from "node:assert/strict";
import test from "node:test";
import { ART_RARITIES } from "./chest-art.ts";
import {
  isChestSoundEnabled,
  isChestVibrationEnabled,
  playChestCue,
  readChestSoundPref,
  readChestVibrationPref,
  setChestSoundEnabled,
  setChestVibrationEnabled,
  stopChestAudio,
  vibrationPattern,
  type ChestCue,
} from "./chest-sfx.ts";

const memory = new Map<string, string>();

class FakeContext {
  static created = 0;
  state = "running";
  currentTime = 0;
  destination = {};
  constructor() {
    FakeContext.created += 1;
  }
  resume() {
    return Promise.resolve();
  }
  close() {
    this.state = "closed";
    return Promise.resolve();
  }
  createOscillator() {
    return {
      type: "sine",
      frequency: { setValueAtTime() {} },
      connect() {},
      start() {},
      stop() {},
    };
  }
  createGain() {
    return {
      gain: {
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
      connect() {},
    };
  }
}

const vibrateCalls: number[][] = [];

function install(userAgent: string) {
  memory.clear();
  vibrateCalls.length = 0;
  FakeContext.created = 0;
  const storage = {
    getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
  };
  const root = globalThis as typeof globalThis & {
    window?: Window;
    localStorage?: Storage;
    navigator: Navigator;
  };
  root.localStorage = storage as Storage;
  root.window = {
    localStorage: storage,
    AudioContext: FakeContext,
  } as unknown as Window;
  Object.defineProperty(root, "navigator", {
    configurable: true,
    value: {
      userAgent,
      vibrate: (pattern: number | number[]) => {
        vibrateCalls.push(Array.isArray(pattern) ? pattern : [pattern]);
        return true;
      },
    },
  });
}

test("по умолчанию звук и вибрация включены", () => {
  install("Mozilla/5.0 (Linux; Android 14)");
  assert.equal(readChestSoundPref(), true);
  assert.equal(readChestVibrationPref(), true);
  assert.equal(isChestSoundEnabled(), true);
  assert.equal(isChestVibrationEnabled(), true);
});

test("выключенный звук не создаёт AudioContext, вибрация идёт", () => {
  install("Android");
  setChestSoundEnabled(false);
  playChestCue("reward", "common");
  assert.equal(FakeContext.created, 0);
  assert.equal(vibrateCalls.length, 1);
  assert.equal(isChestVibrationEnabled(), true);
  stopChestAudio();
});

test("выключенная вибрация не вызывает vibrate, звук идёт", () => {
  install("Android");
  setChestVibrationEnabled(false);
  playChestCue("open", "rare");
  assert.ok(FakeContext.created >= 1);
  assert.equal(vibrateCalls.length, 0);
  assert.equal(readChestSoundPref(), true);
  stopChestAudio();
});

test("глобальный haptics=false гасит вибрацию", () => {
  install("Android");
  memory.set("cv-haptics", "0");
  assert.equal(isChestVibrationEnabled(), false);
  playChestCue("tap");
  assert.equal(vibrateCalls.length, 0);
  assert.ok(FakeContext.created >= 1);
  stopChestAudio();
});

test("на iOS vibrate не вызывается", () => {
  install("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
  assert.equal(isChestVibrationEnabled(), false);
  playChestCue("reward", "gold");
  assert.equal(vibrateCalls.length, 0);
  assert.ok(FakeContext.created >= 1);
  stopChestAudio();
});

const CUES: ChestCue[] = ["tap", "rise", "open", "reward", "land"];

test("покачивание 15 мс, крышка 30-40-60, без длинных серий", () => {
  for (const rarity of ART_RARITIES) {
    assert.deepEqual(vibrationPattern("rise", rarity, false), [15]);
    assert.deepEqual(vibrationPattern("tap", rarity, false), [15]);
    assert.deepEqual(vibrationPattern("reward", rarity, false), [15]);
    assert.deepEqual(vibrationPattern("land", rarity, false), [15]);
    assert.deepEqual(vibrationPattern("open", rarity, false), [30, 40, 60]);
    for (const kind of CUES) {
      const pattern = vibrationPattern(kind, rarity, false);
      assert.ok(pattern);
      assert.ok(pattern.length <= 3);
      assert.ok(pattern.every((ms) => ms > 0 && ms <= 60));
    }
  }
});

test("reduced motion не выбирает паттерн", () => {
  for (const kind of CUES) {
    assert.equal(vibrationPattern(kind, "gold", true), null);
  }
});

test("на Android открытие шлёт короткую крышку и покачивание", () => {
  install("Android");
  const restore = setMotion("full");
  try {
    playChestCue("rise", "epic");
    playChestCue("open", "epic");
    assert.deepEqual(vibrateCalls, [[15], [30, 40, 60]]);
  } finally {
    restore();
    stopChestAudio();
  }
});

test("html.reduce-motion гасит вибрацию, звук остаётся", () => {
  install("Android");
  const restore = setMotion("class");
  try {
    assert.equal(isChestVibrationEnabled(), true);
    playChestCue("open", "rare");
    assert.equal(vibrateCalls.length, 0);
    assert.ok(FakeContext.created >= 1);
  } finally {
    restore();
    stopChestAudio();
  }
});

test("prefers-reduced-motion гасит вибрацию", () => {
  install("Android");
  const restore = setMotion("media");
  try {
    playChestCue("rise", "common");
    playChestCue("open", "gold");
    assert.equal(vibrateCalls.length, 0);
  } finally {
    restore();
    stopChestAudio();
  }
});

function setMotion(mode: "full" | "class" | "media") {
  const classes = new Set<string>();
  if (mode === "class") classes.add("reduce-motion");
  const root = globalThis as typeof globalThis & {
    document?: Document;
    window?: Window & { matchMedia?: (query: string) => { matches: boolean } };
  };
  root.document = {
    documentElement: {
      classList: {
        contains: (name: string) => classes.has(name),
      },
    },
  } as unknown as Document;
  const win = root.window as Window & { matchMedia?: (query: string) => { matches: boolean } };
  win.matchMedia = (query: string) => ({
    matches: mode === "media" && query.includes("prefers-reduced-motion"),
  });
  return () => {
    delete root.document;
  };
}
