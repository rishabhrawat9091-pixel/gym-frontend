"use client";

import React, { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, Bot, Check, Copy, LogIn, MessageCircle, MessageSquarePlus, Send, ShieldCheck, SlidersHorizontal, Sparkles, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, apiFetch, streamAIChat } from "@/lib/api";
import { AIChatMessage, MemberProfile, PaginatedResponse, TrainerAssignment, WorkoutLog, WorkoutPlan } from "@/lib/types";

type ChatLine = { role: "user" | "assistant"; content: string; flagged?: boolean };
type ConsentRecord = { consent_type: "ai_health_data" | "guardian"; granted: boolean; revoked_at: string | null };
type FloorSummary = { me: { mode: string }; friends: Array<{ status: string }> };

function formatAssistantText(text: string) {
  return text
    .replace(/(?:\\[ \t]*)+$/gm, "")
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1")
    .replace(/__([\s\S]*?)__/g, "$1");
}

const QUICK_PROMPTS = [
  { prompt: "Compare my week with friends", title: "Compare my week", detail: "See how the squad is tracking", icon: Activity },
  { prompt: "Suggest a squad finisher", title: "Squad finisher", detail: "Build a short group closer", icon: Users },
  { prompt: "Adjust today’s workout for fat loss", title: "Adjust my workout", detail: "Tailor today for fat loss", icon: SlidersHorizontal },
  { prompt: "Write a hype message for our group", title: "Hype the group", detail: "Write a message for your crew", icon: MessageCircle },
];

function isConsentActive(consents: ConsentRecord[]) {
  const latest = consents.find((consent) => consent.consent_type === "ai_health_data");
  return Boolean(latest?.granted && !latest.revoked_at);
}

