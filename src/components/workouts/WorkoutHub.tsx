"use client";

import type { Ref } from "react";
import { WorkoutCreateSessionPanel } from "@/components/workouts/WorkoutCreateSessionPanel";
import { WorkoutHistoryHub } from "@/components/workouts/WorkoutHistoryHub";
import type { HistoryInsights, HistorySessionRow } from "@/components/workouts/WorkoutHistoryHub";
import { WorkoutLibraryPanel } from "@/components/workouts/WorkoutLibraryPanel";
import { WorkoutProgramsPanel } from "@/components/workouts/WorkoutProgramsPanel";
import { WorkoutTemplatesPanel } from "@/components/workouts/WorkoutTemplatesPanel";
import { WorkoutWeekPlan } from "@/components/workouts/WorkoutWeekPlan";
import { shiftYearMonth } from "@/lib/dates";
import { withBasePath } from "@/lib/paths";
import { COPY_PREVIOUS_SESSION_DEFAULT } from "@/lib/workouts/session-create";
import { GYM_HUB_TABS, type GymHubTab } from "@/lib/workouts/hub-tabs";
import type { MuscleGroupKey } from "@/lib/workouts/muscle-groups";
import type { RoutineDraft } from "@/lib/workouts/programs";
import type { SerializedRoutine } from "@/lib/workouts/routines";

type RepeatHint = { id: string; label: string; hint: string };

type HubSession = HistorySessionRow & {
  date: string;
  clockStatus?: "idle" | "running" | "paused" | "finished" | null;
  energyLabel?: string | null;
  prCount?: number;
};

async function readJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Ошибка запроса");
  return data;
}

