"use client";
import { friendlyError } from "@/lib/read-api-json";

import { useCallback, useEffect, useState } from "react";
import { DaisyLoading } from "@/components/DaisyLoading";
import { withBasePath } from "@/lib/paths";

type LatencyBlock = {
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  maxMs: number | null;
};

type RecognitionStats = {
  totalRecognitions: number;
  correctedCount: number;
  correctionRate: number;
  avgConfidence: number | null;
  confidenceCalibration?: {
    currentLowConfidence: number;
    suggestedLowConfidence: number;
    buckets: Array<{
      bucketMin: number;
      bucketMax: number;
      count: number;
      correctedCount: number;
      correctionRate: number;
    }>;
  };
  topMisrecognized: Array<{ dish: string; count: number; photoKind?: string | null }>;
  missSummary?: {
    window: "7d" | "all";
    uniqueDishes: number;
    topMissCount: number;
    topMissDish: string | null;
    topMissPhotoKind?: string | null;
    correctedInWindow: number;
  };
  misreadWindow?: "7d" | "all";
  savedCorrections: number;
  bySource?: Array<{ source: string; label: string; count: number }>;
  textLookup?: {
    telemetryGeneric: number;
    telemetryBranded: number;
    mealGeneric: number;
    mealBranded: number;
  };
  byPhotoKind?: Array<{
    photoKind: string;
    count: number;
    correctedCount?: number;
    correctionRate?: number;
  }>;
  byCorrectionKind?: Array<{ kind: string; label: string; count: number }>;
  correctionKindSampleSize?: number;
  telemetry?: {
    windowDays: number;
    eventCount: number;
    acceptedLatency: LatencyBlock;
    chatCalls: { count: number; p50: number | null; p95: number | null; max: number | null };
    latencyByPass: Array<{ pass: string; count: number; p50Ms: number | null; p95Ms: number | null }>;
    retryReasons: Array<{ key: string; count: number }>;
    specialistPasses: Array<{ key: string; count: number }>;
    promptVariants: Array<{ key: string; count: number }>;
    enrichmentTimeouts: number;
    enrichmentTotal: number;
  };
  error?: string;
};

function formatMs(value: number | null): string {
  if (value === null) return "—";
  if (value >= 1000) return `${(value / 1000).toFixed(1)} с`;
  return `${Math.round(value)} мс`;
}

