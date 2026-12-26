"use client";

import React, { useEffect, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch } from "@/lib/api";
import { MemberProfile } from "@/lib/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ProfilePage() {
  const { logout } = useAuth();
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [age, setAge] = useState<string>("");
  const [heightCm, setHeightCm] = useState<string>("");
  const [weightKg, setWeightKg] = useState<string>("");
  const [goal, setGoal] = useState("");
  const [dietPref, setDietPref] = useState("");
  const [injuries, setInjuries] = useState("");
  const [conditions, setConditions] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [plannedDays, setPlannedDays] = useState<number[]>([0, 2, 4]);
  const [msg, setMsg] = useState<string | null>(null);
  useAutoClear(msg, setMsg);

  useEffect(() => {
    apiFetch<MemberProfile>("/api/v1/members/me/profile").then((p) => {
      setProfile(p);
      setDisplayName(p.display_name);
      setAge(p.age?.toString() || "");
      setHeightCm(p.height_cm?.toString() || "");
      setWeightKg(p.weight_kg?.toString() || "");
      setGoal(p.goal || "");
      setDietPref(p.diet_preference || "");
      setInjuries(p.injuries.join(", "));
      setConditions(p.conditions.join(", "));
      setTimezone(p.timezone);
      setPlannedDays(p.planned_days);
    });
  }, []);

  const toggleDay = (day: number) => {
    setPlannedDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day].sort()
    );
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const updated = await apiFetch<MemberProfile>("/api/v1/members/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          display_name: displayName,
          age: age ? Number(age) : null,
          height_cm: heightCm ? Number(heightCm) : null,
          weight_kg: weightKg ? Number(weightKg) : null,
          goal: goal || null,
          diet_preference: dietPref || null,
          injuries: injuries
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          conditions: conditions
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          timezone,
          planned_days: plannedDays,
        }),
      });
      setProfile(updated);
      setMsg("Profile saved.");
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Failed to save profile");
    }
  };

  const exportData = async () => {
    const data = await apiFetch<Record<string, unknown>>("/api/v1/members/me/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "boss-gym-ai-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteAccount = async () => {
    if (!confirm("Are you sure you want to permanently delete your account?")) return;
    await apiFetch("/api/v1/members/me", { method: "DELETE" });
    await logout();
  };

  return (
    <AppShell title="Profile & Privacy" subtitle="Health Metrics, Consents & Data">
      <div className="h-full overflow-y-auto pr-1 pb-4">
        {msg && (
          <div className="mb-4 p-3 rounded-xl bg-[#B7FF00]/10 border border-[#B7FF00]/30 text-xs font-semibold text-[#B7FF00]">
            {msg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={saveProfile}
            className="lg:col-span-2 lime-card p-6 space-y-4"
          >
            <h2 className="font-bold text-[#F4F7F2]">Fitness Profile ({profile?.timezone ?? "UTC"})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Age</label>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Height (cm)</label>
                <input
                  type="number"
                  step="0.1"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Goal</label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                >
                  <option value="">Select a goal</option><option>Fat Loss</option><option>Muscle Gain</option><option>Endurance</option><option>General Fitness</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Diet Preference</label>
                <select
                  value={dietPref}
                  onChange={(e) => setDietPref(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                >
                  <option value="">Select a preference</option><option>Veg</option><option>Non-Veg</option><option>Eggitarian</option><option>Vegan</option><option>No Preference</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Injuries (comma separated)</label>
                <input
                  type="text"
                  value={injuries}
                  onChange={(e) => setInjuries(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A4AEA5] mb-1">Conditions (comma separated)</label>
                <input
                  type="text"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#A4AEA5] mb-1">IANA Timezone</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-sm text-[#F4F7F2]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#A4AEA5] mb-2">
                Planned Workout Days (rest days do not break streaks)
              </label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((label, idx) => {
                  const selected = plannedDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        selected
                          ? "bg-[#B7FF00] text-[#101800] border-[#B7FF00]"
                          : "bg-black/40 text-[#A4AEA5] border-white/10"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="btn-lime px-5 py-2.5 text-sm cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <div>
            <div className="lime-card p-6 space-y-3">
              <button
                onClick={exportData}
                className="btn-ghost w-full flex items-center justify-center gap-2 py-2.5 text-xs cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export My Data (JSON)
              </button>
              <button
                onClick={deleteAccount}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[14px] bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-xs font-semibold text-red-300 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
