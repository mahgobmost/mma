// The one server-side reader for a public landing page.
//
// A customer opening a link has no session, so the row cannot be read under a member policy — and a
// policy that lets the anonymous key read the table lets anyone list every merchant's pages. The
// answer is to read on the server with the service key, by the id in the link, and return one page.
// Without the key the reader falls back to the anonymous client, which is the behaviour this
// replaced; the migration that closes the anonymous read only lands after this code is live.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";

export function publicReader() {
  const serviceKey = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  return createClient(SUPABASE_URL, serviceKey || SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True when the reader is running with the service key, so a route can say why a page failed. */
export function hasServiceKey(): boolean {
  return Boolean((process.env.SUPABASE_SERVICE_KEY ?? "").trim());
}
