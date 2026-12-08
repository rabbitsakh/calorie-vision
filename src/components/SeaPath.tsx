"use client";

import { useEffect, useState } from "react";
import { mascotArtUrl } from "@/lib/mascot-art";
import { collectionItem } from "@/lib/collection-sets";
import { GROWTH_STAGE_START, type GrowthStage } from "@/lib/mascot-growth";
import { withBasePath } from "@/lib/paths";
import {
  SEA_STOPS,
  seaPathProgress,
  stickersOnStop,
  type SeaStop,
} from "@/lib/sea-path";
import type { WardrobeView } from "@/lib/wardrobe-eligibility";

type CollectionPayload = {
  sets?: Array<{
    key: string;
    items?: Array<{ key: string; owned?: boolean }>;
  }>;
};

type Props = {
  totalDays: number;
  ownedKeys: readonly string[];
  stage?: GrowthStage;
};

export function SeaPath({ totalDays, ownedKeys, stage = GROWTH_STAGE_START }: Props) {
  const progress = seaPathProgress(totalDays);
  const currentId = progress.current?.id ?? null;
  return (
    <section id="sea-path" className="sea-path" data-testid="sea-path" aria-label="Морской путь">
      <h2 className="sea-path-title">Морской путь</h2>
      <p className="sea-path-line" data-testid="sea-path-next">
        {progress.line}
      </p>
      <div className="sea-path-map">
        {/* eslint-disable-next-line @next/next/no-img-element -- карта из /public */}
        <img src={withBasePath("/mascot/path/sea-path-map.webp")} alt="" />
        {SEA_STOPS.map((stop) => (
          <StopPin
            key={stop.id}
            stop={stop}
            reached={progress.reached.some((item) => item.id === stop.id)}
            current={stop.id === currentId}
            ownedKeys={ownedKeys}
            stage={stage}
          />
        ))}
      </div>
    </section>
  );
}

function StopPin({
  stop,
  reached,
  current,
  ownedKeys,
  stage,
}: {
  stop: SeaStop;
  reached: boolean;
  current: boolean;
  ownedKeys: readonly string[];
  stage: GrowthStage;
}) {
  const stickers = reached ? stickersOnStop(stop, ownedKeys) : [];
  return (
    <div
      className={`sea-path-pin${reached ? " is-reached" : ""}${current ? " is-current" : ""}`}
      style={{ left: `${stop.x}%`, top: `${stop.y}%` }}
      data-testid={`sea-path-stop-${stop.id}`}
      data-reached={reached ? "1" : "0"}
    >
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element -- маскот на точке
        <img
          className="sea-path-mascot"
          data-testid="sea-path-mascot"
          src={withBasePath(mascotArtUrl("idle", "default", stage))}
          alt=""
        />
      ) : (
        <span className="sea-path-dot" aria-hidden />
      )}
      <span className="sea-path-city">{stop.city}</span>
      {stickers.length > 0 ? (
        <span className="sea-path-stickers">
          {stickers.map((key) => (
            <span key={key}>{collectionItem(key)?.title ?? key}</span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

export function SeaPathPanel() {
  const [totalDays, setTotalDays] = useState(0);
  const [ownedKeys, setOwnedKeys] = useState<string[]>([]);
  const [stage, setStage] = useState<GrowthStage>(GROWTH_STAGE_START);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [wardrobeRes, collectionRes] = await Promise.all([
          fetch(withBasePath("/api/wardrobe"), { cache: "no-store" }),
          fetch(withBasePath("/api/collection"), { cache: "no-store" }),
        ]);
        if (cancelled) return;
        if (wardrobeRes.ok) {
          const view = (await wardrobeRes.json()) as WardrobeView;
          setTotalDays(view.growth?.totalDays ?? 0);
          setStage(view.growth?.stage ?? GROWTH_STAGE_START);
        }
        if (collectionRes.ok) {
          const collection = (await collectionRes.json()) as CollectionPayload;
          const sea = collection.sets?.find((set) => set.key === "sakhalin");
          setOwnedKeys((sea?.items ?? []).filter((item) => item.owned).map((item) => item.key));
        }
      } catch {
        // гость и обрыв сети всё равно видят карту
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return <SeaPath totalDays={totalDays} ownedKeys={ownedKeys} stage={stage} />;
}
