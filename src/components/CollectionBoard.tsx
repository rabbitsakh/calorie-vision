"use client";

import { useEffect, useState } from "react";
import { CurrencyLeaf } from "@/components/CurrencyLeaf";
import { CollectionItemArt } from "@/components/chests/CollectionItemArt";
import { RarityFrame } from "@/components/chests/RarityFrame";
import { artRarity, chestBadgePath, RARITY_TOKENS } from "@/lib/chest-art";
import { collectionItem, setTitle } from "@/lib/collection-sets";
import { leavesCount } from "@/lib/russian-text";
import { withBasePath } from "@/lib/paths";
import { chestInboxAction } from "@/lib/chest-inbox";
import { persistEquippedCheerKey } from "@/lib/equipped-cheer";
import { persistEquippedFrameKey } from "@/lib/equipped-frame";
import { persistEquippedStickerKey } from "@/lib/equipped-sticker";

export type CollectionCell = {
  key: string;
  title: string | null;
  previewTitle?: string | null;
  rarity: "common" | "rare" | "epic" | "legendary";
  group?: "sticker" | "cheer" | "frame";
  owned: boolean;
  unseen: boolean;
  equipped: boolean;
};

export type CollectionSetView = {
  key: string;
  title: string;
  filled: number;
  total: number;
  dust: number;
  items: CollectionCell[];
  completion: CollectionCell | null;
};

export type CollectionModel = {
  odds: string;
  dustCost: number;
  season: {
    key?: string;
    title: string;
    start: string;
    end: string;
    active: boolean;
    daysLeft?: number | null;
    summary?: string;
    items: CollectionCell[];
  } | null;
  sets: CollectionSetView[];
  wardrobe: CollectionCell[];
};

const RARITY_NAME = {
  common: "Обычный",
  rare: "Редкий",
  epic: "Эпический",
  legendary: "Легендарный",
} as const;

const popped = new Set<string>();

export function CollectionBoard({
  model,
  onExchange,
}: {
  model: CollectionModel;
  onExchange?: (setKey: string, rewardKey: string) => void;
}) {
  const [setKey, setSetKey] = useState(model.sets[0]?.key ?? "fruits");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const current = model.sets.find((set) => set.key === setKey) ?? model.sets[0];
  if (!current) return null;
  const empty = current.items.filter((cell) => !cell.owned);
  const total = model.sets.reduce((sum, set) => sum + set.total, 0);
  const filled = model.sets.reduce((sum, set) => sum + set.filled, 0);
  const openCell = findCell(model, openKey);

  return (
    <div className="collection-board">
      <header className="cv-chest-collect-head">
        <p>Собрано {filled} из {total}</p>
        <span className="cv-chest-mini-bar" aria-hidden>
          <i style={{ width: `${total ? Math.round((filled / total) * 100) : 0}%` }} />
        </span>
      </header>
      <p className="collection-odds">{model.odds}</p>
      <div className="collection-sets">
        {model.sets.map((set) => (
          <button
            key={set.key}
            type="button"
            className={`collection-set${set.key === current.key ? " is-on" : ""}`}
            onClick={() => setSetKey(set.key)}
          >
            <b>{set.title}</b>
            <span>
              {set.filled} из {set.total}
            </span>
            <span className="cv-chest-dots" aria-hidden>
              {set.items.map((cell) => (
                <i key={cell.key} className={cell.owned ? `is-on is-${artRarity(cell.rarity)}` : ""} />
              ))}
            </span>
            <small className="collection-leaves" title={`Листики набора «${set.title}»`}>
              <CurrencyLeaf />
              {leavesCount(set.dust)}
            </small>
          </button>
        ))}
      </div>
      <section className="collection-grid cv-chest-grid" aria-label={current.title}>
        {current.items.map((cell) => (
          <ItemCard key={cell.key} cell={cell} onOpen={() => setOpenKey(cell.key)} />
        ))}
      </section>
      {current.completion ? <Prize cell={current.completion} onOpen={() => setOpenKey(current.completion!.key)} /> : null}
      {empty.length > 0 ? (
        <button
          type="button"
          className="leaf-sheet-open"
          disabled={current.dust < model.dustCost}
          onClick={() => onExchange?.(current.key, empty[0]!.key)}
        >
          {current.dust >= model.dustCost
            ? `Открыть пустую ячейку за ${leavesCount(model.dustCost)}`
            : `Нужно ${leavesCount(model.dustCost)} набора «${current.title}»`}
        </button>
      ) : null}
      {model.season ? (
        <section className="collection-season" data-testid="collection-season">
          <h2>{model.season.title}</h2>
          <p>
            {model.season.summary ??
              (model.season.active
                ? "Сезон идёт. Эти вещи могут выпасть."
                : "Сезон ещё не начался. Вещи не обязательны для набора.")}
          </p>
          <div className="collection-grid cv-chest-grid">
            {model.season.items.map((cell) => (
              <ItemCard key={cell.key} cell={cell} ribbon={untilLabel(model.season?.end ?? "")} onOpen={() => setOpenKey(cell.key)} />
            ))}
          </div>
        </section>
      ) : null}
      {model.wardrobe.length > 0 ? (
        <section>
          <h2 className="collection-prize">Уже было</h2>
          <div className="collection-grid cv-chest-grid">
            {model.wardrobe.map((cell) => (
              <ItemCard key={cell.key} cell={cell} mini onOpen={() => setOpenKey(cell.key)} />
            ))}
          </div>
        </section>
      ) : null}
      {openCell ? <ItemSheet cell={openCell} onClose={() => setOpenKey(null)} /> : null}
    </div>
  );
}

