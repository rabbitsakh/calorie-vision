import { readGitShortSha } from "../src/lib/read-build-identity.ts";
import { readPackageVersion } from "../src/lib/read-package-version.ts";

/**
 * Версия релиза живёт в package.json.
 * Раньше скрипт пересчитывал её по merge-коммитам первой родительской линии
 * и пропускал squash «… (#904)», из‑за этого health отставал от package.json.
 * Changelog тоже не пересобираем из одних merge: squash-релизы уже записаны в файле.
 */
const version = readPackageVersion();
const sha = readGitShortSha();
console.info(`Calorie Vision v${version}${sha ? ` (${sha})` : ""} (package.json)`);
