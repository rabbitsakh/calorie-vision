"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { stageGuestDiaryForToday } from "@/lib/guest-diary-handoff";
import { requestOpenPendingConfirm } from "@/lib/open-food-camera";

/** После входа открывает подтверждение блюда, распознанного без аккаунта. */
export function GuestDiaryHandoff() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== "authenticated") return;
    if (!stageGuestDiaryForToday()) return;
    window.setTimeout(() => requestOpenPendingConfirm(), 400);
  }, [status]);

  return null;
}
