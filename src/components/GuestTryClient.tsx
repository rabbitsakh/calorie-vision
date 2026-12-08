"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ds/ui";
import { ExampleKcalCard } from "@/components/ExampleKcalCard";
import { formatCalorieEstimate } from "@/lib/calorie-estimate-range";
import type { FoodRecognitionResult } from "@/lib/food-types";
import {
  appendRecognizePhoto,
  GUEST_AFTER_RESULT_NOTE,
  GUEST_QUOTA_LINE,
  GUEST_RECOGNIZE_LIMIT,
  guestLimitExhaustedMessage,
  guestMacroLine,
} from "@/lib/guest-recognize";
import { decodeHtmlEntities } from "@/lib/html-text";
import { withBasePath } from "@/lib/paths";
import {
  hrefWithAttribution,
  mergeFirstTouch,
  readStoredAttribution,
  type SignupAttribution,
} from "@/lib/signup-attribution";
import { PHOTO_SCALE_TIP_SHORT } from "@/lib/photo-scale-tip";
import { saveGuestDiaryResult } from "@/lib/guest-diary-handoff";
import { METRIKA_GOALS, trackMetrikaGoal } from "@/lib/yandex-metrika";

const GUEST_USED_KEY = "cv-guest-recognize-used";
const GUEST_LIMIT = GUEST_RECOGNIZE_LIMIT;

type GuestResult = {
  imagePath?: string;
  recognition: FoodRecognitionResult;
};

function readUsed(): number {
  try {
    const n = Number(localStorage.getItem(GUEST_USED_KEY) ?? "0");
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function bumpUsed(): number {
  const next = readUsed() + 1;
  try {
    localStorage.setItem(GUEST_USED_KEY, String(next));
  } catch {
    // ignore
  }
  return next;
}

function GuestNextLinks({ loginHref }: { loginHref: string }) {
  return (
    <>
      <Link href={loginHref} className="btn btn-primary guest-try-save">
        Зарегистрироваться и сохранить
      </Link>
      <Link href="/install" className="btn btn-secondary guest-try-save">
        Скачать приложение
      </Link>
    </>
  );
}

function flatten(recognition: FoodRecognitionResult): FoodRecognitionResult[] {
  if (Array.isArray(recognition.items) && recognition.items.length > 0) {
    return recognition.items;
  }
  return [recognition];
}

/**
 * Public trial: 1–2 photos without an account. Save requires login.
 */
export function GuestTryClient() {
  const inputRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [used, setUsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GuestResult | null>(null);
  const [attribution, setAttribution] = useState<SignupAttribution | null>(null);

  useEffect(() => {
    setAttribution(mergeFirstTouch(readStoredAttribution(window.localStorage), null));
  }, []);

  const loginHref = hrefWithAttribution("/login", attribution);

  useEffect(() => {
    setUsed(readUsed());
  }, []);

  const remaining = Math.max(0, GUEST_LIMIT - used);
  const blocked = remaining <= 0;

  const onFile = useCallback(async (file: File | null) => {
    if (!file || blocked) return;
    trackMetrikaGoal(METRIKA_GOALS.tryPhotoSelected);
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      appendRecognizePhoto(form, file);
      const resp = await fetch(withBasePath("/api/recognize/guest"), {
        method: "POST",
        body: form,
      });
      const payload = (await resp.json()) as {
        error?: string;
        imagePath?: string;
        recognition?: FoodRecognitionResult;
        guestLimit?: number;
      };
      if (resp.status === 429 && payload.guestLimit === GUEST_LIMIT) {
        setUsed(GUEST_LIMIT);
        setError(payload.error ?? guestLimitExhaustedMessage());
        return;
      }
      if (!resp.ok || !payload.recognition) {
        setError(payload.error ?? "Не удалось распознать фото");
        return;
      }
      setUsed(bumpUsed());
      const guestResult = { imagePath: payload.imagePath, recognition: payload.recognition };
      saveGuestDiaryResult(guestResult);
      setResult(guestResult);
    } catch {
      setError("Нет сети или сервер недоступен");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [blocked]);

  const dishes = result ? flatten(result.recognition) : [];

  useEffect(() => {
    if (!result) return;
    trackMetrikaGoal(METRIKA_GOALS.tryResultShown);
  }, [result]);

  return (
    <main className="guest-try">
      <header className="guest-try-top">
        <Link href="/" className="guest-try-brand" aria-label="Calorie Vision">
          <BrandMark size={40} decorative={false} />
          <span>Calorie Vision</span>
        </Link>
        <Link href={loginHref} className="btn btn-primary text-sm">
          Войти
        </Link>
      </header>

      <section className="guest-try-hero">
        <p className="guest-try-kicker">Без регистрации</p>
        <h1 className="guest-try-title">Фото → КБЖУ</h1>
        <p className="guest-try-lead">{GUEST_QUOTA_LINE}</p>
        <p className="guest-try-remain" aria-live="polite">
          Осталось: {remaining} из {GUEST_LIMIT}
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={busy || blocked}
          onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy || blocked}
          onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
        />

        <Button
          variant="primary"
          className="guest-try-camera"
          disabled={busy || blocked}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Распознаём…" : blocked ? "Лимит на сегодня" : "Сфотографировать"}
        </Button>
        {!blocked ? (
          <Button
            variant="secondary"
            className="guest-try-gallery"
            disabled={busy}
            onClick={() => galleryRef.current?.click()}
          >
            Выбрать снимок
          </Button>
        ) : null}

        {blocked ? (
          <div className="guest-try-next" role="status">
            <p>{guestLimitExhaustedMessage()}</p>
            {dishes.length === 0 ? <GuestNextLinks loginHref={loginHref} /> : null}
          </div>
        ) : (
          <div className="guest-try-preview">
            <p className="guest-try-next-kicker">Что будет дальше</p>
            <p className="guest-try-hint">
              Снимок уйдёт на распознавание: здесь появятся блюда и КБЖУ, как в примере. В дневник —
              после регистрации. {PHOTO_SCALE_TIP_SHORT}
            </p>
            {dishes.length === 0 ? <ExampleKcalCard /> : null}
          </div>
        )}

        {error ? (
          <p className="guest-try-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {dishes.length > 0 ? (
        <section className="guest-try-result" aria-label="Результат">
          <h2 className="guest-try-result-title">Результат</h2>
          <ul className="guest-try-list">
            {dishes.map((dish, i) => {
              const macros = guestMacroLine(dish);
              return (
              <li key={`${dish.dishName}-${i}`} className="guest-try-card">
                <p className="guest-try-dish">{decodeHtmlEntities(dish.dishName)}</p>
                <p className="guest-try-kcal">
                  {formatCalorieEstimate(dish.calories, dish.confidence)}
                  {dish.portionGrams ? ` · ${Math.round(dish.portionGrams)} г` : ""}
                </p>
                {macros ? <p className="guest-try-macros">{macros}</p> : null}
                {dish.confidence < 0.65 && dish.alternatives?.length ? (
                  <p className="guest-try-alts">
                    Варианты:{" "}
                    {dish.alternatives
                      .slice(0, 3)
                      .map((a) => decodeHtmlEntities(a.dishName))
                      .join(" · ")}
                  </p>
                ) : null}
              </li>
              );
            })}
          </ul>
          <div className="guest-try-next">
            <p>{GUEST_AFTER_RESULT_NOTE}</p>
            <GuestNextLinks loginHref={loginHref} />
          </div>
        </section>
      ) : null}
    </main>
  );
}
