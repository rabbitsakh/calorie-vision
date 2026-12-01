"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";
import type { MealEntry } from "@/types";
import { formatTimeShort } from "@/lib/dates";
import { getImageUrl, withBasePath } from "@/lib/paths";
import { decodeHtmlEntities } from "@/lib/html-text";
import type { MealListGroup, MealListItem } from "@/lib/meal-groups";
import { MealEntryMarks } from "@/components/MealPlateMark";
import { QuietKcal } from "@/components/QuietKcal";
import { MealPhotoPicker } from "@/components/MealPhotoPicker";
import { AllergenHint } from "@/components/AllergenHint";
import type { AllergenId } from "@/lib/allergens";
import {
  sectionLabel,
  type MealTypeSection,
} from "@/lib/diary-meal-sections";
import {
  InlineEdit,
  MealTimeInlineEdit,
  MealTypeInlineChips,
  type EditPatch,
} from "@/components/DailyLogInlineEdit";
import { FOOD_LOOKUP_MODE_LABELS, type FoodLookupMode } from "@/lib/food-types";
import { diarySourceChip } from "@/lib/juicy-diary";
import {
  diaryWhyFixCopy,
  diaryWhyFixHints,
  explainWhyDiaryEntry,
} from "@/lib/confirm-why-explanation";
import { buildBrandRepairPatch, mealNeedsBrandRepair } from "@/lib/meal-brand-repair";
import { mealNeedsMacrosRepair } from "@/lib/meal-macros-repair";
import { buildMacrosRepairPatch, buildMacrosRepairQuery } from "@/lib/meal-macros-lookup";
import { addItemsFromDishNames } from "@/lib/shopping-list";
import {
  clearShoppingSyncDirty,
  markShoppingSyncDirty,
} from "@/lib/shopping-sync-draft";

function DiaryWhyTrail({ entry }: { entry: MealEntry }) {
  const why = explainWhyDiaryEntry(entry);
  const fixes = diaryWhyFixHints(entry);
  if (!why && fixes.length === 0) return null;
  return (
    <details className="mt-1 group" open={fixes.length > 0}>
      <summary className="cursor-pointer list-none text-[length:var(--type-caption-size)] font-semibold text-[var(--muted-strong)] underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
        Почему так{fixes.length > 0 ? " · поправить" : ""}
      </summary>
      {why ? (
        <p className="mt-0.5 text-[length:var(--type-caption-size)] leading-snug text-[var(--muted)]">{why.summary}</p>
      ) : null}
      {why?.detail ? (
        <p className="mt-0.5 text-[length:var(--type-caption-size)] leading-snug text-[var(--muted)]">{why.detail}</p>
      ) : null}
      {fixes.map((hint) => (
        <p key={hint} className="mt-0.5 text-[length:var(--type-caption-size)] leading-snug text-amber-900/90">
          {diaryWhyFixCopy(hint)}
        </p>
      ))}
    </details>
  );
}

function mealLookupSubtitle(entry: Pick<MealEntry, "brand" | "lookupMode">): string | null {
  const brand = entry.brand?.trim();
  if (brand) return brand;
  if (entry.lookupMode === "generic" || entry.lookupMode === "branded") {
    return FOOD_LOOKUP_MODE_LABELS[entry.lookupMode as FoodLookupMode];
  }
  return null;
}

function macrosRepairLabel(busy: boolean): string {
  return busy ? "Уточняем…" : "Сохранили как есть — уточнить БЖУ";
}

function brandRepairLabel(busy: boolean): string {
  return busy ? "Ищем бренд…" : "Уточнить бренд";
}

