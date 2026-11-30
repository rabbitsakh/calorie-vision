"use client";

import { useEffect } from "react";
import { bootServiceWorker } from "@/lib/register-service-worker";

/**
 * Одна регистрация сервис-воркера на все страницы:
 * веб, Safari, PWA с экрана «Домой» и Android WebView.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    bootServiceWorker();
  }, []);
  return null;
}
