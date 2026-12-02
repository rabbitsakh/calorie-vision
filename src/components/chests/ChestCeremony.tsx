"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MascotRenderer } from "@/components/MascotRenderer";
import { RewardArt } from "@/components/RewardArt";
import { ChestAudioControls } from "@/components/chests/ChestAudioControls";
import { ChestLayers } from "@/components/chests/ChestLayers";
import { ChestParticles } from "@/components/chests/ChestParticles";
import { RewardCard, type ChestDust, type ChestRewardView, type ChestSetDone } from "@/components/chests/RewardCard";
import { chestBgPath, RARITY_TOKENS, type ArtRarity } from "@/lib/chest-art";
import { buildTimeline, type CeremonyPhase } from "@/lib/chest-ceremony-timeline";
import { playChestCue, stopChestAudio } from "@/lib/chest-sfx";
import { isReducedMotion } from "@/lib/motion-budget";
import type { MascotPose } from "@/lib/mascot-types";
import { withBasePath } from "@/lib/paths";

const FREEZE: CeremonyPhase[] = ["idle", "shake", "glow", "lid", "fly", "mascot", "card"];

export function ChestCeremony({
  rarity,
  reward,
  dust,
  setCompleted,
  onClose,
  previewMotion = "auto",
  previewPhase = "ask",
  previewRevealed = false,
  seq = 1,
}: {
  rarity: ArtRarity;
  reward: ChestRewardView;
  dust: ChestDust;
  setCompleted: ChestSetDone;
  onClose: () => void;
  previewMotion?: "auto" | "full" | "reduce";
  previewPhase?: "ask" | "burst" | "card" | "play" | CeremonyPhase;
  previewRevealed?: boolean;
  seq?: number;
}) {
  const reduced =
    previewMotion === "reduce" ? true : previewMotion === "full" ? false : isReducedMotion();
  const frozen = FREEZE.includes(previewPhase as CeremonyPhase) ? (previewPhase as CeremonyPhase) : null;
  const [phase, setPhase] = useState<CeremonyPhase>(() => initialPhase(frozen, previewPhase, previewRevealed, reduced));
  const [mounted, setMounted] = useState(false);
  const timers = useRef<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    setMounted(true);
    return () => {
      clearTimers(timers);
      stopChestAudio();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (frozen || previewRevealed || previewPhase === "card" || previewPhase === "burst") return;
    if (reduced || previewPhase === "play") start();
    // start читает актуальные rarity/reduced и сам не даёт запуститься дважды.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frozen, previewPhase, previewRevealed, reduced]);

  useEffect(() => {
    if (phase !== "card") return;
    const wait = reduced || frozen === "card" ? 0 : 800;
    const id = window.setTimeout(() => {
      const root = rootRef.current;
      const wear = root?.querySelector<HTMLButtonElement>("[data-cv-wear]");
      const claim = root?.querySelector<HTMLButtonElement>("[data-cv-claim]");
      (wear ?? claim)?.focus();
    }, wait);
    return () => window.clearTimeout(id);
  }, [phase, reduced, frozen]);

  function start() {
    if (started.current) return;
    started.current = true;
    clearTimers(timers);
    stopChestAudio();
    const beats = buildTimeline({ rarity, reduced });
    for (const beat of beats) {
      const id = window.setTimeout(() => {
        setPhase(beat.phase);
        for (const cue of beat.cues) playChestCue(cue, rarity);
      }, beat.at);
      timers.current.push(id);
    }
  }

  function skip() {
    clearTimers(timers);
    stopChestAudio();
    started.current = true;
    setPhase("card");
  }

  const pose: MascotPose = reduced ? "cheer" : rarity === "gold" ? "streak" : rarity === "common" ? "idle" : "cheer";
  const jumps = reduced ? 0 : rarity === "common" ? 1 : rarity === "rare" ? 0 : rarity === "epic" ? 2 : 3;
  const showMascot = reduced || phase === "mascot" || phase === "card";
  const showCard = phase === "card";
  const showHint = phase === "idle";
  const showSkip = phase !== "card";
  const seed = hashSeed(`${seq}:${reward.key ?? reward.title}`);

  const node = (
    <div
      ref={rootRef}
      className="cv-chest-ceremony is-live"
      data-phase={phase}
      data-reduced={reduced ? "1" : "0"}
      role="dialog"
      aria-label="Открытие сундука"
      style={{ ["--cv-chest-flash" as string]: RARITY_TOKENS[rarity].glow }}
    >
      <img
        className="cv-chest-bg"
        src={withBasePath(chestBgPath("open", rarity))}
        width={390}
        height={844}
        alt=""
        aria-hidden
        decoding="async"
      />
      {reduced ? null : (
        <img
          className="cv-chest-rays"
          src={withBasePath(chestBgPath("rays", rarity))}
          width={640}
          height={640}
          alt=""
          aria-hidden
          decoding="async"
        />
      )}
      <img
        className="cv-chest-floor"
        src={withBasePath(chestBgPath("floor", rarity))}
        width={320}
        height={80}
        alt=""
        aria-hidden
        decoding="async"
      />
      <div className="cv-chest-flash" aria-hidden />
      <ChestAudioControls />
      <div className="cv-chest-stage">
        <button
          type="button"
          className="cv-chest-hit"
          aria-label="Тапни, чтобы открыть"
          onClick={() => {
            if (phase === "idle") start();
          }}
        >
          <ChestLayers rarity={rarity} />
        </button>
        {showHint ? <p className="cv-chest-hint">Тапни, чтобы открыть</p> : null}
      </div>
      {reduced ? null : <ChestParticles rarity={rarity} seed={seed} active={phase === "fly" || phase === "mascot"} />}
      <div className="cv-chest-flyer" aria-hidden>
        {reward.key ? <RewardArt rewardKey={reward.key} size={84} title={reward.title} /> : null}
      </div>
      {showMascot ? (
        <div className="cv-chest-mascot" data-jumps={jumps} aria-hidden>
          <div className="cv-chest-mascot-jump">
            <MascotRenderer size="md" pose={pose} animate={!reduced} />
          </div>
        </div>
      ) : null}
      {showCard ? (
        <div className="cv-chest-card-slot">
          <RewardCard
            rarity={rarity}
            reward={reward}
            dust={dust}
            setCompleted={setCompleted}
            active
            onClaim={onClose}
          />
        </div>
      ) : null}
      {showSkip ? (
        <button type="button" className="cv-chest-skip" onClick={skip}>
          Хватит, покажи подарок
        </button>
      ) : null}
    </div>
  );

  if (!mounted) return null;
  return createPortal(node, document.body);
}

function initialPhase(
  frozen: CeremonyPhase | null,
  previewPhase: string,
  previewRevealed: boolean,
  reduced: boolean,
): CeremonyPhase {
  if (frozen) return frozen;
  if (previewRevealed || previewPhase === "card") return "card";
  if (previewPhase === "burst") return "glow";
  if (reduced) return "idle";
  return "idle";
}

function clearTimers(timers: { current: number[] }) {
  timers.current.forEach((id) => window.clearTimeout(id));
  timers.current = [];
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