function formatMacros(
  entry: Pick<MealEntry, "protein" | "fat" | "carbs" | "fiber" | "sugar">,
  mode: "primary" | "secondary" = "primary",
): string {
  if (mode === "secondary") {
    const parts: string[] = [];
    if (entry.fiber) parts.push(`клетч. ${entry.fiber}`);
    if (entry.sugar) parts.push(`сахар ${entry.sugar}`);
    return parts.join(" · ");
  }
  const parts: string[] = [];
  if (entry.protein) parts.push(`Б ${entry.protein}`);
  if (entry.fat) parts.push(`Ж ${entry.fat}`);
  if (entry.carbs) parts.push(`У ${entry.carbs}`);
  return parts.join(" · ");
}

function MealPlaceholder() {
  return (
    <span className="meal-card-placeholder flex h-full w-full items-center justify-center">
      <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 10h16M6 10v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8" strokeLinejoin="round" />
        <path d="M9 10V7a3 3 0 0 1 6 0v3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6h18" strokeLinecap="round" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" strokeLinecap="round" />
      <path d="M14 11v6" strokeLinecap="round" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" strokeLinecap="round" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" strokeLinejoin="round" />
    </svg>
  );
}

function DuplicateIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M4 16V6a2 2 0 0 1 2-2h10" strokeLinecap="round" />
    </svg>
  );
}

async function fetchFoodLookup(query: string) {
  const response = await fetch(withBasePath("/api/food/lookup"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dishName: query }),
  });
  const data = (await response.json()) as {
    recognition?: {
      dishName?: string;
      calories?: number;
      protein?: number | null;
      fat?: number | null;
      carbs?: number | null;
      fiber?: number | null;
      sugar?: number | null;
      portionGrams?: number | null;
      brand?: string | null;
      lookupMode?: string | null;
    };
    error?: string;
  };
  return { ok: response.ok, data };
}

async function lookupAndRepairMacros(
  entry: MealEntry,
  onEdit: (id: string, patch: EditPatch) => Promise<void>,
): Promise<string | null> {
  const query = buildMacrosRepairQuery({
    dishName: decodeHtmlEntities(entry.dishName),
    brand: entry.brand,
  });
  if (!query) return "Нет названия для поиска";
  try {
    const { ok, data } = await fetchFoodLookup(query);
    if (!ok || !data.recognition) {
      return data.error ?? "Не удалось уточнить БЖУ";
    }
    const patch = buildMacrosRepairPatch(entry, data.recognition);
    if (!patch) return "В базе нет БЖУ для этого блюда";
    await onEdit(entry.id, {
      ...patch,
      mealType: entry.mealType,
      eatenAt: entry.eatenAt ?? entry.createdAt,
    });
    return null;
  } catch {
    return "Не удалось связаться с сервером";
  }
}

async function lookupAndRepairBrand(
  entry: MealEntry,
  onEdit: (id: string, patch: EditPatch) => Promise<void>,
): Promise<string | null> {
  const query = buildMacrosRepairQuery({
    dishName: decodeHtmlEntities(entry.dishName),
    brand: entry.brand,
  });
  if (!query) return "Нет названия для поиска";
  try {
    const { ok, data } = await fetchFoodLookup(query);
    if (!ok || !data.recognition) {
      return data.error ?? "Не удалось найти бренд";
    }
    const brandPatch = buildBrandRepairPatch(entry, data.recognition);
    if (brandPatch) {
      await onEdit(entry.id, {
        ...brandPatch,
        mealType: entry.mealType,
        eatenAt: entry.eatenAt ?? entry.createdAt,
      });
      return null;
    }
    // Fallback: if lookup filled macros for a soft-save, apply that instead.
    const macrosPatch = buildMacrosRepairPatch(entry, data.recognition);
    if (macrosPatch?.brand || macrosPatch?.lookupMode === "branded") {
      await onEdit(entry.id, {
        ...macrosPatch,
        mealType: entry.mealType,
        eatenAt: entry.eatenAt ?? entry.createdAt,
      });
      return null;
    }
    return "Бренд в базе не нашёлся — поправьте название вручную";
  } catch {
    return "Не удалось связаться с сервером";
  }
}