export function WorkoutHub({
  hubTab,
  setHubTab,
  creating,
  setCreating,
  fromPlusMenu,
  setFromPlusMenu,
  busy,
  newDate,
  setNewDate,
  newGroups,
  progressRate,
  setProgressRate,
  copyExercises,
  setCopyExercises,
  progressLine,
  preview,
  viewDate,
  todayKey,
  createFormRef,
  toggleGroup,
  createSession,
  onGoRation,
  sessions,
  lastRepeat,
  recentRepeats,
  routines,
  preferWeekOpen,
  setEditingRoutineId,
  setNewRoutineWeekdays,
  loadRoutines,
  insights,
  openSession,
  setShowSummary,
  repeatSession,
  startRoutine,
  deleteRoutine,
  loading,
  error,
  queuedSets,
  gymFlushSummary,
  filterPeriod,
  setFilterPeriod,
  filterDate,
  setFilterDate,
  filterCardio,
  setFilterCardio,
  filterGroups,
  setFilterGroups,
  calYear,
  setCalYear,
  calMonth,
  setCalMonth,
  calMarked,
  monthSummary,
  flushQueuedSets,
  saveAsRoutine,
}: {
  hubTab: GymHubTab;
  setHubTab: (tab: GymHubTab) => void;
  creating: boolean;
  setCreating: (value: boolean) => void;
  fromPlusMenu: boolean;
  setFromPlusMenu: (value: boolean) => void;
  busy: boolean;
  newDate: string;
  setNewDate: (value: string) => void;
  newGroups: MuscleGroupKey[];
  progressRate: number;
  setProgressRate: (value: number) => void;
  copyExercises: boolean;
  setCopyExercises: (value: boolean) => void;
  progressLine: string | null;
  preview: { previousSessionId?: string | null } | null;
  viewDate: string;
  todayKey: string;
  createFormRef: Ref<HTMLElement>;
  toggleGroup: (key: MuscleGroupKey) => void;
  createSession: () => void;
  onGoRation: () => void;
  sessions: HubSession[];
  lastRepeat: RepeatHint | null;
  recentRepeats: RepeatHint[];
  routines: SerializedRoutine[];
  preferWeekOpen: boolean;
  setEditingRoutineId: (id: string | null) => void;
  setNewRoutineWeekdays: (days: number[] | null) => void;
  loadRoutines: () => Promise<void>;
  insights: HistoryInsights | null;
  openSession: (id: string) => Promise<void>;
  setShowSummary: (value: boolean) => void;
  repeatSession: (id: string) => Promise<void>;
  startRoutine: (id: string) => Promise<void>;
  deleteRoutine: (id: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  queuedSets: number;
  gymFlushSummary?: string | null;
  filterPeriod: "all" | "week" | "month" | "day";
  setFilterPeriod: (value: "all" | "week" | "month" | "day") => void;
  filterDate: string | null;
  setFilterDate: (value: string | null) => void;
  filterCardio: boolean;
  setFilterCardio: (value: boolean | ((value: boolean) => boolean)) => void;
  filterGroups: MuscleGroupKey[];
  setFilterGroups: (value: MuscleGroupKey[] | ((value: MuscleGroupKey[]) => MuscleGroupKey[])) => void;
  calYear: number;
  setCalYear: (value: number) => void;
  calMonth: number;
  setCalMonth: (value: number) => void;
  calMarked: Record<string, number>;
  monthSummary: { sessionCount: number; tonnage: number; cardioDistanceKm: number } | null;
  flushQueuedSets: () => Promise<void>;
  saveAsRoutine: (id: string, name: string) => Promise<void>;
}) {
  return (
    <>
      <div className="cv-segment-tabs cv-segment-tabs--3" role="tablist" aria-label="Раздел зала">
        {GYM_HUB_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-testid={`hub-tab-${tab.id}`}
            data-tour={tab.id === "today" ? "gym-today" : tab.id === "programs" ? "gym-programs-tab" : undefined}
            aria-selected={hubTab === tab.id}
            onClick={() => {
              setHubTab(tab.id);
              if (tab.id === "today") {
                setFilterPeriod("all");
                setFilterDate(null);
              }
            }}
            className={`chip min-h-11 ${hubTab === tab.id ? "chip-active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {creating ? (
        <WorkoutCreateSessionPanel
          formRef={createFormRef}
          fromPlusMenu={fromPlusMenu}
          busy={busy}
          newDate={newDate}
          newGroups={newGroups}
          progressRate={progressRate}
          copyExercises={copyExercises}
          progressLine={progressLine}
          hasPreviousSession={Boolean(preview?.previousSessionId)}
          onDateChange={setNewDate}
          onToggleGroup={toggleGroup}
          onProgressRateChange={setProgressRate}
          onCopyExercisesChange={setCopyExercises}
          onCreate={createSession}
          onCancel={() => {
            setCreating(false);
            setFromPlusMenu(false);
          }}
          onGoRation={onGoRation}
        />
      ) : null}

      {hubTab === "today" ? (
        <WorkoutWeekPlan
          todayKey={viewDate}
          busy={busy}
          firstWorkout={sessions.length === 0}
          lastRepeat={lastRepeat}
          recentRepeats={recentRepeats}
          routinesFallback={routines}
          sessions={sessions
            .filter((session) => session.date === viewDate)
            .map((session) => ({
              id: session.id,
              muscleLabels: session.muscleLabels,
              exerciseCount: session.exerciseCount,
              setCount: session.setCount,
              totalLoad: session.totalLoad,
              cardioOnly: session.cardioOnly,
              cardioDistanceKm: session.cardioDistanceKm,
              cardioDurationSec: session.cardioDurationSec,
              clockStatus: session.clockStatus ?? undefined,
              elapsedLabel: session.elapsedLabel ?? undefined,
              prCount: session.prCount,
              energyLabel: session.energyLabel ?? undefined,
            }))}
          onOpenSession={(id, opts) => {
            void (async () => {
              const session = sessions.find((item) => item.id === id);
              await openSession(id);
              if (session?.clockStatus === "finished") setShowSummary(opts?.summary ?? true);
            })();
          }}
          onStartBlank={() => {
            setCopyExercises(COPY_PREVIOUS_SESSION_DEFAULT);
            setCreating(true);
            setNewDate(viewDate);
          }}
          onRepeatLast={(id) => void repeatSession(id)}
          onStartRoutine={(id) => void startRoutine(id)}
          preferWeekOpen={preferWeekOpen}
          onEditRoutine={(id) => setEditingRoutineId(id)}
          onCreatePlanDay={(weekday) => {
            setNewRoutineWeekdays(weekday != null && Number.isFinite(weekday) ? [weekday] : null);
            setEditingRoutineId("new");
          }}
          onPlanChanged={() => {
            void loadRoutines();
          }}
          onGoTemplates={() => setHubTab("programs")}
          muscleMap={insights?.muscleMap ?? null}
        />
      ) : null}

      {hubTab === "programs" ? (
        <>
          <WorkoutTemplatesPanel
            routines={routines}
            busy={busy}
            onCreateNew={() => setEditingRoutineId("new")}
            onStart={(id) => void startRoutine(id)}
            onEdit={(id) => setEditingRoutineId(id)}
            onDelete={(id) => void deleteRoutine(id)}
          />
          <WorkoutProgramsPanel
            existingNames={routines.map((routine) => routine.name)}
            busy={busy}
            onStart={(id) => void startRoutine(id)}
            onSaveDrafts={async (drafts: RoutineDraft[]) => {
              let saved = 0;
              let skipped = 0;
              let firstId: string | null = null;
              for (const draft of drafts) {
                const existing = routines.find((routine) => routine.name === draft.name);
                if (existing) {
                  skipped += 1;
                  firstId ??= existing.id;
                  continue;
                }
                const data = await readJson<{ routine: { id: string } }>(
                  await fetch(withBasePath("/api/workouts/routines"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name: draft.name,
                      note: draft.note,
                      muscleGroups: draft.muscleGroups,
                      exercises: draft.exercises,
                    }),
                  }),
                );
                saved += 1;
                firstId ??= data.routine.id;
              }
              await loadRoutines();
              return { saved, skipped, firstId };
            }}
          />
          <WorkoutLibraryPanel />
        </>
      ) : null}

      {hubTab === "history" ? (
        <WorkoutHistoryHub
          todayKey={todayKey}
          sessions={sessions}
          loading={loading}
          error={error}
          creating={creating}
          busy={busy}
          queuedSets={queuedSets}
          flushSummary={gymFlushSummary}
          insights={insights}
          filterPeriod={filterPeriod}
          filterDate={filterDate}
          filterCardio={filterCardio}
          filterGroups={filterGroups}
          calYear={calYear}
          calMonth={calMonth}
          calMarked={calMarked}
          monthSummary={monthSummary}
          onNewSession={(date) => {
            setCopyExercises(COPY_PREVIOUS_SESSION_DEFAULT);
            setCreating(true);
            setNewDate(date);
          }}
          onCalPrev={() => {
            const next = shiftYearMonth(calYear, calMonth, -1);
            setCalYear(next.year);
            setCalMonth(next.monthIndex);
          }}
          onCalNext={() => {
            const next = shiftYearMonth(calYear, calMonth, 1);
            setCalYear(next.year);
            setCalMonth(next.monthIndex);
          }}
          onPickDay={(day) => {
            setFilterPeriod("day");
            setFilterDate(day);
            setCreating(false);
            setNewDate(day);
          }}
          onSetFilterPeriod={(key) => {
            setFilterPeriod(key);
            if (key !== "day") setFilterDate(null);
            else if (!filterDate) setFilterDate(todayKey);
          }}
          onToggleCardio={() => setFilterCardio((value) => !value)}
          onToggleGroup={(key) =>
            setFilterGroups((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))
          }
          onFlushQueue={() => void flushQueuedSets()}
          onOpenSession={(id, opts) => {
            void (async () => {
              const session = sessions.find((item) => item.id === id);
              await openSession(id);
              if (session?.clockStatus === "finished") setShowSummary(opts?.summary ?? false);
            })();
          }}
          onRepeat={(id) => void repeatSession(id)}
          onSaveAsRoutine={(id, name) => void saveAsRoutine(id, name)}
        />
      ) : null}
    </>
  );
}
