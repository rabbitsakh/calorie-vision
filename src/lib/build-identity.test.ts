import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildHealthBody,
  displayedBuildCommit,
  displayedBuildVersion,
  formatBuildVersionLabel,
  stampBuildVersion,
} from "./build-identity.ts";
import { readPackageVersion } from "./read-package-version.ts";

test("штамп сборки берёт package.json, а не счётчик merge без squash", () => {
  const stamped = stampBuildVersion(748, "4.1.0");
  assert.equal(stamped, "4.1.0");
  assert.notEqual(stamped, "4.0.7");
  assert.equal(stampBuildVersion(659, "3.1.7"), "3.1.7");
});

test("без package.json остаётся базовая версия, merge count её не подменяет", () => {
  assert.equal(stampBuildVersion(null, "3.1.7"), "3.1.7");
  assert.equal(stampBuildVersion(0, "3.1.7"), "3.1.7");
  assert.equal(stampBuildVersion(748, "не-версия"), "0.4.0");
});

test("health предпочитает версию, зашитую в сборку, даже если package.json откатили", () => {
  const version = displayedBuildVersion("4.1.0", 748, "3.1.7");
  assert.equal(version, "4.1.0");
  const body = buildHealthBody({ version, commit: "361e572" });
  assert.equal(body.ok, true);
  assert.equal(body.service, "calorie-vision");
  assert.equal(body.version, "4.1.0");
  assert.equal(body.commit, "361e572");
  assert.match(body.version, /^\d+\.\d+\.\d+$/);
});

test("если штампа нет, health показывает package.json, а не 4.0.7 по merge count", () => {
  assert.equal(displayedBuildVersion(undefined, 748, "4.1.0"), "4.1.0");
  assert.equal(displayedBuildVersion("не-версия", 748, "4.0.9"), "4.0.9");
  assert.equal(readPackageVersion(), "4.1.0");
});

test("короткий sha и подпись UI", () => {
  assert.equal(displayedBuildCommit("361e572", "aaaaaaaa"), "361e572");
  assert.equal(displayedBuildCommit("", "abc1234"), "abc1234");
  assert.equal(displayedBuildCommit("нет", "too-short"), null);
  assert.equal(formatBuildVersionLabel("4.1.0", "361e572"), "v4.1.0 · 361e572");
  assert.equal(formatBuildVersionLabel("4.1.0", null), "v4.1.0");
});
