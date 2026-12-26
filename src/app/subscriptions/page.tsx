"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CreditCard } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch } from "@/lib/api";
import { PaginatedResponse, Subscription, SubscriptionPlan } from "@/lib/types";

export default function SubscriptionsPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [currentSub, setCurrentSub] = useState<Subscription | null>(null);
  const [method, setMethod] = useState<"manual_cash" | "manual_transfer">("manual_cash");
  const [reference, setReference] = useState("");
  const [remTitle, setRemTitle] = useState("Evening Workout");
  const [remBody, setRemBody] = useState("Time to hit your planned session!");
  const [msg, setMsg] = useState<string | null>(null);
  useAutoClear(msg, setMsg);

  const loadData = useCallback(async () => {
    const res = await apiFetch<PaginatedResponse<SubscriptionPlan>>("/api/v1/subscriptions/plans");
    setPlans(res.items);
    try {
      const sub = await apiFetch<Subscription>("/api/v1/subscriptions/me");
      setCurrentSub(sub);
    } catch {
      setCurrentSub(null);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const requestRenewal = async (planId: string) => {
    setMsg(null);
    try {
      await apiFetch("/api/v1/subscriptions/renew", {
        method: "POST",
        body: JSON.stringify({
          plan_id: planId,
          method,
          reference: reference || null,
        }),
      });
      setReference("");
      setMsg("Renewal requested! Pending admin approval of manual payment.");
      await loadData();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Renewal failed");
    }
  };

  const createReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await apiFetch("/api/v1/reminders", {
      method: "POST",
      body: JSON.stringify({
        title: remTitle,
        body: remBody,
        scheduled_for: inOneHour,
        channel: "in_app",
      }),
    });
    setMsg("Workout reminder scheduled!");
  };

  return (
    <AppShell>
      <h1 className="text-2xl font-bold text-white mb-1">Subscriptions &amp; Reminders</h1>
      <p className="text-sm text-zinc-400 mb-6">
        Manage your membership plan, manual payments, and workout reminders.
      </p>

      {msg && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#111520] border border-[#c8ff2e]/30 text-sm text-[#c8ff2e]">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-2xl bg-[#111520] border border-zinc-800/80">
            <h2 className="font-bold text-white flex items-center gap-2 mb-3">
              <CreditCard className="w-4 h-4 text-[#c8ff2e]" />
              Current Status
            </h2>
            {currentSub ? (
              <div className="text-sm text-zinc-300">
                Status:{" "}
                <span className="font-bold text-[#c8ff2e] uppercase">{currentSub.status}</span>
                {currentSub.ends_at && (
                  <span className="text-zinc-400 ml-3">
                    Expires: {new Date(currentSub.ends_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">No subscription found yet.</p>
            )}
          </div>

          <div className="p-6 rounded-2xl bg-[#111520] border border-zinc-800/80 space-y-4">
            <h2 className="font-bold text-white">Available Plans</h2>
            <div className="flex flex-wrap gap-3">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as "manual_cash" | "manual_transfer")}
                className="px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-white"
              >
                <option value="manual_cash">Manual Cash</option>
                <option value="manual_transfer">Manual Bank Transfer</option>
              </select>
              <input
                type="text"
                placeholder="Payment reference (optional)"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-white"
              />
            </div>

            {plans.length === 0 ? (
              <p className="text-sm text-zinc-400">No plans configured yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-5 rounded-xl bg-[#0b0d12] border border-zinc-800 flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-bold text-white">{plan.name}</div>
                      <div className="text-2xl font-extrabold text-[#c8ff2e] mt-1">
                        ${(plan.price_cents / 100).toFixed(2)}{" "}
                        <span className="text-xs font-normal text-zinc-400">
                          / {plan.duration_days} days
                        </span>
                      </div>
                      <ul className="mt-3 space-y-1 text-xs text-zinc-400">
                        {plan.features.map((f, i) => (
                          <li key={i}>• {f}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      onClick={() => requestRenewal(plan.id)}
                      className="mt-4 w-full py-2 rounded-lg bg-[#c8ff2e] text-black font-bold text-xs cursor-pointer"
                    >
                      Request Renewal
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={createReminder}
          className="p-6 rounded-2xl bg-[#111520] border border-zinc-800/80 space-y-4 h-fit"
        >
          <h2 className="font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#c8ff2e]" />
            Schedule Workout Reminder
          </h2>
          <input
            type="text"
            required
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
          />
          <textarea
            rows={3}
            required
            value={remBody}
            onChange={(e) => setRemBody(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-xs cursor-pointer"
          >
            Create In-App Reminder
          </button>
        </form>
      </div>
    </AppShell>
  );
}
