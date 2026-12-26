export type UserRole = "member" | "admin";

export interface User {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: User;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface MemberProfile {
  id: string;
  user_id: string;
  display_name: string;
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  goal: string | null;
  diet_preference: string | null;
  injuries: string[];
  conditions: string[];
  timezone: string;
  planned_days: number[];
  updated_at: string;
}

export interface Trainer {
  id: string;
  slug: string;
  name: string;
  specialty: string;
  is_active: boolean;
}

export interface TrainerAssignment {
  id: string;
  member_id: string;
  trainer_id: string;
  assigned_by: "auto" | "admin";
  is_active: boolean;
  assigned_at: string;
  trainer: Trainer;
}

export interface StreakData {
  member_id: string;
  timezone: string;
  planned_days: number[];
  current_streak: number;
  longest_streak: number;
  last_completed_date: string | null;
  evaluated_date: string;
}

export interface WorkoutProgress {
  total_workouts: number;
  total_minutes: number;
  avg_duration_min: number;
  workouts_last_7_days: number;
  workouts_last_30_days: number;
}

export interface ExerciseEntry {
  name: string;
  sets: number;
  reps: number;
  weight_kg?: number | null;
}

export interface ExerciseCatalogItem {
  id: string;
  name: string;
  category: string;
  muscle_group: string;
  description: string;
  default_sets: number;
  default_reps: number;
  default_weight_kg: number;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface WorkoutLog {
  id: string;
  member_id: string;
  logged_date: string;
  exercises: ExerciseEntry[];
  duration_min: number;
  notes: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  member_id: string;
  checked_in_at: string;
  local_date: string;
  source: string;
}

export interface AIChatMessage {
  id: string;
  member_id: string;
  trainer_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  safety_flagged: boolean;
  safety_reason: string | null;
  created_at: string;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  planned_days: number[];
  plan_json: {
    title: string;
    days: Array<{
      day_of_week: number;
      focus: string;
      exercises: Array<{
        name: string;
        sets: number;
        reps: string;
        rest_seconds: number;
      }>;
    }>;
    safety_notes: string[];
  };
  created_at: string;
  rotation_due_at?: string | null;
  days_until_rotation?: number | null;
  was_auto_rotated?: boolean;
}

export interface DietPlan {
  id: string;
  title: string;
  daily_calories: number | null;
  plan_json: {
    title: string;
    daily_calories: number | null;
    meals: Array<{
      name: string;
      items: string[];
      protein_g: number | null;
    }>;
    hydration_notes: string;
    safety_notes: string[];
  };
  created_at: string;
}

export interface Challenge {
  id: string;
  creator_id: string;
  title: string;
  description: string | null;
  metric: "workouts" | "attendance" | "minutes";
  target_value: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  member_id: string;
  display_name: string;
  progress_value: number;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  created_at: string;
}

export interface Playlist {
  id: string;
  created_by: string;
  title: string;
  platform: "spotify" | "apple_music" | "youtube" | "other";
  url: string;
  mood_tag: string | null;
  is_public: boolean;
  created_at: string;
}

export interface Reminder {
  id: string;
  reminder_type: "workout" | "subscription_expiry";
  channel: "in_app" | "push" | "email";
  title: string;
  body: string;
  scheduled_for: string;
  read_at: string | null;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  duration_days: number;
  price_cents: number;
  currency: string;
  features: string[];
}

export interface Subscription {
  id: string;
  plan_id: string;
  status: "pending" | "active" | "expired" | "cancelled";
  starts_at: string | null;
  ends_at: string | null;
}

export interface BossBotSummary {
  generated_at: string;
  metrics: Record<string, unknown>;
  summary: string;
}
