/**
 * Один поток знакомства: цель → параметры → первое действие.
 * Хранение «пройден» — тот же ключ, что у прежнего оверлея, чтобы не показывать его снова.
 */

export const ONBOARDING_STORAGE_KEY = "cv-onboarding-v1";

export type OnboardingStepId = "goal" | "params" | "action";

export const ONBOARDING_STEP_ORDER: readonly OnboardingStepId[] = ["goal", "params", "action"];

export type OnboardingProfileSlice = {
  goal?: string | null;
  sex?: string | null;
  heightCm?: number | null;
  birthYear?: number | null;
  weightKg?: number | null;
};

type StorageLike = { getItem(key: string): string | null } | null | undefined;

export function isOnboardingDone(storage: StorageLike): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

/** null — поток не показываем. Частичный профиль открывает первый незаполненный шаг. */
export function initialOnboardingStep(
  done: boolean,
  profile: OnboardingProfileSlice,
): OnboardingStepId | null {
  if (done) return null;
  if (!profile.goal) return "goal";
  const paramsReady = Boolean(
    profile.sex && profile.heightCm && profile.birthYear && profile.weightKg,
  );
  if (!paramsReady) return "params";
  return "action";
}

export type OnboardingMove = "next" | "back" | "skip" | "finish";

/** Пропуск и финиш закрывают поток с любого шага. Назад с цели остаётся на цели. */
export function moveOnboarding(
  step: OnboardingStepId,
  move: OnboardingMove,
): { step: OnboardingStepId | null; done: boolean } {
  if (move === "skip" || move === "finish") return { step: null, done: true };
  const index = ONBOARDING_STEP_ORDER.indexOf(step);
  if (move === "back") {
    const prev = ONBOARDING_STEP_ORDER[Math.max(0, index - 1)] ?? "goal";
    return { step: prev, done: false };
  }
  const next = ONBOARDING_STEP_ORDER[index + 1];
  if (!next) return { step: null, done: true };
  return { step: next, done: false };
}

export function onboardingStepIndex(step: OnboardingStepId): number {
  const index = ONBOARDING_STEP_ORDER.indexOf(step);
  return index >= 0 ? index : 0;
}
