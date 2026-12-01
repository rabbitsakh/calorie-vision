"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { OfflineQueueSheet } from "@/components/OfflineQueueSheet";
import { subscribeConnectivity } from "@/lib/connectivity";
import { flushOutbox, outboxIsSending, setOutboxShoppingUser } from "@/lib/outbox/flush";
import { subscribeOpenOfflineQueueSheet } from "@/lib/outbox/sheet-signal";
import { hydrateOutboxFromIdb } from "@/lib/outbox/store";

/** Старт, сеть, возврат на вкладку и любой успешный API будят один отправитель. */
export function OutboxRuntime() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [flushing, setFlushing] = useState(false);

  useEffect(() => {
    setOutboxShoppingUser(session?.user?.id ?? null);
  }, [session?.user?.id]);

  useEffect(() => subscribeOpenOfflineQueueSheet(() => setOpen(true)), []);

  useEffect(() => {
    let dead = false;
    const kick = () => {
      if (!dead) void flushOutbox({ manual: false });
    };
    void hydrateOutboxFromIdb().then(kick);
    const onVisibility = () => {
      if (document.visibilityState === "visible") kick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const unsub = subscribeConnectivity((online) => {
      if (online) kick();
    });

    const original = window.fetch.bind(window);
    let timer = 0;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const response = await original(...args);
      const input = args[0];
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (response.ok && url.includes("/api/") && !url.includes("cv_probe") && !outboxIsSending()) {
        window.clearTimeout(timer);
        timer = window.setTimeout(kick, 400);
      }
      return response;
    };

    return () => {
      dead = true;
      document.removeEventListener("visibilitychange", onVisibility);
      unsub();
      window.clearTimeout(timer);
      window.fetch = original;
    };
  }, []);

  async function retry() {
    setFlushing(true);
    try {
      await flushOutbox({ manual: true });
    } finally {
      setFlushing(false);
    }
  }

  if (!open) return null;
  return (
    <OfflineQueueSheet
      flushing={flushing}
      onClose={() => setOpen(false)}
      onFlush={() => void retry()}
      onChanged={() => undefined}
    />
  );
}
