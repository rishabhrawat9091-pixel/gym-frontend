"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Music, Send, ShieldBan, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ApiError, WS_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";
import { DirectMessage, PaginatedResponse, Playlist } from "@/lib/types";

export default function CommunityPage() {
  const { user } = useAuth();
  const [peerId, setPeerId] = useState("");
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  useAutoClear(chatError, setChatError);
  const wsRef = useRef<WebSocket | null>(null);

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [plTitle, setPlTitle] = useState("");
  const [plUrl, setPlUrl] = useState("");
  const [plMood, setPlMood] = useState("intense");

  const loadPlaylists = useCallback(async () => {
    const res = await apiFetch<PaginatedResponse<Playlist>>("/api/v1/music/playlists");
    setPlaylists(res.items);
  }, []);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) return;
    const ws = new WebSocket(`${WS_BASE_URL}/api/v1/chat/ws?token=${accessToken}`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (event) => {
      const payload = JSON.parse(event.data);
      if (payload.error) {
        setChatError(payload.error);
        return;
      }
      setMessages((prev) => [...prev, payload as DirectMessage]);
    };
    wsRef.current = ws;
    return () => ws.close();
  }, []);

  const loadHistory = async () => {
    if (!peerId.trim()) return;
    setChatError(null);
    try {
      const res = await apiFetch<PaginatedResponse<DirectMessage>>(
        `/api/v1/chat/messages/${peerId.trim()}`
      );
      setMessages([...res.items].reverse());
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : "Could not load history");
    }
  };

  const sendDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsRef.current || !peerId.trim() || !chatText.trim()) return;
    setChatError(null);
    wsRef.current.send(
      JSON.stringify({ recipient_id: peerId.trim(), content: chatText.trim() })
    );
    setChatText("");
  };

  const blockPeer = async () => {
    if (!peerId.trim()) return;
    await apiFetch(`/api/v1/chat/blocks/${peerId.trim()}`, { method: "POST" });
    setChatError("User blocked.");
  };

  const addPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/music/playlists", {
      method: "POST",
      body: JSON.stringify({
        title: plTitle,
        platform: "spotify",
        url: plUrl,
        mood_tag: plMood,
        is_public: true,
      }),
    });
    setPlTitle("");
    setPlUrl("");
    await loadPlaylists();
  };

  const deletePlaylist = async (id: string) => {
    await apiFetch(`/api/v1/music/playlists/${id}`, { method: "DELETE" });
    await loadPlaylists();
  };

  return (
    <AppShell>
      <h1 className="text-2xl font-bold text-white mb-1">Community Chat &amp; Music</h1>
      <p className="text-sm text-zinc-400 mb-6">
        Live member-to-member WebSocket chat and curated workout playlist links.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Direct WebSocket Chat */}
        <div className="p-6 rounded-2xl bg-[#111520] border border-zinc-800/80 flex flex-col h-[500px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-white">Member Direct Chat</h2>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full ${
                wsConnected ? "bg-[#c8ff2e]/15 text-[#c8ff2e]" : "bg-zinc-800 text-zinc-400"
              }`}
            >
              {wsConnected ? "WS Connected" : "Disconnected"}
            </span>
          </div>

          <div className="flex gap-2 mb-3">
            <input
              type="text"
              placeholder="Recipient Member UUID"
              value={peerId}
              onChange={(e) => setPeerId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-xs text-white"
            />
            <button
              type="button"
              onClick={loadHistory}
              className="px-3 py-2 rounded-lg bg-zinc-800 text-xs font-semibold text-white cursor-pointer"
            >
              Load
            </button>
            <button
              type="button"
              onClick={blockPeer}
              title="Block member"
              className="px-3 py-2 rounded-lg bg-red-500/15 text-red-300 text-xs cursor-pointer"
            >
              <ShieldBan className="w-4 h-4" />
            </button>
          </div>

          {chatError && (
            <div className="mb-2 p-2 rounded bg-red-500/10 text-red-300 text-xs">{chatError}</div>
          )}

          <div className="flex-1 overflow-y-auto space-y-2 p-3 rounded-xl bg-[#0b0d12] border border-zinc-800 mb-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`text-xs p-2.5 rounded-lg max-w-[85%] ${
                  m.sender_id === user?.id
                    ? "ml-auto bg-[#c8ff2e] text-black font-medium"
                    : "bg-zinc-900 text-zinc-200"
                }`}
              >
                {m.content}
              </div>
            ))}
          </div>

          <form onSubmit={sendDirect} className="flex gap-2">
            <input
              type="text"
              placeholder="Send a direct message..."
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#c8ff2e] text-black font-bold cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Music Playlists */}
        <div className="p-6 rounded-2xl bg-[#111520] border border-zinc-800/80 space-y-5">
          <h2 className="font-bold text-white flex items-center gap-2">
            <Music className="w-4 h-4 text-[#c8ff2e]" />
            Workout Playlists (Links Only)
          </h2>

          <form onSubmit={addPlaylist} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Playlist Title"
              value={plTitle}
              onChange={(e) => setPlTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
            />
            <div className="flex gap-2">
              <input
                type="url"
                required
                placeholder="https://open.spotify.com/playlist/..."
                value={plUrl}
                onChange={(e) => setPlUrl(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Mood"
                value={plMood}
                onChange={(e) => setPlMood(e.target.value)}
                className="w-28 px-3 py-2 rounded-lg bg-[#0b0d12] border border-zinc-800 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#c8ff2e] text-black font-bold text-xs cursor-pointer"
            >
              Add Playlist Link
            </button>
          </form>

          <div className="space-y-2.5">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="p-3.5 rounded-xl bg-[#0b0d12] border border-zinc-800 flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{pl.title}</div>
                  <div className="text-xs text-zinc-400">
                    {pl.platform} {pl.mood_tag ? `• ${pl.mood_tag}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={pl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[#c8ff2e]"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  {(pl.created_by === user?.id || user?.role === "admin") && (
                    <button
                      onClick={() => deletePlaylist(pl.id)}
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
