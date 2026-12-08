/**
 * Короткие истории недели поверх карточки отчёта.
 * Слайды собираются из уже известных чисел. Нет данных — слайд пропускаем.
 */

import { energyBand, formatEnergyKcal } from "@/lib/energy-display";
import { rainbowCaption } from "@/lib/food-rainbow";
import { pluralDays } from "@/lib/russian-text";
import { weekStartMonday } from "@/lib/streak-utils";
import { formatWaterLiters } from "@/lib/water-display";

export type WeekStorySlide = {
  id: "best" | "streak" | "water" | "outfit" | "rainbow";
  kicker: string;
  title: string;
  body: string;
  detail: string | null;
  /** Точное число для тапа и скринридера. Пусто, если числа тут нет. */
  exact: string | null;
  tone: "low" | "ok" | "high" | "neutral";
};

export type WeekStoryInput = {
  weekStart: string;
  weekEnd: string;
  closest: { date: string; calories: number; diff: number } | null;
  calorieTarget: number | null;
  streak: number;
  avgWaterMl: number;
  outfits: ReadonlyArray<{ title: string; earnedAt: string | null }>;
  /** null — радуги нет в данных, слайд не показываем. */
  rainbowCount: number | null;
  hideNumbers: boolean;
};

function storyDay(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(year, month - 1, day, 12)))
    .replace(/\s*г\.?\s*$/u, "");
}

function inWeek(dateKey: string | null, start: string, end: string): boolean {
  return Boolean(dateKey && dateKey >= start && dateKey <= end);
}

export function buildWeekStories(input: WeekStoryInput): WeekStorySlide[] {
  const slides: WeekStorySlide[] = [];
  if (input.closest && input.calorieTarget && input.calorieTarget > 0) {
    const band = energyBand({ eaten: input.closest.calories, target: input.calorieTarget });
    const exact = `${formatEnergyKcal(input.closest.calories)} ккал`;
    slides.push({
      id: "best",
      kicker: "Лучший день",
      title: storyDay(input.closest.date),
      body: input.hideNumbers ? band.word : exact,
      detail: "Ближе всего к цели за эту неделю",
      exact,
      tone: input.hideNumbers ? band.tone : "neutral",
    });
  } else {
    slides.push({
      id: "best",
      kicker: "Лучший день",
      title: "Пока без сравнения с целью",
      body: "Записи есть",
      detail: "Когда появится норма, здесь будет самый близкий день",
      exact: null,
      tone: "neutral",
    });
  }

  const streak = Math.max(0, Math.round(input.streak));
  slides.push({
    id: "streak",
    kicker: "Серия",
    title: streak >= 1 ? `${streak} ${pluralDays(streak)}` : "Серия ждёт",
    body: streak >= 1 ? "Ритм держится" : "Одна запись снова его включит",
    detail: "Пауза серию не обнуляет и не растит",
    exact: null,
    tone: "neutral",
  });

  const water = Math.max(0, input.avgWaterMl);
  slides.push({
    id: "water",
    kicker: "Вода",
    title: water > 0 ? `${formatWaterLiters(water)} л в день` : "Воду пока не отмечали",
    body: water > 0 ? "Среднее за дни недели" : "Стакан можно отметить в дневнике",
    detail: null,
    exact: null,
    tone: "neutral",
  });

  const outfit = input.outfits.find((item) => inWeek(item.earnedAt, input.weekStart, input.weekEnd));
  if (outfit) {
    slides.push({
      id: "outfit",
      kicker: "Наряд",
      title: outfit.title,
      body: "Новый на этой неделе",
      detail: null,
      exact: null,
      tone: "neutral",
    });
  }

  if (input.rainbowCount != null) {
    const count = Math.max(0, Math.min(5, Math.round(input.rainbowCount)));
    slides.push({
      id: "rainbow",
      kicker: "Радуга",
      title: rainbowCaption(count),
      body: count >= 5 ? "Все пять цветов собраны" : "Цвета овощей и фруктов",
      detail: null,
      exact: null,
      tone: "neutral",
    });
  }

  return slides;
}

function slideText(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Слайд, на котором есть что прочитать. Пустые заголовки просмотр не открывают. */
export function weekSlideHasContent(slide: WeekStorySlide | null | undefined): boolean {
  if (!slide) return false;
  return Boolean(slideText(slide.kicker) || slideText(slide.title) || slideText(slide.body));
}

export function visibleWeekSlides(slides: readonly WeekStorySlide[] | null | undefined): WeekStorySlide[] {
  if (!slides?.length) return [];
  return slides.filter((slide) => weekSlideHasContent(slide));
}

/** Нет данных или все слайды пустые — полноэкранный просмотр не открываем. */
export function canOpenWeekStories(slides: readonly WeekStorySlide[] | null | undefined): boolean {
  return visibleWeekSlides(slides).length > 0;
}

/** Суббота, воскресенье и понедельник — конец недели, когда истории можно показать самим. */
export function isWeekStoryWindow(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const day = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return day === 6 || day === 0 || day === 1;
}

export function weekStorySeenKey(today: string): string {
  return weekStartMonday(today);
}

export function shouldAutoOpenWeekStory(input: {
  today: string;
  endDate: string;
  daysLogged: number;
  seenWeek: string | null;
}): boolean {
  if (input.daysLogged < 2) return false;
  if (input.endDate !== input.today) return false;
  if (!isWeekStoryWindow(input.today)) return false;
  return input.seenWeek !== weekStorySeenKey(input.today);
}