function ItemCard({
  cell,
  mini = false,
  ribbon,
  onOpen,
}: {
  cell: CollectionCell;
  mini?: boolean;
  ribbon?: string;
  onOpen: () => void;
}) {
  const art = artRarity(cell.rarity);
  const group = cell.group ?? collectionItem(cell.key)?.group ?? "sticker";
  const label = RARITY_NAME[cell.rarity] ?? RARITY_TOKENS[art].label;
  return (
    <button
      type="button"
      className={`collection-cell cv-chest-item${cell.owned ? ` is-owned is-${art}` : ""}${mini ? " cv-chest-item--mini" : ""}`}
      onClick={onOpen}
    >
      {ribbon ? <span className="cv-chest-ribbon">{ribbon}</span> : null}
      {cell.owned && cell.unseen ? <NewMark itemKey={cell.key} /> : null}
      {cell.equipped ? (
        <img
          className="cv-chest-mark cv-chest-mark--worn"
          src={withBasePath(chestBadgePath("check-worn"))}
          width={22}
          height={22}
          alt=""
          decoding="async"
        />
      ) : null}
      {cell.equipped ? <span className="sr-only">На вас</span> : null}
      {cell.owned && !mini ? (
        <RarityFrame rarity={cell.rarity} size={88} artSize={56}>
          <CollectionItemArt itemKey={cell.key} size={56} title={cell.title ?? label} decorative />
        </RarityFrame>
      ) : cell.owned ? (
        <CollectionItemArt itemKey={cell.key} size={44} title={cell.title ?? label} decorative />
      ) : (
        <img
          src={withBasePath(chestBadgePath(`locked-${group}`))}
          width={72}
          height={72}
          alt=""
          aria-hidden
          decoding="async"
        />
      )}
      <b>{cell.owned ? cell.title : label}</b>
      {cell.owned ? (
        <p className={`cv-chest-word cv-chest-word--${art}`}>
          <span aria-hidden>•</span> {label}
        </p>
      ) : null}
    </button>
  );
}

