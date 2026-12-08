"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { triggerHaptic } from "@/lib/haptics";
import { openChest } from "@/lib/chest-client";
import { chooseIdleMotion, isReducedMotion, setChestCeremony } from "@/lib/motion-budget";
import { stopChestAudio } from "@/lib/chest-sfx";
import { artRarity, chestArtPath, chestBadgePath, sleepChestPath } from "@/lib/chest-art";
import { CHEST_ODDS_LINE, type LeafPublic, type LeafRarity } from "@/lib/leaf-chest";
import { CollectionEntryLink } from "@/components/CollectionEntryLink";
import { ChestCeremony } from "@/components/chests/ChestCeremony";
import { preloadDockArt } from "@/components/chests/ChestLayers";
import { HowCountedButton } from "@/components/HowCountedSheet";
import { OPEN_CHEST_QUICK_EVENT } from "@/lib/open-chest-quick";
import { withBasePath } from "@/lib/paths";

/** Visual only. `epic` is not granted by the server. */
export type ChestLook = LeafRarity | "epic";

type LeafChestStripProps = {
  selectedDate: string;
  today: string;
  refreshKey: number;
  /** Screenshot stand only. The ration page never passes this. */
  fixture?: LeafPublic;
  initialSheet?: boolean;
  previewReward?: OpenedReward | null;
  previewRevealed?: boolean;
  /** Screenshot stand: force the full open or the reduced one. */
  previewMotion?: "auto" | "full" | "reduce";
  /** Screenshot stand: frozen beat or an automatic tap script. */
  previewPhase?: "ask" | "burst" | "card" | "play";
};

type OpenedReward = {
  key?: string;
  title: string;
  description: string;
  rarityLabel: string;
  look: ChestLook;
  leaves?: boolean;
  dust?: { setTitle: string; amount: number } | null;
  setCompleted?: { setTitle: string; rewardTitle: string } | null;
};

