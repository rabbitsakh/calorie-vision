"use client";

import { useEffect, useState } from "react";
import { CurrencyLeaf } from "@/components/CurrencyLeaf";
import { RewardArt } from "@/components/RewardArt";
import { CollectionItemArt } from "@/components/chests/CollectionItemArt";
import { RarityChip, RarityFrame } from "@/components/chests/RarityFrame";
import { maybeAutoEquipReward } from "@/lib/auto-equip-reward";
import { chestBadgePath, chestBgPath, RARITY_TOKENS, type ArtRarity } from "@/lib/chest-art";
import { chestInboxAction } from "@/lib/chest-inbox";
import { collectionItem } from "@/lib/collection-sets";
import { persistEquippedCheerKey } from "@/lib/equipped-cheer";
import { persistEquippedFrameKey } from "@/lib/equipped-frame";
import { persistEquippedStickerKey } from "@/lib/equipped-sticker";
import { withBasePath } from "@/lib/paths";
import { cheerPhrase } from "@/lib/rewards";
import { leavesCount } from "@/lib/russian-text";

export type ChestRewardView = {
  key?: string;
  title: string;
  description: string;
  rarityLabel?: string;
};

export type ChestDust = { setTitle: string; amount: number } | null;
export type ChestSetDone = { setTitle: string; rewardTitle: string } | null;

type Wear = "sticker" | "frame" | "cheer";

function wearKind(key: string | undefined): Wear | null {
  if (!key) return null;
  const action = chestInboxAction(key);
  if (action === "equip-sticker") return "sticker";
  if (action === "equip-frame") return "frame";
  if (action === "equip-cheer") return "cheer";
  const group = collectionItem(key)?.group;
  if (group === "sticker" || group === "frame" || group === "cheer") return group;
  return null;
}

export function RewardCard({
  rarity,
  reward,
  dust,
  setCompleted,
  active,
  onClaim,
}: {
  rarity: ArtRarity;
  reward: ChestRewardView;
  dust: ChestDust;
  setCompleted: ChestSetDone;
  active: boolean;
  onClaim: () => void;
}) {
  const wear = dust ? null : wearKind(reward.key);
  const [worn, setWorn] = useState<"manual" | "auto" | null>(null);
  const [busy, setBusy] = useState(false);
  const phrase = reward.key ? cheerPhrase(reward.key) : null;
  const cheerText =
    phrase ??
    (reward.key && collectionItem(reward.key)?.group === "cheer" && !dust ? reward.title : null);

  useEffect(() => {
    if (!active || dust || !reward.key || worn) return;
    let cancelled = false;
    void maybeAutoEquipReward(reward.key).then((kind) => {
      if (!cancelled && kind) setWorn("auto");
    });
    return () => {
      cancelled = true;
    };
  }, [active, dust, reward.key, worn]);

  async function equip() {
    if (!reward.key || !wear || worn || busy) return;
    setBusy(true);
    try {
      if (wear === "sticker") await persistEquippedStickerKey(reward.key);
      else if (wear === "frame") await persistEquippedFrameKey(reward.key);
      else await persistEquippedCheerKey(reward.key);
      setWorn("manual");
    } finally {
      setBusy(false);
    }
  }

  const live = dust
    ? `${RARITY_TOKENS[rarity].label} сундук открыт. Награда: ${reward.title}. Дубликат, +${leavesCount(dust.amount)}.`
    : `${RARITY_TOKENS[rarity].label} сундук открыт. Награда: ${reward.title}. Новая вещь.`;

  return (
    <div
      className="cv-chest-card"
      style={{ backgroundImage: `url(${withBasePath(chestBgPath("card", rarity))})` }}
    >
      <img
        className="cv-chest-medal"
        src={withBasePath(chestBadgePath(`medal-${rarity}`))}
        width={56}
        height={56}
        alt=""
        aria-hidden
        decoding="async"
      />
      <RarityChip rarity={rarity} />
      {dust ? (
        <div className="cv-chest-dust">
          <CurrencyLeaf />
          <p className="cv-chest-dust-count">+{leavesCount(dust.amount)}</p>
        </div>
      ) : (
        <RarityFrame rarity={rarity} size={132} artSize={84}>
          <RewardFace rewardKey={reward.key} title={reward.title} />
        </RarityFrame>
      )}
      {!dust ? <span className="cv-chest-new"><Dot /> Новое!</span> : null}
      <h2>{dust ? `+${leavesCount(dust.amount)}` : reward.title}</h2>
      <p className="cv-chest-card-desc">
        {dust ? `Такая вещь уже есть. Листики пойдут в набор «${dust.setTitle}».` : reward.description}
      </p>
      {cheerText && !dust ? <p className="cv-chest-phrase">«{cheerText}»</p> : null}
      {setCompleted ? (
        <p className="cv-chest-set-chip">
          <img src={withBasePath(chestBadgePath("check-worn"))} width={20} height={20} alt="" aria-hidden decoding="async" />
          Набор «{setCompleted.setTitle}» собран. Награда: {setCompleted.rewardTitle}
        </p>
      ) : null}
      <div className="cv-chest-actions">
        {wear ? (
          <button
            type="button"
            className="cv-chest-wear"
            data-cv-wear
            aria-disabled={worn || busy ? true : undefined}
            onClick={() => {
              if (!worn) void equip();
            }}
          >
            {worn ? (
              <>
                <img src={withBasePath(chestBadgePath("check-worn"))} width={18} height={18} alt="" aria-hidden decoding="async" />{" "}
                {worn === "auto" ? "Надето сразу" : "Надето"}
              </>
            ) : (
              "Надеть"
            )}
          </button>
        ) : null}
        <button type="button" className="cv-chest-claim" data-cv-claim onClick={onClaim}>
          Забрать
        </button>
      </div>
      <p className="cv-chest-note">Награда уже в коллекции</p>
      <p className="cv-chest-live" aria-live="polite">{active ? live : ""}</p>
    </div>
  );
}

function RewardFace({ rewardKey, title }: { rewardKey?: string; title: string }) {
  if (rewardKey && collectionItem(rewardKey)) {
    return <CollectionItemArt itemKey={rewardKey} size={84} title={title} />;
  }
  if (rewardKey) return <RewardArt rewardKey={rewardKey} size={84} title={title} />;
  return (
    <img
      src={withBasePath(chestBadgePath("group-sticker"))}
      width={84}
      height={84}
      alt=""
      aria-hidden
      decoding="async"
    />
  );
}

function Dot() {
  return (
    <img src={withBasePath(chestBadgePath("dot-new"))} width={18} height={18} alt="" aria-hidden decoding="async" />
  );
}
