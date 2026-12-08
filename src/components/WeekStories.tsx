"use client";

import { useEffect, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { visibleWeekSlides, type WeekStorySlide } from "@/lib/week-stories";
import "@/styles/calm-rhythm.css";

type WeekStoriesProps = {
  slides: WeekStorySlide[];
  onClose: () => void;
};

function reduceMotionNow(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.classList.contains("reduce-motion")) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Полноэкранные истории недели. Без автопроигрывания. Пустой набор не рисуем. */
export function WeekStories({ slides, onClose }: WeekStoriesProps) {
  const visible = visibleWeekSlides(slides);
  const [index, setIndex] = useState(0);
  const [reduce, setReduce] = useState(false);
  const [shownExact, setShownExact] = useState(false);
  const [mounted, setMounted] = useState(false);
  const slide = visible[Math.min(index, Math.max(visible.length - 1, 0))];

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (visible.length > 0) return;
    onClose();
  }, [onClose, visible.length]);

  useEffect(() => {
    setReduce(reduceMotionNow());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((value) => Math.min(visible.length - 1, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, visible.length]);

  useEffect(() => {
    setShownExact(false);
  }, [index]);

  if (!slide || !mounted) return null;

  const title = slide.title.trim() || "Пока нечего показать";
  const body = slide.body.trim() || "За эту неделю мало записей — закройте и вернитесь к отчёту";

  function go(delta: number) {
    setIndex((value) => Math.min(visible.length - 1, Math.max(0, value + delta)));
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    if (reduce) return;
    const startX = Number(event.currentTarget.dataset.x ?? "0");
    const startY = Number(event.currentTarget.dataset.y ?? "0");
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (dy > 70 && Math.abs(dy) > Math.abs(dx)) {
      onClose();
      return;
    }
    if (dx < -40) go(1);
    if (dx > 40) go(-1);
  }

  return createPortal(
    <section
      className="week-stories"
      role="dialog"
      aria-modal="true"
      aria-label="История недели"
      data-testid="week-stories"
      data-x="0"
      data-y="0"
      onPointerDown={(event) => {
        event.currentTarget.dataset.x = String(event.clientX);
        event.currentTarget.dataset.y = String(event.clientY);
      }}
      onPointerUp={onPointerUp}
    >
      <div className="week-stories__top">
        <p className="text-sm text-[var(--muted)]">
          {index + 1} / {visible.length}
        </p>
        <button type="button" className="btn btn-secondary min-h-11 px-4 text-sm" onClick={onClose} data-testid="week-story-close">
          Закрыть
        </button>
      </div>
      <div className="week-stories__slide">
        <p className="week-stories__kicker">{slide.kicker.trim() || "Неделя"}</p>
        <h2 className="week-stories__title">{title}</h2>
        <button
          type="button"
          className="week-stories__body min-h-11 text-left"
          data-tone={slide.tone}
          aria-label={slide.exact ? `${body}. ${slide.exact}` : body}
          onClick={() => {
            if (slide.exact) setShownExact((value) => !value);
          }}
        >
          {shownExact && slide.exact ? slide.exact : body}
        </button>
        {slide.detail ? <p className="week-stories__detail">{slide.detail}</p> : null}
      </div>
      <div className="week-stories__nav">
        <button
          type="button"
          className="btn btn-secondary min-h-11 px-4 text-sm"
          onClick={() => go(-1)}
          disabled={index === 0}
          data-testid="week-story-prev"
        >
          Назад
        </button>
        <div className="week-stories__dots" aria-hidden>
          {visible.map((item, dot) => (
            <span key={`${item.id}-${dot}`} className={`week-stories__dot${dot === index ? " week-stories__dot--on" : ""}`} />
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary min-h-11 px-4 text-sm"
          onClick={() => (index >= visible.length - 1 ? onClose() : go(1))}
          data-testid="week-story-next"
        >
          {index >= visible.length - 1 ? "Готово" : "Дальше"}
        </button>
      </div>
    </section>,
    document.body,
  );
}
