import type { ReactNode } from "react";
import { Dumbbell } from "lucide-react";

type ExerciseIconProps = {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

type Artwork = "bench" | "overhead" | "incline" | "pushdown" | "squat" | "hinge" | "pull" | "curl" | "core" | "cardio" | "mobility";

function artworkFor(name: string): Artwork | null {
  const normalized = name.trim().toLowerCase();
  if (normalized.includes("incline") && normalized.includes("press")) return "incline";
  if (normalized.includes("bench press")) return "bench";
  if (["overhead press", "shoulder press", "military press", "lateral raise"].some((term) => normalized.includes(term))) return "overhead";
  if (normalized.includes("pushdown") || normalized.includes("push-down")) return "pushdown";
  if (["squat", "lunge", "leg extension", "calf raise"].some((term) => normalized.includes(term))) return "squat";
  if (["deadlift", "hip hinge"].some((term) => normalized.includes(term))) return "hinge";
  if (["row", "pulldown", "pull-down", "face pull"].some((term) => normalized.includes(term))) return "pull";
  if (normalized.includes("curl")) return "curl";
  if (["plank", "leg raise", "russian twist", "dead hang"].some((term) => normalized.includes(term))) return "core";
  if (["treadmill", "running", "run"].some((term) => normalized.includes(term))) return "cardio";
  if (["stretch", "mobility"].some((term) => normalized.includes(term))) return "mobility";
  return null;
}

const artwork: Record<Artwork, ReactNode> = {
  bench: <>
    <path d="M14 39h36" />
    <path d="M19 35h25l5 4H16z" fill="currentColor" stroke="none" opacity=".22" />
    <path d="M25 33l3-9 9-3 7 4 4 8" />
    <path d="M27 27l-7-8M39 25l5-8" />
    <path d="M8 15v14M12 12v20M16 16v12M48 16v12M52 12v20M56 15v14M12 22h40" />
  </>,
  overhead: <>
    <circle cx="32" cy="26" r="4" fill="currentColor" stroke="none" />
    <path d="M32 31v15M32 35l-9-8M32 35l9-8M32 46l-8 9M32 46l8 9" />
    <path d="M8 10v13M12 7v19M16 11v11M48 11v11M52 7v19M56 10v13M12 16h40" />
  </>,
  incline: <>
    <path d="M12 48h42M18 43l25-14M21 45l4 5M43 29l5 8" />
    <path d="M27 38l4-8 9-3 7 5" />
    <path d="M31 33l-6-8M43 31l5-7" />
    <path d="M19 17v9M22 15v13M25 17v9M39 13v9M42 11v13M45 13v9" />
  </>,
  pushdown: <>
    <path d="M17 10h30M22 10v7M42 10v7M32 17v9" />
    <circle cx="32" cy="29" r="4" fill="currentColor" stroke="none" />
    <path d="M32 33v14M32 36l-8 7M32 36l8 7M32 47l-6 9M32 47l6 9" />
    <path d="M24 43l-2 5M40 43l2 5M18 52h28" />
  </>,
  squat: <>
    <path d="M8 16v12M12 13v18M16 16v12M48 16v12M52 13v18M56 16v12M12 22h40" />
    <circle cx="32" cy="30" r="4" fill="currentColor" stroke="none" />
    <path d="M32 34v9M32 37l-9-5M32 37l9-5M32 43l-8 8 2 5M32 43l8 8-2 5M20 56h8M36 56h8" />
  </>,
  hinge: <>
    <circle cx="35" cy="22" r="4" fill="currentColor" stroke="none" />
    <path d="M32 26l-9 10 10 5M23 36l-8 10M33 41l-8 12M33 41l11 11" />
    <path d="M8 53h48M14 48v10M18 46v14M46 46v14M50 48v10" />
  </>,
  pull: <>
    <path d="M12 11h40M16 11v7M48 11v7M18 23h28M21 27l-3 17M43 27l3 17M18 44h28" />
    <circle cx="32" cy="25" r="4" fill="currentColor" stroke="none" />
    <path d="M32 29v11M32 33l-9-5M32 33l9-5M32 40l-7 10M32 40l7 10" />
  </>,
  curl: <>
    <circle cx="32" cy="18" r="4" fill="currentColor" stroke="none" />
    <path d="M32 22v20M32 27l-9 8 5 7M32 27l8 4 3-8M32 42l-7 14M32 42l7 14" />
    <path d="M37 20v-7M34 11v6M40 11v6" />
  </>,
  core: <>
    <circle cx="21" cy="26" r="4" fill="currentColor" stroke="none" />
    <path d="M25 28l12 2 9 8M28 30l-6 10M37 30l-4 10M17 41h20M46 38l5 4" />
    <path d="M12 48h40" opacity=".5" />
  </>,
  cardio: <>
    <circle cx="35" cy="13" r="4" fill="currentColor" stroke="none" />
    <path d="M32 18l-7 10 9 6 7-8M25 28l-9 5M34 34l-8 12M34 34l12 7M26 46l-8 8M46 41l7 9" />
    <path d="M10 57h44" opacity=".5" />
  </>,
  mobility: <>
    <circle cx="32" cy="15" r="4" fill="currentColor" stroke="none" />
    <path d="M32 19v17M32 24l-12-7M32 24l12-7M32 36l-8 11 8 9M32 36l9 10 8-1M17 18l-4 3M44 18l4 3" />
    <path d="M12 56h40" opacity=".5" />
  </>,
};

const sizes = {
  sm: "h-9 w-9 rounded-xl",
  md: "h-12 w-12 rounded-2xl",
  lg: "h-16 w-16 rounded-2xl",
};

export function ExerciseIcon({ name, size = "md", className = "" }: ExerciseIconProps) {
  const type = artworkFor(name);
  return (
    <span
      aria-label={name}
      role="img"
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden border border-[#A3E635]/15 bg-[#0F1712] text-[#A3E635] shadow-[0_0_24px_rgba(163,230,53,.08)] ${sizes[size]} ${className}`}
    >
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#A3E635]/10 via-transparent to-transparent" />
      {type ? (
        <svg viewBox="0 0 64 64" aria-hidden="true" className="relative h-[72%] w-[72%]" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          {artwork[type]}
        </svg>
      ) : (
        <Dumbbell aria-hidden="true" className="relative h-[52%] w-[52%]" strokeWidth={1.8} />
      )}
    </span>
  );
}
