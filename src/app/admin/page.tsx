"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, ShieldAlert, Sparkles, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch } from "@/lib/api";
import { BossBotSummary } from "@/lib/types";

interface AttendanceMetrics {
  checkins_today_utc: number;
  checkins_last_7_days: number;
  active_members: number;
}

interface TrainerLoad {
  trainer_id: string;
  slug: string;
  name: string;
  active_members: number;
  total_ai_messages: number;
}

interface SafetyCase {
  source: string;
  record_id: string;
  member_id: string | null;
  reason: string;
  created_at: string;
}

export default function AdminBossBotPage() {
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<AttendanceMetrics | null>(null);
  const [inactiveCount, setInactiveCount] = useState<number>(0);
  const [expiringCount, setExpiringCount] = useState<number>(0);
  const [trainerLoads, setTrainerLoads] = useState<TrainerLoad[]>([]);
  const [safetyCases, setSafetyCases] = useState<SafetyCase[]>([]);
  const [bossSummary, setBossSummary] = useState<BossBotSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoClear(error, setError);

  const loadDashboard = useCallback(async () => {
    try {
      const [att, inact, exp, loads, safety] = await Promise.all([
        apiFetch<AttendanceMetrics>("/api/v1/admin/dashboard/attendance"),
        apiFetch<unknown[]>("/api/v1/admin/dashboard/inactive-members"),
        apiFetch<unknown[]>("/api/v1/admin/dashboard/expiring-subscriptions"),
        apiFetch<TrainerLoad[]>("/api/v1/admin/dashboard/trainer-load"),
        apiFetch<{ flagged_ai_chats: SafetyCase[]; open_reports: SafetyCase[] }>(
          "/api/v1/admin/dashboard/safety-cases"
        ),
      ]);
      setAttendance(att);
      setInactiveCount(inact.length);
      setExpiringCount(exp.length);
      setTrainerLoads(loads);
      setSafetyCases([...safety.flagged_ai_chats, ...safety.open_reports]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Admin access required");
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      void loadDashboard();
    }
  }, [user, loadDashboard]);

  const generateBossSummary = async () => {
    setLoadingSummary(true);
    setError(null);
    try {
      const res = await apiFetch<BossBotSummary>("/api/v1/admin/boss-bot/summary", {
        method: "POST",
      });
      setBossSummary(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Summary generation failed");
    } finally {
      setLoadingSummary(false);
    }
  };

  if (user && user.role !== "admin") {
    return (
      <AppShell>
        <div className="bento-card p-8 text-red-600 text-sm font-medium">
          Admin privileges required to access Boss Bot Operations Console.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#111318] flex items-center gap-2">
            <Bot className="w-6 h-6 text-[#9b6df2]" />
            Boss Bot — Owner Console
          </h1>
          <p className="text-sm text-zinc-500">
            Oversee all 3 AI trainers, attendance, expiring memberships, and safety flags.
          </p>
        </div>

        <button
          onClick={generateBossSummary}
          disabled={loadingSummary}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111318] text-white font-semibold text-sm hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#f6d465]" />
          {loadingSummary ? "Generating..." : "Generate Daily AI Summary"}
        </button>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-2xl bg-red-50 text-red-600 text-sm font-medium">
          {error}
        </div>
      )}

      {bossSummary && (
        <div className="mb-5 bento-card p-6 bg-gradient-to-br from-[#f5efff] to-[#fef6da]">
          <div className="text-xs uppercase tracking-wider text-[#6d3bd1] font-bold mb-2">
            Boss Bot Daily Executive Summary
          </div>
          <div className="text-sm text-[#111318] whitespace-pre-wrap">{bossSummary.summary}</div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-5">
        <div className="bento-card p-6">
          <div className="text-xs text-zinc-400 font-medium">Active Members</div>
          <div className="mt-2 text-3xl font-bold text-[#111318]">
            {attendance?.active_members ?? "—"}
          </div>
        </div>
        <div className="bento-card p-6">
          <div className="text-xs text-zinc-400 font-medium">Check-ins (7d)</div>
          <div className="mt-2 text-3xl font-bold text-[#8c5cf0]">
            {attendance?.checkins_last_7_days ?? "—"}
          </div>
        </div>
        <div className="bento-card p-6">
          <div className="text-xs text-zinc-400 font-medium">Inactive (14d+)</div>
          <div className="mt-2 text-3xl font-bold text-[#c49710]">{inactiveCount}</div>
        </div>
        <div className="bento-card p-6">
          <div className="text-xs text-zinc-400 font-medium">Expiring Soon (7d)</div>
          <div className="mt-2 text-3xl font-bold text-[#111318]">{expiringCount}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bento-card p-6">
          <h2 className="font-bold text-[#111318] flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-[#9b6df2]" />
            AI Trainer Load Distribution
          </h2>
          <div className="space-y-3">
            {trainerLoads.map((t, idx) => (
              <div
                key={t.trainer_id}
                className="p-4 rounded-2xl bg-[#f4f5f9] flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-[#111318] text-sm">{t.name}</div>
                  <div className="text-xs text-zinc-500">
                    {t.total_ai_messages} AI messages handled
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    idx === 0
                      ? "bg-[#eee6ff] text-[#55309e]"
                      : idx === 1
                        ? "bg-[#fef0b8] text-[#6b5608]"
                        : "bg-[#d5f7e3] text-[#145e36]"
                  }`}
                >
                  {t.active_members} members
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bento-card p-6">
          <h2 className="font-bold text-[#111318] flex items-center gap-2 mb-4">
            <ShieldAlert className="w-4 h-4 text-red-500" />
            Flagged Safety Cases &amp; Reports
          </h2>
          {safetyCases.length === 0 ? (
            <p className="text-sm text-zinc-400">No open safety flags or abuse reports.</p>
          ) : (
            <div className="space-y-3">
              {safetyCases.map((c) => (
                <div
                  key={c.record_id}
                  className="p-3.5 rounded-2xl bg-red-50/70 border border-red-100 text-xs"
                >
                  <div className="font-bold text-red-600 uppercase">{c.source}</div>
                  <div className="text-[#111318] mt-1">{c.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