function useAddDishToShopping() {
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  return (dishName: string, sourceDate?: string) => {
    const next = addItemsFromDishNames([dishName], sourceDate, { userId });
    if (userId) {
      void fetch(withBasePath("/api/shopping-list"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: next }),
      })
        .then((resp) => {
          if (!resp.ok) {
            markShoppingSyncDirty();
            return;
          }
          clearShoppingSyncDirty();
        })
        .catch(() => {
          markShoppingSyncDirty();
        });
    }
  };
}

function GroupedMealCard({
  group,
  timezone,
  hungerPromptId = null,
  onDelete,
  onDeleteGroup,
  onEdit,
  onMealTypeChange,
  onEatenAtChange,
  onDuplicate,
  onImageChange,
  userAllergens = [],
}: {
  group: MealListGroup;
  timezone?: string | null;
  hungerPromptId?: string | null;
  onDelete: (id: string) => void;
  onDeleteGroup: (ids: string[]) => void;
  onEdit: (id: string, patch: EditPatch) => Promise<void>;
  onMealTypeChange: (id: string, mealType: string | null) => Promise<void>;
  onEatenAtChange: (id: string, eatenAt: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onImageChange: (id: string, imagePath: string | null) => void;
  userAllergens?: AllergenId[];
}) {
  const macros = formatMacros({
    protein: group.totalProtein,
    fat: group.totalFat,
    carbs: group.totalCarbs,
    fiber: group.totalFiber,
    sugar: group.totalSugar,
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [typeBusyId, setTypeBusyId] = useState<string | null>(null);
  const [timeBusyId, setTimeBusyId] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [dupBusyId, setDupBusyId] = useState<string | null>(null);
  const [repairBusyId, setRepairBusyId] = useState<string | null>(null);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [shopFlashId, setShopFlashId] = useState<string | null>(null);
  const addToShopping = useAddDishToShopping();

  /** Prefer group photo; fall back to any entry photo so the header is never blank. */
  const headerImage =
    group.imagePath ?? group.entries.find((entry) => entry.imagePath)?.imagePath ?? null;

  return (
    <article className="meal-card overflow-hidden bg-[var(--card)]">
      <div className="flex items-start gap-3 p-3">
        <div className="meal-card-thumb shrink-0 overflow-hidden">
          {headerImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={getImageUrl(headerImage, { w: 128 })}
              alt={group.entries.map((entry) => decodeHtmlEntities(entry.dishName)).join(", ")}
              width={64}
              height={64}
              className="h-16 w-16 object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <MealPlaceholder />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="d3-meal-kicker">
            <h3 className="meal-card-title">
              С одного фото
              <span className="ds-meta ml-1">
                · {group.entries.length}
              </span>
            </h3>
            <QuietKcal kcal={group.totalCalories} mode="meal" visible={String(group.totalCalories)} className="ds-number-lg d3-meal-kcal" />
          </div>
          <p className="meal-card-meta">
            {[formatTimeShort(group.createdAt, timezone), macros].filter(Boolean).join(" · ")}
          </p>
          {group.entries[0] ? (
            <MealEntryMarks
              entry={
                group.entries.find((entry) => entry.hungerBefore != null) ??
                group.entries.find((entry) => entry.id === hungerPromptId) ??
                group.entries[0]
              }
              items={group.entries.map((entry) => ({
                name: decodeHtmlEntities(entry.dishName),
                calories: entry.calories,
                protein: entry.protein,
                fat: entry.fat,
                carbs: entry.carbs,
                fiber: entry.fiber,
                grams: entry.portionGrams,
              }))}
              offerHunger={group.entries.some((entry) => entry.id === hungerPromptId)}
              patchIds={group.entries.map((entry) => entry.id)}
            />
          ) : null}
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          title="Удалить все блюда с фото"
          aria-label="Удалить все блюда с фото"
          onClick={() => onDeleteGroup(group.entries.map((e) => e.id))}
        >
          <TrashIcon />
        </button>
      </div>

      <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] bg-[var(--surface-mist)]/40">
        {group.entries.map((entry) => {
          if (editingId === entry.id) {
            return (
              <div key={entry.id} className="p-2.5">
                <InlineEdit
                  entry={entry}
                  timezone={timezone}
                  onSave={async (patch) => {
                    await onEdit(entry.id, patch);
                    setEditingId(null);
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            );
          }

          if (photoId === entry.id) {
            return (
              <div key={entry.id} className="p-2.5">
                <MealPhotoPicker
                  mealId={entry.id}
                  dishName={decodeHtmlEntities(entry.dishName)}
                  imagePath={entry.imagePath}
                  onApplied={(imagePath) => onImageChange(entry.id, imagePath)}
                  onClose={() => setPhotoId(null)}
                />
              </div>
            );
          }

          const thumb = entry.imagePath ?? headerImage;
          const dish = decodeHtmlEntities(entry.dishName);
          const sourceLabel = diarySourceChip(entry.recognitionSource);
          const meta = [formatTimeShort(entry.eatenAt ?? entry.createdAt, timezone), formatMacros(entry)]
            .filter(Boolean)
            .join(" · ");

          return (
            <div key={entry.id} className="flex items-start gap-3 px-3 py-2">
                <button
                  type="button"
                  className="meal-card-thumb relative shrink-0 overflow-hidden"
                  title="Сменить фото"
                  aria-label="Сменить фото"
                  onClick={() => setPhotoId(entry.id)}
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getImageUrl(thumb, { w: 128 })}
                      alt={dish}
                      width={64}
                      height={64}
                      className="h-16 w-16 object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <MealPlaceholder />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="d3-meal-kicker">
                    <h4 className="meal-card-title">{dish}</h4>
                    <QuietKcal kcal={entry.calories} mode="meal" visible={String(entry.calories)} className="ds-number-lg d3-meal-kcal" />
                  </div>
                  {(() => {
                    const lookupHint = mealLookupSubtitle(entry);
                    return lookupHint ? (
                      <p className="text-[length:var(--type-caption-size)] font-medium text-[var(--muted)]">{lookupHint}</p>
                    ) : null;
                  })()}
                  {entry.wasCorrected ? (
                    <span className="meal-card-remembered">запомнили</span>
                  ) : null}
                  <AllergenHint text={dish} allergens={userAllergens} />
                  {meta ? <p className="meal-card-meta">{meta}</p> : null}
                  {sourceLabel ? <span className="d3-source-chip">{sourceLabel}</span> : null}
                  <DiaryWhyTrail entry={entry} />
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {mealNeedsMacrosRepair(entry) ? (
                      <button
                        type="button"
                        className="text-left text-[length:var(--type-caption-size)] font-semibold text-amber-800 underline-offset-2 hover:underline disabled:opacity-60"
                        disabled={repairBusyId === entry.id}
                        onClick={() => {
                          setRepairError(null);
                          setRepairBusyId(entry.id);
                          void lookupAndRepairMacros(entry, onEdit).then((err) => {
                            setRepairBusyId(null);
                            if (err) setRepairError(err);
                          });
                        }}
                      >
                        {macrosRepairLabel(repairBusyId === entry.id)}
                      </button>
                    ) : null}
                    {mealNeedsBrandRepair(entry) ? (
                      <button
                        type="button"
                        className="text-left text-[length:var(--type-caption-size)] font-semibold text-amber-800 underline-offset-2 hover:underline disabled:opacity-60"
                        disabled={repairBusyId === entry.id}
                        onClick={() => {
                          setRepairError(null);
                          setRepairBusyId(entry.id);
                          void lookupAndRepairBrand(entry, onEdit).then((err) => {
                            setRepairBusyId(null);
                            if (err) setRepairError(err);
                          });
                        }}
                      >
                        {brandRepairLabel(repairBusyId === entry.id)}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="text-left text-[length:var(--type-caption-size)] font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
                      onClick={() => {
                        addToShopping(decodeHtmlEntities(entry.dishName), entry.date);
                        setShopFlashId(entry.id);
                        window.setTimeout(() => setShopFlashId(null), 1600);
                      }}
                    >
                      {shopFlashId === entry.id ? "В покупках" : "В покупки"}
                    </button>
                  </div>
                  {repairError && repairBusyId === null ? (
                    <p className="mt-0.5 text-[length:var(--type-caption-size)] text-red-600">{repairError}</p>
                  ) : null}
                  <div className="meal-card-meta-row">
                    <MealTimeInlineEdit
                      entry={entry}
                      timezone={timezone}
                      disabled={timeBusyId === entry.id || typeBusyId === entry.id}
                      onChange={(eatenAt) => {
                        setTimeBusyId(entry.id);
                        void onEatenAtChange(entry.id, eatenAt).finally(() => setTimeBusyId(null));
                      }}
                    />
                    <MealTypeInlineChips
                      value={entry.mealType}
                      disabled={typeBusyId === entry.id || timeBusyId === entry.id}
                      onChange={(mealType) => {
                        setTypeBusyId(entry.id);
                        void onMealTypeChange(entry.id, mealType).finally(() => setTypeBusyId(null));
                      }}
                    />
                    <div className="meal-card-actions">
                      <button
                        type="button"
                        title="Редактировать"
                        aria-label="Редактировать"
                        onClick={() => setEditingId(entry.id)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        title="Дублировать"
                        aria-label="Дублировать"
                        disabled={dupBusyId === entry.id}
                        onClick={() => {
                          setDupBusyId(entry.id);
                          void onDuplicate(entry.id).finally(() => setDupBusyId(null));
                        }}
                      >
                        <DuplicateIcon />
                      </button>
                      <button
                        type="button"
                        className="danger"
                        title="Удалить"
                        aria-label="Удалить"
                        onClick={() => onDelete(entry.id)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

export function MealSectionHeader({
  section,
  collapsed,
  onToggle,
  count,
  calories,
  onSaveSet,
}: {
  section: MealTypeSection;
  collapsed?: boolean;
  onToggle?: () => void;
  count?: number;
  calories?: number;
  onSaveSet?: () => void;
}) {
  const content = (
    <>
      <h3 className="ds-title min-w-0 flex-1">
        {sectionLabel(section)}
        {count != null ? (
          <span className="ds-meta ml-1 font-semibold">· {count}</span>
        ) : null}
      </h3>
      {calories != null ? (
        <QuietKcal
          kcal={calories}
          mode="meal"
          visible={`${Math.round(calories).toLocaleString("ru-RU")} ккал`}
          className="shrink-0 tabular-nums text-[var(--muted)]"
        />
      ) : null}
      {onToggle ? (
        <span className="shrink-0 text-[0.65rem] font-medium text-[var(--muted)]" aria-hidden>
          {collapsed ? "показать" : "скрыть"}
        </span>
      ) : null}
    </>
  );

  return (
    <div className="meal-section-header flex items-center gap-2 pt-1">
      {onToggle ? (
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">{content}</div>
      )}
      {onSaveSet ? (
        <button
          type="button"
          className="min-h-11 shrink-0 px-2 text-xs font-semibold text-[var(--accent-ink)]"
          onClick={onSaveSet}
        >
          Сохранить как набор
        </button>
      ) : null}
    </div>
  );
}

function SingleMealCard({
  entry,
  timezone,
  offerHunger = false,
  onDelete,
  onEdit,
  onMealTypeChange,
  onEatenAtChange,
  onDuplicate,
  onImageChange,
  userAllergens = [],
}: {
  entry: MealEntry;
  timezone?: string | null;
  offerHunger?: boolean;
  onDelete: (id: string) => void;
  onEdit: (id: string, patch: EditPatch) => Promise<void>;
  onMealTypeChange: (id: string, mealType: string | null) => Promise<void>;
  onEatenAtChange: (id: string, eatenAt: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onImageChange: (id: string, imagePath: string | null) => void;
  userAllergens?: AllergenId[];
}) {
  const [editing, setEditing] = useState(false);
  const [typeBusy, setTypeBusy] = useState(false);
  const [timeBusy, setTimeBusy] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [dupBusy, setDupBusy] = useState(false);
  const [repairBusy, setRepairBusy] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [shopFlash, setShopFlash] = useState(false);
  const addToShopping = useAddDishToShopping();

  if (editing) {
    return (
      <InlineEdit
        entry={entry}
        timezone={timezone}
        onSave={async (patch) => { await onEdit(entry.id, patch); setEditing(false); }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (photoOpen) {
    return (
      <MealPhotoPicker
        mealId={entry.id}
        dishName={decodeHtmlEntities(entry.dishName)}
        imagePath={entry.imagePath}
        onApplied={(imagePath) => onImageChange(entry.id, imagePath)}
        onClose={() => setPhotoOpen(false)}
      />
    );
  }

  const dish = decodeHtmlEntities(entry.dishName);
  const eatenWhen = entry.eatenAt ?? entry.createdAt;
  const meta = [formatTimeShort(eatenWhen, timezone), formatMacros(entry)].filter(Boolean).join(" · ");
  const sourceLabel = diarySourceChip(entry.recognitionSource);
  const secondary = formatMacros(entry, "secondary");

  return (
    <article className="meal-card flex items-start gap-3 bg-[var(--card)] p-3">
      <button
        type="button"
        className="meal-card-thumb relative shrink-0 overflow-hidden"
        title="Сменить фото"
        aria-label="Сменить фото"
        onClick={() => setPhotoOpen(true)}
      >
        {entry.imagePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getImageUrl(entry.imagePath, { w: 128 })}
            alt={dish}
            width={64}
            height={64}
            className="h-16 w-16 object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <MealPlaceholder />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="d3-meal-kicker">
          <h3 className="meal-card-title">{dish}</h3>
          <QuietKcal kcal={entry.calories} mode="meal" visible={String(entry.calories)} className="ds-number-lg d3-meal-kcal" />
        </div>
        {(() => {
          const lookupHint = mealLookupSubtitle(entry);
          return lookupHint ? (
            <p className="text-[length:var(--type-caption-size)] font-medium text-[var(--muted)]">{lookupHint}</p>
          ) : null;
        })()}
        {entry.wasCorrected ? (
          <span className="meal-card-remembered">запомнили</span>
        ) : null}
        <AllergenHint text={dish} allergens={userAllergens} />
        {meta ? <p className="meal-card-meta">{meta}</p> : null}
        <MealEntryMarks entry={entry} offerHunger={offerHunger} />
        {secondary ? <p className="meal-card-meta-secondary">{secondary}</p> : null}
        {sourceLabel ? <span className="d3-source-chip">{sourceLabel}</span> : null}
          <DiaryWhyTrail entry={entry} />
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {mealNeedsMacrosRepair(entry) ? (
              <button
                type="button"
                className="text-left text-[length:var(--type-caption-size)] font-semibold text-amber-800 underline-offset-2 hover:underline disabled:opacity-60"
                disabled={repairBusy}
                onClick={() => {
                  setRepairError(null);
                  setRepairBusy(true);
                  void lookupAndRepairMacros(entry, onEdit).then((err) => {
                    setRepairBusy(false);
                    if (err) setRepairError(err);
                  });
                }}
              >
                {macrosRepairLabel(repairBusy)}
              </button>
            ) : null}
            {mealNeedsBrandRepair(entry) ? (
              <button
                type="button"
                className="text-left text-[length:var(--type-caption-size)] font-semibold text-amber-800 underline-offset-2 hover:underline disabled:opacity-60"
                disabled={repairBusy}
                onClick={() => {
                  setRepairError(null);
                  setRepairBusy(true);
                  void lookupAndRepairBrand(entry, onEdit).then((err) => {
                    setRepairBusy(false);
                    if (err) setRepairError(err);
                  });
                }}
              >
                {brandRepairLabel(repairBusy)}
              </button>
            ) : null}
            <button
              type="button"
              className="text-left text-[length:var(--type-caption-size)] font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
              onClick={() => {
                addToShopping(decodeHtmlEntities(entry.dishName), entry.date);
                setShopFlash(true);
                window.setTimeout(() => setShopFlash(false), 1600);
              }}
            >
              {shopFlash ? "В покупках" : "В покупки"}
            </button>
          </div>
          {repairError && !repairBusy ? (
            <p className="mt-0.5 text-[length:var(--type-caption-size)] text-red-600">{repairError}</p>
          ) : null}
          <div className="meal-card-meta-row">
            <MealTimeInlineEdit
              entry={entry}
              timezone={timezone}
              disabled={timeBusy || typeBusy}
              onChange={(eatenAt) => {
                setTimeBusy(true);
                void onEatenAtChange(entry.id, eatenAt).finally(() => setTimeBusy(false));
              }}
            />
            <MealTypeInlineChips
              value={entry.mealType}
              disabled={typeBusy || timeBusy}
              onChange={(mealType) => {
                setTypeBusy(true);
                void onMealTypeChange(entry.id, mealType).finally(() => setTypeBusy(false));
              }}
            />
            <div className="meal-card-actions">
              <button type="button" title="Редактировать" aria-label="Редактировать" onClick={() => setEditing(true)}>
                <EditIcon />
              </button>
              <button
                type="button"
                title="Дублировать"
                aria-label="Дублировать"
                disabled={dupBusy}
                onClick={() => {
                  setDupBusy(true);
                  void onDuplicate(entry.id).finally(() => setDupBusy(false));
                }}
              >
                <DuplicateIcon />
              </button>
              <button type="button" className="danger" title="Удалить" aria-label="Удалить" onClick={() => onDelete(entry.id)}>
                <TrashIcon />
              </button>
            </div>
          </div>
        </div>
    </article>
  );
}

export function MealListRow({
  item,
  timezone,
  hungerPromptId = null,
  onDelete,
  onDeleteGroup,
  onEdit,
  onMealTypeChange,
  onEatenAtChange,
  onDuplicate,
  onImageChange,
  userAllergens = [],
}: {
  item: MealListItem;
  timezone?: string | null;
  hungerPromptId?: string | null;
  onDelete: (id: string) => void;
  onDeleteGroup: (ids: string[]) => void;
  onEdit: (id: string, patch: EditPatch) => Promise<void>;
  onMealTypeChange: (id: string, mealType: string | null) => Promise<void>;
  onEatenAtChange: (id: string, eatenAt: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onImageChange: (id: string, imagePath: string | null) => void;
  userAllergens?: AllergenId[];
}) {
  if (item.kind === "group") {
    return (
      <GroupedMealCard
        group={item}
        timezone={timezone}
        hungerPromptId={hungerPromptId}
        onDelete={onDelete}
        onDeleteGroup={onDeleteGroup}
        onEdit={onEdit}
        onMealTypeChange={onMealTypeChange}
        onEatenAtChange={onEatenAtChange}
        onDuplicate={onDuplicate}
        onImageChange={onImageChange}
        userAllergens={userAllergens}
      />
    );
  }

  return (
    <SingleMealCard
      entry={item.entry}
      timezone={timezone}
      offerHunger={item.entry.id === hungerPromptId}
      onDelete={onDelete}
      onEdit={onEdit}
      onMealTypeChange={onMealTypeChange}
      onEatenAtChange={onEatenAtChange}
      onDuplicate={onDuplicate}
      onImageChange={onImageChange}
      userAllergens={userAllergens}
    />
  );
}
