import assert from "node:assert/strict";
import test from "node:test";
import {
  isChestSoundEnabled,
  isChestVibrationEnabled,
  playChestCue,
  readChestSoundPref,
  readChestVibrationPref,
  setChestSoundEnabled,
  setChestVibrationEnabled,
  stopChestAudio,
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
