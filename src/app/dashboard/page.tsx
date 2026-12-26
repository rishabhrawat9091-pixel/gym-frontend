"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, ExternalLink, Flame, LogIn, Music, Play, Search, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch } from "@/lib/api";
import {
  AttendanceRecord,
  PaginatedResponse,
  Reminder,
  StreakData,
  WorkoutProgress,
} from "@/lib/types";

type MusicTrack = {
  id: string;
  title: string;
  artists: Array<[number, { id: string; name: string }]>;
  genre: string | null;
  duration: number;
  is_premium: boolean;
};

function trackPageUrl(track: MusicTrack) {
  const slug = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const artist = track.artists[0]?.[1]?.name ?? "artist";
  return `https://freetouse.com/music/${slug(artist)}/${slug(track.title)}`;
}

function formatTrackDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [progress, setProgress] = useState<WorkoutProgress | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
  const [musicQuery, setMusicQuery] = useState("");
  const [musicInput, setMusicInput] = useState("");
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState("");
  const [checkinMsg, setCheckinMsg] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  useAutoClear(checkinMsg, setCheckinMsg);

  const loadData = useCallback(async () => {
    const [s, p, a, r] = await Promise.allSettled([
      apiFetch<StreakData>("/api/v1/streaks/me"),
      apiFetch<WorkoutProgress>("/api/v1/workouts/progress"),
      apiFetch<PaginatedResponse<AttendanceRecord>>("/api/v1/attendance?limit=14"),
      apiFetch<PaginatedResponse<Reminder>>("/api/v1/reminders?limit=5"),
    ]);
    if (s.status === "fulfilled") setStreak(s.value);
    if (p.status === "fulfilled") setProgress(p.value);
    if (a.status === "fulfilled") setAttendance(a.value.items);
    if (r.status === "fulfilled") setReminders(r.value.items);

  }, []);

  const searchMusic = useCallback(async (query: string) => {
    setMusicLoading(true);
    setMusicError("");
    try {
      const endpoint = query.trim()
        ? `https://api.freetouse.com/v3/music/tracks/search?${new URLSearchParams({ query: query.trim(), limit: "6", order: "staff_order", sort: "desc" })}`
        : "https://api.freetouse.com/v3/music/tracks/all?limit=6&order=staff_order&sort=desc";
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error("Music search is unavailable right now.");
      const payload = await response.json() as { ok: boolean; data?: MusicTrack[]; error?: string };
      if (!payload.ok || !Array.isArray(payload.data)) throw new Error(payload.error || "Could not load music tracks.");
      setMusicTracks(payload.data.filter((track) => !track.is_premium));
      setMusicQuery(query.trim());
    } catch (error) {
      setMusicError(error instanceof Error ? error.message : "Could not load music tracks.");
      setMusicTracks([]);
    } finally {
      setMusicLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    void Promise.resolve().then(() => searchMusic(""));
  }, [authLoading, user, searchMusic]);

  useEffect(() => {
    if (!authLoading && user) {
      void Promise.resolve().then(loadData);
    }
  }, [authLoading, user, loadData]);

  const handleCheckIn = async () => {
    setCheckingIn(true);
    setCheckinMsg(null);
    try {
      await apiFetch("/api/v1/attendance/check-in", {
        method: "POST",
        body: JSON.stringify({ source: "manual" }),
      });
      setCheckinMsg("Checked in for today! Streak updated.");
      await loadData();
    } catch (err) {
      setCheckinMsg(err instanceof ApiError ? err.message : "Check-in failed");
    } finally {
      setCheckingIn(false);
    }
  };

  const markRead = async (id: string) => {
    await apiFetch(`/api/v1/reminders/${id}/read`, { method: "PATCH" });
    setReminders((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read_at: new Date().toISOString() } : item))
    );
  };


  if (!authLoading && !user) {
    return (
      <AppShell title="Progress" subtitle="Authentication Required">
        <div className="lime-card p-8 max-w-lg mx-auto text-center space-y-4">
          <p className="text-sm text-[#A4AEA5]">
            Sign in to view your live attendance, workout progress, and timezone streak.
          </p>
          <Link href="/login" className="btn-lime px-6 py-3 text-sm inline-flex items-center gap-2">
            <LogIn className="w-4 h-4" />
            Sign In
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Your Progress" subtitle="Live Backend Metrics">
      {checkinMsg && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#B7FF00]/10 border border-[#B7FF00]/30 text-xs font-semibold text-[#B7FF00]">
          {checkinMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <div className="lime-card p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-[#A4AEA5]">Current Streak</div>
                <div className="text-5xl font-extrabold text-[#F4F7F2] mt-1 tabular-nums">
                  {streak?.current_streak ?? 0}{" "}
                  <span className="text-lg font-semibold text-[#B7FF00]">days</span>
                </div>
                <div className="text-xs text-[#A4AEA5] mt-1.5">
                  Best: {streak?.longest_streak ?? 0} days • Timezone: {streak?.timezone ?? "UTC"}
                </div>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-[#B7FF00]/15 border border-[#B7FF00]/30 flex items-center justify-center text-[#B7FF00]">
                <Flame className="w-7 h-7" />
              </div>
            </div>

            {attendance.length > 0 && (
              <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-wrap gap-2">
                {attendance.map((att) => (
                  <span
                    key={att.id}
                    className="px-3 py-1 rounded-full bg-[#B7FF00]/15 text-[#B7FF00] text-xs font-semibold"
                  >
                    {att.local_date}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="lime-card p-5">
              <div className="text-xs text-[#A4AEA5]">Total Workouts</div>
              <div className="text-3xl font-extrabold text-[#F4F7F2] mt-1 tabular-nums">
                {progress?.total_workouts ?? 0}
              </div>
            </div>
            <div className="lime-card p-5">
              <div className="text-xs text-[#A4AEA5]">Total Minutes</div>
              <div className="text-3xl font-extrabold text-[#F4F7F2] mt-1 tabular-nums">
                {progress?.total_minutes ?? 0}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <section className="lime-card space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-sm font-bold text-[#F4F7F2]"><Music className="h-4 w-4 text-[#B7FF00]" />Workout music</div><a href="https://freetouse.com" target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-[#A4AEA5] hover:text-[#B7FF00]">Free To Use ↗</a></div>
            <form onSubmit={(event) => { event.preventDefault(); void searchMusic(musicInput); }} className="flex gap-2"><label className="sr-only" htmlFor="music-search">Search tracks, artists, or genres</label><input id="music-search" value={musicInput} onChange={(event) => setMusicInput(event.target.value)} placeholder="Search tracks, artists, genres…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-xs text-white outline-none placeholder:text-[#717A70] focus:border-[#B7FF00]/40" /><button type="submit" disabled={musicLoading} aria-label="Search music" className="rounded-xl bg-[#B7FF00] px-3 text-[#101800] disabled:opacity-50"><Search className="h-4 w-4" /></button></form>
            {musicError && <p role="alert" className="text-xs text-red-300">{musicError}</p>}
            <div className="space-y-2" aria-live="polite">{musicLoading ? <><div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" /><div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" /></> : musicTracks.length ? musicTracks.map((track) => <a key={track.id} href={trackPageUrl(track)} target="_blank" rel="noreferrer" aria-label={`Play ${track.title} on Free To Use`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-black/25 p-2.5 transition hover:border-[#B7FF00]/30"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#B7FF00]/10 text-[#B7FF00]"><Music className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-white">{track.title}</span><span className="mt-0.5 block truncate text-[10px] text-[#A4AEA5]">{track.artists.map(([, artist]) => artist.name).join(", ")}{track.genre ? ` · ${track.genre}` : ""}</span></span><span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#B7FF00]/10 px-2.5 py-1.5 text-[10px] font-bold text-[#D9F99D]"><Play className="h-3 w-3 fill-current" />Play</span><span className="sr-only">{formatTrackDuration(track.duration)}</span><ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A4AEA5]" /></a>) : <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-[#A4AEA5]">{musicQuery ? "No tracks matched that search." : "No tracks are available right now."}</p>}</div>
            <p className="text-[10px] leading-relaxed text-[#828B81]">Playback opens on Free To Use in a new tab.</p>
          </section>
          <button
            type="button"
            onClick={handleCheckIn}
            disabled={checkingIn}
            className="btn-lime w-full py-4 text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {checkingIn ? "Checking in..." : "Check In Today"}
          </button>

          <div className="lime-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7F2]">
              <Bell className="w-4 h-4 text-[#B7FF00]" />
              Reminders
            </div>
            {reminders.length === 0 ? (
              <p className="text-xs text-[#A4AEA5]">No reminders scheduled.</p>
            ) : (
              <div className="space-y-2">
                {reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-3 rounded-xl bg-black/30 border border-white/[0.06] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F4F7F2] truncate">{rem.title}</div>
                      <div className="text-[11px] text-[#A4AEA5] truncate">{rem.body}</div>
                    </div>
                    {!rem.read_at && (
                      <button
                        type="button"
                        onClick={() => void markRead(rem.id)}
                        className="px-2.5 py-1 rounded-full bg-[#B7FF00] text-[#101800] text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lime-card p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B7FF00] shrink-0" />
              <span className="text-xs text-[#A4AEA5]">Manage AI consents &amp; profile</span>
            </div>
            <Link href="/profile" className="text-xs font-bold text-[#B7FF00] shrink-0">
              Profile →
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
