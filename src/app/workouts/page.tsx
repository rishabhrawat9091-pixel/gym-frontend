"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CalendarClock,
  Check,
  LogIn,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExerciseIcon } from "@/components/ExerciseIcon";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch } from "@/lib/api";
import {
  AttendanceRecord,
  ExerciseEntry,
  PaginatedResponse,
  WorkoutLog,
  WorkoutPlan,
} from "@/lib/types";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface ApproachRow {
  reps: string;
  done: boolean;
}

interface ActiveExercise {
  name: string;
  rest_seconds: number;
  approaches: ApproachRow[];
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function WorkoutsPage() {
  const { user, loading: authLoading } = useAuth();
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [dayIdx, setDayIdx] = useState(0);
  const [sessionExercises, setSessionExercises] = useState<ActiveExercise[]>([]);
  const [currentExIdx, setCurrentExIdx] = useState(0);
  const [restSeconds, setRestSeconds] = useState(90);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveComplete, setSaveComplete] = useState(false);
  useAutoClear(statusMsg, setStatusMsg);
  useAutoClear(errorMsg, setErrorMsg);

  const hydrateDayExercises = useCallback((wp: WorkoutPlan, targetDayIdx: number) => {
    const day = wp.plan_json.days[targetDayIdx] ?? wp.plan_json.days[0];
    if (!day) {
      setSessionExercises([]);
      return;
    }
    const mapped: ActiveExercise[] = day.exercises.map((ex) => ({
      name: ex.name,
      rest_seconds: ex.rest_seconds || 90,
      approaches: Array.from({ length: Math.max(1, ex.sets) }, () => ({
        reps: String(ex.reps),
        done: false,
      })),
    }));
    setSessionExercises(mapped);
    setCurrentExIdx(0);
    setRestSeconds(mapped[0]?.rest_seconds ?? 90);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [currentPlan, wRes, aRes] = await Promise.all([
        apiFetch<WorkoutPlan | null>("/api/v1/ai/plans/workout/current"),
        apiFetch<PaginatedResponse<WorkoutLog>>("/api/v1/workouts/logs?limit=20"),
        apiFetch<PaginatedResponse<AttendanceRecord>>("/api/v1/attendance?limit=20"),
      ]);
      setLogs(wRes.items);
      setAttendance(aRes.items);
      setPlan(currentPlan);
      if (currentPlan && currentPlan.plan_json.days.length > 0) {
        const jsDay = new Date().getDay();
        const pyDay = jsDay === 0 ? 6 : jsDay - 1;
        const matchedIdx = currentPlan.plan_json.days.findIndex((d) => d.day_of_week === pyDay);
        const idx = matchedIdx >= 0 ? matchedIdx : 0;
        setDayIdx(idx);
        hydrateDayExercises(currentPlan, idx);
        if (currentPlan.was_auto_rotated) {
          setStatusMsg(
            "30 days passed! Your AI trainer automatically rotated your plan with new exercises."
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to load AI workout plan");
    } finally {
      setLoading(false);
    }
  }, [hydrateDayExercises]);

  useEffect(() => {
    if (!authLoading && user) {
      void Promise.resolve().then(loadAll);
    }
  }, [authLoading, user, loadAll]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRestSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const activePresenceExercise = sessionExercises[currentExIdx]?.name ?? null;
  const workoutUserId = user?.id;
  const workoutPlanId = plan?.id;
  useEffect(() => {
    if (!workoutUserId || !workoutPlanId || !activePresenceExercise) return;
    const syncPresence = () => {
      void apiFetch("/api/v1/floor/presence", {
        method: "POST",
        body: JSON.stringify({ mode: "on_floor", current_exercise: activePresenceExercise }),
      }).catch(() => undefined);
    };
    syncPresence();
    const heartbeat = window.setInterval(syncPresence, 60_000);
    return () => window.clearInterval(heartbeat);
  }, [workoutUserId, workoutPlanId, activePresenceExercise]);
  useEffect(() => () => {
    if (workoutUserId) {
      void apiFetch("/api/v1/floor/presence", {
        method: "POST",
        body: JSON.stringify({ mode: "idle", current_exercise: null }),
      }).catch(() => undefined);
    }
  }, [workoutUserId]);

  const generateWithAI = async () => {
    setGenerating(true);
    setSaveComplete(false);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const newPlan = await apiFetch<WorkoutPlan>("/api/v1/ai/plans/workout", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setPlan(newPlan);
      setDayIdx(0);
      hydrateDayExercises(newPlan, 0);
      setStatusMsg(
        `AI trainer generated "${newPlan.title}" from your profile data! It will automatically rotate in 30 days.`
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not generate AI workout plan");
    } finally {
      setGenerating(false);
    }
  };

  const switchDay = (idx: number) => {
    if (!plan) return;
    setSaveComplete(false);
    setDayIdx(idx);
    hydrateDayExercises(plan, idx);
    setTimerRunning(false);
  };

  const toggleApproachDone = (approachIdx: number) => {
    setSaveComplete(false);
    setSessionExercises((prev) =>
      prev.map((ex, i) =>
        i === currentExIdx
          ? {
              ...ex,
              approaches: ex.approaches.map((a, j) =>
                j === approachIdx ? { ...a, done: !a.done } : a
              ),
            }
          : ex
      )
    );
    const active = sessionExercises[currentExIdx];
    setRestSeconds(active?.rest_seconds ?? 90);
    setTimerRunning(true);
  };

  const nextExercise = () => {
    if (sessionExercises.length === 0) return;
    setSaveComplete(false);
    const nextIdx = (currentExIdx + 1) % sessionExercises.length;
    setCurrentExIdx(nextIdx);
    setRestSeconds(sessionExercises[nextIdx]?.rest_seconds ?? 90);
  };

  const saveWorkoutLog = async () => {
    if (!plan || sessionExercises.length === 0) return;
    setSaving(true);
    setSaveComplete(false);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const exercisesPayload: ExerciseEntry[] = sessionExercises.map((ex) => {
        const parsedReps = parseInt(ex.approaches[0]?.reps || "10", 10);
        return {
          name: ex.name,
          sets: ex.approaches.length,
          reps: Number.isFinite(parsedReps) && parsedReps > 0 ? parsedReps : 10,
          weight_kg: 0,
        };
      });
      await apiFetch("/api/v1/workouts/logs", {
        method: "POST",
        body: JSON.stringify({
          workout_plan_id: plan.id,
          exercises: exercisesPayload,
          duration_min: Math.max(1, Math.round(elapsedSeconds / 60) || 35),
          notes: `AI Plan: ${plan.title}`,
        }),
      });
      setStatusMsg("Workout session saved and streak updated!");
      await loadAll();
      setSaveComplete(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to save workout log");
    } finally {
      setSaving(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <AppShell title="Workouts" subtitle="Authentication Required">
        <div className="lime-card p-8 max-w-lg mx-auto text-center space-y-4">
          <p className="text-sm text-[#A4AEA5]">
            Sign in so your AI Trainer can build your personalized daily workout plan from your
            profile data.
          </p>
          <Link href="/login" className="btn-lime px-6 py-3 text-sm inline-flex items-center gap-2">
            <LogIn className="w-4 h-4" />
            Sign In
          </Link>
        </div>
      </AppShell>
    );
  }

  const currentDay = plan?.plan_json.days[dayIdx] ?? plan?.plan_json.days[0];
  const currentExercise = sessionExercises[currentExIdx] ?? null;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = Math.min(1, restSeconds / 180);
  const dashOffset = circumference * (1 - progressRatio);
  const approachesLeft = currentExercise
    ? currentExercise.approaches.filter((a) => !a.done).length
    : 0;

  return (
    <AppShell title="Single Workout" subtitle="Train at your own pace">
      {statusMsg && (
        <div className="mb-3 p-2.5 rounded-xl bg-[#B7FF00]/10 border border-[#B7FF00]/30 text-xs font-semibold text-[#B7FF00]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-300 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <Link href="/profile" className="underline text-white shrink-0">
            Update Profile / Consent
          </Link>
        </div>
      )}

      {loading && !plan ? (
        <div className="lime-card p-5 text-sm text-[#A4AEA5]" role="status">
          Loading your workout plan…
        </div>
      ) : !plan ? (
        <div className="lime-card p-8 max-w-xl mx-auto text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#B7FF00]/15 border border-[#B7FF00]/35 text-[#B7FF00] flex items-center justify-center mx-auto">
            <Bot className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#F4F7F2]">No AI Workout Plan Yet</h2>
          <p className="text-xs text-[#A4AEA5] max-w-md mx-auto">
            Daily exercises are generated by your AI Trainer using your profile data (age, goal,
            injuries, planned days) and automatically rotate every 30 days.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link href="/profile" className="btn-ghost px-5 py-2.5 text-xs">
              1. Complete Profile &amp; Consent
            </Link>
            <button
              type="button"
              onClick={generateWithAI}
              disabled={generating}
              className="btn-lime px-5 py-2.5 text-xs inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? "AI Building Plan..." : "2. Generate AI Workout Plan"}
            </button>
          </div>
        </div>
      ) : (
        <div className="h-full flex flex-col min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#B7FF00] text-[#101800]">
                {plan.title}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A4AEA5]">
                <CalendarClock className="w-3.5 h-3.5 text-[#B7FF00]" />
                Rotates in {plan.days_until_rotation ?? 30}d
              </span>
              {plan.plan_json.days.map((d, idx) => (
                <button
                  key={`${d.day_of_week}-${idx}`}
                  type="button"
                  onClick={() => switchDay(idx)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    idx === dayIdx
                      ? "bg-[#B7FF00] text-[#101800]"
                      : "bg-white/[0.05] text-[#A4AEA5] border border-white/10 hover:text-white"
                  }`}
                >
                  {DAY_NAMES[d.day_of_week] ?? `Day ${idx + 1}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={generateWithAI}
              disabled={generating}
              className="btn-ghost px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 text-[#B7FF00] ${generating ? "animate-spin" : ""}`} />
              {generating ? "Rotating..." : "Rotate Plan"}
            </button>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 lime-card flex min-h-[600px] flex-col gap-5 p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-5">
                <div className="flex min-w-0 items-center gap-4">
                  <ExerciseIcon name={currentExercise?.name ?? "Workout"} size="lg" className="h-[68px] w-[68px]" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#A3E635]">{currentDay?.focus ?? "Daily Session"}</div>
                    <h2 className="mt-1 truncate text-xl font-extrabold tracking-tight text-[#F4F7F2] sm:text-2xl">{currentExercise?.name ?? "Ready"}</h2>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRestSeconds((s) => Math.max(0, s - 10))}
                    className="px-2.5 py-1 rounded-full bg-white/[0.06] text-[11px] font-semibold text-[#A4AEA5] cursor-pointer"
                  >
                    -10s
                  </button>
                  <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 132 132">
                      <circle
                        cx="66"
                        cy="66"
                        r={radius}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="8"
                      />
                      <circle
                        cx="66"
                        cy="66"
                        r={radius}
                        fill="none"
                        stroke="#B7FF00"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-extrabold text-[#F4F7F2] tabular-nums">
                        {formatClock(restSeconds)}
                      </span>
                      <div className="flex gap-1 mt-0.5">
                        <button
                          type="button"
                          onClick={() => setTimerRunning((r) => !r)}
                          className="p-1 rounded-full bg-[#B7FF00]/15 text-[#B7FF00] cursor-pointer"
                        >
                          {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTimerRunning(false);
                            setRestSeconds(currentExercise?.rest_seconds ?? 90);
                          }}
                          className="p-1 rounded-full bg-white/[0.06] text-[#A4AEA5] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestSeconds((s) => s + 15)}
                    className="px-2.5 py-1 rounded-full bg-[#B7FF00] text-[#101800] text-[11px] font-extrabold cursor-pointer"
                  >
                    +15s
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-y border-white/[0.08] py-3 text-center">
                <div>
                  <div className="text-[10px] text-[#A4AEA5]">Time</div>
                  <div className="text-sm font-bold text-[#F4F7F2] tabular-nums">
                    {formatClock(elapsedSeconds)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#A4AEA5]">Exercise</div>
                  <div className="text-sm font-bold text-[#F4F7F2]">
                    {currentExIdx + 1} / {sessionExercises.length}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#A4AEA5]">Sets left</div>
                  <div className="text-sm font-bold text-[#B7FF00]">{approachesLeft}</div>
                </div>
              </div>

              {currentExercise && (
                <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                  {currentExercise.approaches.map((a, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleApproachDone(idx)}
                      className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-[#080C09]/80 px-4 py-3.5 transition hover:border-[#A3E635]/35"
                    >
                      <span className="text-xs text-[#A4AEA5] font-medium">Set {idx + 1}</span>
                      <span className="text-xs font-bold text-[#F4F7F2]">{a.reps} reps</span>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center ${
                          a.done
                            ? "bg-[#B7FF00] text-[#101800]"
                            : "bg-white/[0.06] text-[#A4AEA5] border border-white/15"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-auto grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <button type="button" onClick={nextExercise} className="btn-lime min-h-12 py-3 text-sm cursor-pointer">
                  Next Exercise
                </button>
                <button
                  type="button"
                  onClick={saveWorkoutLog}
                  disabled={saving || saveComplete}
                  className={`min-h-12 inline-flex items-center justify-center gap-2 rounded-[14px] border px-4 py-3 text-sm font-bold transition disabled:cursor-default ${saveComplete ? "border-[#A3E635]/30 bg-[#A3E635]/10 text-[#D9F99D]" : "border-white/15 bg-white/[0.04] text-white hover:border-[#A3E635]/40 hover:bg-white/[0.07]"} disabled:opacity-100`}
                >
                  {saving ? <><LoaderCircle className="h-4 w-4 animate-spin" />Saving workout…</> : saveComplete ? <><Check className="h-4 w-4" />Workout saved</> : "Save Workout Log"}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex min-h-0 flex-col gap-4">
              <div className="lime-card flex min-h-[250px] flex-col p-5 sm:p-6">
                <div className="mb-3 shrink-0 text-xs font-bold uppercase tracking-wider text-[#A3E635]">
                  Today&apos;s AI Exercises ({sessionExercises.length})
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                  {sessionExercises.map((ex, idx) => (
                    <button
                      key={`${ex.name}-${idx}`}
                      type="button"
                      onClick={() => setCurrentExIdx(idx)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                        idx === currentExIdx
                          ? "border-[#A3E635]/30 bg-[#A3E635] text-[#101800]"
                          : "border-white/[0.06] bg-[#080C09]/75 text-[#A4AEA5] hover:border-white/15 hover:text-white"
                      }`}
                    >
                      <ExerciseIcon name={ex.name} size="sm" className={idx === currentExIdx ? "border-[#101800]/10 bg-[#101800]/10 text-[#101800] shadow-none" : ""} />
                      <span className="min-w-0 flex-1 truncate">{ex.name}</span>
                      <span className="ml-2 shrink-0 tabular-nums">
                        {ex.approaches.filter((a) => a.done).length}/{ex.approaches.length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lime-card flex min-h-[260px] flex-col p-5 sm:p-6">
                <div className="mb-3 shrink-0 text-xs font-bold uppercase tracking-wider text-[#A4AEA5]">
                  Recent Logs ({logs.length}) • Check-ins ({attendance.length})
                </div>
                {logs.length === 0 ? (
                  <p className="text-xs text-[#A4AEA5]">No workouts logged yet.</p>
                ) : (
                  <div className="space-y-2 overflow-y-auto pr-1">
                    {logs.map((log) => (
                      <div key={log.id} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-[#080C09]/75 p-3 text-xs">
                        <ExerciseIcon name={log.exercises[0]?.name ?? "Workout"} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] text-[#A4AEA5]"><span>{log.logged_date}</span><span className="shrink-0 font-bold text-[#A3E635]">{log.duration_min} min</span></div>
                          <div className="mt-1 truncate font-semibold text-[#F4F7F2]">{log.exercises.map((e) => `${e.name} (${e.sets}?${e.reps})`).join(" ? ")}</div>
                          <div className="mt-2 flex flex-wrap gap-1.5">{log.exercises.slice(0, 4).map((exercise, index) => <ExerciseIcon key={`${exercise.name}-${index}`} name={exercise.name} size="sm" className="h-7 w-7 rounded-lg" />)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
