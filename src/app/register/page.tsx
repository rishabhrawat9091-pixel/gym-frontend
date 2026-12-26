"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError } from "@/lib/api";

export default function RegisterPage() {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [timezone, setTimezone] = useState(
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : "UTC"
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  useAutoClear(error, setError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(email, password, displayName || "Member", timezone);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen phone-glow text-[#F4F7F2] flex items-center justify-center p-4">
      <div className="w-full max-w-md lime-card p-7 sm:p-9 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A4AEA5] hover:text-[#F4F7F2]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to App
          </Link>
          <span className="w-9 h-9 rounded-[12px] bg-[#B7FF00] text-[#101800] font-extrabold text-xs flex items-center justify-center">
            BG
          </span>
        </div>

        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#B7FF00]">
            Boss Gym AI
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F7F2] mt-1">
            Create your account
          </h1>
          <p className="text-xs text-[#A4AEA5] mt-1">
            Get matched with your AI trainer and save your progress.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#A4AEA5] mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-black/40 border border-white/10 text-sm text-[#F4F7F2] focus:outline-none focus:border-[#B7FF00]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A4AEA5] mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@example.com"
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-black/40 border border-white/10 text-sm text-[#F4F7F2] focus:outline-none focus:border-[#B7FF00]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A4AEA5] mb-1.5">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-black/40 border border-white/10 text-sm text-[#F4F7F2] focus:outline-none focus:border-[#B7FF00]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#A4AEA5] mb-1.5">
              IANA Timezone
            </label>
            <input
              type="text"
              required
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[14px] bg-black/40 border border-white/10 text-sm text-[#F4F7F2] focus:outline-none focus:border-[#B7FF00]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-lime w-full py-3.5 text-sm disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="text-center text-xs text-[#A4AEA5]">
          Already have an account?{" "}
          <Link href="/login" className="text-[#B7FF00] font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
