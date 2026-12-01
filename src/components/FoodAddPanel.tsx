"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SceneBusy } from "@/components/SceneSkeleton";

const BarcodeScanner = dynamic(
  () => import("@/components/BarcodeScanner").then((m) => m.BarcodeScanner),
  { ssr: false, loading: () => <p className="text-sm text-[var(--muted)]">Открываем сканер…</p> },
);
import { BarcodeContributeForm } from "@/components/BarcodeContributeForm";
import { FoodConfirmCard } from "@/components/FoodConfirmCard";
import { HungerScale } from "@/components/HungerScale";
import "@/styles/ideas-plate.css";
import { PhotoUploader, type PhotoUploaderHandle } from "@/components/PhotoUploader";
import type { FoodRecognitionResult } from "@/lib/food-types";
import {
  clearPendingConfirmDraft,
  countFailedDeletes,
  countFailedPatches,
  countFailedSaves,
  countOfflineQueue,
  countPendingRecognitions,
  getPendingConfirmDraft,
  listFailedDeletes,
  listFailedPatches,
  listFailedSaves,
  removeMealDraft,
  subscribeMealDraftQueue,
  upsertPendingConfirmDraft,
} from "@/lib/meal-draft-queue";
import { isLikelyOfflineError, subscribeConnectivity } from "@/lib/connectivity";
import { humanizeClientFetchError, readApiJson } from "@/lib/read-api-json";
import {
  barcodeFailureHint,
  buildBarcodeLookupFailure,
  classifyBarcodeLookupFailure,
  type BarcodeLookupFailure,
  validateBarcodeClient,
} from "@/lib/barcode-lookup-client";
import { emitMascotReaction } from "@/lib/mascot-reactions";
import { useTimezone } from "@/lib/use-timezone";
import type { FoodAddMode } from "@/lib/open-food-camera";
import { photoKindToContextChip } from "@/lib/photo-kind-context";
import { withBasePath } from "@/lib/paths";
import { FoodAddIcon } from "@/components/FoodAddIcons";
import { writeLastFoodAddMode } from "@/lib/food-add-modes";
import {
  readStoredAutoSaveConfident,
  writeStoredAutoSaveConfident,
} from "@/lib/ui-prefs";
import type { PhotoContextChip } from "@/lib/recognition-confidence-ui";
import {
  createRuSpeechRecognition,
  isSpeechRecognitionSupported,
  type SpeechRecognitionLike,
} from "@/lib/speech-recognition";
import type { RecognitionResponse } from "@/types";
import { formatSavedMealToast } from "@/lib/confirm-review-cta";

type AddMode = FoodAddMode;

type FoodAddPanelProps = {
  selectedDate: string;
  disabled?: boolean;
  /** Prefill meal type from push deep link. */
  initialMealType?: string;
  /** Prefill text search (composer offline handoff). */
  initialTextQuery?: string;
  /** Starting capture mode when opened from host / picker. */
  initialMode?: AddMode;
  /** Open device camera once after mount (photo mode). */
  autoOpenCamera?: boolean;
  /** Open gallery file picker once after mount/launch (photo mode). */
  autoOpenGallery?: boolean;
  /** Bumps when host re-opens with a new mode — sync mode without full remount. */
  launchKey?: number;
  /** Bumps to resume pending-confirm draft for selectedDate. */
  resumeKey?: number;
  /** card = legacy page block; plain = sheet body (no outer card / duplicate title). */
  layout?: "card" | "plain";
  onSaved: () => void;
  onPendingChange?: (open: boolean) => void;
};

function toRecognitionResponse(
  recognition: FoodRecognitionResult,
  imagePath?: string,
): RecognitionResponse {
  return {
    imagePath: imagePath ?? "",
    recognition,
  };
}