export default function AITrainerPage() {
  const { user, loading: authLoading } = useAuth();
  const [assignment, setAssignment] = useState<TrainerAssignment | null>(null);
  const [messages, setMessages] = useState<ChatLine[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [consentActive, setConsentActive] = useState(false);
  const [contextPills, setContextPills] = useState<string[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [clearedForNewChat, setClearedForNewChat] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  useAutoClear(error, setError);

  const loadAIState = useCallback(async () => {
    try {
      const [assign, history] = await Promise.all([
        apiFetch<TrainerAssignment>("/api/v1/trainers/me"),
        apiFetch<PaginatedResponse<AIChatMessage>>("/api/v1/ai/history?limit=30"),
      ]);
      setAssignment(assign);
      setMessages([...history.items].reverse().map((message) => ({
        role: message.role === "user" ? "user" : "assistant",
        content: message.content,
        flagged: message.safety_flagged,
      })));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load AI trainer");
    }
  }, []);

  const loadCoachContext = useCallback(async () => {
    const [profileResult, consentResult] = await Promise.allSettled([
      apiFetch<MemberProfile>("/api/v1/members/me/profile"),
      apiFetch<ConsentRecord[]>("/api/v1/members/me/consents"),
    ]);
    if (profileResult.status === "fulfilled") setDisplayName(profileResult.value.display_name);
    if (consentResult.status !== "fulfilled") return;

    const active = isConsentActive(consentResult.value);
    setConsentActive(active);
    if (!active) {
      setContextPills([]);
      return;
    }

    const [planResult, logsResult, floorResult] = await Promise.allSettled([
      apiFetch<WorkoutPlan | null>("/api/v1/ai/plans/workout/current"),
      apiFetch<PaginatedResponse<WorkoutLog>>("/api/v1/workouts/logs?limit=1"),
      apiFetch<FloorSummary>("/api/v1/floor"),
    ]);
    const pills: string[] = [];
    if (planResult.status === "fulfilled" && planResult.value?.title) pills.push(planResult.value.title);
    if (logsResult.status === "fulfilled" && logsResult.value.items[0]) pills.push(`Last workout: ${logsResult.value.items[0].duration_min}m`);
    if (floorResult.status === "fulfilled") {
      const onFloor = floorResult.value.friends.filter((friend) => friend.status === "on_floor").length + (floorResult.value.me.mode === "on_floor" ? 1 : 0);
      if (onFloor > 0) pills.push(`${onFloor} ${onFloor === 1 ? "person" : "people"} on floor`);
    }
    setContextPills(pills);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    void Promise.resolve().then(() => Promise.all([loadAIState(), loadCoachContext()]));
  }, [authLoading, user, loadAIState, loadCoachContext]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [messages]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "44px";
    setClearedForNewChat(false);
    setMessages((previous) => [...previous, { role: "user", content: trimmed }, { role: "assistant", content: "" }]);
    setStreaming(true);
    try {
      await streamAIChat(trimmed, (chunk, safetyFlagged) => {
        setMessages((previous) => {
          const updated = [...previous];
          const last = updated.at(-1);
          if (last?.role === "assistant") {
            updated[updated.length - 1] = { ...last, content: last.content + chunk, flagged: last.flagged || safetyFlagged };
          }
          return updated;
        });
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "AI chat failed");
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const startNewChat = () => {
    if (streaming) return;
    setMessages([]);
    setError(null);
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "44px";
    setClearedForNewChat(true);
    inputRef.current?.focus();
  };

  const copyMessage = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(formatAssistantText(content));
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex((current) => current === index ? null : current), 1600);
    } catch {
      setError("Clipboard access is unavailable.");
    }
  };

  if (!authLoading && !user) {
    return <AppShell title="AI Coach" subtitle="Authentication Required"><div className="lime-card mx-auto max-w-lg space-y-4 p-8 text-center"><p className="text-sm text-[#A4AEA5]">Sign in to chat with your assigned AI trainer.</p><Link href="/login" className="btn-lime inline-flex items-center gap-2 px-6 py-3 text-sm"><LogIn className="h-4 w-4" />Sign in</Link></div></AppShell>;
  }

  const trainerName = assignment?.trainer.name ?? "Coach Titan";
  const isWelcome = messages.length === 0;

  return (
    <AppShell>
      <section className="mx-auto flex h-[calc(100dvh-112px)] min-h-[520px] max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/[0.09] bg-[#090E0B] shadow-[0_24px_80px_rgba(0,0,0,.18)]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0F1712]/80 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#A3E635]/20 bg-[#A3E635]/[0.08] text-[#A3E635]"><Bot className="h-5 w-5" /></span>
            <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{trainerName}</div><span className="mt-1 inline-flex rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-[#A4AEA5]">{assignment?.trainer.specialty ?? "Strength & Hypertrophy"}</span></div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link href="/profile" className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold transition sm:inline-flex ${consentActive ? "border-[#A3E635]/15 bg-[#A3E635]/[0.05] text-[#C8E99A] hover:border-[#A3E635]/30" : "border-white/10 bg-white/[0.03] text-[#A4AEA5] hover:text-white"}`}><ShieldCheck className="h-3.5 w-3.5" />{consentActive ? "Consent active" : "Consent settings"}</Link>
            <button type="button" onClick={startNewChat} disabled={streaming} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[11px] font-semibold text-[#C8CEC7] transition hover:border-white/20 hover:bg-white/[0.05] hover:text-white disabled:opacity-40"><MessageSquarePlus className="h-3.5 w-3.5" />New Chat</button>
          </div>
        </header>

        {error && <div role="alert" className="mx-4 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-400/[0.06] px-3 py-2.5 text-xs text-red-200 sm:mx-6"><span>{error}</span><Link href="/profile" className="shrink-0 underline">Profile settings</Link></div>}

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-7">
          <div className="mx-auto flex min-h-full max-w-3xl flex-col">
            {isWelcome ? (
              <div className="my-auto flex w-full flex-col items-center justify-center py-8 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#A3E635]/20 bg-[#A3E635]/[0.07] text-[#A3E635]"><Sparkles className="h-5 w-5" /></span>
                <h1 className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-3xl">Ready for your next session{displayName ? `, ${displayName}` : ""}?</h1>
                <p className="mt-2 text-sm text-[#A4AEA5]">Ask about your plan, recovery, or squad momentum.</p>
                {consentActive && contextPills.length > 0 && <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">{contextPills.map((context) => <span key={context} className="rounded-full border border-white/[0.08] bg-[#0F1712] px-3 py-1.5 text-[10px] text-[#B7C0B6]">{context}</span>)}</div>}
                {!consentActive && <Link href="/profile" className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0F1712] px-3 py-1.5 text-[10px] text-[#A4AEA5] transition hover:border-[#A3E635]/25 hover:text-white"><ShieldCheck className="h-3 w-3" />Health context is off · Review consent</Link>}
                <div className="mt-7 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">{QUICK_PROMPTS.map(({ prompt, title, detail, icon: Icon }) => <button key={prompt} type="button" onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="group flex items-center gap-3 rounded-xl border border-white/[0.09] bg-[#0F1712] px-4 py-3 text-left transition hover:border-[#A3E635]/30 hover:bg-[#111C15]"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.035] text-[#839080] transition group-hover:bg-[#A3E635]/[0.08] group-hover:text-[#A3E635]"><Icon className="h-4 w-4" /></span><span className="min-w-0"><span className="block text-xs font-semibold text-[#E3E8E1] group-hover:text-white">{title}</span><span className="mt-0.5 block truncate text-[10px] text-[#7E897B]">{detail}</span></span></button>)}</div>
                {clearedForNewChat && <p className="mt-4 text-[10px] text-[#7D897B]">New chat started. Saved chat history remains available after refresh.</p>}
              </div>
            ) : <div className="space-y-6">{messages.map((message, index) => message.role === "user" ? (
              <div key={`${index}-${message.role}`} className="flex justify-end"><div className="max-w-[90%] rounded-2xl rounded-br-md border border-[#A3E635]/15 bg-[#A3E635]/[0.09] px-4 py-3 text-sm leading-relaxed text-[#EDF5E7] sm:max-w-[82%]">{message.content}</div></div>
            ) : (
              <article key={`${index}-${message.role}`} className="flex items-start gap-3"><span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#A3E635]/15 bg-[#A3E635]/[0.06] text-[#A3E635]"><Bot className="h-4 w-4" /></span><div className={`min-w-0 max-w-[calc(100%-44px)] flex-1 ${message.flagged ? "rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 text-amber-100" : "text-[#D8DED7]"}`}><div className="whitespace-pre-wrap text-sm leading-7">{formatAssistantText(message.content)}{streaming && index === messages.length - 1 && <span aria-label="Coach is responding" className="ml-0.5 inline-block animate-pulse text-[#A3E635]">▍</span>}</div>{message.content && <button type="button" onClick={() => void copyMessage(message.content, index)} aria-label={copiedIndex === index ? "Copied response" : "Copy response"} className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] text-[#788474] transition hover:bg-white/[0.04] hover:text-[#D8DED7]">{copiedIndex === index ? <Check className="h-3 w-3 text-[#A3E635]" /> : <Copy className="h-3 w-3" />}{copiedIndex === index ? "Copied" : "Copy"}</button>}</div></article>
            ))}<div ref={bottomRef} /></div>}
          </div>
        </div>

        <footer className="shrink-0 border-t border-white/[0.07] bg-[#090E0B]/95 px-3 py-3 sm:px-6 sm:py-4">
          <form onSubmit={sendMessage} className="mx-auto max-w-3xl">
            <div className="rounded-2xl border border-white/[0.12] bg-[#0F1712] p-2 transition focus-within:border-[#A3E635]/35 focus-within:ring-2 focus-within:ring-[#A3E635]/[0.06]">
              <div className="flex items-center gap-2"><textarea ref={inputRef} value={input} onChange={(event) => { setInput(event.target.value); event.currentTarget.style.height = "44px"; event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 128)}px`; }} onKeyDown={handleComposerKeyDown} rows={1} maxLength={6000} placeholder={`Message ${trainerName}…`} aria-label="Message your AI coach" className="max-h-32 min-h-11 flex-1 resize-none overflow-y-auto bg-transparent px-2.5 py-2.5 text-sm leading-relaxed text-white outline-none placeholder:text-[#687367]" /><button type="submit" disabled={streaming || !input.trim()} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A3E635] text-[#11190D] transition hover:bg-[#B5F24F] disabled:cursor-not-allowed disabled:opacity-35" aria-label={streaming ? "Coach is responding" : "Send message"}>{streaming ? <span className="h-3 w-3 animate-pulse rounded-full bg-current" /> : <Send className="h-4 w-4" />}</button></div>
            </div>
            <p className="mt-2 text-center text-[11px] text-white/35">Enter to send · Shift + Enter for new line</p>
          </form>
        </footer>
      </section>
    </AppShell>
  );
}
