"use client";

import { useEffect, useRef } from "react";
import type { ArtRarity } from "@/lib/chest-art";
import { withBasePath } from "@/lib/paths";

type Spec = { name: string; size: number; ring?: boolean };

const RECIPES: Record<ArtRarity, string[]> = {
  common: ["spark-cream", "confetti-dot-mango", "leaf", "spark-cream", "leaf", "confetti-dot-mango", "spark-cream", "leaf", "confetti-dot-mango", "spark-cream"],
  rare: [
    "spark-mint", "spark-cream", "confetti-rect-mint", "confetti-dot-cream", "leaf",
    "spark-mint", "spark-cream", "confetti-rect-mint", "confetti-dot-cream", "leaf",
    "spark-mint", "leaf", "confetti-rect-mint", "spark-cream", "confetti-dot-cream", "leaf",
  ],
  epic: [
    "spark-coral", "spark-mango", "confetti-rect-coral", "confetti-tri-mango", "confetti-dot-cream",
    "spark-coral", "spark-mango", "confetti-rect-coral", "confetti-tri-mango", "confetti-dot-cream",
    "spark-coral", "spark-mango", "confetti-rect-coral", "confetti-tri-mango", "confetti-dot-cream",
    "spark-coral", "spark-mango", "confetti-rect-coral", "confetti-tri-mango", "confetti-dot-cream",
    "spark-coral", "spark-mango", "confetti-tri-mango", "confetti-dot-cream",
  ],
  gold: [
    ...Array.from({ length: 10 }, () => "coin"),
    ...Array.from({ length: 6 }, () => "leaf-gold"),
    "spark-mango", "spark-mango", "spark-cream", "spark-cream",
    "confetti-rect-mango", "confetti-rect-coral", "confetti-rect-mint",
    "confetti-dot-mango", "confetti-dot-coral", "confetti-dot-mint",
    "confetti-tri-mango", "confetti-tri-coral", "confetti-tri-mint",
    "spark-mango", "spark-cream", "confetti-rect-mango", "leaf-gold",
  ],
};

function rng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function particleBudget(count: number): number {
  if (typeof navigator === "undefined") return Math.min(40, count);
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const scaled = cores <= 4 || memory <= 2 ? Math.ceil(count / 2) : count;
  return Math.min(40, scaled);
}

export function ChestParticles({
  rarity,
  seed,
  active,
}: {
  rarity: ArtRarity;
  seed: number;
  active: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active || !root.current) return;
    const host = root.current;
    const random = rng(seed);
    const names = RECIPES[rarity];
    const budget = particleBudget(rarity === "gold" ? names.length + 2 : names.length);
    const sprites = names.slice(0, rarity === "gold" ? Math.max(0, budget - (budget > 8 ? 2 : 1)) : budget);
    const rings = rarity === "gold" ? Math.min(2, budget - sprites.length) : 0;
    const specs: Spec[] = [
      ...sprites.map((name) => ({ name, size: 14 + Math.floor(random() * 15) })),
      ...Array.from({ length: Math.max(0, rings) }, () => ({ name: "ring", size: 28, ring: true })),
    ].slice(0, 40);

    const nodes: HTMLImageElement[] = [];
    for (const spec of specs) {
      const img = document.createElement("img");
      img.className = "cv-chest-particle";
      img.src = withBasePath(`/chests/particles/${spec.name}.svg`);
      img.width = spec.size;
      img.height = spec.size;
      img.alt = "";
      img.setAttribute("aria-hidden", "true");
      img.decoding = "async";
      host.appendChild(img);
      nodes.push(img);
      const delay = Math.floor(random() * 250);
      const duration = spec.ring ? 700 : 900 + Math.floor(random() * 400);
      const rot = Math.floor(random() * 80) - 40;
      const x1 = (random() - 0.5) * 180;
      const y1 = -40 - random() * 120;
      const x2 = x1 + (random() - 0.5) * 80;
      const y2 = 80 + random() * 140;
      const anim = spec.ring
        ? img.animate(
            [
              { transform: "translate(-50%, -50%) scale(0.5)", opacity: 0.9 },
              { transform: "translate(-50%, -50%) scale(2.4)", opacity: 0 },
            ],
            { duration, delay, easing: "ease-out", fill: "forwards" },
          )
        : img.animate(
            [
              { transform: `translate(-50%, -50%) rotate(${rot}deg) scale(1)`, opacity: 1 },
              { transform: `translate(calc(-50% + ${x1}px), calc(-50% + ${y1}px)) rotate(${rot + 40}deg)`, opacity: 1, offset: 0.45 },
              { transform: `translate(calc(-50% + ${x2}px), calc(-50% + ${y2}px)) rotate(${rot + 90}deg) scale(0.8)`, opacity: 0 },
            ],
            { duration, delay, easing: "cubic-bezier(0.22, 0.8, 0.3, 1)", fill: "forwards" },
          );
      void anim.finished.then(() => img.remove()).catch(() => img.remove());
    }
    return () => {
      nodes.forEach((node) => node.remove());
    };
  }, [active, rarity, seed]);

  return <div ref={root} className="cv-chest-particles" aria-hidden />;
}