function LeafMark({ filled, pale = false }: { filled: boolean; pale?: boolean }) {
  return (
    <svg className={`leaf-mark${pale ? " leaf-mark--pale" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M13.2 2.2 18.2 7.6 19.4 13.8 14.6 18.2 11.4 17.2 7.2 12.8 8.4 6.2Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0.6 : 1.6}
        strokeLinejoin="round"
      />
      <path
        d="M12.2 17.4 9.2 22.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12.4 16.2 14.2 4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Обёртка над новым артом: экспорт оставляем для dev-стендов. */
export function ChestArt({ look }: { look: ChestLook }) {
  const rarity = artRarity(look);
  return (
    <img
      className={`leaf-chest-svg leaf-chest-svg--${look}`}
      src={withBasePath(chestArtPath(rarity, "closed"))}
      width={120}
      height={110}
      alt=""
      aria-hidden
      decoding="async"
    />
  );
}

function LeafMeter({ slots, large = false }: { slots: LeafPublic["slots"]; large?: boolean }) {
  const active = slots.filter((slot) => slot.state === "on" || slot.state === "pending").length;
  return (
    <span className={`leaf-meter${large ? " leaf-meter--large" : ""}`} aria-hidden="true">
      {slots.map((slot, index) => {
        const lastLeaf = index === slots.length - 1 && active >= slots.length - 1 && slots.length > 1;
        return (
          <span
            key={`${slot.state}-${index}`}
            className={`leaf-meter-slot leaf-meter-slot--${slot.state}${lastLeaf ? " cv-anim-wobble" : ""}`}
          >
            <LeafMark filled={slot.state === "on" || slot.state === "pending"} pale={slot.state === "pending"} />
          </span>
        );
      })}
    </span>
  );
}

function GiftIcon() {
  return (
    <svg className="leaf-gift" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 7.2c.6-1.6 2-2.7 3.5-2.7 1.4 0 2.3 1 2.3 2.2 0 1.8-2 2.9-5.8 3.3V7.2zm0 0c-.6-1.6-2-2.7-3.5-2.7C7 4.5 6.1 5.5 6.1 6.7c0 1.8 2 2.9 5.9 3.3V7.2zM4.5 11.2h15v2.1h-15zm1.2 3.2h12.6V20c0 .7-.5 1.2-1.2 1.2H6.9c-.7 0-1.2-.5-1.2-1.2v-5.6z"
      />
    </svg>
  );
}

function DockChest({
  view,
  size = 64,
  breathe = false,
  wake = false,
}: {
  view: LeafPublic;
  size?: number;
  breathe?: boolean;
  wake?: boolean;
}) {
  const ready = Boolean(view.ready && view.filled >= 3);
  const rarity = artRarity(ready && view.rarity ? view.rarity : view.chestLook);
  const src = view.filled <= 0 ? sleepChestPath() : chestArtPath(rarity, ready ? "ready" : "closed");
  const height = Math.round((size * 58) / 64);
  const filter =
    !ready && view.filled === 1 ? "saturate(0.6)" : !ready && view.filled === 2 ? "saturate(0.85)" : undefined;
  return (
    <img
      className={`cv-chest-dock-art${view.filled === 1 ? " cv-chest-dock--dim" : ""}${breathe ? " cv-chest-breathe cv-chest-sparkle" : ""}${wake ? " cv-chest-wake" : ""}`}
      src={withBasePath(src)}
      width={size}
      height={height}
      alt=""
      aria-hidden
      decoding="async"
      style={{ width: size, height, filter }}
    />
  );
}

function WakeSparks() {
  const sparks = [
    { name: "spark-mango", dx: "18px", dy: "-28px" },
    { name: "spark-cream", dx: "-16px", dy: "-22px" },
    { name: "leaf", dx: "6px", dy: "-36px" },
  ];
  return (
    <>
      {sparks.map((spark) => (
        <img
          key={spark.name}
          className="cv-chest-wake-spark"
          src={withBasePath(`/chests/particles/${spark.name}.svg`)}
          width={14}
          height={14}
          alt=""
          aria-hidden
          decoding="async"
          style={{ ["--dx" as string]: spark.dx, ["--dy" as string]: spark.dy }}
        />
      ))}
    </>
  );
}

export function LeafChestStrip({
  selectedDate,
  today,
  refreshKey,
  fixture,
  initialSheet = false,
  previewReward = null,
  previewRevealed = false,
  previewMotion = "auto",
  previewPhase = "ask",
}: LeafChestStripProps) {
  const [view, setView] = useState<LeafPublic | null>(fixture ?? null);
  const [sheet, setSheet] = useState(initialSheet);
  const [legacyReady, setLegacyReady] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reward, setReward] = useState<OpenedReward | null>(previewReward);
  const [showCeremony, setShowCeremony] = useState(Boolean(previewReward));
  const [wake, setWake] = useState(false);
  const [breathe, setBreathe] = useState(false);
  const timers = useRef<number[]>([]);
  const filledWas = useRef<number | null>(null);
  const woke = useRef(false);
  const chestReloadImmediate = useRef(true);
  const [mounted, setMounted] = useState(false);
  const [creditToast, setCreditToast] = useState<string | null>(null);
  const pendingWas = useRef(false);

  const reload = useCallback(async () => {
    if (fixture) {
      setView(fixture);
      return;
    }
    if (selectedDate !== today) {
      setView(null);
      return;
    }
    try {
      const chestResp = await fetch(withBasePath("/api/leaf-chest"), { cache: "no-store" });
      if (!chestResp.ok) return;
      const data = (await chestResp.json()) as LeafPublic;
      if (pendingWas.current && !data.pendingNote) {
        setCreditToast("Листок дня засчитан");
        window.setTimeout(() => setCreditToast(null), 4000);
      }
      pendingWas.current = Boolean(data.pendingNote);
      setView(data);
    } catch {
      setView(null);
    }
  }, [fixture, selectedDate, today]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (fixture || chestReloadImmediate.current) {
      chestReloadImmediate.current = false;
      void reload();
      return;
    }
    const id = window.setTimeout(() => {
      void reload();
    }, 300);
    return () => window.clearTimeout(id);
  }, [reload, refreshKey]);

  useEffect(() => {
    if (!sheet || fixture) return;
    let cancelled = false;
    void (async () => {
      try {
        const legacyResp = await fetch(withBasePath("/api/rewards"), { cache: "no-store" });
        if (!legacyResp.ok || cancelled) return;
        const legacy = (await legacyResp.json()) as { chest?: { readyCount?: number } };
        setLegacyReady(legacy.chest?.readyCount ?? 0);
      } catch {
        // Шторка открывается и без счётчика старых сундуков.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sheet, fixture]);

  useEffect(() => {
    const openSheet = () => setSheet(true);
    window.addEventListener(OPEN_CHEST_QUICK_EVENT, openSheet);
    return () => window.removeEventListener(OPEN_CHEST_QUICK_EVENT, openSheet);
  }, []);

  useEffect(() => {
    if (!previewReward) return;
    setReward(previewReward);
    setShowCeremony(true);
    setSheet(false);
  }, [previewReward, previewRevealed, previewMotion, previewPhase]);

  useEffect(() => {
    const look = view ? artRarity(view.ready && view.rarity ? view.rarity : view.chestLook) : null;
    if (look) preloadDockArt(look);
  }, [view]);

  useEffect(() => {
    if (!view) return;
    if (filledWas.current === 2 && view.filled === 3 && !woke.current) {
      woke.current = true;
      setWake(true);
      const id = window.setTimeout(() => setWake(false), 900);
      filledWas.current = view.filled;
      return () => window.clearTimeout(id);
    }
    filledWas.current = view.filled;
    return undefined;
  }, [view]);

  useEffect(() => {
    const read = () => {
      const mascot = Boolean(document.querySelector(".mascot-art-root"));
      setBreathe(
        chooseIdleMotion({ reduced: isReducedMotion(), mascotOnScreen: mascot, chestCeremony: showCeremony }) === "chest" &&
          !showCeremony,
      );
    };
    read();
    const id = window.setInterval(read, 1200);
    return () => window.clearInterval(id);
  }, [showCeremony]);

  useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      stopChestAudio();
    },
    [],
  );

  useEffect(() => {
    setChestCeremony(showCeremony);
    return () => setChestCeremony(false);
  }, [showCeremony]);

  const beginCeremony = (next: OpenedReward) => {
    triggerHaptic();
    setSheet(false);
    setReward(next);
    setShowCeremony(true);
  };

  const openReady = async () => {
    if (busy || !view?.ready) return;
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch(withBasePath("/api/leaf-chest"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open" }),
      });
      const data = (await resp.json()) as {
        error?: string;
        opened?: boolean;
        view?: LeafPublic;
        reward?: { key?: string; title: string; description: string } | null;
        rarity?: LeafRarity | null;
        rarityLabel?: string | null;
        dust?: { setTitle: string; amount: number } | null;
        setCompleted?: { setTitle: string; rewardTitle: string } | null;
      };
      if (!resp.ok || !data.opened || !data.reward) {
        setError(data.error ?? "Сундук пока не открывается");
        if (data.view) setView(data.view);
        return;
      }
      if (data.view) setView(data.view);
      beginCeremony({
        title: data.reward.title,
        description: data.reward.description,
        rarityLabel: data.rarityLabel ?? "Обычный",
        key: data.reward.key,
        look: data.rarity ?? "common",
        leaves: Boolean(data.dust),
        dust: data.dust ?? null,
        setCompleted: data.setCompleted ?? null,
      });
    } catch {
      setError("Нет связи. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const spendSpare = async () => {
    if (busy || !view?.canSpendSpare) return;
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch(withBasePath("/api/leaf-chest"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "spare" }),
      });
      const data = (await resp.json()) as LeafPublic & { error?: string };
      if (!resp.ok) {
        setError(data.error ?? "Листок не встал");
        return;
      }
      setView(data);
    } catch {
      setError("Нет связи. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const openLegacy = async () => {
    if (busy || legacyReady <= 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await openChest({ source: "next", action: "open", date: today });
      if (!result?.reward) {
        setError("Прежний сундук уже открыт");
        setLegacyReady(0);
        return;
      }
      const label =
        result.reward.rarity === "festive"
          ? "Золотой"
          : result.reward.rarity === "rare"
            ? "Редкий"
            : "Обычный";
      setLegacyReady(result.chest?.readyCount ?? Math.max(0, legacyReady - 1));
      beginCeremony({
        title: result.reward.title,
        description: result.reward.description,
        rarityLabel: label,
        look: result.reward.rarity === "festive" ? "gold" : result.reward.rarity === "rare" ? "rare" : "common",
      });
    } catch {
      setError("Нет связи. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  if (selectedDate !== today || !view) return null;

  const sheetNode = sheet ? (
    <div className="leaf-sheet-root" role="presentation">
      <button type="button" className="leaf-sheet-backdrop" aria-label="Закрыть" onClick={() => setSheet(false)} />
      <div className="leaf-sheet" role="dialog" aria-labelledby="leaf-sheet-title">
        <div className="leaf-sheet-grab" />
        <div className="leaf-sheet-hero">
          <DockChest view={view} size={72} />
          <div>
            <h2 id="leaf-sheet-title" className="leaf-sheet-title">
              {view.ready ? "Сундук твой" : "Сундук"}
            </h2>
            <p className="leaf-sheet-count">{view.filled} из 3 листков</p>
          </div>
        </div>
        <LeafMeter slots={view.slots} large />
        <p className="leaf-sheet-line">{view.line}</p>
        {view.sheetHint !== view.line ? <p className="leaf-sheet-hint">{view.sheetHint}</p> : null}
        {view.ready && view.rarityLabel ? (
          <p className="leaf-sheet-rarity">{view.rarityLabel}</p>
        ) : null}
        {view.pendingNote ? <p className="leaf-sheet-pending">{view.pendingNote}</p> : null}
        {error ? <p className="leaf-sheet-error">{error}</p> : null}
        {view.ready ? (
          <button type="button" className="leaf-sheet-open" disabled={busy} onClick={() => void openReady()}>
            Открыть сундук
          </button>
        ) : null}
        {view.canSpendSpare ? (
          <button type="button" className="leaf-sheet-spare" disabled={busy} onClick={() => void spendSpare()}>
            Поставить листок на вчера
          </button>
        ) : null}
        {legacyReady > 0 ? (
          <button type="button" className="leaf-sheet-spare" disabled={busy} onClick={() => void openLegacy()}>
            {legacyReady > 1 ? `Есть ещё ${legacyReady} прежних сундука` : "Есть прежний сундук"}
          </button>
        ) : null}
        <p className="leaf-sheet-fine">{view.finePrint}</p>
        <p className="leaf-sheet-fine">{CHEST_ODDS_LINE}</p>
        <CollectionEntryLink>Открыть коллекцию</CollectionEntryLink>
        <HowCountedButton />
      </div>
    </div>
  ) : null;

  const closeCeremony = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    stopChestAudio();
    setShowCeremony(false);
    setReward(null);
    void reload();
    document.getElementById("chest-dock")?.focus();
  };

  const dockRarity = artRarity(view.ready && view.rarity ? view.rarity : view.chestLook);
  const dust =
    reward?.dust ??
    (reward?.leaves
      ? { setTitle: reward.description.match(/«([^»]+)»/)?.[1] ?? "набора", amount: 1 }
      : null);

  const ceremonyNode = showCeremony && reward ? (
    <ChestCeremony
      rarity={artRarity(reward.look)}
      reward={reward}
      dust={dust}
      setCompleted={reward.setCompleted ?? null}
      onClose={closeCeremony}
      previewMotion={previewMotion}
      previewPhase={previewPhase}
      previewRevealed={previewRevealed}
    />
  ) : null;

  return (
    <>
      <div className="home-chest">
      <button
        id="chest-dock"
        type="button"
        className={`leaf-strip cv-chest-dock cv-chest-dock--${dockRarity}${view.ready ? " leaf-strip--ready cv-chest-dock--ready" : ""}`}
        aria-label={`Сундук, ${view.filled} из 3. ${view.line}`}
        onClick={() => {
          setError(null);
          setSheet(true);
        }}
      >
        <DockChest view={view} breathe={breathe && view.ready} wake={wake} />
        {wake ? <WakeSparks /> : null}
        <span className="leaf-strip-copy cv-chest-dock-copy">
          <span className="leaf-strip-head">
            <span className="leaf-strip-title">
              <GiftIcon />
              Сундук
            </span>
            <span className="leaf-strip-count">{view.filled} из 3</span>
          </span>
          <LeafMeter slots={view.slots} />
          <p className="cv-chest-dock-line">{view.line}</p>
          {view.pendingNote ? <p className="leaf-pending-note">{view.pendingNote}</p> : null}
        </span>
        {view.ready ? (
          <>
            <img
              className="cv-chest-dock-medal"
              src={withBasePath(chestBadgePath(`medal-${dockRarity}`))}
              width={28}
              height={28}
              alt=""
              aria-hidden
              decoding="async"
            />
            <span className="cv-chest-open-pill">Открыть</span>
          </>
        ) : null}
      </button>
      <div className="home-chest-links">
        <CollectionEntryLink className="home-chest-link" />
        <HowCountedButton className="home-chest-link" />
      </div>
      </div>
      {creditToast ? (
        <p className="leaf-credit-toast" role="status">
          {creditToast}
        </p>
      ) : null}
      {mounted && sheetNode ? createPortal(sheetNode, document.body) : null}
      {mounted && ceremonyNode ? createPortal(ceremonyNode, document.body) : null}
    </>
  );
}
