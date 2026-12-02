import { RewardArt } from "@/components/RewardArt";
import { itemArtPath } from "@/lib/chest-art";
import { withBasePath } from "@/lib/paths";

export function CollectionItemArt({
  itemKey,
  size,
  title,
  decorative = false,
}: {
  itemKey: string;
  size: number;
  title?: string;
  decorative?: boolean;
}) {
  const path = itemArtPath(itemKey);
  if (!path) return <RewardArt rewardKey={itemKey} size={size} title={title} />;
  return (
    <img
      src={withBasePath(path)}
      width={size}
      height={size}
      alt={decorative ? "" : title ?? ""}
      aria-hidden={decorative || undefined}
      decoding="async"
    />
  );
}