function Prize({ cell, onOpen }: { cell: CollectionCell; onOpen: () => void }) {
  return (
    <button type="button" className="cv-chest-prize" onClick={onOpen}>
      {cell.owned ? (
        <CollectionItemArt itemKey={cell.key} size={56} title={cell.title ?? "Награда набора"} />
      ) : (
        <img src={withBasePath(chestBadgePath("locked-cheer"))} width={56} height={56} alt="" aria-hidden decoding="async" />
      )}
      <span>
        <b>Награда набора</b>
        <br />
        {cell.owned ? `${cell.title ?? "Получена"}${cell.equipped ? " · на вас" : " · получена"}` : "ещё закрыта"}
      </span>
    </button>
  );
}

function ItemSheet({ cell, onClose }: { cell: CollectionCell; onClose: () => void }) {
  const entry = collectionItem(cell.key);
  const art = artRarity(cell.rarity);
  const label = RARITY_NAME[cell.rarity] ?? RARITY_TOKENS[art].label;
  const group = cell.group ?? entry?.group;
  const canWear = cell.owned && (group === "sticker" || group === "cheer" || group === "frame");
  const [worn, setWorn] = useState(cell.equipped);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="cv-chest-sheet" role="presentation">
      <div className="cv-chest-sheet-card" role="dialog" aria-label={cell.owned ? cell.title ?? label : label}>
        <RarityFrame rarity={cell.rarity} size={160} artSize={96}>
          {cell.owned ? (
            <CollectionItemArt itemKey={cell.key} size={96} title={cell.title ?? label} />
          ) : (
            <img
              src={withBasePath(chestBadgePath(`locked-${group ?? "sticker"}`))}
              width={96}
              height={96}
              alt=""
              aria-hidden
              decoding="async"
            />
          )}
        </RarityFrame>
        <h2>{cell.owned ? cell.title : label}</h2>
        {cell.owned ? <p>{entry?.description}</p> : (
          <p>Выпадает из сундука редкости «{label}». Три листка = один сундук.</p>
        )}
        <p>Набор «{setTitle(entry?.setKey ?? "")}». {label}.</p>
        {canWear ? (
          <button
            type="button"
            className="cv-chest-wear"
            aria-disabled={worn || undefined}
            onClick={() => {
              if (worn) return;
              const action = chestInboxAction(cell.key);
              const kind = action === "equip-frame" || group === "frame" ? "frame" : action === "equip-cheer" || group === "cheer" ? "cheer" : "sticker";
              const write =
                kind === "frame" ? persistEquippedFrameKey : kind === "cheer" ? persistEquippedCheerKey : persistEquippedStickerKey;
              void write(cell.key).then(() => setWorn(true));
            }}
          >
            {worn ? "Надето" : "Надеть"}
          </button>
        ) : null}
        <button type="button" className="cv-chest-claim" onClick={onClose}>
          Закрыть
        </button>
      </div>
    </div>
  );
}

function NewMark({ itemKey }: { itemKey: string }) {
  const [pop] = useState(() => !popped.has(itemKey));
  useEffect(() => {
    popped.add(itemKey);
  }, [itemKey]);
  return (
    <img
      className={`cv-chest-mark cv-chest-mark--new${pop ? " cv-chest-pop" : ""}`}
      src={withBasePath(chestBadgePath("dot-new"))}
      width={22}
      height={22}
      alt=""
      decoding="async"
    />
  );
}

function findCell(model: CollectionModel, key: string | null): CollectionCell | null {
  if (!key) return null;
  for (const set of model.sets) {
    const found = set.items.find((cell) => cell.key === key) ?? (set.completion?.key === key ? set.completion : null);
    if (found) return found;
  }
  return model.season?.items.find((cell) => cell.key === key) ?? model.wardrobe.find((cell) => cell.key === key) ?? null;
}

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function untilLabel(end: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(end);
  if (!match) return end;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return end;
  return `до ${Number(match[3])} ${month}`;
}

export async function exchangeCollection(setKey: string, rewardKey: string) {
  const resp = await fetch(withBasePath("/api/collection"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "exchange", setKey, rewardKey }),
  });
  return resp;
}
