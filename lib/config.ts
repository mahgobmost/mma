// Every user-visible product value comes from configuration, never hardcoded in screens.
// The product name lives in exactly one place: this env var. Nothing in a screen
// may hardcode it, so renaming the product is a config change, not a code change.
export const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME ?? "Brandmind";
export const APP_NAME = PRODUCT_NAME;
export const APP_TAGLINE_AR =
  process.env.NEXT_PUBLIC_APP_TAGLINE ?? "نظام تشغيل تسويقي بالوكلاء — برين واحد لكل المخرجات";

// Public deployment defaults; override per environment with NEXT_PUBLIC_SUPABASE_URL.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://ngxfuixevxvzkibikhub.supabase.co";
// Publishable (public) key: safe in the bundle, protected by RLS. Override with NEXT_PUBLIC_SUPABASE_ANON_KEY.
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "sb_publishable_zbGbUzHyseUwQKSM3IxNJA_zC16m48Z";

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Email confirmation is a single switch. It stays off while there is no working
// sender, and the signup screen says so out loud instead of letting people guess.
export const EMAIL_CONFIRMATION_ENABLED = process.env.NEXT_PUBLIC_EMAIL_CONFIRMATION === "on";

// Runtime defaults; the database `settings` table overrides these per workspace.
export const DEFAULT_SETTINGS = {
  qa_pass_threshold: 85, // percent, per Output Scoring rubric
  qa_max_rounds: 2,
  decision_min_confidence: 70,
  completeness_target: 70,
} as const;
