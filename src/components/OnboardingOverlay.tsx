"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Mascot } from "@/components/Mascot";
import { setPwaOnboardingSeen } from "@/components/PwaInstallWizard";
import { resolveDayNorm } from "@/lib/day-norm";
import {
  ACTIVITY_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
  type ActivityLevel,
  type Sex,
  type WeightGoal,
} from "@/lib/diet";
import { ensureQuietDefaultForNewUsers } from "@/lib/gamification-quiet";
import { markOpenCameraAfterOnboarding } from "@/lib/first-hour-trust";
import { trackOnboardingCompleteGoal, trackOnboardingPhotoCtaGoal } from "@/lib/metrika-funnel";
import {
  initialOnboardingStep,
  isOnboardingDone,
  moveOnboarding,
  onboardingStepIndex,
  ONBOARDING_STEP_ORDER,
  ONBOARDING_STORAGE_KEY,
  type OnboardingStepId,
} from "@/lib/onboarding-flow";
import { requestOpenFoodCamera, requestOpenFoodText } from "@/lib/open-food-camera";
import { withBasePath } from "@/lib/paths";
import { toDateKeyTz } from "@/lib/dates";
import { formatWaterLiters } from "@/lib/water-display";

const STORAGE_KEY = ONBOARDING_STORAGE_KEY;

type StepId = OnboardingStepId;

const STEPS: Array<{ id: StepId; title: string; body: string; pose: "tip" | "cheer" | "idle" }> = [
  {
    id: "goal",
    title: "Какая цель?",
    body: "От этого зависит дневная норма. Позже можно поменять в профиле.",
    pose: "tip",
  },
  {
    id: "params",
    title: "Параметры и норма",
    body: "Пол, рост, вес, возраст и активность — сразу посчитаем ту же норму, что будет в профиле.",
    pose: "tip",
  },
  {
    id: "action",
    title: "Первая запись",
    body: "Сфотографируйте тарелку, напишите текстом или пропустите. Это можно сделать позже.",
    pose: "cheer",
  },
];

function isDone(): boolean {
  try {
    return isOnboardingDone(localStorage);
  } catch {
    return true;
  }
}

function markDone(): void {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // ignore
  }
}

