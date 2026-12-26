"use client";

import React, { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Dumbbell, LogIn, MessageCircle, Send, ShieldCheck, Sparkles, Timer, Users, Zap } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ExerciseIcon } from "@/components/ExerciseIcon";
import { useAuth } from "@/context/AuthContext";
import { ApiError, API_BASE_URL, WS_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";
import { DirectMessage, PaginatedResponse } from "@/lib/types";

type FloorMode = "on_floor" | "recovery" | "idle";
type Friend = { user_id: string; display_name: string; status: "on_floor" | "checked_in" | "recovery" | "pending" | "idle"; current_exercise: string | null; checked_in_at: string | null; trained_today: boolean };
type Reaction = "heavy" | "respect" | "spot_me" | "skip_nahi";
type Proof = { id: string; user_id: string; display_name: string; title: string; duration_min: number; sets_count: number; exercises: Array<{ name?: string; sets?: number; reps?: number }>; notes: string | null; created_at: string; reactions: Record<string, number> };
type FloorData = { me: { mode: FloorMode; current_exercise: string | null; workouts_logged: number; minutes_logged: number; workouts_last_7_days: number; week: Array<{ date: string; label: string; trained: boolean }> }; friends: Friend[]; workout_feed: Proof[] };

const REACTIONS: Array<{ type: Reaction; label: string; icon: string }> = [
  { type: "heavy", label: "Heavy", icon: "🏋️" },
  { type: "respect", label: "Respect", icon: "🤝" },
  { type: "spot_me", label: "Spot Me", icon: "🫱" },
  { type: "skip_nahi", label: "Skip Nahi", icon: "⚡" },
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "M";
}

function timeAgo(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function normalizeInvite(value: string) {
  const trimmed = value.trim();
  let code = trimmed;
  try { code = new URL(trimmed).searchParams.get("invite") ?? trimmed; }
  catch { const match = trimmed.match(/[?&]invite=([^&#\s]+)/i); if (match) code = match[1]; }
  try { code = decodeURIComponent(code); } catch { /* The input is validated below. */ }
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function explainError(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : fallback;
}

function PresenceLabel({ friend }: { friend: Friend }) {
  const label = friend.status === "pending" ? "Pending" : friend.status === "on_floor" ? "On floor" : friend.status === "checked_in" ? "Checked in" : friend.status === "recovery" ? "Recovery active" : friend.trained_today ? "Trained today" : "Nudge";
  const active = friend.status === "on_floor";
  return <span className={`inline-flex items-center gap-1.5 text-[11px] ${active ? "text-[#B7FF00]" : "text-[#A4AEA5]"}`}><span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-[#B7FF00] shadow-[0_0_10px_#B7FF00]" : friend.status === "recovery" ? "bg-sky-300" : "bg-white/25"}`} />{label}</span>;
}

export default function GymFloorPage() {
  const { user, loading: authLoading } = useAuth();
  const [floor, setFloor] = useState<FloorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [busy, setBusy] = useState("");
  const [sessionFocus, setSessionFocus] = useState<"full_body" | "strength" | "conditioning" | "mobility">("full_body");
  const [inviteRecipients, setInviteRecipients] = useState<string[]>([]);
  const [inviteSent, setInviteSent] = useState(false);
  const [briefingText, setBriefingText] = useState("");
  const [briefingError, setBriefingError] = useState("");
  const [chatFriend, setChatFriend] = useState<Friend | null>(null);
  const [chatMessages, setChatMessages] = useState<DirectMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [chatError, setChatError] = useState("");
  const [chatConnected, setChatConnected] = useState(false);
  const [reactionBusy, setReactionBusy] = useState<string[]>([]);
  const socketRef = useRef<WebSocket | null>(null);
  const peerRef = useRef<string | null>(null);

  useEffect(() => {
    if (!notice && !pageError) return;
    const timer = window.setTimeout(() => { setNotice(""); setPageError(""); }, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, pageError]);

  const loadFloor = useCallback(async () => {
    const response = await apiFetch<FloorData>("/api/v1/floor", { cache: "no-store" });
    setFloor(response);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    void Promise.resolve().then(loadFloor)
      .catch((error) => { if (active) setPageError(`${explainError(error, "Could not load the gym floor.")} · API ${API_BASE_URL}`); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authLoading, user, loadFloor]);

  useEffect(() => {
    if (!user) return;
    const { accessToken } = getStoredTokens();
    if (!accessToken) return;
    const socket = new WebSocket(`${WS_BASE_URL}/api/v1/chat/ws?token=${encodeURIComponent(accessToken)}`);
    socket.onopen = () => { setChatConnected(true); setChatError(""); };
    socket.onclose = () => setChatConnected(false);
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as DirectMessage & { error?: string };
        if (payload.error) { setChatError(payload.error); return; }
        const peer = peerRef.current;
        if (peer && (payload.sender_id === peer || payload.recipient_id === peer)) {
          setChatMessages((items) => items.some((item) => item.id === payload.id) ? items : [...items, payload]);
        }
      } catch { setChatError("Could not read the incoming message."); }
    };
    socketRef.current = socket;
    return () => { socket.close(); socketRef.current = null; setChatConnected(false); };
  }, [user]);

  useEffect(() => {
    if (!chatFriend || chatConnected) return;
    let live = true;
    const sync = async () => {
      try {
        const history = await apiFetch<PaginatedResponse<DirectMessage>>(`/api/v1/chat/messages/${chatFriend.user_id}`);
        if (live) { setChatMessages([...history.items].reverse()); setChatError(""); }
      } catch (error) { if (live) setChatError(explainError(error, "Could not sync this conversation.")); }
    };
    void sync();
    const timer = window.setInterval(() => void sync(), 5000);
    return () => { live = false; window.clearInterval(timer); };
  }, [chatFriend, chatConnected]);

  const updatePresence = async (mode: FloorMode, currentExercise?: string | null) => {
    if (!floor) return;
    const previous = floor.me;
    const optimistic = { ...floor, me: { ...previous, mode, current_exercise: mode === "on_floor" ? currentExercise ?? previous.current_exercise : null } };
    setFloor(optimistic);
    try {
      await apiFetch("/api/v1/floor/presence", { method: "POST", body: JSON.stringify({ mode, current_exercise: mode === "on_floor" ? currentExercise ?? null : null }) });
      setNotice(mode === "recovery" ? "Recovery is active. Your squad can see you’re taking a rest day." : mode === "on_floor" ? "You’re on the floor. Have a strong session." : "Floor status updated.");
      await loadFloor();
    } catch (error) {
      setFloor({ ...optimistic, me: previous });
      setPageError(explainError(error, "Could not update your floor status."));
    }
  };

  const createInviteCode = async () => {
    setBusy("create-invite");
    setPageError("");
    try {
      const invite = await apiFetch<{ code: string }>("/api/v1/friends/invite", { method: "POST" });
      setInviteCode(invite.code);
      try { await navigator.clipboard.writeText(invite.code); setNotice("Squad code copied. Share it with a friend."); }
      catch { setNotice("Squad code is ready to copy below."); }
    } catch (error) { setPageError(explainError(error, "Could not create an invite code.")); }
    finally { setBusy(""); }
  };

  const acceptInviteCode = async (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeInvite(inviteCodeInput);
    if (code.length < 6 || code.length > 16) { setPageError("Enter a valid squad code or invite link."); return; }
    setBusy("accept-invite");
    setPageError("");
    try {
      await apiFetch("/api/v1/friends/accept", { method: "POST", body: JSON.stringify({ code }) });
      setInviteCodeInput("");
      setNotice("Friend added to your squad.");
      await loadFloor();
    } catch (error) { setPageError(explainError(error, "Could not accept this invite code.")); }
    finally { setBusy(""); }
  };

  const requestSessionPlan = async () => {
    setBusy("session-plan");
    setInviteSent(false);
    setBriefingText("");
    setBriefingError("");
    try {
      const result = await apiFetch<{ text: string }>("/api/v1/ai/floor-briefing", { method: "POST", body: JSON.stringify({ action: "session_plan", friend_id: null, session_focus: sessionFocus, participant_count: Math.max(1, inviteRecipients.length + 1) }) });
      setBriefingText(result.text);
    } catch (error) { setBriefingError(explainError(error, "Could not create a group session plan.")); }
    finally { setBusy(""); }
  };

  const sendSessionInvites = async () => {
    if (!briefingText.trim() || inviteRecipients.length === 0) return;
    setBusy("session-invite");
    setPageError("");
    const results = await Promise.allSettled(inviteRecipients.map((friendId) => apiFetch(`/api/v1/chat/messages/${friendId}`, {
      method: "POST",
      body: JSON.stringify({ content: `Want to train together? I’m planning a ${sessionFocus.replaceAll("_", " ")} session. Here’s the suggested plan:\n\n${briefingText.trim()}\n\nWould you like to join? We can adjust the time and scale the exercises to suit everyone.` }),
    })));
    const sent = results.filter((result) => result.status === "fulfilled").length;
    setBusy("");
    setInviteSent(sent === results.length && sent > 0);
    if (sent) setNotice(`Session invite sent privately to ${sent} friend${sent === 1 ? "" : "s"}.`);
    if (sent < results.length) setPageError(`${results.length - sent} invite${results.length - sent === 1 ? "" : "s"} could not be sent. Check your squad and try again.`);
  };

  const openChat = async (friend: Friend) => {
    setChatFriend(friend);
    peerRef.current = friend.user_id;
    setChatMessages([]);
    setChatError("");
    try {
      const history = await apiFetch<PaginatedResponse<DirectMessage>>(`/api/v1/chat/messages/${friend.user_id}`);
      if (peerRef.current === friend.user_id) setChatMessages([...history.items].reverse());
    } catch (error) { setChatError(explainError(error, "Could not load this conversation.")); }
  };

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!chatFriend || !chatText.trim()) return;
    const content = chatText.trim();
    setChatText("");
    setChatError("");
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ recipient_id: chatFriend.user_id, content }));
      return;
    }
    try {
      const saved = await apiFetch<DirectMessage>(`/api/v1/chat/messages/${chatFriend.user_id}`, { method: "POST", body: JSON.stringify({ content }) });
      setChatMessages((items) => items.some((item) => item.id === saved.id) ? items : [...items, saved]);
    } catch (error) { setChatText(content); setChatError(explainError(error, "Message could not be sent.")); }
  };

  const addReaction = async (proof: Proof, reaction: Reaction) => {
    const previous = floor;
    const key = `${proof.id}:${reaction}`;
    setReactionBusy((items) => [...items, key]);
    setFloor((current) => current ? { ...current, workout_feed: current.workout_feed.map((item) => item.id === proof.id ? { ...item, reactions: { ...item.reactions, [reaction]: (item.reactions[reaction] ?? 0) + 1 } } : item) } : current);
    try {
      const result = await apiFetch<{ reactions: Record<string, number> }>("/api/v1/reactions", { method: "POST", body: JSON.stringify({ target_type: "workout", target_id: proof.id, reaction_type: reaction }) });
      setFloor((current) => current ? { ...current, workout_feed: current.workout_feed.map((item) => item.id === proof.id ? { ...item, reactions: result.reactions } : item) } : current);
    } catch (error) {
      setFloor(previous);
      setPageError(explainError(error, "Could not save that reaction."));
    } finally { setReactionBusy((items) => items.filter((item) => item !== key)); }
  };

  const friends = floor?.friends ?? [];
  const proofFeed = floor?.workout_feed ?? [];
  const currentMode = floor?.me.mode ?? "idle";
  const statusAction: FloorMode = currentMode === "recovery" ? "on_floor" : currentMode === "on_floor" ? "recovery" : "on_floor";
  const statusActionLabel = currentMode === "recovery" ? "Back on the floor" : currentMode === "on_floor" ? "Switch to recovery" : "I’m on the floor";
  const recentProof = proofFeed.slice(0, 16);

  if (!authLoading && !user) return <AppShell title="Gym Floor" subtitle="Train together"><div className="mx-auto max-w-lg rounded-3xl border border-white/10 bg-[#0F1712] p-8 text-center"><p className="text-sm text-[#A4AEA5]">Sign in to see your squad, session plans, and workout proof.</p><Link href="/login" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#B7FF00] px-5 py-3 text-sm font-bold text-[#101800]"><LogIn className="h-4 w-4" />Sign in</Link></div></AppShell>;

  return <AppShell title="Group Exercise" subtitle="Train with your crew">
    <div className="space-y-5 pb-8">
      {notice && <div role="status" className="rounded-xl border border-[#B7FF00]/25 bg-[#B7FF00]/[0.07] px-4 py-3 text-sm text-[#D9F6A0]">{notice}</div>}
      {pageError && <div role="alert" className="rounded-xl border border-red-400/25 bg-red-400/[0.07] px-4 py-3 text-sm text-red-200">{pageError}</div>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,.95fr)]">
        <main className="min-w-0 space-y-5">
          <section className="rounded-3xl border border-white/10 bg-[#0F1712] p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2 text-xs font-bold text-[#B7FF00]"><Sparkles className="h-4 w-4" />Shared session</div><h2 className="mt-2 text-xl font-extrabold tracking-tight text-white sm:text-2xl">Make a plan. Move as a crew.</h2><p className="mt-1 max-w-xl text-sm text-[#A4AEA5]">Build a group workout and send the brief straight to your friends.</p></div><div className="hidden h-11 w-11 place-items-center rounded-2xl border border-[#B7FF00]/15 bg-[#B7FF00]/[0.07] text-[#B7FF00] sm:grid"><Dumbbell className="h-5 w-5" /></div></div>
            <div className={`mt-6 grid gap-5 ${briefingText ? "lg:grid-cols-[minmax(0,1fr)_minmax(220px,.7fr)]" : "lg:grid-cols-1"}`}>
              <div>
                <label htmlFor="session-focus" className="text-xs font-semibold text-[#C9D0C8]">Session focus</label>
                <div className="mt-2 flex flex-wrap gap-2">{([ ["full_body", "Full body"], ["strength", "Strength"], ["conditioning", "Conditioning"], ["mobility", "Mobility"] ] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setSessionFocus(value)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${sessionFocus === value ? "border-[#B7FF00]/50 bg-[#B7FF00]/10 text-[#D9F6A0]" : "border-white/10 bg-white/[0.025] text-[#A4AEA5] hover:border-white/20 hover:text-white"}`}>{label}</button>)}</div>
                <div className="mt-5 flex items-center justify-between"><h3 className="text-xs font-semibold text-[#C9D0C8]">Bring your people</h3>{friends.length > 0 && <button type="button" onClick={() => setInviteRecipients(inviteRecipients.length === friends.length ? [] : friends.map((friend) => friend.user_id))} className="text-[11px] font-semibold text-[#B7FF00]">{inviteRecipients.length === friends.length ? "Clear all" : "Select all"}</button>}</div>
                <div className="mt-2 flex flex-wrap gap-2">{friends.length ? friends.map((friend) => <label key={friend.user_id} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs transition ${inviteRecipients.includes(friend.user_id) ? "border-[#B7FF00]/40 bg-[#B7FF00]/[0.08] text-white" : "border-white/10 bg-white/[0.025] text-[#A4AEA5] hover:border-white/20"}`}><input type="checkbox" checked={inviteRecipients.includes(friend.user_id)} onChange={(event) => { setInviteSent(false); setInviteRecipients((ids) => event.target.checked ? [...new Set([...ids, friend.user_id])] : ids.filter((id) => id !== friend.user_id)); }} className="accent-[#B7FF00]" /><span>{friend.display_name}</span></label>) : <p className="text-xs text-[#A4AEA5]">Your squad is still growing. Invite a friend to plan together.</p>}</div>
                <div className="mt-5 flex flex-wrap items-center gap-2"><button type="button" disabled={busy === "session-plan"} onClick={() => void requestSessionPlan()} className="inline-flex items-center gap-2 rounded-full bg-[#B7FF00] px-5 py-3 text-xs font-extrabold text-[#101800] transition hover:bg-[#c7ff3d] disabled:opacity-60"><Zap className="h-4 w-4" />{busy === "session-plan" ? "Building your plan…" : briefingText ? "Refresh session plan" : "Start Together"}</button>{briefingText && <button type="button" onClick={() => void navigator.clipboard.writeText(briefingText).then(() => setNotice("Session brief copied."), () => setPageError("Clipboard access unavailable."))} className="rounded-full border border-white/10 px-4 py-3 text-xs font-semibold text-[#D3D9D2] hover:border-white/20 hover:text-white"><Copy className="mr-1.5 inline h-3.5 w-3.5" />Copy Brief</button>}</div>
                {briefingError && <p role="alert" className="mt-3 text-xs text-amber-200">{briefingError}{briefingError.toLowerCase().includes("consent") && <Link href="/profile" className="ml-2 underline">Review consent</Link>}</p>}
              </div>
              {briefingText && <div className="rounded-2xl border border-white/[0.07] bg-[#080C09] p-4 sm:p-5"><h3 className="text-xs font-bold text-white">Coach brief</h3><p className="mt-2 line-clamp-5 whitespace-pre-wrap text-xs leading-relaxed text-[#A4AEA5]">{briefingText}</p>{inviteRecipients.length > 0 && <button type="button" disabled={busy === "session-invite" || inviteSent} onClick={() => void sendSessionInvites()} className="mt-4 w-full rounded-xl border border-[#B7FF00]/30 bg-[#B7FF00]/[0.08] px-4 py-3 text-xs font-bold text-[#D9F6A0] hover:bg-[#B7FF00]/[0.13] disabled:opacity-60">{busy === "session-invite" ? "Sending invites…" : inviteSent ? "Sent to your squad ✓" : `Send to ${inviteRecipients.length} selected`}</button>}</div>}
            </div>
          </section>

          <section className="rounded-3xl border border-white/10 bg-[#0F1712] p-5 sm:p-7">
            <div className="mb-5 flex items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">Workout proof</h2><p className="mt-1 text-xs text-[#A4AEA5]">Real sessions, shared by your squad.</p></div><span className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] text-[#A4AEA5]">{proofFeed.length} recent</span></div>
            {loading ? <div className="space-y-3" aria-label="Loading workout proof"><div className="h-28 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" /><div className="h-28 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" /></div> : recentProof.length ? <div className="space-y-3">{recentProof.map((proof) => <article key={proof.id} className="rounded-2xl border border-white/[0.08] bg-[#080C09]/70 p-4 sm:p-5"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#B7FF00]/10 text-xs font-extrabold text-[#B7FF00]">{initials(proof.display_name)}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold text-white">{proof.display_name}</h3><p className="mt-0.5 text-xs text-[#A4AEA5]">{proof.title}</p></div><time className="text-[11px] text-[#818A80]">{timeAgo(proof.created_at)}</time></div><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#B3BBB2]"><span><Timer className="mr-1 inline h-3.5 w-3.5 text-[#B7FF00]" />{proof.duration_min} min</span><span><Dumbbell className="mr-1 inline h-3.5 w-3.5 text-[#B7FF00]" />{proof.sets_count} sets</span></div>{proof.exercises.length > 0 && <p className="mt-3 text-xs leading-relaxed text-[#D3D9D2]">{proof.exercises.map((exercise) => exercise.name).filter(Boolean).join(" · ")}</p>}{proof.notes && !proof.notes.startsWith("AI Plan:") && <p className="mt-2 line-clamp-2 text-xs italic text-[#818A80]">“{proof.notes}”</p>}<div className="mt-4 flex flex-wrap gap-2">{REACTIONS.map((reaction) => { const key = `${proof.id}:${reaction.type}`; return <button key={reaction.type} type="button" disabled={reactionBusy.includes(key)} onClick={() => void addReaction(proof, reaction.type)} className="rounded-full border border-white/10 bg-white/[0.025] px-3 py-1.5 text-[11px] text-[#B8C0B7] transition hover:border-[#B7FF00]/35 hover:bg-[#B7FF00]/[0.06] hover:text-white disabled:opacity-50">{reaction.icon} {reaction.label}{proof.reactions[reaction.type] ? ` · ${proof.reactions[reaction.type]}` : ""}</button>; })}</div></div></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/10 bg-[#080C09]/50 px-5 py-8 text-center"><Dumbbell className="mx-auto h-6 w-6 text-[#B7FF00]" /><h3 className="mt-3 text-sm font-bold text-white">Set the pace today</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#A4AEA5]">No sessions logged yet. Start a workout and your effort will show up here for the squad.</p><Link href="/workouts" className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-semibold text-white hover:border-[#B7FF00]/30"><Dumbbell className="h-3.5 w-3.5 text-[#B7FF00]" />Open workouts<ArrowUpRight className="h-3.5 w-3.5" /></Link></div>}
          </section>
        </main>

        <aside className="space-y-5 xl:sticky xl:top-20">
          <section className="rounded-3xl border border-white/10 bg-[#0F1712] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-xs font-extrabold uppercase tracking-wide text-[#B7FF00]">Latest group exercises</h2><p className="mt-1 text-[11px] text-[#A4AEA5]">The most recent saved squad session</p></div>{recentProof[0] && <span className="text-[11px] text-[#A4AEA5]">{timeAgo(recentProof[0].created_at)}</span>}</div>
            {loading ? <div className="mt-4 space-y-2" aria-label="Loading group exercises"><div className="h-10 animate-pulse rounded-xl bg-white/[0.04]" /><div className="h-10 animate-pulse rounded-xl bg-white/[0.04]" /><div className="h-10 animate-pulse rounded-xl bg-white/[0.04]" /></div> : recentProof[0] ? <><div className="mt-3 flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-bold text-white">{recentProof[0].display_name}</h3><p className="mt-0.5 truncate text-xs text-[#A4AEA5]">{recentProof[0].title}</p></div><span className="shrink-0 text-[10px] font-semibold text-[#B7FF00]">{recentProof[0].duration_min} min · {recentProof[0].sets_count} sets</span></div><div className="mt-4 space-y-2">{recentProof[0].exercises.map((exercise, index) => <div key={`${exercise.name}-${index}`} className={`flex items-center gap-3 rounded-xl border px-2.5 py-2.5 text-xs ${index === 0 ? "border-[#B7FF00]/30 bg-[#B7FF00] font-semibold text-[#101800]" : "border-white/[0.06] bg-[#080C09] text-[#C3CBC2]"}`}><ExerciseIcon name={exercise.name || `Exercise ${index + 1}`} size="sm" className={index === 0 ? "border-[#101800]/10 bg-[#101800]/10 text-[#101800] shadow-none" : ""} /><span className="min-w-0 flex-1 truncate">{exercise.name || `Exercise ${index + 1}`}</span><span className={`shrink-0 tabular-nums ${index === 0 ? "text-[#101800]/70" : "text-[#A4AEA5]"}`}>{exercise.sets ?? 0} × {exercise.reps ?? "—"}</span></div>)}</div></> : <div className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center"><Dumbbell className="mx-auto h-5 w-5 text-[#B7FF00]" /><p className="mt-2 text-xs text-[#A4AEA5]">No exercises logged with the latest squad workout yet.</p><Link href="/workouts" className="mt-3 inline-flex rounded-full border border-white/10 px-3 py-2 text-[11px] font-semibold text-white hover:border-[#B7FF00]/30">Log a workout</Link></div>}
          </section>
          <section className="rounded-3xl border border-white/10 bg-[#0F1712] p-5 sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold text-white">Crew presence</h2><p className="mt-1 text-xs text-[#A4AEA5]">A quick read on your people.</p></div><span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-semibold text-[#A4AEA5]">{friends.length + 1} members</span></div>
            <div className="mt-4 rounded-2xl border border-[#B7FF00]/15 bg-[#B7FF00]/[0.04] p-4"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#B7FF00]/10 text-[11px] font-bold text-[#B7FF00]">{initials(user?.email.split("@")[0] ?? "Me")}</span><div><div className="text-xs font-bold text-white">You</div><div className="mt-1 text-[11px] text-[#A4AEA5]">{currentMode === "recovery" ? "Recovery active" : currentMode === "on_floor" ? "On floor" : "Not checked in"}</div></div></div><ShieldCheck className="h-4 w-4 text-[#B7FF00]" /></div><button type="button" disabled={loading} onClick={() => void updatePresence(statusAction)} className="mt-4 w-full rounded-xl bg-[#B7FF00] px-4 py-2.5 text-xs font-extrabold text-[#101800] hover:bg-[#c7ff3d] disabled:opacity-60">{statusActionLabel}</button></div>
            <div className="mt-3 divide-y divide-white/[0.06]">{loading ? <div className="space-y-2 py-2" aria-label="Loading squad"><div className="h-12 animate-pulse rounded-xl bg-white/[0.03]" /><div className="h-12 animate-pulse rounded-xl bg-white/[0.03]" /></div> : friends.length ? friends.map((friend) => <div key={friend.user_id} className="flex items-center gap-3 py-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[10px] font-bold text-[#D3D9D2]">{initials(friend.display_name)}</span><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold text-white">{friend.display_name}</div><div className="mt-1"><PresenceLabel friend={friend} /></div>{friend.current_exercise && <div className="mt-1 truncate text-[10px] text-[#818A80]">{friend.current_exercise}</div>}</div><button type="button" onClick={() => void openChat(friend)} aria-label={`Message ${friend.display_name}`} title={`Message ${friend.display_name}`} className="rounded-full border border-white/10 p-2 text-[#A4AEA5] hover:border-[#B7FF00]/30 hover:text-[#B7FF00]"><MessageCircle className="h-3.5 w-3.5" /></button></div>) : <p className="py-5 text-xs text-[#A4AEA5]">Invite a friend to see your crew here.</p>}</div>
          </section>

          <section id="invite-squad" className="rounded-3xl border border-white/10 bg-[#0F1712] p-5 sm:p-6"><div className="flex items-center gap-2"><Users className="h-4 w-4 text-[#B7FF00]" /><h2 className="text-sm font-extrabold text-white">Grow your squad</h2></div><p className="mt-1 text-xs text-[#A4AEA5]">Share a code or join a friend’s crew.</p><button type="button" disabled={busy === "create-invite"} onClick={() => void createInviteCode()} className="mt-4 flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#080C09] px-3 py-3 text-left text-xs font-semibold text-white hover:border-[#B7FF00]/30 disabled:opacity-60"><span>{inviteCode || (busy === "create-invite" ? "Creating code…" : "Create squad code")}</span><Copy className="h-4 w-4 text-[#B7FF00]" /></button>{inviteCode && <button type="button" onClick={() => void navigator.clipboard.writeText(inviteCode).then(() => setNotice("Squad code copied."), () => setPageError("Clipboard access unavailable."))} className="mt-2 text-[11px] font-semibold text-[#B7FF00]">Copy code</button>}<form onSubmit={acceptInviteCode} className="mt-4 border-t border-white/[0.07] pt-4"><label htmlFor="join-code" className="text-xs font-semibold text-[#D3D9D2]">Join with code</label><div className="mt-2 flex gap-2"><input id="join-code" value={inviteCodeInput} onChange={(event) => setInviteCodeInput(event.target.value)} maxLength={256} placeholder="Paste invite code" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080C09] px-3 py-2.5 text-xs text-white outline-none placeholder:text-[#697267] focus:border-[#B7FF00]/40" /><button type="submit" aria-label="Join squad" disabled={normalizeInvite(inviteCodeInput).length < 6 || normalizeInvite(inviteCodeInput).length > 16 || busy === "accept-invite"} className="rounded-xl bg-white/[0.07] px-3 text-xs font-bold text-white hover:bg-white/[0.12] disabled:opacity-40">{busy === "accept-invite" ? "…" : <Check className="h-4 w-4" />}</button></div></form></section>
        </aside>
      </div>
    </div>

    {chatFriend && <div className="fixed inset-0 z-50 bg-black/55 sm:bg-transparent" onClick={() => { setChatFriend(null); peerRef.current = null; setChatError(""); }}><section role="dialog" aria-modal="true" aria-label={`Private chat with ${chatFriend.display_name}`} className="fixed inset-x-0 bottom-0 top-16 z-50 flex flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0F1712] shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-20 sm:w-[390px] sm:rounded-3xl" onClick={(event) => event.stopPropagation()}><header className="flex items-center justify-between border-b border-white/[0.07] px-4 py-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#B7FF00]/10 text-xs font-black text-[#B7FF00]">{initials(chatFriend.display_name)}</span><div><div className="text-sm font-bold text-white">{chatFriend.display_name}</div><div className="mt-0.5 text-[10px] text-[#A4AEA5]">Private message · {chatConnected ? "Live" : "Syncing"}</div></div></div><button type="button" onClick={() => { setChatFriend(null); peerRef.current = null; setChatError(""); }} className="rounded-full border border-white/10 px-3 py-2 text-xs font-semibold text-[#D3D9D2] hover:text-white">Close</button></header><div className="flex-1 space-y-2 overflow-y-auto p-4">{chatMessages.length ? chatMessages.map((message) => <div key={message.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${message.sender_id === user?.id ? "ml-auto bg-[#B7FF00] text-[#101800]" : "bg-white/[0.07] text-[#F4F7F2]"}`}><p>{message.content}</p><time className="mt-1 block text-[9px] opacity-55">{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div>) : <p className="py-10 text-center text-xs text-[#A4AEA5]">Say hi and plan your next session.</p>}{chatError && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs text-red-200">{chatError}</p>}</div><form onSubmit={sendMessage} className="flex gap-2 border-t border-white/[0.07] p-3"><input value={chatText} onChange={(event) => setChatText(event.target.value)} maxLength={2000} placeholder="Message your friend" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080C09] px-3 py-3 text-xs text-white outline-none placeholder:text-[#697267] focus:border-[#B7FF00]/40" /><button type="submit" disabled={!chatText.trim()} aria-label="Send message" className="rounded-xl bg-[#B7FF00] px-4 text-[#101800] disabled:opacity-40"><Send className="h-4 w-4" /></button></form></section></div>}
  </AppShell>;
}
