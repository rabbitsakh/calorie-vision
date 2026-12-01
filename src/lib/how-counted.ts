/**
 * Короткие строки листа «Как считается».
 * Экономика листков (порог, задержка, шансы) только объясняется.
 */

import { MIN_MEAL_KCAL, SPARK_DELAY_MS } from "@/lib/leaf-chest";
import { WATER_HABIT_DAY_ML } from "@/lib/water-target";

export type HowCountedLine = {
  id: "streak" | "leaf" | "quests" | "water" | "freeze";
  title: string;
  text: string;
};

const SPARK_DELAY_MIN = Math.round(SPARK_DELAY_MS / 60_000);
const HABIT_LITERS = (WATER_HABIT_DAY_ML / 1000).toLocaleString("ru-RU");

export function howCountedLines(): HowCountedLine[] {
  return [
    {
      id: "streak",
      title: "Серия",
      text: "День засчитан, если есть хотя бы одна запись еды или засчитанная тренировка.",
    },
    {
      id: "leaf",
      title: "Листок",
      text: `Еда от ${MIN_MEAL_KCAL} ккал или засчитанный зал. В сундук листок попадает через ${SPARK_DELAY_MIN} минут. Шансы редкости не меняются.`,
    },
    {
      id: "quests",
      title: "Квесты",
      text: "День квеста закрывают запись еды и норма воды. Тренировка — отдельный зачёт.",
    },
    {
      id: "water",
      title: "Вода-привычка",
      text: `Серии воды и челленджи считают день от ${HABIT_LITERS} л. Цель на шкале может быть выше.`,
    },
    {
      id: "freeze",
      title: "Заморозка",
      text: "Один пропуск в неделю можно закрыть щитом. Заморозка держит серию и не считается записью.",
    },
  ];
}