function MicIcon({ listening }: { listening?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-5 w-5 ${listening ? "text-red-600" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" strokeLinecap="round" />
      <path d="M12 18v3" strokeLinecap="round" />
    </svg>
  );
}

export function FoodAddPanel({
  selectedDate,
  disabled,
  initialMealType,
  initialTextQuery,
  initialMode = "photo",
  autoOpenCamera = false,
  autoOpenGallery = false,
  launchKey = 0,
  resumeKey = 0,
  layout = "card",
  onSaved,
  onPendingChange,
}: FoodAddPanelProps) {
  const timezone = useTimezone();
  const [mode, setMode] = useState<AddMode>(initialMode);
  const [pendingResult, setPendingResult] = useState<RecognitionResponse | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [draftBanner, setDraftBanner] = useState<RecognitionResponse | null>(null);
  const [queuedCount, setQueuedCount] = useState(0);
  const [flushing, setFlushing] = useState(false);
  const [textQuery, setTextQuery] = useState("");
  const [barcodeQuery, setBarcodeQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [barcodeFailure, setBarcodeFailure] = useState<BarcodeLookupFailure | null>(null);
  const [restaurantMode, setRestaurantMode] = useState(false);
  /** Wave 7: hint for vision — plate vs label when confidence is shaky. */
  const [photoContext, setPhotoContext] = useState<"auto" | "plate" | "label" | "restaurant">("auto");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const photoAbortRef = useRef<PhotoUploaderHandle>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const [autoSaveConfident, setAutoSaveConfident] = useState(false);
  const [suspendAutoSave, setSuspendAutoSave] = useState(false);
  const [supersedeIds, setSupersedeIds] = useState<string[]>([]);
  const [autoToast, setAutoToast] = useState<{ ids: string[]; result: RecognitionResponse } | null>(null);

  useEffect(() => {
    setAutoSaveConfident(readStoredAutoSaveConfident());
    void fetch(withBasePath("/api/ui-prefs"))
      .then(async (resp) => {
        if (!resp.ok) return;
        const data = (await resp.json()) as { autoSaveConfident?: boolean };
        if (typeof data.autoSaveConfident === "boolean") {
          setAutoSaveConfident(data.autoSaveConfident);
          writeStoredAutoSaveConfident(data.autoSaveConfident);
        }
      })
      .catch(() => {
        // офлайн — остаётся локальный флаг
      });
  }, []);

  useEffect(() => {
    if (!autoToast) return;
    const id = window.setTimeout(() => setAutoToast(null), 8000);
    return () => window.clearTimeout(id);
  }, [autoToast]);

  useEffect(() => {
    if (launchKey === 0 && !autoOpenCamera && !autoOpenGallery && !initialTextQuery) return;
    setMode(initialMode);
    setError(null);
    setBarcodeFailure(null);
    setLoading(false);
    if (initialMode === "text" && initialTextQuery?.trim()) {
      setTextQuery(initialTextQuery.trim());
    }
    if (initialMode === "photo" && autoOpenCamera) {
      const t = window.setTimeout(() => photoAbortRef.current?.openCamera(), 120);
      return () => window.clearTimeout(t);
    }
    if (initialMode === "photo" && autoOpenGallery) {
      const t = window.setTimeout(() => photoAbortRef.current?.openGallery(), 120);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [launchKey, initialMode, autoOpenCamera, autoOpenGallery, initialTextQuery]);

  const refreshQueueCount = useCallback(() => {
    setQueuedCount(countOfflineQueue());
  }, []);

  const refreshDraftBanner = useCallback(() => {
    if (pendingResult) {
      return;
    }
    const draft = getPendingConfirmDraft(selectedDate);
    setDraftBanner(draft?.result ?? null);
  }, [pendingResult, selectedDate]);

  const pendingResultRef = useRef<RecognitionResponse | null>(null);
  useEffect(() => {
    pendingResultRef.current = pendingResult;
  }, [pendingResult]);

  const openPending = useCallback((result: RecognitionResponse) => {
    pendingResultRef.current = result;
    setPendingResult(result);
    setDraftBanner(null);
    // Черновик ведёт FoodConfirmCard. Здесь не пишем второй раз, чтобы сохранение не воскресило баннер.
    // Avoid double-upsert here so a successful save cannot race a fresh write.
    if (photoContext === "auto") {
      const chip = photoKindToContextChip(
        result.recognition.photoKind ?? result.recognition.items?.[0]?.photoKind,
      );
      if (chip) {
        setPhotoContext(chip);
        setRestaurantMode(false);
      }
    }
  }, [photoContext]);

  const openPendingRef = useRef(openPending);
  useEffect(() => {
    openPendingRef.current = openPending;
  }, [openPending]);

  useEffect(() => {
    if (resumeKey === 0) return;
    const draft = getPendingConfirmDraft(selectedDate);
    if (draft?.result) {
      openPendingRef.current(draft.result);
    }
  }, [resumeKey, selectedDate]);

  useEffect(() => {
    return subscribeMealDraftQueue(() => {
      refreshQueueCount();
      // Soft: surface draft banner, do not auto-hijack the sheet (1.11.0).
      refreshDraftBanner();
    });
  }, [refreshDraftBanner, refreshQueueCount]);

  const flushFailedSaves = useCallback(async () => {
    const failed = listFailedSaves();
    const patches = listFailedPatches();
    const deletes = listFailedDeletes();
    if (failed.length === 0 && patches.length === 0 && deletes.length === 0) return;
    setFlushing(true);
    let savedAny = false;
    try {
      for (const item of failed) {
        try {
          const response = await fetch(withBasePath("/api/meals"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.body),
          });
          if (!response.ok) continue;
          removeMealDraft(item.id);
          savedAny = true;
        } catch {
          // stay queued
        }
      }
      for (const item of patches) {
        try {
          const response = await fetch(withBasePath(`/api/meals/${item.mealId}`), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.patch),
          });
          if (response.status === 404) {
            removeMealDraft(item.id);
            continue;
          }
          if (!response.ok) continue;
          removeMealDraft(item.id);
          savedAny = true;
        } catch (err) {
          if (isLikelyOfflineError(err)) break;
        }
      }
      for (const item of deletes) {
        try {
          const response = await fetch(withBasePath(`/api/meals/${item.mealId}`), {
            method: "DELETE",
          });
          if (response.ok || response.status === 404) {
            removeMealDraft(item.id);
            savedAny = true;
          }
        } catch (err) {
          if (isLikelyOfflineError(err)) break;
        }
      }
    } finally {
      setFlushing(false);
      refreshQueueCount();
      if (savedAny) {
        setSavedToast("Офлайн-черновики отправлены");
        emitMascotReaction("save");
        onSaved();
      }
    }
  }, [onSaved, refreshQueueCount]);

  useEffect(() => {
    setVoiceSupported(isSpeechRecognitionSupported());
    return () => {
      lookupAbortRef.current?.abort();
      speechRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!savedToast) return;
    const timer = window.setTimeout(() => setSavedToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [savedToast]);

  useEffect(() => {
    onPendingChange?.(pendingResult != null);
  }, [pendingResult, onPendingChange]);

  useEffect(() => {
    return () => {
      onPendingChange?.(false);
    };
  }, [onPendingChange]);

  useEffect(() => {
    refreshQueueCount();
    refreshDraftBanner();
    void flushFailedSaves();
    // hydrate on date change only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  useEffect(() => {
    // T3: Android WebView lies about navigator.onLine — flush on probed recovery.
    let wasOnline = true;
    return subscribeConnectivity((next) => {
      if (next && !wasOnline) {
        void flushFailedSaves();
      }
      wasOnline = next;
    });
  }, [flushFailedSaves]);

  // Один раз кладём черновик при открытии. Правки пишет FoodConfirmCard.
  // Карточка сама стирает его при сохранении и отмене — после закрытия не сеем заново.
  useEffect(() => {
    if (!pendingResult) return;
    upsertPendingConfirmDraft(selectedDate, pendingResult);
  }, [pendingResult, selectedDate]);

  function stopVoice() {
    speechRef.current?.stop();
    speechRef.current = null;
    setListening(false);
  }

  function startVoice() {
    if (disabled || loading || listening) {
      stopVoice();
      return;
    }

    const recognition = createRuSpeechRecognition();
    if (!recognition) {
      setError("Голосовой ввод не поддерживается в этом браузере — введите название вручную");
      return;
    }

    speechRef.current = recognition;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setTextQuery(transcript);
      }
    };
    recognition.onerror = () => {
      setError("Не удалось распознать речь — попробуйте ещё раз или введите название");
      setListening(false);
      speechRef.current = null;
    };
    recognition.onend = () => {
      setListening(false);
      speechRef.current = null;
    };

    try {
      recognition.start();
      setListening(true);
      setError(null);
    } catch {
      setError("Не удалось запустить микрофон");
      setListening(false);
      speechRef.current = null;
    }
  }

  async function lookupFood(payload: { dishName?: string; barcode?: string }) {
    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setBarcodeFailure(null);

    let barcodeForLookup: string | undefined;
    if (payload.barcode) {
      const validated = validateBarcodeClient(payload.barcode);
      if (!validated.ok) {
        setBarcodeFailure({
          kind: "invalid_format",
          barcode: payload.barcode.trim(),
          message: validated.message,
          hint: barcodeFailureHint("invalid_format"),
        });
        setLoading(false);
        lookupAbortRef.current = null;
        return;
      }
      barcodeForLookup = validated.barcode;
      setBarcodeQuery(validated.barcode);
    }

    try {
      const response = await fetch(
        withBasePath(barcodeForLookup ? "/api/food/barcode" : "/api/food/lookup"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dishName: payload.dishName,
            barcode: barcodeForLookup,
          }),
          signal: controller.signal,
        },
      );
      const data = await readApiJson<{
        status?: "found" | "not_found" | "offline" | "invalid";
        recognition?: FoodRecognitionResult;
        imagePath?: string;
        error?: string;
      }>(response);

      if (barcodeForLookup && data.status === "found" && data.recognition) {
        if (!controller.signal.aborted) {
          openPending(toRecognitionResponse(data.recognition, data.imagePath));
        }
        return;
      }
      if (barcodeForLookup && (data.status === "not_found" || response.status === 404)) {
        setBarcodeFailure(buildBarcodeLookupFailure("not_found", barcodeForLookup));
        return;
      }
      if (barcodeForLookup && (data.status === "offline" || response.status === 503)) {
        setBarcodeFailure(buildBarcodeLookupFailure("network", barcodeForLookup));
        return;
      }

      if (!response.ok || !data.recognition) {
        if (barcodeForLookup) {
          const kind = classifyBarcodeLookupFailure(response.status, data.error);
          setBarcodeFailure(buildBarcodeLookupFailure(kind, barcodeForLookup));
          return;
        }
        throw new Error(data.error ?? "Не удалось найти продукт");
      }

      if (controller.signal.aborted) {
        return;
      }

      openPending(toRecognitionResponse(data.recognition, data.imagePath));
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      if (barcodeForLookup) {
        const kind = classifyBarcodeLookupFailure(0, undefined, err);
        setBarcodeFailure(buildBarcodeLookupFailure(kind, barcodeForLookup));
        return;
      }
      setError(humanizeClientFetchError(err, "Ошибка поиска"));
    } finally {
      if (lookupAbortRef.current === controller) {
        lookupAbortRef.current = null;
        setLoading(false);
      }
    }
  }

  function retryBarcodeLookup() {
    const code = barcodeFailure?.barcode ?? barcodeQuery.trim();
    if (!code) return;
    void lookupFood({ barcode: code });
  }

  function rerunWithContext(context: PhotoContextChip) {
    photoAbortRef.current?.abort();
    lookupAbortRef.current?.abort();
    clearPendingConfirmDraft(selectedDate);
    setPendingResult(null);
    setDraftBanner(null);
    setMode("photo");
    setPhotoContext(context);
    setRestaurantMode(context === "restaurant");
    setError(null);
    window.setTimeout(() => photoAbortRef.current?.openCamera(), 160);
  }

  if (pendingResult) {
    const draftUi = getPendingConfirmDraft(selectedDate)?.ui ?? null;
    return (
      <FoodConfirmCard
        result={pendingResult}
        selectedDate={selectedDate}
        timezone={timezone}
        initialMealType={initialMealType}
        initialUi={draftUi}
        lookup
        allergens
        draft
        per100
        onRerunWithContext={rerunWithContext}
        onCancel={() => {
          photoAbortRef.current?.abort();
          lookupAbortRef.current?.abort();
          clearPendingConfirmDraft(selectedDate);
          setPendingResult(null);
          setDraftBanner(null);
        }}
        onSaveQueued={() => {
          // Meal is in failed-save queue — drop pending-confirm so the next «+» is clean.
          clearPendingConfirmDraft(selectedDate);
          setPendingResult(null);
          setDraftBanner(null);
          refreshQueueCount();
          setSavedToast("Сохранение в очереди — отправим при появлении сети");
          onSaved();
        }}
        autoSaveConfident={autoSaveConfident && !suspendAutoSave}
        suspendAutoSave={suspendAutoSave}
        supersedeIds={supersedeIds}
        onAutoSaveConfidentChange={(enabled) => {
          setAutoSaveConfident(enabled);
          writeStoredAutoSaveConfident(enabled);
        }}
        onSaved={(meta) => {
          clearPendingConfirmDraft(selectedDate);
          setPendingResult(null);
          setDraftBanner(null);
          setSuspendAutoSave(false);
          setSupersedeIds([]);
          setTextQuery("");
          setBarcodeQuery("");
          setError(null);
          if (meta?.auto && pendingResult) {
            setAutoToast({ ids: meta.mealIds ?? [], result: pendingResult });
          } else if (meta?.savedCount || meta?.rememberedCorrection || meta?.softSave) {
            setSavedToast(
              formatSavedMealToast({
                savedCount: meta.savedCount,
                totalCalories: meta.totalCalories,
                rememberedCorrection: meta.rememberedCorrection,
                softSave: meta.softSave,
              }),
            );
          }
          emitMascotReaction("save");
          onSaved();
        }}
      />
    );
  }

  const tabs: Array<{ id: AddMode; label: string }> = [
    { id: "photo", label: "Фото" },
    { id: "text", label: "Текст" },
    { id: "barcode", label: "Штрихкод" },
  ];

  const body = (
      <div className="flex flex-col gap-4">
        {layout === "card" ? (
          <div>
            <h2 className="text-lg font-bold md:text-xl">Добавить еду</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Сфотографируйте блюдо — или найдите по названию и штрихкоду.
            </p>
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            Сфотографируйте блюдо — или найдите по названию и штрихкоду.
          </p>
        )}

        {draftBanner ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
            <p className="font-medium">Есть незавершённый черновик</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Сохранили на устройстве — можно продолжить проверку и сохранить.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-on-tint text-sm text-amber-900"
                onClick={() => openPending(draftBanner)}
              >
                Продолжить
              </button>
              <button
                type="button"
                className="btn-quiet text-sm text-amber-800"
                onClick={() => {
                  clearPendingConfirmDraft(selectedDate);
                  setDraftBanner(null);
                }}
              >
                Удалить
              </button>
            </div>
          </div>
        ) : null}

        {queuedCount > 0 ? (
          <div className="rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)] px-3 py-3 text-sm text-[var(--muted-strong)]">
            <p>
              В очереди офлайн: {queuedCount}{" "}
              {queuedCount === 1 ? "элемент" : "элемента"}
              {(() => {
                const parts: string[] = [];
                const photos = countPendingRecognitions();
                const saves = countFailedSaves();
                const patches = countFailedPatches();
                const deletes = countFailedDeletes();
                if (photos > 0) parts.push(`${photos} фото`);
                if (saves > 0) parts.push(`${saves} сохранений`);
                if (patches > 0) parts.push(`${patches} правок`);
                if (deletes > 0) parts.push(`${deletes} удалений`);
                return parts.length > 0 ? ` (${parts.join(", ")})` : "";
              })()}
              {flushing ? " — отправляем…" : ""}
            </p>
            <button
              type="button"
              className="btn-quiet mt-1 text-sm text-[var(--accent-ink)]"
              disabled={flushing}
              onClick={() => void flushFailedSaves()}
            >
              Отправить сейчас
            </button>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={disabled || loading}
            className={`btn w-full min-h-12 justify-center text-base font-semibold ${
              mode === "photo" ? "btn-primary" : "btn-secondary"
            }`}
            onClick={() => {
              lookupAbortRef.current?.abort();
              photoAbortRef.current?.abort();
              stopVoice();
              setMode("photo");
              setError(null);
              setBarcodeFailure(null);
              setTextQuery("");
              setBarcodeQuery("");
              setLoading(false);
            }}
          >
            Сфотографировать
          </button>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--accent-soft)] p-1">
            {tabs.filter((tab) => tab.id !== "photo").map((tab) => (
              <button
                key={tab.id}
                type="button"
                disabled={disabled || loading}
                className={`chip min-h-10 w-full justify-center ${
                  mode === tab.id ? "chip-active" : ""
                }`}
                onClick={() => {
                  lookupAbortRef.current?.abort();
                  photoAbortRef.current?.abort();
                  stopVoice();
                  writeLastFoodAddMode(tab.id, window.localStorage);
                  setMode(tab.id);
                  setError(null);
                  setBarcodeFailure(null);
                  setTextQuery("");
                  setBarcodeQuery("");
                  setLoading(false);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {mode === "photo" ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-[var(--muted-strong)]">Что на фото</p>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-[var(--accent-soft)] p-1">
              {(
                [
                  ["auto", "Авто"],
                  ["plate", "Тарелка"],
                  ["label", "Этикетка"],
                  ["restaurant", "Столовая"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  disabled={disabled || loading}
                  className={`rounded-lg px-1.5 py-2 text-[0.7rem] font-semibold ${
                    photoContext === id ? "bg-white text-[var(--accent-ink)] shadow-sm" : "text-[var(--muted-strong)]"
                  }`}
                  onClick={() => {
                    setPhotoContext(id);
                    setRestaurantMode(id === "restaurant");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {mode === "photo" ? (
          <PhotoUploader
            ref={photoAbortRef}
            selectedDate={selectedDate}
            disabled={disabled}
            compact
            restaurantMode={restaurantMode || photoContext === "restaurant"}
            recognitionContext={photoContext === "auto" ? undefined : photoContext}
            onOfflineQueued={() => {
              refreshQueueCount();
              setSavedToast("Фото в офлайн-очереди — распознаем при появлении сети");
            }}
            onRecognized={(result) => openPending(result)}
          />
        ) : null}

        {mode === "text" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              stopVoice();
              void lookupFood({ dishName: textQuery });
            }}
          >
            <div className="field">
              <label htmlFor="food-text">Название блюда или продукта</label>
              <div className="input-with-action">
                <input
                  id="food-text"
                  value={textQuery}
                  placeholder="Например: греческий йогурт 2%"
                  disabled={disabled || loading}
                  onChange={(event) => setTextQuery(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className={`btn-icon ${listening ? "ring-2 ring-[var(--accent)]" : "bg-[var(--accent-soft)] text-[var(--accent-ink)]"}`}
                  title={listening ? "Остановить диктовку" : "Сказать название"}
                  aria-label={listening ? "Остановить диктовку" : "Сказать название голосом"}
                  aria-pressed={listening}
                  disabled={disabled || loading || !voiceSupported}
                  onClick={() => {
                    writeLastFoodAddMode("text", window.localStorage);
                    if (listening) stopVoice();
                    else startVoice();
                  }}
                >
                  <MicIcon listening={listening} />
                </button>
                <button
                  type="button"
                  className="btn-icon bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                  aria-label="Штрихкод"
                  title="Штрихкод"
                  disabled={disabled || loading}
                  onClick={() => {
                    writeLastFoodAddMode("barcode", window.localStorage);
                    stopVoice();
                    setMode("barcode");
                  }}
                >
                  <FoodAddIcon name="barcode" className="h-5 w-5" />
                </button>
              </div>
              {listening ? (
                <p className="text-xs font-medium text-[var(--accent-ink)]">Слушаю… скажите название блюда</p>
              ) : voiceSupported ? (
                <p className="text-xs font-medium text-[var(--accent-ink)]">Микрофон справа — надиктуйте название</p>
              ) : null}
            </div>
            <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={disabled || loading}>
              {loading ? <><SceneBusy /> Ищем...</> : "Найти калорийность"}
            </button>
          </form>
        ) : null}

        {mode === "barcode" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void lookupFood({ barcode: barcodeQuery });
            }}
          >
            <BarcodeScanner
              disabled={disabled || loading}
              onDetected={(code) => {
                setBarcodeQuery(code);
                void lookupFood({ barcode: code });
              }}
              onManualFallback={() => {
                setError(null);
                setBarcodeFailure(null);
                setMode("text");
              }}
              onLabelFallback={() => {
                setError(null);
                setBarcodeFailure(null);
                setMode("photo");
              }}
            />
            <div className="field">
              <label htmlFor="food-barcode">Или введите штрихкод EAN</label>
              <input
                id="food-barcode"
                inputMode="numeric"
                pattern="[0-9]*"
                value={barcodeQuery}
                placeholder="4601234567890"
                disabled={disabled || loading}
                onChange={(event) => setBarcodeQuery(event.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={disabled || loading}>
              {loading ? <><SceneBusy /> Ищем...</> : "Найти по штрихкоду"}
            </button>
          </form>
        ) : null}

        {mode === "barcode" && barcodeFailure?.kind === "not_found" ? (
          <BarcodeContributeForm
            barcode={barcodeFailure.barcode}
            disabled={disabled || loading}
            onCreated={(recognition, imagePath) => {
              setBarcodeFailure(null);
              setError(null);
              openPending(toRecognitionResponse(recognition, imagePath));
            }}
          />
        ) : null}

        {barcodeFailure && barcodeFailure.kind !== "not_found" ? (
          <div
            className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3"
            role="alert"
          >
            <p className="text-sm font-semibold text-red-800">{barcodeFailure.message}</p>
            {barcodeFailure.hint ? (
              <p className="text-xs text-red-700">{barcodeFailure.hint}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {barcodeFailure.kind === "network" ||
              barcodeFailure.kind === "rate_limit" ||
              barcodeFailure.kind === "server" ? (
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  disabled={loading}
                  onClick={retryBarcodeLookup}
                >
                  Повторить
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-secondary text-sm"
                onClick={() => {
                  setBarcodeFailure(null);
                  setMode("text");
                }}
              >
                Ввести вручную
              </button>
              <button
                type="button"
                className="btn btn-secondary text-sm"
                onClick={() => {
                  setBarcodeFailure(null);
                  setMode("photo");
                }}
              >
                Сфотографировать этикетку
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-red-600">{error}</p>
            {mode === "barcode" ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  onClick={() => {
                    setError(null);
                    setMode("text");
                  }}
                >
                  Ввести вручную
                </button>
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  onClick={() => {
                    setError(null);
                    setMode("photo");
                  }}
                >
                  Сфотографировать этикетку
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {savedToast ? (
          <p className="rounded-xl bg-[var(--accent-ink)] px-4 py-3 text-sm text-white shadow-lg">{savedToast}</p>
        ) : null}
      </div>
  );

  const autoToastNode =
    autoToast && typeof document !== "undefined"
      ? createPortal(
          <div className="hunger-toast" role="status" data-testid="hunger-undo-toast">
            <div className="hunger-toast__row">
              <span>Сохранено</span>
              <button
                type="button"
                className="hunger-toast__action"
                onClick={() => {
                  setSuspendAutoSave(true);
                  setSupersedeIds(autoToast.ids);
                  setPendingResult(autoToast.result);
                  setAutoToast(null);
                }}
              >
                Поправить
              </button>
              <button
                type="button"
                className="hunger-toast__action"
                onClick={() => {
                  const ids = autoToast.ids;
                  setAutoToast(null);
                  void Promise.all(
                    ids.map((id) => fetch(withBasePath(`/api/meals/${id}`), { method: "DELETE" })),
                  ).then(() => onSaved());
                }}
              >
                Отменить
              </button>
            </div>
            {autoToast.ids.length > 0 ? (
              <HungerScale
                before={null}
                after={null}
                beforeOnly
                beforeLegend="Голод до еды?"
                onBefore={(value) => {
                  void Promise.all(
                    autoToast.ids.map((id) =>
                      fetch(withBasePath(`/api/meals/${id}`), {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ hungerBefore: value }),
                      }),
                    ),
                  );
                }}
                onAfter={() => {}}
              />
            ) : null}
          </div>,
          document.body,
        )
      : null;

  if (layout === "plain") {
    return (
      <div id="food-add-panel" className="scroll-mt-4">
        {body}
        {autoToastNode}
      </div>
    );
  }

  return (
    <section id="food-add-panel" className="card p-4 md:p-6 scroll-mt-4">
      {body}
      {autoToastNode}
    </section>
  );
}
