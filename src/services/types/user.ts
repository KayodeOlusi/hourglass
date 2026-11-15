import type { ApiResponse } from './api';

type User = {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
};

type UpdateProfileBody = {
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
};

// Profile counters: total events, occurrences this week, total notes (counted on the device).
type UserStats = { events: number; this_week: number; notes: number };

type UserSettings = {
  timezone: string;
  locale: string;
  default_reminder_minutes: number;
  default_event_duration_minutes: number;
  timezone_behavior: 'FIXED' | 'FLOATING';
  critical_reminders_enabled: boolean;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  notification_sound: string;
  updated_at: string;
};

type UpdateSettingsBody = Partial<Omit<UserSettings, 'updated_at'>>;

type UserResponse = ApiResponse<User>;
type UserSettingsResponse = ApiResponse<UserSettings>;

export type {
  User,
  UpdateProfileBody,
  UserStats,
  UserSettings,
  UpdateSettingsBody,
  UserResponse,
  UserSettingsResponse,
};
