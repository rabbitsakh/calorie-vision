# Сундуки и награды

Арты лежат в `public/chests/` (117 SVG, без пережатия). Подключение только через `<img src={withBasePath(...)}>`.

## Редкости

| В коде | Арт | Цвет | Подпись |
| --- | --- | --- | --- |
| LeafRarity `common`, Collection/Reward `common` | `common` | дерево `#d9a05f` | Обычный |
| `rare` | `rare` | мята `#35c2ad` | Редкий |
| `epic` | `epic` | коралл `#f4806a` | Эпический |
| Leaf `gold`, Collection `legendary`, Reward `festive` / `legendary` | `gold` | манго `#ffcb55` | Легендарный |

Неизвестное значение читается как `rare` (`artRarity` в `src/lib/chest-art.ts`).

## Слои

`public/chests/<rarity>/`: `closed`, `ready`, `open`, `body`, `lid-closed`, `lid-open`, `glow`, `loot`.

Фон сцены: `bg/open|rays|floor|card-<rarity>.svg`. Предметы коллекции: `items/<key>.svg`.

## Сцена

Полная, от тапа: shake 0–900, glow с 500, lid с 1500, fly с 1700, mascot с 2000, card с 2500. Конец 3300 мс.

Урезанная (`prefers-reduced-motion` или `html.reduce-motion`): idle 150 мс, цельный `open.svg`, карточка с 480 мс, конец 600 мс. Без shake, glow, fly, частиц и прыжков.

Звук: `rise` на покачивании, `open` на крышке, `reward` на вылете, `land` на посадке карточки. Урезанная сцена — только короткий `reward`.

## Звук и вибрация

Ключи `chestSound` и `chestVibration`, оба по умолчанию включены и не зависят друг от друга.

Вибрация ещё требует глобальный `cv-haptics` не `0` (переключатель «Вибрация», по умолчанию включён), свой ключ `chestVibration` и Android с `navigator.vibrate`. На iOS кнопки вибрации в сцене нет. На Android кнопка видна, даже если WebView ещё не отдал `navigator.vibrate`.

`android.permission.VIBRATE` вставляет тот же патч после `cap sync`, что ярлыки и виджет: `scripts/lib/rustore-shortcuts-widget.sh`. Каталог `android/` вручную не правится.

| Сигнал | Вибрация, мс |
| --- | --- |
| tap, rise (покачивание), reward, land | 15 |
| open (крышка) | 30, 40, 60 |
| prefers-reduced-motion или `html.reduce-motion` | нет |

Тон: common как раньше, rare на тон выше, epic на два, gold — пять тонов треугольником до 1318 Гц, пик громкости не выше 0.09.

## Контраст

Текст кнопок и плашек считается в `src/lib/chest-contrast.test.ts` по токенам `src/styles/chests.css`.

Светлая тема, плашки: обычный `#7a4a1c` / `#fff0e3` (6.7), редкий `#085e57` / `#e3f8f1` (6.9), эпический `#9a2f17` / `#fff0e3` (6.7), легендарный `#7a4a00` / `#fff6dc` (6.9).

Тёмная тема, слово редкости на `#1d1a17`: `#e8b56a`, `#5ed4c0`, `#f7a08e`, `#ffcb55` (от 8.6).

Рамка неполученного `#8a7b6e`: заданный `#d8c9ba` даёт 1.6:1 на белом, поэтому взята более тёмная охра, чтобы граница была не ниже 3:1.

«Надеть» и пилюля «Открыть»: белый на `#0b7a72` (5.2). «Забрать»: `#0a5f59` на белом (7.5).
