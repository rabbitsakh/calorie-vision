import { execSync } from "node:child_process";
import {
  displayedBuildCommit,
  displayedBuildVersion,
  stampBuildVersion,
  type BuildIdentity,
} from "./build-identity.ts";
import { readPackageVersion } from "./read-package-version.ts";

function runGit(args: string): string | null {
  try {
    const out = execSync(`git ${args}`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

/**
 * Число merge-коммитов первой родительской линии. Для журнала и отладки.
 * Версию health и штамп сборки больше не задаёт: squash-слияния в этот счёт не входят.
 */
export function readGitMergeCount(): number | null {
  const raw = runGit("rev-list --count --first-parent --merges HEAD");
  if (!raw) return null;
  const count = Number.parseInt(raw, 10);
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function readGitShortSha(): string | null {
  return runGit("rev-parse --short=7 HEAD");
}

/** Штамп для next.config: версия из package.json, коммит из git. */
export function readBuildStamp(): BuildIdentity {
  return {
    version: stampBuildVersion(null, readPackageVersion()),
    commit: displayedBuildCommit(null, readGitShortSha()),
  };
}

/**
 * Версия уже собранного процесса.
 * Env, зашитый на build, важнее живого package.json.
 */
export function readDisplayedBuildIdentity(): BuildIdentity {
  return {
    version: displayedBuildVersion(
      process.env.NEXT_PUBLIC_APP_VERSION,
      null,
      readPackageVersion(),
    ),
    commit: displayedBuildCommit(process.env.NEXT_PUBLIC_APP_COMMIT, readGitShortSha()),
  };
}
