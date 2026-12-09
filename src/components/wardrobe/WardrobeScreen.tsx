"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mascot } from "@/components/Mascot";
import { ShareOutfitButton } from "@/components/ShareOutfitCard";
import { mascotArtUrl } from "@/lib/mascot-art";
import {
  AUTO_WEAR_HINT,
  OUTFIT_GROUP_LABELS,
  OUTFIT_GROUP_ORDER,
  autoWearLabel,
  formatOutfitProgress,
  holidayById,
  outfitById,
  type WardrobeEquipped,
} from "@/lib/mascot-outfits";
import { SCENE_IDS, SCENE_LABELS, sceneArtUrl, type SceneChoice } from "@/lib/mascot-scenes";
import { secretById, type SecretItemView } from "@/lib/mascot-secrets";
import {
  isHolidayOutfitId,
  isIllustratedOutfitId,
  isMascotOutfitId,
  isSecretOutfitId,
  MASCOT_SKINS,
  type HolidayOutfitId,
  type MascotOutfitId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";
import { withBasePath } from "@/lib/paths";
import { resolveSituationOutfit } from "@/lib/situation-outfit";
import { useSituationSignals } from "@/lib/situation-signals";
import type { WardrobeItemView, WardrobeView } from "@/lib/wardrobe-eligibility";

type WardrobeScreenProps = {
  mode: "guest" | "user";
  view: WardrobeView;
  onEquip?: (value: WardrobeEquipped) => Promise<string | null>;
  onScene?: (value: SceneChoice) => Promise<string | null>;
  onSeen?: (ids: Array<MascotOutfitId | SecretOutfitId | HolidayOutfitId>) => void;
};

function wearTitle(id: WardrobeEquipped): string {
  if (id === "auto") return "Авто";
  if (id === "default") return "Обычный";
  if (isSecretOutfitId(id)) return secretById(id).title;
  if (isHolidayOutfitId(id)) return holidayById(id).title;
  return outfitById(id).title;
}

function cardLabel(item: WardrobeItemView): string {
  if (item.owned) return `${item.title}, получен, надеть`;
  const made = item.progress ? `, сделано ${item.progress.have}` : "";
  return `${item.title}, не получен: ${item.hint}${made}`;
}

export function WardrobeScreen({ mode, view, onEquip, onScene, onSeen }: WardrobeScreenProps) {
  const [preview, setPreview] = useState<MascotOutfitId | SecretOutfitId | HolidayOutfitId | null>(null);
  const [sheet, setSheet] = useState<WardrobeItemView | null>(null);
  const [secretSheet, setSecretSheet] = useState<SecretItemView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const [busy, setBusy] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname() ?? "";
  const signals = useSituationSignals(pathname);
  const ownedIds = view.items.filter((item) => item.owned).map((item) => item.id);
  const situation =
    view.equipped === "auto"
      ? resolveSituationOutfit({
          hour: signals.hour,
          pathname: signals.pathname,
          diaryEmpty: signals.diaryEmpty,
          workoutActive: signals.workoutActive,
          owned: ownedIds,
        })
      : null;
  const autoLabel = autoWearLabel(
    situation ? outfitById(situation).title : null,
    MASCOT_SKINS[view.autoSkin].label,
  );

  const shown: WardrobeEquipped = preview ?? view.equipped;
  const headerSkin = shown === "auto" ? (situation ?? view.autoSkin) : shown;
  const headerName = shown === "auto" ? autoLabel : wearTitle(shown);
  const wearingThis = view.equipped === shown && preview == null;

  useEffect(() => {
    const focus = new URLSearchParams(window.location.search).get("focus");
    if (!focus || !isIllustratedOutfitId(focus)) return;
    const item = view.items.find((entry) => entry.id === focus);
    const secret = (view.secrets ?? []).find((entry) => entry.id === focus);
    if (!item?.owned && !secret?.owned) return;
    setPreview(focus);
    const node = document.getElementById(`wardrobe-${focus}`);
    const reduce = document.documentElement.classList.contains("reduce-motion");
    node?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [view.items, view.secrets]);

  useEffect(() => {
    if (mode !== "user" || !onSeen) return;
    const root = gridRef.current;
    if (!root) return;
    const pending = new Set<MascotOutfitId | SecretOutfitId | HolidayOutfitId>();
    let timer = 0;
    const flush = () => {
      const ids = [...pending];
      pending.clear();
      if (ids.length > 0) onSeen(ids);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = (entry.target as HTMLElement).dataset.outfit;
          if (id && isIllustratedOutfitId(id)) pending.add(id);
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(flush, 250);
      },
      { threshold: 0.55 },
    );
    root.querySelectorAll<HTMLElement>("[data-new='1']").forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [mode, onSeen, view.items]);

  useEffect(() => {
    if (!sheet) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSheet(null);
        setSecretSheet(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, secretSheet]);

  async function wear(next: WardrobeEquipped) {
    if (!onEquip || busy) return;
    setBusy(true);
    setError(null);
    const message = await onEquip(next);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setPreview(null);
    if (next === "auto") setLive(autoLabel);
    else if (next === "default") setLive("Надет обычный маскот");
    else setLive(`Надет наряд ${wearTitle(next)}`);
  }

  async function chooseScene(next: SceneChoice) {
    if (!onScene || busy) return;
    setBusy(true);
    setError(null);
    const message = await onScene(next);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setLive(next === "auto" ? "Сцена: авто" : next === "off" ? "Сцена выключена" : `Сцена: ${SCENE_LABELS[next]}`);
  }

  function openCard(item: WardrobeItemView) {
    if (!item.owned || mode === "guest") {
      setSheet(item);
      return;
    }
    setPreview(item.id);
    setError(null);
  }

  return (
    <div className="cv-wardrobe" ref={gridRef}>
      <div className="cv-wardrobe-hero">
        <div className="cv-wardrobe-hero-swap" key={String(headerSkin)}>
          <Mascot skin={headerSkin} size="xl" pose="idle" title={headerName} />
        </div>
        <p className="cv-wardrobe-name">{headerName}</p>
        {view.growth?.caption ? (
          <p className="mascot-growth-caption" data-testid="mascot-growth">
            {view.growth.caption}
          </p>
        ) : null}
        {mode === "user" && shown !== "auto" && shown !== "default" ? (
          wearingThis || view.equipped === shown ? (
            <p className="cv-wardrobe-on">На вас</p>
          ) : (
            <button
              type="button"
              className="ds-btn ds-btn--primary cv-wardrobe-wear"
              disabled={busy}
              onClick={() => void wear(shown)}
            >
              Надеть
            </button>
          )
        ) : mode === "user" && (shown === "auto" || shown === "default") && view.equipped === shown ? (
          <p className="cv-wardrobe-on">На вас</p>
        ) : null}
        <p className="sr-only" aria-live="polite">
          {live}
        </p>
        {error ? (
          <p className="cv-wardrobe-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      {mode === "user" ? (
        <div className="cv-wardrobe-switches" role="group" aria-label="Как носить маскота">
          <button
            type="button"
            className={`cv-wardrobe-switch${view.equipped === "auto" ? " is-on" : ""}`}
            aria-pressed={view.equipped === "auto"}
            onClick={() => void wear("auto")}
          >
            {autoLabel}
            <small>{AUTO_WEAR_HINT}</small>
          </button>
          <button
            type="button"
            className={`cv-wardrobe-switch${view.equipped === "default" ? " is-on" : ""}`}
            aria-pressed={view.equipped === "default"}
            onClick={() => void wear("default")}
          >
            Обычный
            <small>Без сезона</small>
          </button>
        </div>
      ) : null}

      <div className="cv-wardrobe-grid">
        {OUTFIT_GROUP_ORDER.map((group) => (
          <section key={group} className="cv-wardrobe-group-wrap">
            <h2 className="cv-wardrobe-group">{OUTFIT_GROUP_LABELS[group]}</h2>
            {view.items
              .filter((item) => item.group === group)
              .map((item) => {
                const showProgress = !item.owned && item.progress && (!item.season || item.season.active);
                return (
                  <div
                    key={item.id}
                    id={`wardrobe-${item.id}`}
                    className="cv-wardrobe-card-slot"
                    data-outfit={item.id}
                    data-new={item.owned && item.isNew ? "1" : "0"}
                  >
                  <button
                    type="button"
                    className={`cv-wardrobe-card${item.owned ? "" : " is-locked"}${preview === item.id ? " is-on" : ""}`}
                    aria-label={cardLabel(item)}
                    aria-pressed={preview === item.id}
                    onClick={() => openCard(item)}
                  >
                    {item.isNew ? <span className="cv-wardrobe-new">новое</span> : null}
                    {/* eslint-disable-next-line @next/next/no-img-element -- кадр наряда из /public */}
                    <img
                      className="cv-wardrobe-card-img"
                      src={withBasePath(mascotArtUrl("idle", item.id, view.growth?.stage ?? "fit1"))}
                      alt=""
                      width={104}
                      height={104}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="cv-wardrobe-card-title">{item.title}</span>
                    <span className="cv-wardrobe-card-hint">{item.hint}</span>
                    {item.season && !item.owned && !item.season.active ? (
                      <span className="cv-wardrobe-card-progress">{item.season.returnsLabel}</span>
                    ) : item.season ? (
                      <span className="cv-wardrobe-card-progress">{item.season.rangeLabel}</span>
                    ) : null}
                    {showProgress && item.progress && isMascotOutfitId(item.id) ? (
                      <>
                        <span className="cv-wardrobe-card-progress">
                          {formatOutfitProgress(item.id, item.progress)}
                        </span>
                        <span
                          className="cv-wardrobe-bar"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={item.progress.need}
                          aria-valuenow={item.progress.have}
                          aria-label={formatOutfitProgress(item.id, item.progress)}
                        >
                          <span
                            style={{
                              width: `${Math.round((item.progress.have / item.progress.need) * 100)}%`,
                            }}
                          />
                        </span>
                      </>
                    ) : null}
                  </button>
                    {mode === "user" && item.owned ? (
                      <ShareOutfitButton
                        outfitId={item.id}
                        title={item.title}
                        stage={view.growth?.stage ?? "fit1"}
                      />
                    ) : null}
                  </div>
                );
              })}
          </section>
        ))}
      </div>

      <section className="cv-wardrobe-group-wrap" aria-label="Сцены">
        <h2 className="cv-wardrobe-group">Сцены</h2>
        {mode === "user" ? (
          <div className="cv-wardrobe-switches" role="group" aria-label="Как выбирать сцену">
            <button
              type="button"
              className={`cv-wardrobe-switch${view.scene?.choice === "auto" ? " is-on" : ""}`}
              aria-label="Сцена автоматически"
              aria-pressed={view.scene?.choice === "auto"}
              onClick={() => void chooseScene("auto")}
            >
              Авто
              <small>Как наряд к моменту дня</small>
            </button>
            <button
              type="button"
              className={`cv-wardrobe-switch${view.scene?.choice === "off" ? " is-on" : ""}`}
              aria-pressed={view.scene?.choice === "off"}
              onClick={() => void chooseScene("off")}
            >
              Без фона
              <small>Только маскот</small>
            </button>
          </div>
        ) : null}
        <div className="cv-scene-row">
          {SCENE_IDS.map((id) => {
            const open = (view.scene?.unlocked ?? []).includes(id);
            return (
              <button
                key={id}
                type="button"
                className={`cv-wardrobe-card cv-scene-card${open ? "" : " is-locked"}${view.scene?.choice === id ? " is-on" : ""}`}
                disabled={!open || mode !== "user"}
                aria-pressed={view.scene?.choice === id}
                aria-label={open ? SCENE_LABELS[id] : `${SCENE_LABELS[id]}, ещё закрыта`}
                onClick={() => void chooseScene(id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- фон сцены из /public */}
                <img
                  className="cv-scene-thumb"
                  src={withBasePath(sceneArtUrl(id))}
                  alt=""
                  loading={view.scene?.choice === id ? "eager" : "lazy"}
                />
                <span className="cv-wardrobe-card-title">{SCENE_LABELS[id]}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="cv-wardrobe-group-wrap" aria-label="Секреты">
        <h2 className="cv-wardrobe-group">Секреты</h2>
        <div className="cv-scene-row">
          {(view.secrets ?? []).map((item) => (
            <div
              key={item.id}
              id={`wardrobe-${item.id}`}
              className="cv-wardrobe-card-slot"
              data-outfit={item.owned ? item.id : undefined}
              data-new={item.owned && item.isNew ? "1" : "0"}
            >
              <button
                type="button"
                className={`cv-wardrobe-card${item.owned ? "" : " is-locked"}${preview === item.id ? " is-on" : ""}`}
                aria-label={item.owned ? `${item.title}, получен, надеть` : "Секретный наряд, не получен"}
                aria-pressed={preview === item.id}
                onClick={() => {
                  if (item.owned && mode === "user") {
                    setPreview(item.id);
                    setError(null);
                    return;
                  }
                  setSecretSheet(item);
                }}
              >
                {item.isNew ? <span className="cv-wardrobe-new">новое</span> : null}
                {item.owned ? (
                  // eslint-disable-next-line @next/next/no-img-element -- кадр секрета из /public
                  <img
                    className="cv-wardrobe-card-img"
                    src={withBasePath(mascotArtUrl("idle", item.id, view.growth?.stage ?? "fit1"))}
                    alt=""
                    width={104}
                    height={104}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="cv-secret-mark" aria-hidden>
                    ?
                  </span>
                )}
                {item.owned ? <span className="cv-wardrobe-card-title">{item.title}</span> : null}
                {item.owned && item.found ? <span className="cv-wardrobe-card-hint">{item.found}</span> : null}
              </button>
            </div>
          ))}
        </div>
      </section>

      {mode === "guest" ? (
        <Link
          href={withBasePath("/login")}
          className="ds-btn ds-btn--primary inline-flex min-h-11 items-center justify-center"
        >
          Войти, чтобы собирать
        </Link>
      ) : null}

      <p className="cv-wardrobe-note">Наряды не продаются. Их дают только за дела в дневнике и зале.</p>

      {sheet ? (
        <div className="cv-wardrobe-sheet" role="presentation" onClick={() => setSheet(null)}>
          <div
            className="cv-wardrobe-sheet-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wardrobe-sheet-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="wardrobe-sheet-title">{sheet.title}</h2>
            <p>{sheet.hint}</p>
            {sheet.season && !sheet.season.active ? <p>{sheet.season.returnsLabel}</p> : null}
            {sheet.season?.active ? <p>{sheet.season.rangeLabel}</p> : null}
            {sheet.progress && isMascotOutfitId(sheet.id) ? (
              <p>{formatOutfitProgress(sheet.id, sheet.progress)}</p>
            ) : null}
            <div className="cv-wardrobe-sheet-actions">
              {mode === "guest" ? (
                <Link href={withBasePath("/login")} className="ds-btn ds-btn--primary">
                  Войти, чтобы собирать
                </Link>
              ) : (
                <Link href={withBasePath(sheet.actionHref)} className="ds-btn ds-btn--primary">
                  Как получить
                </Link>
              )}
              <button
                ref={closeRef}
                type="button"
                className="ds-btn ds-btn--secondary"
                onClick={() => setSheet(null)}
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {secretSheet ? (
        <div className="cv-wardrobe-sheet" role="presentation" onClick={() => setSecretSheet(null)}>
          <div
            className="cv-wardrobe-sheet-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wardrobe-secret-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="wardrobe-secret-title">{secretSheet.owned ? secretSheet.title : "?"}</h2>
            <p>{secretSheet.owned && secretSheet.found ? secretSheet.found : "Условие откроется вместе с нарядом."}</p>
            <div className="cv-wardrobe-sheet-actions">
              <button type="button" className="ds-btn ds-btn--secondary" onClick={() => setSecretSheet(null)}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
