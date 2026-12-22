// Every user-visible product value comes from configuration, never hardcoded in screens.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "Mahgoub Marketing Agents";
export const APP_TAGLINE_AR =
  process.env.NEXT_PUBLIC_APP_TAGLINE ?? "نظام تشغيل تسويقي بالوكلاء — برين واحد لكل المخرجات";

// Public deployment defaults; override per environment with NEXT_PUBLIC_SUPABASE_URL.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://ngxfuixevxvzkibikhub.supabase.co";
// Publishable (public) key: safe in the bundle, protected by RLS. Override with NEXT_PUBLIC_SUPABASE_ANON_KEY.
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "sb_publishable_zbGbUzHyseUwQKSM3IxNJA_zC16m48Z";

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Runtime defaults; the database `settings` table overrides these per workspace.
export const DEFAULT_SETTINGS = {
  qa_pass_threshold: 85, // percent, per Output Scoring rubric
  qa_max_rounds: 2,
  decision_min_confidence: 70,
  completeness_target: 70,
} as const;
