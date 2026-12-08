"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { WardrobeScreen } from "@/components/wardrobe/WardrobeScreen";
import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import type { SceneChoice } from "@/lib/mascot-scenes";
import type { HolidayOutfitId, MascotOutfitId, SecretOutfitId } from "@/lib/mascot-skin";
import { fetchWardrobe, markOutfitsSeen, saveEquipped, saveScene } from "@/lib/wardrobe-client";
import { buildWardrobeView, emptyWardrobeFacts, type WardrobeView } from "@/lib/wardrobe-eligibility";

function guestView(): WardrobeView {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Moscow";
  return buildWardrobeView({
    facts: emptyWardrobeFacts(timeZone),
    now: new Date(),
    equipped: "auto",
    seenIds: new Set(),
  });
}

function UserWardrobe() {
  const [view, setView] = useState<WardrobeView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchWardrobe().then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setView(result.view);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onEquip = useCallback(async (next: WardrobeEquipped) => {
    const result = await saveEquipped(next);
    if (!result.ok) return result.error;
    if (result.view) setView(result.view);
    else setView((current) => (current ? { ...current, equipped: next } : current));
    return null;
  }, []);

  const onScene = useCallback(async (next: SceneChoice) => {
    const result = await saveScene(next);
    if (!result.ok) return result.error;
    if (result.view) setView(result.view);
    else setView((current) => (current ? { ...current, scene: { ...current.scene, choice: next } } : current));
    return null;
  }, []);

  const onSeen = useCallback((ids: Array<MascotOutfitId | SecretOutfitId | HolidayOutfitId>) => {
    setView((current) => {
      if (!current) return current;
      return {
        ...current,
        items: current.items.map((item) =>
          ids.some((id) => id === item.id) ? { ...item, isNew: false } : item,
        ),
        secrets: (current.secrets ?? []).map((item) =>
          ids.some((id) => id === item.id) ? { ...item, isNew: false } : item,
        ),
      };
    });
    void markOutfitsSeen(ids).catch(() => undefined);
  }, []);

  if (error) return <p className="cv-wardrobe-error">{error}</p>;
  if (!view) return <p className="cv-wardrobe-note">Открываем гардероб…</p>;
  return <WardrobeScreen mode="user" view={view} onEquip={onEquip} onScene={onScene} onSeen={onSeen} />;
}

function GuestWardrobe() {
  const [view, setView] = useState<WardrobeView | null>(null);
  useEffect(() => {
    setView(guestView());
  }, []);
  if (!view) return <p className="cv-wardrobe-note">Открываем гардероб…</p>;
  return <WardrobeScreen mode="guest" view={view} />;
}

export default function WardrobePage() {
  return (
    <AppShell title="Гардероб">
      <AuthGate guest={<GuestWardrobe />}>
        <UserWardrobe />
      </AuthGate>
    </AppShell>
  );
}