export function AdminRecognitionStats() {
  const [stats, setStats] = useState<RecognitionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applyingThreshold, setApplyingThreshold] = useState(false);
  const [thresholdMessage, setThresholdMessage] = useState<string | null>(null);
  const [misreadWindow, setMisreadWindow] = useState<"7d" | "all">("7d");

  const loadStats = useCallback(async (window: "7d" | "all" = misreadWindow) => {
    const resp = await fetch(withBasePath(`/api/admin/recognition?misreadWindow=${window}`));
    const data = (await resp.json()) as RecognitionStats;
    if (!resp.ok) throw new Error(data.error ?? "Ошибка загрузки");
    setStats(data);
  }, [misreadWindow]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        await loadStats(misreadWindow);
      } catch (err) {
        setError(friendlyError(err, "Ошибка"));
      } finally {
        setLoading(false);
      }
    })();
  }, [loadStats, misreadWindow]);

  async function applySuggestedThreshold() {
    if (!stats?.confidenceCalibration) return;
    setApplyingThreshold(true);
    setThresholdMessage(null);
    try {
      const resp = await fetch(withBasePath("/api/admin/recognition"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lowConfidenceThreshold: stats.confidenceCalibration.suggestedLowConfidence,
        }),
      });
      const data = (await resp.json()) as { error?: string; lowConfidenceThreshold?: number };
      if (!resp.ok) throw new Error(data.error ?? "Не удалось применить порог");
      setThresholdMessage(
        `Порог обновлён: ${Math.round((data.lowConfidenceThreshold ?? stats.confidenceCalibration.suggestedLowConfidence) * 100)}%`,
      );
      await loadStats();
    } catch (err) {
      setThresholdMessage(friendlyError(err, "Ошибка"));
    } finally {
      setApplyingThreshold(false);
    }
  }

  const telemetry = stats?.telemetry;

  return (
    <section className="card overflow-hidden p-4 md:p-6">
      <h2 className="mb-4 text-lg font-semibold">Точность распознавания</h2>
      {loading ? <DaisyLoading /> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {stats ? (
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Всего распознаваний</p>
              <p className="mt-1 text-2xl font-bold">{stats.totalRecognitions.toLocaleString("ru")}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Исправлено пользователями</p>
              <p className="mt-1 text-2xl font-bold">{stats.correctedCount.toLocaleString("ru")}</p>
            </div>
            <div className={`rounded-2xl px-4 py-3 ${stats.correctionRate > 20 ? "bg-amber-50" : "bg-teal-50"}`}>
              <p className="text-xs uppercase tracking-wide text-slate-500">Процент исправлений</p>
              <p className={`mt-1 text-2xl font-bold ${stats.correctionRate > 20 ? "text-amber-700" : "text-teal-700"}`}>
                {stats.correctionRate}%
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Средняя уверенность</p>
              <p className="mt-1 text-2xl font-bold">
                {stats.avgConfidence !== null ? `${stats.avgConfidence}%` : "—"}
              </p>
            </div>
          </div>

          {stats.confidenceCalibration && stats.confidenceCalibration.buckets.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
              <p className="mb-3 text-sm font-semibold text-slate-800">Калибровка confidence</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-white px-3 py-2">
                  <p className="text-xs text-slate-500">Порог «низкая уверенность» сейчас</p>
                  <p className="text-lg font-bold">
                    {Math.round(stats.confidenceCalibration.currentLowConfidence * 100)}%
                  </p>
                </div>
                <div className="rounded-xl bg-white px-3 py-2">
                  <p className="text-xs text-slate-500">Рекомендация по данным</p>
                  <p className="text-lg font-bold">
                    {Math.round(stats.confidenceCalibration.suggestedLowConfidence * 100)}%
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Env перекрывает БД · иначе порог хранится в RecognitionConfig
                  </p>
                  {Math.abs(
                    stats.confidenceCalibration.currentLowConfidence -
                      stats.confidenceCalibration.suggestedLowConfidence,
                  ) >= 0.02 ? (
                    <button
                      type="button"
                      className="mt-2 text-sm font-semibold text-teal-700 underline-offset-2 hover:underline disabled:opacity-50"
                      disabled={applyingThreshold}
                      onClick={() => void applySuggestedThreshold()}
                    >
                      {applyingThreshold ? "Сохраняем…" : "Применить рекомендацию"}
                    </button>
                  ) : null}
                  {thresholdMessage ? (
                    <p className="mt-1 text-xs text-teal-800">{thresholdMessage}</p>
                  ) : null}
                </div>
              </div>
              <div className="admin-table-wrap mt-4">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Confidence</th>
                      <th>N</th>
                      <th>Исправлено</th>
                      <th>% исправлений</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.confidenceCalibration.buckets.map((row) => (
                      <tr key={row.bucketMin}>
                        <td className="font-medium">
                          {Math.round(row.bucketMin * 100)}–{Math.round(row.bucketMax * 100)}%
                        </td>
                        <td>{row.count}</td>
                        <td>{row.correctedCount}</td>
                        <td>{row.correctionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {telemetry && telemetry.eventCount > 0 ? (
            <div className="rounded-2xl border border-teal-100 bg-teal-50/50 px-4 py-4">
              <p className="mb-3 text-sm font-semibold text-teal-900">
                Pipeline telemetry · последние {telemetry.windowDays} дн.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <p className="text-xs text-slate-500">Latency p50 (accepted)</p>
                  <p className="text-lg font-bold">{formatMs(telemetry.acceptedLatency.p50Ms)}</p>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <p className="text-xs text-slate-500">Latency p95 (accepted)</p>
                  <p className="text-lg font-bold">{formatMs(telemetry.acceptedLatency.p95Ms)}</p>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <p className="text-xs text-slate-500">Chat calls p95</p>
                  <p className="text-lg font-bold">{telemetry.chatCalls.p95 ?? "—"}</p>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <p className="text-xs text-slate-500">Enrichment timeout</p>
                  <p className="text-lg font-bold">
                    {telemetry.enrichmentTotal > 0
                      ? `${Math.round((telemetry.enrichmentTimeouts / telemetry.enrichmentTotal) * 100)}%`
                      : "—"}
                  </p>
                </div>
              </div>

              {telemetry.latencyByPass.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Latency по этапам
                  </p>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Этап</th>
                          <th>N</th>
                          <th>p50</th>
                          <th>p95</th>
                        </tr>
                      </thead>
                      <tbody>
                        {telemetry.latencyByPass.map((row) => (
                          <tr key={row.pass}>
                            <td className="font-medium">{row.pass}</td>
                            <td>{row.count}</td>
                            <td>{formatMs(row.p50Ms)}</td>
                            <td>{formatMs(row.p95Ms)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {telemetry.retryReasons.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Retry reasons
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {telemetry.retryReasons.map((row) => (
                      <span
                        key={row.key}
                        className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                      >
                        {row.key} · {row.count}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {telemetry.specialistPasses.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Specialist passes
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {telemetry.specialistPasses.map((row) => (
                      <span
                        key={row.key}
                        className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                      >
                        {row.key} · {row.count}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {telemetry.promptVariants.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Prompt variants (accepted)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {telemetry.promptVariants.map((row) => (
                      <span
                        key={row.key}
                        className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                      >
                        {row.key} · {row.count}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : telemetry ? (
            <p className="text-sm text-slate-500">
              Telemetry пока пуст — данные появятся после распознаваний с миграцией{" "}
              <code className="text-xs">migrate-recognition-telemetry.sql</code>.
            </p>
          ) : null}

          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">Память исправлений</p>
            <p className="text-lg font-semibold">{stats.savedCorrections} уникальных блюд в базе</p>
          </div>

          {stats.textLookup ? (
            <div className="rounded-2xl bg-teal-50/60 px-4 py-3">
              <p className="mb-2 text-sm font-semibold text-slate-700">Текстовый поиск: бренд vs среднее</p>
              {stats.textLookup.telemetryGeneric > 0 ||
              stats.textLookup.telemetryBranded > 0 ||
              stats.textLookup.mealGeneric > 0 ||
              stats.textLookup.mealBranded > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2 text-sm">
                  <p>
                    Telemetry · типичные:{" "}
                    <span className="font-semibold">{stats.textLookup.telemetryGeneric}</span>
                  </p>
                  <p>
                    Telemetry · бренд:{" "}
                    <span className="font-semibold">{stats.textLookup.telemetryBranded}</span>
                  </p>
                  <p>
                    Записи · типичные:{" "}
                    <span className="font-semibold">{stats.textLookup.mealGeneric}</span>
                  </p>
                  <p>
                    Записи · бренд:{" "}
                    <span className="font-semibold">{stats.textLookup.mealBranded}</span>
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  Пока нет записей с lookupMode — появятся после текстового поиска (бренд /
                  типичные).
                </p>
              )}
            </div>
          ) : null}

          {stats.bySource && stats.bySource.length > 0 ? (
            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">По источнику распознавания</p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Источник</th>
                      <th>Записей</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.bySource.map((row) => (
                      <tr key={row.source}>
                        <td className="font-medium">{row.label}</td>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}


          {stats.byCorrectionKind && stats.byCorrectionKind.some((row) => row.count > 0) ? (
            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">
                По типу правки
                {stats.correctionKindSampleSize ? (
                  <span className="ml-2 font-normal text-slate-500">
                    ({stats.correctionKindSampleSize} испр.)
                  </span>
                ) : null}
              </p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Что меняли</th>
                      <th>Записей</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.byCorrectionKind.map((row) => (
                      <tr key={row.kind}>
                        <td className="font-medium">{row.label}</td>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {stats.byPhotoKind && stats.byPhotoKind.length > 0 ? (
            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">По типу фото</p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Тип</th>
                      <th>Записей</th>
                      <th>Исправлений</th>
                      <th>% corr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.byPhotoKind.map((row) => (
                      <tr key={row.photoKind}>
                        <td className="font-medium">{row.photoKind}</td>
                        <td>{row.count}</td>
                        <td>{row.correctedCount ?? 0}</td>
                        <td>{row.correctionRate ?? 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-700">Чаще всего исправляют</p>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  className={`rounded-md px-2.5 py-1 ${misreadWindow === "7d" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
                  onClick={() => setMisreadWindow("7d")}
                >
                  7 дней
                </button>
                <button
                  type="button"
                  className={`rounded-md px-2.5 py-1 ${misreadWindow === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
                  onClick={() => setMisreadWindow("all")}
                >
                  За всё время
                </button>
              </div>
            </div>
            {stats.missSummary ? (
              <p className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Сводка промахов ({stats.missSummary.window === "7d" ? "7 дней" : "всё время"}):{" "}
                {stats.missSummary.correctedInWindow} исправлений ·{" "}
                {stats.missSummary.uniqueDishes} блюд в топе
                {stats.missSummary.topMissDish
                  ? ` · лидер «${stats.missSummary.topMissDish}» (${stats.missSummary.topMissCount}${
                      stats.missSummary.topMissPhotoKind
                        ? `, ${stats.missSummary.topMissPhotoKind}`
                        : ""
                    })`
                  : ""}
                . Live-eval слотов: 35 (фото в eval-fixtures/).
              </p>
            ) : null}
          {stats.topMisrecognized.length > 0 ? (
            <div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Оригинальное название</th>
                      <th>photoKind</th>
                      <th>Кол-во исправлений</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.topMisrecognized.map((row) => (
                      <tr key={`${row.dish}-${row.photoKind ?? "none"}`}>
                        <td className="font-medium">{row.dish}</td>
                        <td className="text-slate-500">{row.photoKind ?? "—"}</td>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Пока нет исправлений за выбранный период.</p>
          )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
