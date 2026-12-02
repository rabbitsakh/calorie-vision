"use client";

import { useEffect, useState } from "react";
import { mascotArtUrl } from "@/lib/mascot-art";
import { collectionItem } from "@/lib/collection-sets";
import type { GrowthStage } from "@/lib/mascot-growth";
import { withBasePath } from "@/lib/paths";
import {
  SAKHALIN_STOPS,
  sakhalinProgress,
  stickersOnStop,
  type SakhalinStop,
} from "@/lib/sakhalin-path";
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

export function SakhalinPath({ totalDays, ownedKeys, stage = "sprout" }: Props) {
  const progress = sakhalinProgress(totalDays);
  const currentId = progress.current?.id ?? null;
  return (
    <section id="sakhalin-path" className="sakhalin-path" data-testid="sakhalin-path" aria-label="Путь по Сахалину">
      <h2 className="sakhalin-path-title">Путь по Сахалину</h2>
      <p className="sakhalin-path-line" data-testid="sakhalin-next">
        {progress.line}
      </p>
      <div className="sakhalin-map">
        {/* eslint-disable-next-line @next/next/no-img-element -- карта из /public */}
        <img src={withBasePath("/mascot/path/sakhalin-map.webp")} alt="" />
        {SAKHALIN_STOPS.map((stop) => (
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
  stop: SakhalinStop;
  reached: boolean;
  current: boolean;
  ownedKeys: readonly string[];
  stage: GrowthStage;
}) {
  const stickers = reached ? stickersOnStop(stop, ownedKeys) : [];
  return (
    <div
      className={`sakhalin-pin${reached ? " is-reached" : ""}${current ? " is-current" : ""}`}
      style={{ left: `${stop.x}%`, top: `${stop.y}%` }}
      data-testid={`sakhalin-stop-${stop.id}`}
      data-reached={reached ? "1" : "0"}
    >
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element -- маскот на точке
        <img
          className="sakhalin-mascot"
          data-testid="sakhalin-mascot"
          src={withBasePath(mascotArtUrl("idle", "default", stage))}
          alt=""
        />
      ) : (
        <span className="sakhalin-dot" aria-hidden />
      )}
      <span className="sakhalin-city">{stop.city}</span>
      {stickers.length > 0 ? (
        <span className="sakhalin-stickers">
          {stickers.map((key) => (
            <span key={key}>{collectionItem(key)?.title ?? key}</span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

export function SakhalinPathPanel() {
  const [totalDays, setTotalDays] = useState(0);
  const [ownedKeys, setOwnedKeys] = useState<string[]>([]);
  const [stage, setStage] = useState<GrowthStage>("sprout");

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
          setStage(view.growth?.stage ?? "sprout");
        }
        if (collectionRes.ok) {
          const collection = (await collectionRes.json()) as CollectionPayload;
          const sakhalin = collection.sets?.find((set) => set.key === "sakhalin");
          setOwnedKeys((sakhalin?.items ?? []).filter((item) => item.owned).map((item) => item.key));
        }
      } catch {
        // гость и обрыв сети всё равно видят карту
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return <SakhalinPath totalDays={totalDays} ownedKeys={ownedKeys} stage={stage} />;
}
