"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Bot, CalendarDays, Check, ChevronRight, CirclePlay, Dumbbell, Flame, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { StreakData, TrainerAssignment, WorkoutPlan, WorkoutProgress } from "@/lib/types";

export default function HomePage() {
  const { user, loading: authLoading } = useAuth();
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [progress, setProgress] = useState<WorkoutProgress | null>(null);
  const [assignment, setAssignment] = useState<TrainerAssignment | null>(null);
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const loadLive = useCallback(async () => {
    setLoadingData(true);
    const [s, p, t, wp] = await Promise.allSettled([
      apiFetch<StreakData>("/api/v1/streaks/me"),
      apiFetch<WorkoutProgress>("/api/v1/workouts/progress"),
      apiFetch<TrainerAssignment>("/api/v1/trainers/me"),
      apiFetch<WorkoutPlan | null>("/api/v1/ai/plans/workout/current"),
    ]);
    if (s.status === "fulfilled") setStreak(s.value);
    if (p.status === "fulfilled") setProgress(p.value);
    if (t.status === "fulfilled") setAssignment(t.value);
    if (wp.status === "fulfilled") setPlan(wp.value);
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void Promise.resolve().then(loadLive);
    }
  }, [authLoading, user, loadLive]);

  if (!authLoading && !user) {
    return <AppShell title="Boss Gym AI" subtitle="Your training overview"><div className="lime-card max-w-xl mx-auto p-8 text-center space-y-4"><div className="mx-auto w-14 h-14 grid place-items-center rounded-2xl bg-[#B7FF00]/15 border border-[#B7FF00]/30 text-[#B7FF00]"><Sparkles /></div><h2 className="text-2xl font-extrabold">Your fitness dashboard starts here</h2><p className="text-sm text-[#A4AEA5]">Sign in to see your workout and squad floor.</p><Link href="/login" className="btn-lime inline-flex px-6 py-3 text-sm">Sign in</Link></div></AppShell>;
  }

  return (
    <AppShell title="Today" subtitle="Your training overview">
      <div className="space-y-5 pb-3">
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="lime-card p-4 sm:p-5"><div className="flex items-center justify-between text-xs text-[#A4AEA5]"><span>Active streak</span><Flame className="w-4 h-4 text-[#B7FF00]" /></div><div className="mt-3 text-3xl font-extrabold tabular-nums">{loadingData ? "—" : streak?.current_streak ?? 0}<span className="ml-1 text-xs font-semibold text-[#A4AEA5]">days</span></div><div className="mt-1 text-[11px] text-[#A4AEA5]">Best {streak?.longest_streak ?? 0} days</div></div>
          <div className="lime-card p-4 sm:p-5"><div className="flex items-center justify-between text-xs text-[#A4AEA5]"><span>Total workouts</span><Dumbbell className="w-4 h-4 text-[#B7FF00]" /></div><div className="mt-3 text-3xl font-extrabold tabular-nums">{progress?.total_workouts ?? 0}</div><div className="mt-1 text-[11px] text-[#A4AEA5]">Completed sessions</div></div>
          <div className="lime-card p-4 sm:p-5"><div className="flex items-center justify-between text-xs text-[#A4AEA5]"><span>Training time</span><Activity className="w-4 h-4 text-[#B7FF00]" /></div><div className="mt-3 text-3xl font-extrabold tabular-nums">{progress?.total_minutes ?? 0}<span className="ml-1 text-xs font-semibold text-[#A4AEA5]">min</span></div><div className="mt-1 text-[11px] text-[#A4AEA5]">Total minutes logged</div></div>
          <div className="lime-card p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Your week</h2><p className="mt-1 text-[10px] text-[#A4AEA5]">Keep showing up, one session at a time</p></div><Link href="/dashboard" className="shrink-0 text-[10px] font-bold text-[#B7FF00]">Full progress <ArrowUpRight className="inline h-3 w-3" /></Link></div><div className="mt-4 grid grid-cols-7 gap-1.5">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, index) => <div key={day} className="text-center"><div className={`mx-auto flex aspect-square max-h-9 items-center justify-center rounded-lg border ${index < Math.min(progress?.workouts_last_7_days ?? 0, 7) ? "border-[#B7FF00]/35 bg-[#B7FF00]/15 text-[#B7FF00]" : "border-white/[0.06] bg-black/20 text-[#566057]"}`}>{index < (progress?.workouts_last_7_days ?? 0) ? <Check className="h-3.5 w-3.5" /> : <span className="h-1 w-1 rounded-full bg-current" />}</div><span className="mt-1.5 block text-[9px] text-[#A4AEA5]">{day}</span></div>)}</div><div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2.5"><span className="truncate text-[10px] text-[#A4AEA5]">AI Coach ? {assignment?.trainer.name ?? "Ready when you are"}</span><Link href="/ai-trainer" className="ml-2 inline-flex shrink-0 items-center gap-1 text-[10px] text-[#B7FF00]">Check in <ChevronRight className="h-3 w-3" /></Link></div></div>
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-12 lime-card p-5 sm:p-6 relative overflow-hidden"><div className="absolute -right-12 -top-16 w-56 h-56 rounded-full bg-[#B7FF00]/[0.07] blur-3xl pointer-events-none"/><div className="relative flex items-start justify-between gap-4"><div><div className="flex items-center gap-2 text-[10px] uppercase font-bold tracking-[0.16em] text-[#B7FF00]"><CalendarDays className="w-3.5 h-3.5" /> Today&apos;s workout</div><h2 className="mt-3 text-xl sm:text-2xl font-extrabold">{plan?.title ?? "Ready for a strong session?"}</h2><p className="mt-1.5 text-xs sm:text-sm text-[#A4AEA5]">{plan ? `${plan.plan_json.days[0]?.focus ?? "Your personalized plan"} · ${plan.plan_json.days[0]?.exercises.length ?? 0} exercises` : "Start with a personalized plan from your AI coach."}</p></div><span className="hidden sm:grid w-11 h-11 place-items-center rounded-2xl bg-[#B7FF00]/10 border border-[#B7FF00]/20 text-[#B7FF00]"><Dumbbell className="w-5 h-5" /></span></div><div className="relative mt-6 flex flex-wrap items-center gap-3"><Link href="/workouts" className="btn-lime px-5 py-3 text-xs inline-flex items-center gap-2"><CirclePlay className="w-4 h-4" />{plan ? "Start workout" : "Build my workout"}</Link><Link href="/ai-trainer" className="btn-ghost px-4 py-3 text-xs inline-flex items-center gap-2"><Bot className="w-4 h-4 text-[#B7FF00]" />Ask AI Coach</Link></div></div>

        </section>

      </div>
    </AppShell>
  );
}