/** First-visit: цель → параметры с нормой → первое фото (3 экрана). */
export function OnboardingOverlay({
  forceOpen = false,
  onFinished,
}: {
  forceOpen?: boolean;
  onFinished?: () => void;
} = {}) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<WeightGoal>("LOSE");
  const [sex, setSex] = useState<Sex>("FEMALE");
  const [weightKg, setWeightKg] = useState("70");
  const [heightCm, setHeightCm] = useState("165");
  const [age, setAge] = useState("30");
  const [activity, setActivity] = useState<ActivityLevel>("LIGHT");
  const [saving, setSaving] = useState(false);

  const steps = STEPS;
  const birthYear = useMemo(() => {
    const a = Number(age);
    if (!Number.isFinite(a) || a < 14 || a > 90) return null;
    return new Date().getFullYear() - Math.round(a);
  }, [age]);
  const weightNum = Number(weightKg);
  const heightNum = Number(heightCm);
  const liveTarget = useMemo(() => {
    if (!Number.isFinite(weightNum) || weightNum < 30 || weightNum > 250) return null;
    if (!Number.isFinite(heightNum) || heightNum < 100 || heightNum > 250) return null;
    return resolveDayNorm({
      weightKg: weightNum,
      goal,
      pace: goal === "MAINTAIN" ? null : "HEALTHY",
      sex,
      heightCm: heightNum,
      birthYear,
      activity,
    });
  }, [weightNum, heightNum, goal, sex, birthYear, activity]);

  useEffect(() => {
    setHeightCm((prev) => (prev === "165" || prev === "175" || prev === "" ? (sex === "MALE" ? "175" : "165") : prev));
  }, [sex]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!(forceOpen || !isDone())) return;
    setOpen(true);
    let cancelled = false;
    void (async () => {
      try {
        const [accountResp, profileResp] = await Promise.all([
          fetch(withBasePath("/api/account")),
          fetch(withBasePath("/api/profile")),
        ]);
        if (cancelled || !accountResp.ok || !profileResp.ok) return;
        const account = (await accountResp.json()) as {
          sex?: string | null;
          heightCm?: number | null;
          birthYear?: number | null;
        };
        const profile = (await profileResp.json()) as { goal?: string | null };
        const start = initialOnboardingStep(false, {
          goal: profile.goal,
          sex: account.sex,
          heightCm: account.heightCm,
          birthYear: account.birthYear,
          weightKg: null,
        });
        if (start) setStep(onboardingStepIndex(start));
      } catch {
        // без сети начинаем с цели
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [forceOpen]);

  const finish = useCallback((opts?: { openCamera?: boolean; openText?: boolean }) => {
    markDone();
    setPwaOnboardingSeen();
    ensureQuietDefaultForNewUsers();
    trackOnboardingCompleteGoal();
    setOpen(false);
    onFinished?.();
    if (opts?.openCamera) {
      markOpenCameraAfterOnboarding();
      trackOnboardingPhotoCtaGoal();
      window.setTimeout(() => requestOpenFoodCamera(true), 420);
    } else if (opts?.openText) {
      window.setTimeout(() => requestOpenFoodText(), 420);
    }
  }, [onFinished]);

  const saveParams = useCallback(async () => {
    setSaving(true);
    try {
      await fetch(withBasePath("/api/profile"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal,
          goalPace: goal === "MAINTAIN" ? null : "HEALTHY",
        }),
      });
      await fetch(withBasePath("/api/account"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sex,
          birthYear,
          heightCm: Number.isFinite(heightNum) ? Math.round(heightNum) : null,
          activityLevel: activity,
        }),
      });
      if (Number.isFinite(weightNum) && weightNum >= 30 && weightNum <= 250) {
        const today = toDateKeyTz(new Date());
        await fetch(withBasePath("/api/weights"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: today, weightKg: weightNum, confirmReplace: true }),
        });
      }
    } catch {
      // non-critical — user can fix in profile
    } finally {
      setSaving(false);
    }
  }, [goal, sex, birthYear, weightNum, heightNum, activity]);

  const go = useCallback(async (move: "next" | "back" | "skip") => {
    const current = ONBOARDING_STEP_ORDER[step] ?? "goal";
    if (move === "next" && current === "params") {
      await saveParams();
    }
    const result = moveOnboarding(current, move);
    if (result.done || !result.step) {
      finish();
      return;
    }
    setStep(onboardingStepIndex(result.step));
  }, [finish, saveParams, step]);

  if (!open || !mounted || typeof document === "undefined") return null;

  const current = steps[step] ?? steps[0]!;
  const isAction = current.id === "action";
  const isParams = current.id === "params";
  const isGoal = current.id === "goal";

  const overlay = (
    <div className="onboarding-screen" role="dialog" aria-modal="true" aria-labelledby="cv-onboarding-title">
      <div className="onboarding-screen__body">
        <div className="flex items-start gap-3">
          <Mascot pose={current.pose} size="md" className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
              Шаг {step + 1} из {steps.length}
            </p>
            <h2
              id="cv-onboarding-title"
              className="font-display mt-1 text-lg font-semibold tracking-tight text-[var(--foreground)]"
            >
              {current.title}
            </h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[var(--muted-strong)]">
              {current.body}
            </p>
          </div>
        </div>

        {isGoal ? (
          <div className="mt-4 flex flex-col gap-2">
            {GOAL_OPTIONS.map((opt) => {
              const on = goal === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                    on
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-quiet)] bg-[var(--card)]"
                  }`}
                  aria-pressed={on}
                  onClick={() => setGoal(opt.value)}
                >
                  <span className="block text-[0.975rem] font-semibold text-[var(--foreground)]">
                    {opt.label}
                  </span>
                  <span className="block text-sm text-[var(--muted-strong)]">{opt.hint}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {isParams ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {SEX_OPTIONS.map((opt) => {
                const on = sex === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`min-h-10 rounded-full px-3.5 text-[0.9375rem] font-semibold ${
                      on
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    }`}
                    aria-pressed={on}
                    onClick={() => setSex(opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2" aria-label="Активность">
              {ACTIVITY_OPTIONS.map((opt) => {
                const on = activity === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`min-h-10 rounded-full px-3 text-sm font-semibold ${
                      on
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    }`}
                    aria-pressed={on}
                    onClick={() => setActivity(opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="field">
                <span className="text-sm font-semibold text-[var(--muted-strong)]">Вес, кг</span>
                <input
                  inputMode="decimal"
                  className="ds-field mt-1 min-h-11 text-base"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  aria-label="Вес в килограммах"
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-[var(--muted-strong)]">Рост, см</span>
                <input
                  inputMode="numeric"
                  className="ds-field mt-1 min-h-11 text-base"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  aria-label="Рост в сантиметрах"
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-[var(--muted-strong)]">Возраст</span>
                <input
                  inputMode="numeric"
                  className="ds-field mt-1 min-h-11 text-base"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  aria-label="Возраст"
                />
              </label>
            </div>
            {liveTarget ? (
              <p className="rounded-2xl bg-[var(--accent-soft)] px-3 py-2.5 text-[0.975rem] font-semibold text-[var(--accent-ink)]" data-testid="onboarding-norm">
                Норма {liveTarget.target.calories} ккал · белок {liveTarget.target.protein} г · вода {formatWaterLiters(liveTarget.target.waterMl)} л
              </p>
            ) : (
              <p className="text-sm text-[var(--muted)]">Укажите вес 30–250 кг, рост 100–250 см и возраст 14–90.</p>
            )}
          </div>
        ) : null}

      </div>
      <div className="onboarding-screen__actions">
        {isAction ? (
          <>
            <button
              type="button"
              className="btn btn-primary min-h-11"
              onClick={() => finish({ openCamera: true })}
            >
              Сфотографировать
            </button>
            <button
              type="button"
              className="btn btn-secondary min-h-11"
              onClick={() => finish({ openText: true })}
            >
              Написать текстом
            </button>
            <button type="button" className="btn-quiet min-h-11 text-sm text-[var(--muted)]" onClick={() => void go("skip")}>
              Пропустить
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-11"
            disabled={saving || (isParams && !liveTarget)}
            onClick={() => void go("next")}
          >
            {saving ? "Сохраняем…" : "Дальше"}
          </button>
        )}
        {!isAction && step > 0 ? (
          <button type="button" className="btn-quiet min-h-11 text-sm text-[var(--muted)]" onClick={() => void go("back")}>
            Назад
          </button>
        ) : null}
        {!isAction ? (
          <button type="button" className="btn-quiet min-h-11 text-sm text-[var(--muted)]" onClick={() => void go("skip")}>
            Пропустить
          </button>
        ) : null}
      </div>
    </div>
  );

  return createPortal(overlay, document.documentElement);
}
