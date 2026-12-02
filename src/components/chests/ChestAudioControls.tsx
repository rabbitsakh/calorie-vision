"use client";

import { useEffect, useState } from "react";
import {
  readChestSoundPref,
  readChestVibrationPref,
  setChestSoundEnabled,
  setChestVibrationEnabled,
} from "@/lib/chest-sfx";
import { shouldShowChestVibrationButton } from "@/lib/haptics";

function canShowVibration(): boolean {
  if (typeof navigator === "undefined") return false;
  return shouldShowChestVibrationButton(
    navigator.userAgent,
    typeof navigator.vibrate === "function",
  );
}

export function ChestAudioControls() {
  const [sound, setSound] = useState(true);
  const [vibration, setVibration] = useState(true);
  const [showVibration, setShowVibration] = useState(false);

  useEffect(() => {
    setSound(readChestSoundPref());
    setVibration(readChestVibrationPref());
    setShowVibration(canShowVibration());
  }, []);

  return (
    <div className="cv-chest-audio-bar">
      <button
        type="button"
        className="cv-chest-audio"
        aria-pressed={sound}
        aria-label="Звук сундука"
        onClick={() => {
          const next = !sound;
          setSound(next);
          setChestSoundEnabled(next);
        }}
      >
        <SoundIcon muted={!sound} />
      </button>
      {showVibration ? (
        <button
          type="button"
          className="cv-chest-audio"
          aria-pressed={vibration}
          aria-label="Вибрация сундука"
          onClick={() => {
            const next = !vibration;
            setVibration(next);
            setChestVibrationEnabled(next);
          }}
        >
          <VibeIcon muted={!vibration} />
        </button>
      ) : null}
    </div>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M4 9h3.2L12 5.2v13.6L7.2 15H4V9z" />
      {muted ? (
        <path d="M16 9.5 20.5 14M20.5 9.5 16 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M16 9.2a4 4 0 0 1 0 5.6M18.2 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      )}
    </svg>
  );
}

function VibeIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="3" width="8" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M11 6.5h2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {muted ? (
        <path d="M4 8.5 20 16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M4.5 9.5 6.2 12 4.5 14.5M19.5 9.5 17.8 12 19.5 14.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}
