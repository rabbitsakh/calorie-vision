import { displayFont } from "@/lib/app-fonts";

/**
 * Карточка «390 ккал» с пометкой «пример».
 * Одинаковая на герое лендинга и на пустом /try.
 */
export function ExampleKcalCard() {
  return (
    <div className="lb-sheet" role="group" aria-label="Пример результата: 390 килокалорий">
      <div className="lb-sheet-top">
        <p className={`${displayFont.className} lb-kcal`}>
          390 <small>ккал</small>
        </p>
        <span className="lb-example-badge">пример</span>
      </div>
      <div className="lb-macros">
        <p className="lb-mac lb-mac-p">
          <small>Белки</small>42 г
        </p>
        <p className="lb-mac lb-mac-f">
          <small>Жиры</small>9 г
        </p>
        <p className="lb-mac lb-mac-c">
          <small>Углеводы</small>38 г
        </p>
      </div>
      <div className="lb-conf">
        <span>Уверенность: высокая</span>
        <span className="lb-save">В дневник</span>
      </div>
    </div>
  );
}
