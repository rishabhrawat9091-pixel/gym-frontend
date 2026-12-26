"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Dumbbell, Home, LogIn, LogOut, UserCircle, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const NAV_TABS = [
  { href: "/", label: "Today", icon: Home },
  { href: "/workouts", label: "Workout", icon: Dumbbell },
  { href: "/challenges", label: "Gym Floor", icon: Users },
  { href: "/ai-trainer", label: "AI Coach", icon: Bot },
];

export function AppShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen phone-glow text-[#F4F7F2] flex flex-col">
      {/* Compact sticky top bar */}
      <header className="sticky top-0 z-30 glass-bar border-x-0 border-t-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" prefetch className="flex items-center gap-2 shrink-0">
            <span className="w-7 h-7 rounded-[9px] bg-[#B7FF00] text-[#101800] font-extrabold text-xs flex items-center justify-center">
              BG
            </span>
            <span className="text-sm font-extrabold tracking-tight text-[#F4F7F2]">
              Boss Gym AI
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#A3E635] text-[#101800] shadow-none ring-0"
                      : "text-[#A4AEA5] hover:text-[#F4F7F2] hover:bg-white/[0.05]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <Link
                  href="/profile"
                  prefetch
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-xs font-semibold text-[#F4F7F2] hover:border-[#B7FF00]/40"
                >
                  <UserCircle className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span className="max-w-[110px] truncate">{user.email.split("@")[0]}</span>
                </Link>
                {user.role === "admin" && (
                  <Link
                    href="/admin"
                    prefetch
                    className="px-2.5 py-1 rounded-full bg-[#B7FF00]/15 border border-[#B7FF00]/40 text-[#B7FF00] text-xs font-bold"
                  >
                    Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-[#A4AEA5] hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  prefetch
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-[#F4F7F2]"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#B7FF00]" />
                  Sign In
                </Link>
                <Link
                  href="/register"
                  prefetch
                  className="px-3.5 py-1 rounded-full bg-[#B7FF00] text-[#101800] text-xs font-extrabold"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable page body */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-10 flex flex-col">
        {(title || subtitle) && (
          <div className="mb-4 shrink-0 flex items-baseline justify-between gap-3">
            <div>
              {subtitle && (
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#B7FF00]">
                  {subtitle}
                </div>
              )}
              {title && (
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#F4F7F2]">
                  {title}
                </h1>
              )}
            </div>
          </div>
        )}
        <div className="flex-1">{children}</div>
      </main>

      {/* Mobile floating glass bottom bar */}
      <nav className="md:hidden fixed bottom-3 left-3 right-3 z-30 glass-bar rounded-[20px] px-2 py-2 flex items-center justify-around shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch
              aria-label={tab.label}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors ${
                active
                  ? "bg-[#A3E635] text-[#101800] shadow-none ring-0"
                  : "text-[#A4AEA5] hover:text-[#F4F7F2]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
